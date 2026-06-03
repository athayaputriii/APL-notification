jest.mock('../src/config/db', () => ({ pool: { query: jest.fn(), connect: jest.fn() }, connectDB: jest.fn() }));
jest.mock('../src/config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn(), cacheDel: jest.fn(), connectRedis: jest.fn() }));
jest.mock('../src/services/emailService', () => ({ sendAcceptanceEmail: jest.fn(), sendSkillMatchEmail: jest.fn() }));
jest.mock('../src/services/pdfService', () => ({
  generateContract: jest.fn().mockResolvedValue({
    buffer: Buffer.from('%PDF-1.4 fake pdf content'),
    filename: 'kontrak-test-proj-1.pdf',
  }),
}));

const request = require('supertest');
const app = require('../src/app');
const { generateContract } = require('../src/services/pdfService');

beforeEach(() => jest.clearAllMocks());

// ─── POST /api/pdf/contract ───────────────────────────────────────────────────

describe('POST /api/pdf/contract', () => {
  const validBody = {
    project: { id: 'proj-1', title: 'Website Toko Online', budget: 5000000, client_name: 'PT Maju' },
    user: { id: 'user-1', name: 'Budi Santoso', email: 'budi@test.com' },
    members: [],
  };

  test('mengembalikan 400 jika project tidak dikirim', async () => {
    const res = await request(app)
      .post('/api/pdf/contract')
      .send({ user: validBody.user });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/project|user/);
  });

  test('mengembalikan 400 jika user tidak dikirim', async () => {
    const res = await request(app)
      .post('/api/pdf/contract')
      .send({ project: validBody.project });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/project|user/);
  });

  test('berhasil generate dan mengembalikan file PDF', async () => {
    const res = await request(app)
      .post('/api/pdf/contract')
      .send(validBody);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/pdf/);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(generateContract).toHaveBeenCalledWith(
      expect.objectContaining({ project: validBody.project })
    );
  });

  test('mengembalikan 500 jika generateContract gagal', async () => {
    generateContract.mockRejectedValueOnce(new Error('PDFKit crash'));

    const res = await request(app)
      .post('/api/pdf/contract')
      .send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Gagal generate PDF');
  });
});
