// Set env vars before any module is loaded
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';
process.env.PORT = '8080';
process.env.APP_URL = 'http://localhost:8080';
process.env.MAIL_HOST = 'smtp.test.local';
process.env.MAIL_USER = 'test@test.com';
process.env.MAIL_PASS = 'testpass';
