const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const User = require('./models/User');
const protect = require('./middleware/authMiddleware');
const errorHandler = require('./middleware/errorHandler');
const startScheduledTasks = require('./jobs/scheduledTasks');

dotenv.config();

const app = express();

// ─── Security Headers ──────────────────────────────────────────────────────
app.use(helmet());

// ─── CORS Configuration ────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost:5173',
  credentials: true,
}));

// ─── Body Parser ────────────────────────────────────────────────────────────
app.use(express.json());

// ─── HTTP Request Logging ───────────────────────────────────────────────────
app.use(morgan('dev'));

// ─── Rate Limiting ──────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { error: 'Too many requests, please try again after 15 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many refresh requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

//------------------------------------------------------------------
//  Auto-create Admin and Pharmacy on Server Startup
// Prevents unauthorized role registration via frontend
// These users can login only if their credentials match env variables
//------------------------------------------------------------------
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    //  Ensure admin exists
    let admin = await User.findOne({ email: process.env.ADMIN_EMAIL });
    if (!admin) {
      const hashedAdminPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
      const newAdmin = new User({
        name: 'Admin',
        email: process.env.ADMIN_EMAIL,
        password: hashedAdminPassword,
        role: 'admin'
      });
      await newAdmin.save();
      console.log('Admin user created');
    }

    //  Ensure pharmacy exists
    let pharmacy = await User.findOne({ email: process.env.PHARMACY_EMAIL });
    if (!pharmacy) {
      const hashedPharmacyPassword = await bcrypt.hash(process.env.PHARMACY_PASSWORD, 10);
      const newPharmacy = new User({
        name: 'Pharmacy',
        email: process.env.PHARMACY_EMAIL,
        password: hashedPharmacyPassword,
        role: 'pharmacy'
      });
      await newPharmacy.save();
      console.log('Pharmacy user created');
    }

    console.log('MongoDB connected');

    // Start scheduled cron jobs after DB is ready
    startScheduledTasks();
  } catch (err) {
    console.error('MongoDB connection error:', err);
  }
}

// Only connect to real DB when not in test mode (tests use MongoMemoryServer)
if (process.env.NODE_ENV !== 'test') {
  connectDB();
}

//------------------------------------------------------------------
//  Routes Setup
//------------------------------------------------------------------
const authRoutes = require('./routes/authRoutes');
// Apply rate limiting to auth endpoints (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/refresh', refreshLimiter);
}
app.use('/api/auth', authRoutes);

const appointmentRoutes = require('./routes/appointmentRoutes');
app.use('/api/appointments', appointmentRoutes);

const availabilityRoutes = require('./routes/availabilityRoutes');
app.use('/api/availability', availabilityRoutes);

const adminRoutes = require('./routes/adminRoutes');
app.use('/api/admin', adminRoutes);

const prescriptionRoutes = require('./routes/prescriptionRoutes');
app.use('/api/prescription', prescriptionRoutes);

const analyticsRoutes = require('./routes/analyticsRoutes');
app.use('/api/admin/analytics', analyticsRoutes);

// Public route to get all doctor details (excluding password)
const catchAsync = require('./utils/catchAsync');
app.get('/api/doctors', catchAsync(async (req, res) => {
  const doctors = await User.find({ role: 'doctor' }, '-password');
  res.json(doctors);
}));

//------------------------------------------------------------------
//  Global Error Handler (must be last middleware)
//------------------------------------------------------------------
app.use(errorHandler);

//------------------------------------------------------------------
//  Start Server
//------------------------------------------------------------------
const PORT = process.env.PORT || 5000;

// Only start listening if not in test environment (avoids port conflicts)
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;
