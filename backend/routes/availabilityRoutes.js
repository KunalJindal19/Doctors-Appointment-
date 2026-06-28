const express = require('express');
const router = express.Router();
const { setAvailability, getAvailability } = require('../controllers/availabilityController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/authorize');
const { validateSetAvailability } = require('../middleware/validate');

// Set availability - Doctor only
router.post('/set', protect, authorize('doctor'), validateSetAvailability, setAvailability);

// Get availability - Any authenticated user
router.get('/get', protect, getAvailability);

module.exports = router;
