const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  refreshToken,
  logoutUser,
  getAllSpecializations,
  getDoctorsBySpecialization,
} = require('../controllers/authController');
const protect = require('../middleware/authMiddleware');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const { validateRegister, validateLogin } = require('../middleware/validate');

// Register & Login (with validation)
router.post('/register', validateRegister, registerUser);
router.post('/login', validateLogin, loginUser);

// Token management
router.post('/refresh', refreshToken);
router.post('/logout', protect, logoutUser);

// Specializations
router.get("/specializations", getAllSpecializations);
router.get("/doctors", getDoctorsBySpecialization);

// Get current logged-in user
router.get('/me', protect, catchAsync(async (req, res) => {
  const user = await User.findById(req.user.id).select('-password');
  res.json(user);
}));

module.exports = router;
