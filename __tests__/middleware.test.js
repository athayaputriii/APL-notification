const jwt = require('jsonwebtoken');
const { authenticate, authorize } = require('../src/middleware/authenticate');

const SECRET = 'test-secret-key';

// Helper: buat mock req, res, next
function mockReqResNext(authHeader) {
  const req = { headers: { authorization: authHeader } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const next = jest.fn();
  return { req, res, next };
}

// ─── authenticate middleware ──────────────────────────────────────────────────

describe('authenticate middleware', () => {
  test('mengembalikan 401 jika tidak ada Authorization header', () => {
    const { req, res, next } = mockReqResNext(undefined);

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    expect(next).not.toHaveBeenCalled();
  });

  test('mengembalikan 401 jika token tidak valid', () => {
    const { req, res, next } = mockReqResNext('Bearer token-palsu-123');

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Token tidak valid atau sudah expired' })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('memanggil next() dan set req.user jika token valid', () => {
    const payload = { id: 'u1', email: 'budi@test.com', name: 'Budi', role: 'talent', skills: ['React'] };
    const token = jwt.sign(payload, SECRET, { expiresIn: '1h' });

    const { req, res, next } = mockReqResNext(`Bearer ${token}`);

    authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toMatchObject({ id: 'u1', email: 'budi@test.com', role: 'talent' });
  });

  test('mengembalikan 401 jika token sudah expired', () => {
    const payload = { id: 'u1', email: 'test@test.com' };
    // Token yang sudah langsung expired (expiresIn: 0 tidak bekerja, gunakan -1s)
    const token = jwt.sign(payload, SECRET, { expiresIn: -1 });

    const { req, res, next } = mockReqResNext(`Bearer ${token}`);

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─── authorize middleware ─────────────────────────────────────────────────────

describe('authorize middleware', () => {
  test('memanggil next() jika role cocok', () => {
    const req = { user: { role: 'admin' } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    authorize(['admin'])(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  test('mengembalikan 403 jika role tidak cocok', () => {
    const req = { user: { role: 'talent' } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    authorize(['admin'])(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('memanggil next() jika roles array kosong (semua role diizinkan)', () => {
    const req = { user: { role: 'talent' } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    authorize([])(req, res, next);

    expect(next).toHaveBeenCalled();
  });
});
