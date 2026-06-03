jest.mock('../src/config/db', () => ({ pool: { query: jest.fn(), connect: jest.fn() }, connectDB: jest.fn() }));
jest.mock('../src/config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn(), cacheDel: jest.fn(), connectRedis: jest.fn() }));
jest.mock('../src/services/emailService', () => ({ sendAcceptanceEmail: jest.fn(), sendSkillMatchEmail: jest.fn().mockResolvedValue({}) }));

const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const { sendSkillMatchEmail } = require('../src/services/emailService');

beforeEach(() => jest.clearAllMocks());

// ─── GET /api/projects ────────────────────────────────────────────────────────

describe('GET /api/projects', () => {
  test('mengembalikan semua proyek', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { id: 'p1', title: 'Proyek A', status: 'open' },
        { id: 'p2', title: 'Proyek B', status: 'in_progress' },
      ],
    });

    const res = await request(app).get('/api/projects');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(2);
  });

  test('mengembalikan 500 jika DB error', async () => {
    pool.query.mockRejectedValue(new Error('DB error'));

    const res = await request(app).get('/api/projects');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

// ─── GET /api/projects/:id ────────────────────────────────────────────────────

describe('GET /api/projects/:id', () => {
  test('mengembalikan proyek berdasarkan ID', async () => {
    pool.query.mockResolvedValue({ rows: [{ id: 'p1', title: 'Proyek A' }] });

    const res = await request(app).get('/api/projects/p1');

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('p1');
  });

  test('mengembalikan 404 jika proyek tidak ditemukan', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    const res = await request(app).get('/api/projects/tidak-ada');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Proyek tidak ditemukan');
  });
});

// ─── POST /api/projects ───────────────────────────────────────────────────────

describe('POST /api/projects', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValue(mockClient);
  });

  test('mengembalikan 400 jika title tidak dikirim', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({ required_skills: ['JavaScript'] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/title/);
  });

  test('mengembalikan 400 jika required_skills kosong atau bukan array', async () => {
    const res = await request(app)
      .post('/api/projects')
      .send({ title: 'Proyek Baru', required_skills: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/required_skills/);
  });

  test('berhasil membuat proyek baru dan kirim skill-match email', async () => {
    const fakeProject = { id: 'new-proj', title: 'Website E-Commerce', required_skills: ['React', 'Node.js'] };
    const matchingUser = { id: 'u1', name: 'Citra', email: 'citra@test.com', skills: ['React', 'CSS'], is_active: true };

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [fakeProject] }) // INSERT project
      .mockResolvedValueOnce({}); // COMMIT

    // pool.query dipakai untuk SELECT users_cache dan INSERT notifications_log
    pool.query
      .mockResolvedValueOnce({ rows: [matchingUser] }) // SELECT users_cache
      .mockResolvedValueOnce({}); // INSERT notifications_log

    sendSkillMatchEmail.mockResolvedValue({});

    const res = await request(app)
      .post('/api/projects')
      .send({ title: 'Website E-Commerce', required_skills: ['React', 'Node.js'] });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Website E-Commerce');
    expect(res.body.notification_summary.total_talent_checked).toBe(1);
    expect(sendSkillMatchEmail).toHaveBeenCalledTimes(1);
    expect(mockClient.release).toHaveBeenCalled();
  });

  test('tidak kirim email jika tidak ada user yang skill-nya cocok', async () => {
    const fakeProject = { id: 'proj-2', title: 'Proyek AI', required_skills: ['Python', 'TensorFlow'] };
    const noMatchUser = { id: 'u2', name: 'Dani', email: 'dani@test.com', skills: ['PHP', 'Laravel'], is_active: true };

    mockClient.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [fakeProject] })
      .mockResolvedValueOnce({});

    pool.query.mockResolvedValueOnce({ rows: [noMatchUser] });

    const res = await request(app)
      .post('/api/projects')
      .send({ title: 'Proyek AI', required_skills: ['Python', 'TensorFlow'] });

    expect(res.status).toBe(201);
    expect(res.body.notification_summary.notified).toBe(0);
    expect(sendSkillMatchEmail).not.toHaveBeenCalled();
  });
});

// ─── DELETE /api/projects/:id ─────────────────────────────────────────────────

describe('DELETE /api/projects/:id', () => {
  test('berhasil menghapus proyek', async () => {
    pool.query.mockResolvedValue({ rowCount: 1 });

    const res = await request(app).delete('/api/projects/p1');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('mengembalikan 500 jika DB error', async () => {
    pool.query.mockRejectedValue(new Error('constraint violation'));

    const res = await request(app).delete('/api/projects/p1');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});
