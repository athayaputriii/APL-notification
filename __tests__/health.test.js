// Mock dependensi eksternal sebelum app di-load
jest.mock('../src/config/db', () => ({ pool: { query: jest.fn(), connect: jest.fn() }, connectDB: jest.fn() }));
jest.mock('../src/config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn(), cacheDel: jest.fn(), connectRedis: jest.fn() }));
jest.mock('../src/services/emailService', () => ({ sendAcceptanceEmail: jest.fn(), sendSkillMatchEmail: jest.fn() }));

const request = require('supertest');
const app = require('../src/app');

describe('GET /health', () => {
  test('mengembalikan status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('kelompok5-notify');
    expect(res.body).toHaveProperty('timestamp');
  });
});

describe('Route tidak dikenal', () => {
  test('mengembalikan 404', async () => {
    const res = await request(app).get('/route-yang-tidak-ada');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Route tidak ditemukan');
  });
});
