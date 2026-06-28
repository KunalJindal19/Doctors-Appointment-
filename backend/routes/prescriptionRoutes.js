const express = require('express');
const router = express.Router();
const { getPrescription } = require('../controllers/prescriptionController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/authorize');

// Get prescriptions - Patient + Pharmacy
router.get("/get", protect, authorize('patient', 'pharmacy'), getPrescription);

module.exports = router;