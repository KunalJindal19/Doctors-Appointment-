const express = require('express');
const {
  bookAppointment,
  getDoctorAppointments,
  getAllAppointments,
  addPrescription,
  getOwnAppointments,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/authorize');
const {
  validateBookAppointment,
  validateAddPrescription,
  validateUpdateStatus,
} = require('../middleware/validate');

const router = express.Router();

// Book an appointment - Patient only
router.post('/book', protect, authorize('patient'), validateBookAppointment, bookAppointment);

// Get doctor's appointments - Doctor + Admin
router.get('/doctor', protect, authorize('doctor', 'admin'), getDoctorAppointments);

// Admin - All appointments
router.get('/all', protect, authorize('admin'), getAllAppointments);

// Add prescription - Doctor only
router.put('/prescription', protect, authorize('doctor'), validateAddPrescription, addPrescription);

// Get your own appointments - Patient + Doctor
router.get('/self', protect, authorize('patient', 'doctor'), getOwnAppointments);

// Update appointment status - Doctor + Admin
router.post('/update/status', protect, authorize('doctor', 'admin'), validateUpdateStatus, updateAppointmentStatus);

module.exports = router;
