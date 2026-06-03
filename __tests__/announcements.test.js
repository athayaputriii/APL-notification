jest.mock('../src/config/db', () => ({ pool: { query: jest.fn(), connect: jest.fn() }, connectDB: jest.fn() }));
jest.mock('../src/config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn(), cacheDel: jest.fn(), connectRedis: jest.fn() }));
jest.mock('../src/services/emailService', () => ({ sendAcceptanceEmail: jest.fn().mockResolvedValue({}), sendSkillMatchEmail: jest.fn().mockResolvedValue({}) }));

const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const { cacheGet, cacheSet, cacheDel } = require('../src/config/redis');
const { sendAcceptanceEmail } = require('../src/services/emailService');

beforeEach(() => jest.clearAllMocks());

// ─── GET /api/announcements ───────────────────────────────────────────────────

describe('GET /api/announcements', () => {
  test('mengembalikan semua pengumuman', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { id: 1, title: 'Pengumuman A', project_title: 'Proyek Alpha' },
        { id: 2, title: 'Pengumuman B', project_title: 'Proyek Beta' },
      ],
    });

    const res = await request(app).get('/api/announcements');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(2);
  });

  test('mengembalikan 500 jika DB error', async () => {
    pool.query.mockRejectedValue(new Error('DB error'));

    const res = await request(app).get('/api/announcements');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

// ─── GET /api/announcements/project/:projectId ────────────────────────────────

describe('GET /api/announcements/project/:projectId', () => {
  test('mengambil dari cache Redis jika tersedia', async () => {
    const cachedData = { project: { id: 'abc', title: 'Proyek Cache' }, members: [], announcements: [] };
    cacheGet.mockResolvedValue(cachedData);

    const res = await request(app).get('/api/announcements/project/abc');

    expect(res.status).toBe(200);
    expect(res.body.from_cache).toBe(true);
    expect(res.body.data.project.title).toBe('Proyek Cache');
    // DB tidak boleh dipanggil jika data ada di cache
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('mengambil dari DB dan simpan ke cache jika cache kosong', async () => {
    cacheGet.mockResolvedValue(null);
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 'xyz', title: 'Proyek DB' }] }) // SELECT projects
      .mockResolvedValueOnce({ rows: [{ name: 'Budi', email: 'budi@test.com', status: 'accepted' }] }) // SELECT members
      .mockResolvedValueOnce({ rows: [{ id: 10, title: 'Pengumuman Baru' }] }); // SELECT announcements
    cacheSet.mockResolvedValue('OK');

    const res = await request(app).get('/api/announcements/project/xyz');

    expect(res.status).toBe(200);
    expect(res.body.from_cache).toBe(false);
    expect(res.body.data.project.title).toBe('Proyek DB');
    expect(cacheSet).toHaveBeenCalledTimes(1);
  });

  test('mengembalikan 404 jika proyek tidak ditemukan', async () => {
    cacheGet.mockResolvedValue(null);
    pool.query.mockResolvedValueOnce({ rows: [] }); // proyek tidak ada

    const res = await request(app).get('/api/announcements/project/tidak-ada');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('Proyek tidak ditemukan');
  });
});

// ─── POST /api/announcements/accept ──────────────────────────────────────────

describe('POST /api/announcements/accept', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    pool.connect.mockResolvedValue(mockClient);
  });

  test('mengembalikan 400 jika project_id tidak dikirim', async () => {
    const res = await request(app).post('/api/announcements/accept').send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('project_id wajib');
  });

  test('mengembalikan 404 jika project tidak ditemukan di DB', async () => {
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [] }); // SELECT project → tidak ada

    const res = await request(app)
      .post('/api/announcements/accept')
      .send({ project_id: 'tidak-ada' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Proyek tidak ditemukan');
    expect(mockClient.release).toHaveBeenCalled();
  });

  test('berhasil accept dan kirim email', async () => {
    const fakeProject = { id: 'proj-1', title: 'Proyek Sukses', status: 'open' };
    const fakeUser = { id: 'user-1', name: 'Budi', email: 'budi@test.com' };

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [fakeProject] }) // SELECT project
      .mockResolvedValueOnce({ rows: [fakeUser] }) // SELECT user by email
      .mockResolvedValueOnce({}) // INSERT project_members
      .mockResolvedValueOnce({}) // UPDATE projects
      .mockResolvedValueOnce({}) // INSERT announcements
      .mockResolvedValueOnce({}); // COMMIT

    // pool.query dipakai untuk INSERT ke notifications_log setelah commit
    pool.query.mockResolvedValue({});
    cacheDel.mockResolvedValue(1);
    sendAcceptanceEmail.mockResolvedValue({});

    const res = await request(app)
      .post('/api/announcements/accept')
      .send({ project_id: 'proj-1', user_email: 'budi@test.com' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('budi@test.com');
    expect(sendAcceptanceEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'budi@test.com' })
    );
    expect(cacheDel).toHaveBeenCalledWith('k5:announcement:project:proj-1');
    expect(mockClient.release).toHaveBeenCalled();
  });

  test('rollback jika terjadi error di tengah transaksi', async () => {
    const fakeProject = { id: 'proj-err', title: 'Proyek Error', status: 'open' };
    const fakeUser = { id: 'user-1', name: 'Ani', email: 'ani@test.com' };

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [fakeProject] }) // SELECT project
      .mockResolvedValueOnce({ rows: [fakeUser] }) // SELECT user
      .mockRejectedValueOnce(new Error('Unique constraint violation')); // INSERT gagal

    const res = await request(app)
      .post('/api/announcements/accept')
      .send({ project_id: 'proj-err', user_email: 'ani@test.com' });

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    // Pastikan ROLLBACK dipanggil (query ke-4 dari mockClient)
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalled();
  });
});
