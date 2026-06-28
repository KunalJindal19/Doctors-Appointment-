const crypto = require('crypto');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const BlacklistedToken = require('../models/BlacklistedToken');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

//-----------------------------------------------------Helper fxns---------------------------------------------------------------------------------------------------

function formatEmail(email) {
  const atIndex = email.indexOf('@');
  if (atIndex === -1) {
    throw new Error("Invalid email: missing '@' symbol.");
  }

  const localPart = email.slice(0, atIndex).toLowerCase();
  const domainPart = email.slice(atIndex); // includes the '@'

  return localPart + domainPart;
}

const ACCESS_TOKEN_EXPIRY = process.env.ACCESS_TOKEN_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY = process.env.REFRESH_TOKEN_EXPIRY || '7d';

/**
 * Generate an access token (short-lived) and a refresh token (long-lived).
 * The refresh token is stored in the DB for rotation.
 */
async function generateTokenPair(user) {
  const accessToken = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  );

  const refreshTokenValue = crypto.randomBytes(40).toString('hex');
  const refreshExpiresAt = new Date(Date.now() + parseExpiry(REFRESH_TOKEN_EXPIRY));

  await RefreshToken.create({
    token: refreshTokenValue,
    user: user._id,
    expiresAt: refreshExpiresAt,
  });

  return {
    accessToken,
    accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY,
    refreshToken: refreshTokenValue,
    refreshTokenExpiresIn: REFRESH_TOKEN_EXPIRY,
  };
}

/** Parse human-readable expiry like '7d', '15m' into milliseconds. */
function parseExpiry(expiry) {
  const value = parseInt(expiry, 10);
  const unit = expiry.replace(/\d/g, '');
  switch (unit) {
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return value * 1000; // seconds
  }
}

//-----------------------------------------------------Register (patient, doctor)---------------------------------------------------------------------------------------------------

exports.registerUser = catchAsync(async (req, res, next) => {
  const { name, email: em, password, role, defaultTimeSlots, specializations } = req.body;

  const email = formatEmail(em);
  const existingUser = await User.findOne({ email });
  if (existingUser) return next(new AppError('User already exists', 400));

  const hashedPassword = await bcrypt.hash(password, 10);

  const newUser = new User({ name, email, password: hashedPassword, role, defaultTimeSlots, specializations });
  await newUser.save();

  const tokens = await generateTokenPair(newUser);

  res.status(201).json({
    ...tokens,
    user: {
      id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
    },
  });
});

//-----------------------------------------------------Login (all roles)---------------------------------------------------------------------------------------------------

exports.loginUser = catchAsync(async (req, res, next) => {
  const { email: em, password } = req.body;

  const email = formatEmail(em);
  const user = await User.findOne({ email });
  if (!user) return next(new AppError('Invalid email or password', 400));

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return next(new AppError('Invalid email or password', 400));

  const tokens = await generateTokenPair(user);

  res.json({
    ...tokens,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

//-----------------------------------------------------Refresh Token---------------------------------------------------------------------------------------------------

exports.refreshToken = catchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return next(new AppError('Refresh token is required', 400));

  const storedToken = await RefreshToken.findOne({ token: refreshToken });
  if (!storedToken) return next(new AppError('Invalid or expired refresh token', 401));

  // Check expiration
  if (storedToken.expiresAt < new Date()) {
    await RefreshToken.deleteOne({ _id: storedToken._id });
    return next(new AppError('Refresh token has expired', 401));
  }

  const user = await User.findById(storedToken.user);
  if (!user) return next(new AppError('User not found', 404));

  // Delete old refresh token (rotation)
  await RefreshToken.deleteOne({ _id: storedToken._id });

  // Issue new pair
  const tokens = await generateTokenPair(user);

  res.json(tokens);
});

//-----------------------------------------------------Logout---------------------------------------------------------------------------------------------------

exports.logoutUser = catchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;

  // Blacklist the current access token so it can't be reused
  if (req.token) {
    try {
      const decoded = jwt.decode(req.token);
      if (decoded && decoded.exp) {
        await BlacklistedToken.create({
          token: req.token,
          expiresAt: new Date(decoded.exp * 1000),
        });
      }
    } catch (_) {
      // If blacklisting fails, still proceed with logout
    }
  }

  // Delete the refresh token from DB
  if (refreshToken) {
    await RefreshToken.deleteOne({ token: refreshToken });
  }

  res.json({ message: 'Logged out successfully' });
});

//----------------------------------Get All Specializations--------------------
exports.getAllSpecializations = catchAsync(async (req, res, next) => {
  res.json([
    "Cardiologist",
    "Dermatologist",
    "Neurologist",
    "Orthopedic Surgeon",
    "Pediatrician",
    "Psychiatrist",
    "Ophthalmologist",
    "Gynecologist",
    "Oncologist",
    "Endocrinologist",
    "Gastroenterologist",
    "Nephrologist",
    "Pulmonologist",
    "Rheumatologist",
    "Urologist",
    "Hematologist",
    "Anesthesiologist",
    "ENT Specialist",
    "General Practitioner",
    "Pathologist",
    "Radiologist",
    "Allergist",
    "Plastic Surgeon",
    "Infectious Disease Specialist",
    "Geriatrician",
  ]);
});

//----------------------------------Get Doctors by Specialization--------
exports.getDoctorsBySpecialization = catchAsync(async (req, res, next) => {
  const { specialization } = req.query;
  const doctors = await User.find({
    role: "doctor",
    specializations: specialization,
  });
  res.json(doctors);
});
