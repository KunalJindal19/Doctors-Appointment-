const express = require('express');
const { setConsultationFee } = require('../controllers/adminController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/authorize');

const router = express.Router();

// Set consultation fee - Admin only
router.put('/set-fee', protect, authorize('admin'), setConsultationFee);

module.exports = router;
