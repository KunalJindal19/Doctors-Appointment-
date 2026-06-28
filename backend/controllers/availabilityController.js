const Availability = require("../models/Availability");
const Appointment = require("../models/Appointment");
const User = require("../models/User");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");

//-----------------------------------------------------Helper Functions---------------------------------------------------------------------------------------------------

async function cancelAppointments(doctorId, date, timeSlots) {
  const appointments = await Appointment.find({ doctor: doctorId, date });
  for (const item of appointments) {
    if (timeSlots === null || !timeSlots.includes(item.time)) {
      await Appointment.findOneAndUpdate(
        { _id: item._id },
        { status: "cancelled" }
      );
    }
  }
}

//-----------------------------------------------------Set Availability (doctor)---------------------------------------------------------------------------------------------------

exports.setAvailability = catchAsync(async (req, res, next) => {
  const { date, timeSlots = [] } = req.body;

  await cancelAppointments(req.user.id, date, timeSlots);
  const availability = await Availability.findOneAndUpdate(
    { doctor: req.user.id, date },
    { timeSlots },
    { upsert: true, new: true }
  );

  res.json(availability);
});

//-----------------------------------------------------Get Availability (admin, doctor, patient)---------------------------------------------------------------------------------------------------

exports.getAvailability = catchAsync(async (req, res, next) => {
  const { doctorId = "*", date } = req.query;

  if (!date) {
    return next(new AppError("Date is required", 400));
  }

  const dayStart = new Date(date);
  dayStart.setUTCHours(0, 0, 0, 0);

  const dayEnd = new Date(date);
  dayEnd.setUTCHours(23, 59, 59, 999);

  if (doctorId === "*") {
    const doctors = await User.find({ role: "doctor" });
    let availabilities = await Promise.all(
      doctors.map(async (d) => {
        let availability = await Availability.findOne({
          doctor: d._id,
          date: { $gte: dayStart, $lte: dayEnd },
        });
        if (!availability) {
          availability = new Availability({
            doctor: d._id,
            date,
            timeSlots: d.defaultTimeSlots,
          });
        }
        availability.doctor = d;
        return availability;
      })
    );
    res.json(availabilities);
  } else {
    let availability = await Availability.findOne({
      doctor: doctorId,
      date: { $gte: dayStart, $lte: dayEnd },
    });

    if (!availability) {
      const doctor = await User.findById(doctorId);
      if (!doctor) {
        return next(new AppError("Doctor not found", 404));
      }
      const timeSlots = doctor.defaultTimeSlots;
      availability = new Availability({
        doctor: doctorId,
        date,
        timeSlots,
      });
    }

    res.json(availability);
  }
});
