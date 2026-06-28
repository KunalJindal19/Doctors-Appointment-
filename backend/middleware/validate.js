const { body, param, query, validationResult } = require('express-validator');

// ─── Shared error handler for validation results ────────────────────────────
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array().map((e) => ({
        field: e.path,
        message: e.msg,
      })),
    });
  }
  next();
};

// ─── Register validation ────────────────────────────────────────────────────
const validateRegister = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('A valid email is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
  body('role')
    .isIn(['patient', 'doctor'])
    .withMessage('Role must be patient or doctor'),
  handleValidationErrors,
];

// ─── Login validation ───────────────────────────────────────────────────────
const validateLogin = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('A valid email is required'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors,
];

// ─── Book appointment validation ────────────────────────────────────────────
const validateBookAppointment = [
  body('doctorId')
    .isMongoId()
    .withMessage('A valid doctor ID is required'),
  body('date')
    .isISO8601()
    .withMessage('A valid ISO date is required'),
  body('time')
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('Time must be in HH:MM format'),
  handleValidationErrors,
];

// ─── Set availability validation ────────────────────────────────────────────
const validateSetAvailability = [
  body('date')
    .isISO8601()
    .withMessage('A valid ISO date is required'),
  body('timeSlots')
    .optional()
    .isArray()
    .withMessage('timeSlots must be an array'),
  body('timeSlots.*')
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('Each time slot must be in HH:MM format'),
  handleValidationErrors,
];

// ─── Add prescription validation ────────────────────────────────────────────
const validateAddPrescription = [
  body('appointmentId')
    .isMongoId()
    .withMessage('A valid appointment ID is required'),
  body('medicines')
    .isArray({ min: 1 })
    .withMessage('Medicines must be a non-empty array'),
  body('medicines.*.medicineName')
    .trim()
    .notEmpty()
    .withMessage('Medicine name is required'),
  body('medicines.*.dosage')
    .isInt({ min: 1 })
    .withMessage('Dosage must be a positive integer'),
  body('medicines.*.duration')
    .isInt({ min: 1 })
    .withMessage('Duration must be a positive integer'),
  handleValidationErrors,
];

// ─── Update appointment status validation ───────────────────────────────────
const validateUpdateStatus = [
  body('appointmentId')
    .isMongoId()
    .withMessage('A valid appointment ID is required'),
  body('status')
    .isIn(['pending', 'confirmed', 'completed', 'cancelled'])
    .withMessage('Status must be one of: pending, confirmed, completed, cancelled'),
  handleValidationErrors,
];

module.exports = {
  handleValidationErrors,
  validateRegister,
  validateLogin,
  validateBookAppointment,
  validateSetAvailability,
  validateAddPrescription,
  validateUpdateStatus,
};
