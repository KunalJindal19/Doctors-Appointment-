require('./setup');
const request = require('supertest');
const app = require('../server');

describe('Auth Endpoints', () => {
  // ─── Registration ───────────────────────────────────────────────────────────

  it('should register a patient and return tokens + user', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Patient',
        email: 'patient@test.com',
        password: 'password123',
        role: 'patient',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(res.body).toHaveProperty('accessTokenExpiresIn');
    expect(res.body.user).toHaveProperty('id');
    expect(res.body.user.name).toBe('Test Patient');
    expect(res.body.user.email).toBe('patient@test.com');
    expect(res.body.user.role).toBe('patient');
  });

  it('should return 400 for duplicate email registration', async () => {
    const userData = {
      name: 'Test Patient',
      email: 'duplicate@test.com',
      password: 'password123',
      role: 'patient',
    };

    await request(app).post('/api/auth/register').send(userData);
    const res = await request(app).post('/api/auth/register').send(userData);

    expect(res.statusCode).toBe(400);
  });

  // ─── Login ──────────────────────────────────────────────────────────────────

  it('should login with correct credentials and return tokens', async () => {
    // Register first
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Login User',
        email: 'login@test.com',
        password: 'password123',
        role: 'patient',
      });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'login@test.com',
        password: 'password123',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(res.body.user.email).toBe('login@test.com');
  });

  it('should return 400 for wrong password', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Wrong Pass User',
        email: 'wrongpass@test.com',
        password: 'password123',
        role: 'patient',
      });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'wrongpass@test.com',
        password: 'wrongpassword',
      });

    expect(res.statusCode).toBe(400);
  });

  // ─── Protected Routes ──────────────────────────────────────────────────────

  it('should return 401 when accessing protected route without token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.statusCode).toBe(401);
  });

  it('should return 401 when accessing protected route with invalid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalidtoken12345');

    expect(res.statusCode).toBe(401);
  });
});
