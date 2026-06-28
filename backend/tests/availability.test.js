require('./setup');
const request = require('supertest');
const app = require('../server');

describe('Availability Endpoints', () => {
  let doctorToken, patientToken, doctorId;

  beforeEach(async () => {
    // Register doctor
    const doctorRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Avail',
        email: 'docavail@test.com',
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
        name: 'Patient Avail',
        email: 'patientavail@test.com',
        password: 'password123',
        role: 'patient',
      });
    patientToken = patientRes.body.accessToken;
  });

  // ─── Set Availability ───────────────────────────────────────────────────

  it('should allow doctor to set availability', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const res = await request(app)
      .post('/api/availability/set')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        date: dateStr,
        timeSlots: ['09:00', '10:00', '11:00'],
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.timeSlots).toEqual(['09:00', '10:00', '11:00']);
  });

  it('should return 403 when patient tries to set availability', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const res = await request(app)
      .post('/api/availability/set')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        date: dateStr,
        timeSlots: ['09:00', '10:00'],
      });

    expect(res.statusCode).toBe(403);
  });

  // ─── Get Availability ──────────────────────────────────────────────────

  it('should return default time slots when no custom availability is set', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const res = await request(app)
      .get(`/api/availability/get?doctorId=${doctorId}&date=${dateStr}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.timeSlots).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
  });

  // ─── Cascading Cancellation ──────────────────────────────────────────────

  it('should cancel appointments when doctor removes a booked slot', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    const dateStr = futureDate.toISOString().slice(0, 10);

    // Patient books at 09:00
    const bookRes = await request(app)
      .post('/api/appointments/book')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId,
        date: dateStr,
        time: '09:00',
      });

    expect(bookRes.statusCode).toBe(201);
    const appointmentId = bookRes.body.appointment._id;

    // Doctor updates availability WITHOUT the 09:00 slot
    await request(app)
      .post('/api/availability/set')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        date: dateStr,
        timeSlots: ['10:00', '11:00'], // 09:00 removed
      });

    // Verify the appointment was cancelled
    const selfRes = await request(app)
      .get('/api/appointments/self')
      .set('Authorization', `Bearer ${patientToken}`);

    expect(selfRes.statusCode).toBe(200);
    const cancelled = selfRes.body.data.find((a) => a._id === appointmentId);
    expect(cancelled.status).toBe('cancelled');
  });
});
