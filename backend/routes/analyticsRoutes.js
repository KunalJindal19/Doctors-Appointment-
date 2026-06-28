const express = require('express');
const router = express.Router();
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/authorize');
const {
  getOverview,
  getDoctorStats,
  getTrends,
  getPeakHours,
} = require('../controllers/analyticsController');

// All analytics endpoints are admin-only
router.use(protect, authorize('admin'));

router.get('/overview', getOverview);
router.get('/doctors', getDoctorStats);
router.get('/trends', getTrends);
router.get('/peak-hours', getPeakHours);

module.exports = router;
