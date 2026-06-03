jest.mock('../src/config/db', () => ({ pool: { query: jest.fn(), connect: jest.fn() }, connectDB: jest.fn() }));
jest.mock('../src/config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn(), cacheDel: jest.fn(), connectRedis: jest.fn() }));
jest.mock('../src/services/emailService', () => ({ sendAcceptanceEmail: jest.fn(), sendSkillMatchEmail: jest.fn() }));

const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');

beforeEach(() => jest.clearAllMocks());

// ─── GET /api/notifications ───────────────────────────────────────────────────

describe('GET /api/notifications', () => {
  test('mengembalikan semua log notifikasi', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { id: 1, type: 'email', user_email: 'user@test.com', status: 'sent' },
        { id: 2, type: 'skill_match', user_email: 'talent@test.com', status: 'sent' },
      ],
    });

    const res = await request(app).get('/api/notifications');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.total).toBe(2);
    expect(res.body.data).toHaveLength(2);
  });

  test('filter by type dengan query param', async () => {
    pool.query.mockResolvedValue({ rows: [{ id: 1, type: 'email' }] });

    const res = await request(app).get('/api/notifications?type=email');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    // Pastikan query dipanggil (filter WHERE ditambahkan)
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test('filter by user_email dengan query param', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    const res = await request(app).get('/api/notifications?user_email=coba@test.com');

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  test('mengembalikan 500 jika DB error', async () => {
    pool.query.mockRejectedValue(new Error('koneksi DB putus'));

    const res = await request(app).get('/api/notifications');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('koneksi DB putus');
  });
});

// ─── GET /api/notifications/stats ────────────────────────────────────────────

describe('GET /api/notifications/stats', () => {
  test('mengembalikan statistik per type dan status', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { type: 'email', status: 'sent', count: '5' },
        { type: 'skill_match', status: 'sent', count: '3' },
      ],
    });

    const res = await request(app).get('/api/notifications/stats');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(2);
  });

  test('mengembalikan 500 jika DB error', async () => {
    pool.query.mockRejectedValue(new Error('DB timeout'));

    const res = await request(app).get('/api/notifications/stats');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

// ─── GET /api/notifications/user/:email ──────────────────────────────────────

describe('GET /api/notifications/user/:email', () => {
  test('mengembalikan notifikasi milik email tertentu', async () => {
    pool.query.mockResolvedValue({
      rows: [{ id: 1, user_email: 'budi@test.com', type: 'email' }],
    });

    const res = await request(app).get('/api/notifications/user/budi@test.com');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0].user_email).toBe('budi@test.com');
  });

  test('mengembalikan array kosong jika email tidak ada notifikasi', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    const res = await request(app).get('/api/notifications/user/tidakada@test.com');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });
});
