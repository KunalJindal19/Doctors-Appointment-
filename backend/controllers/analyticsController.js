const Appointment = require('../models/Appointment');
const User = require('../models/User');
const Prescription = require('../models/Prescription');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

// ─── GET /overview ──────────────────────────────────────────────────────────
// Returns total users by role, appointments by status, total prescriptions
exports.getOverview = catchAsync(async (req, res, next) => {
  const [usersByRole, appointmentsByStatus, prescriptionCount] = await Promise.all([
    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Prescription.countDocuments(),
  ]);

  res.json({
    users: usersByRole.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    appointments: appointmentsByStatus.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    totalPrescriptions: prescriptionCount,
  });
});

// ─── GET /doctors ───────────────────────────────────────────────────────────
// Per-doctor stats: total appointments, completed, cancelled, cancellation rate, revenue
exports.getDoctorStats = catchAsync(async (req, res, next) => {
  const stats = await Appointment.aggregate([
    {
      $group: {
        _id: '$doctor',
        totalAppointments: { $sum: 1 },
        completedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        cancelledCount: {
          $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'doctor',
      },
    },
    { $unwind: '$doctor' },
    {
      $project: {
        _id: 0,
        doctorId: '$_id',
        doctorName: '$doctor.name',
        doctorEmail: '$doctor.email',
        consultationFee: '$doctor.consultationFee',
        totalAppointments: 1,
        completedCount: 1,
        cancelledCount: 1,
        cancellationRate: {
          $cond: [
            { $eq: ['$totalAppointments', 0] },
            0,
            {
              $round: [
                { $multiply: [{ $divide: ['$cancelledCount', '$totalAppointments'] }, 100] },
                2,
              ],
            },
          ],
        },
        totalRevenue: {
          $multiply: ['$completedCount', { $ifNull: ['$doctor.consultationFee', 0] }],
        },
      },
    },
  ]);

  res.json(stats);
});

// ─── GET /trends?period=weekly|monthly ──────────────────────────────────────
// Appointment counts grouped by time period
exports.getTrends = catchAsync(async (req, res, next) => {
  const { period } = req.query;

  let dateFormat;
  if (period === 'weekly') {
    dateFormat = '%Y-W%V'; // ISO week
  } else if (period === 'monthly') {
    dateFormat = '%Y-%m';
  } else {
    return next(new AppError('period must be "weekly" or "monthly"', 400));
  }

  const trends = await Appointment.aggregate([
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: '$date' } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        period: '$_id',
        count: 1,
      },
    },
  ]);

  res.json(trends);
});

// ─── GET /peak-hours ────────────────────────────────────────────────────────
// Most popular booking time slots
exports.getPeakHours = catchAsync(async (req, res, next) => {
  const peakHours = await Appointment.aggregate([
    {
      $group: {
        _id: '$time',
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    {
      $project: {
        _id: 0,
        time: '$_id',
        count: 1,
      },
    },
  ]);

  res.json(peakHours);
});
