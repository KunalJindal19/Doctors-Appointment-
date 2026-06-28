require('./setup');
const request = require('supertest');
const app = require('../server');

// Helper: register and login a user, return token
async function createUserAndLogin(userData) {
  await request(app).post('/api/auth/register').send(userData);
  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: userData.email, password: userData.password });
  return loginRes.body.accessToken;
}

describe('Appointment Endpoints', () => {
  let patientToken, doctorToken;
  let doctorId;

  // Create a patient and doctor before each test
  beforeEach(async () => {
    // Register doctor
    const doctorRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Test',
        email: 'doctor@test.com',
        password: 'password123',
        role: 'doctor',
        defaultTimeSlots: ['09:00', '09:30', '10:00', '10:30', '11:00'],
      });
    doctorToken = doctorRes.body.accessToken;
    doctorId = doctorRes.body.user.id;

    // Register patient
    const patientRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Patient',
        email: 'patient@test.com',
        password: 'password123',
        role: 'patient',
      });
    patientToken = patientRes.body.accessToken;
  });

  // ─── Booking ──────────────────────────────────────────────────────────────

  it('should book an appointment as a patient (201)', async () => {
    // Use a future date
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const res = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId,
        date: dateStr,
        time: '09:00',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty('appointment');
    expect(res.body.appointment.time).toBe('09:00');
  });

  it('should return 403 when doctor tries to book an appointment', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const res = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        doctorId,
        date: dateStr,
        time: '09:00',
      });

    expect(res.statusCode).toBe(403);
  });

  it('should return 400 when booking a past appointment', async () => {
    const res = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId,
        date: '2020-01-01',
        time: '09:00',
      });

    expect(res.statusCode).toBe(400);
  });

  it('should return 409 for double-booking the same time slot', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    // First booking
    await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ doctorId, date: dateStr, time: '10:00' });

    // Register a second patient
    const patient2Res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Patient Two',
        email: 'patient2@test.com',
        password: 'password123',
        role: 'patient',
      });
    const patient2Token = patient2Res.body.accessToken;

    // Second patient tries to book the same slot
    const res = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patient2Token}`)
      .send({ doctorId, date: dateStr, time: '10:00' });

    expect(res.statusCode).toBe(409);
  });

  it('should return 409 for patient schedule conflict', async () => {
    // Register a second doctor
    const doctor2Res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Second',
        email: 'doctor2@test.com',
        password: 'password123',
        role: 'doctor',
        defaultTimeSlots: ['09:00', '09:30', '10:00'],
      });
    const doctor2Id = doctor2Res.body.user.id;

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    // Book with first doctor
    await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ doctorId, date: dateStr, time: '09:00' });

    // Try to book same time with a different doctor
    const res = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ doctorId: doctor2Id, date: dateStr, time: '09:00' });

    expect(res.statusCode).toBe(409);
  });

  // ─── Status Updates ──────────────────────────────────────────────────────

  it('should allow doctor to update appointment status', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    // Book appointment
    const bookRes = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ doctorId, date: dateStr, time: '11:00' });

    const appointmentId = bookRes.body.appointment._id;

    // Doctor confirms it
    const res = await request(app)
      .post('/api/appointments/update/status')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ appointmentId, status: 'confirmed' });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('confirmed');
  });

  it('should return 403 when patient tries to update status', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const bookRes = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ doctorId, date: dateStr, time: '09:30' });

    const appointmentId = bookRes.body.appointment._id;

    const res = await request(app)
      .post('/api/appointments/update/status')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ appointmentId, status: 'confirmed' });

    expect(res.statusCode).toBe(403);
  });
});
