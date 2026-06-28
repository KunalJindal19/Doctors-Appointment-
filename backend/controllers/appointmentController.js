const Appointment = require("../models/Appointment");
const User = require("../models/User");
const Availability = require("../models/Availability");
const Prescription = require("../models/Prescription");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const paginate = require("../utils/paginate");

//-----------------------------------------------------Helper Functions---------------------------------------------------------------------------------------------------

async function getTimeSlots(doctorId, date) {
  const availability = await Availability.findOne({ doctor: doctorId, date });
  let timeSlots = [];
  if (availability === null) {
    //if i cant find anything in availability, means doctor is available on his default timeSlots..
    const doctor = await User.findById(doctorId);
    if (!doctor) {
      throw new AppError("Doctor not found", 404);
    }
    timeSlots = doctor.defaultTimeSlots;
  } else timeSlots = availability.timeSlots;
  return timeSlots;
}

async function modifyAvailability(doctorId, date, timeSlots) {
  await Availability.findOneAndUpdate(
    { doctor: doctorId, date },
    { timeSlots },
    { upsert: true, new: true }
  );
}

function isFutureDateTime(dateStr, timeStr) {
  const fullDateTimeStr = `${dateStr.slice(0, 10)}T${timeStr}:00.000Z`;
  const inputDateTime = new Date(fullDateTimeStr);
  const now = new Date();
  return inputDateTime > now;
}

//-----------------------------------------------------Book Appointment (patients)---------------------------------------------------------------------------------------------------

exports.bookAppointment = catchAsync(async (req, res, next) => {
  const { doctorId, date, time, reason } = req.body;

  // Past appointment check
  if (!isFutureDateTime(date, time)) {
    return next(new AppError("You cannot book appointments in the past", 400));
  }

  // Check if the doctor is available on that date and time
  const timeSlots = await getTimeSlots(doctorId, date);
  if (!timeSlots.includes(time)) {
    return next(new AppError("Doctor is not available at the requested time", 409));
  }

  // Check if the patient is available at this time
  const patientAppointments = (
    await Appointment.find({ patient: req.user.id, date })
  ).map((item) => item.time);
  if (patientAppointments.includes(time)) {
    return next(new AppError("Patient is not available at the requested time", 409));
  }

  const updatedTime = timeSlots.filter((item) => item !== time);
  const appointment = new Appointment({
    patient: req.user.id,
    doctor: doctorId,
    date,
    time,
    reason,
  });
  await appointment.save();
  await modifyAvailability(doctorId, date, updatedTime);
  await appointment.populate("doctor", "name email");
  res.status(201).json({ message: "Appointment booked", appointment });
});

//-----------------------------------------------------Get doctor's appointments (doctor+admin)---------------------------------------------------------------------------------------------------

exports.getDoctorAppointments = catchAsync(async (req, res, next) => {
  let filter = {};

  if (req.user.role === "admin") {
    if (!req.query.doctorId) {
      return next(new AppError("Doctor Id is required", 400));
    }
    filter.doctor = req.query.doctorId;
  } else {
    filter.doctor = req.user.id;
  }

  // Pagination and filtering
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) filter.date.$lte = new Date(req.query.to);
  }

  const result = await paginate(Appointment, filter, {
    page: req.query.page,
    limit: req.query.limit,
    populate: [
      { path: "patient", select: "name email" },
      { path: "prescription", select: "medicines" },
    ],
  });

  res.json(result);
});

//-----------------------------------------------------Get all appointments (admin)---------------------------------------------------------------------------------------------------

exports.getAllAppointments = catchAsync(async (req, res, next) => {
  const filter = {};

  // Apply filters from query params
  if (req.query.status) filter.status = req.query.status;
  if (req.query.doctorId) filter.doctor = req.query.doctorId;
  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) filter.date.$lte = new Date(req.query.to);
  }

  const result = await paginate(Appointment, filter, {
    page: req.query.page,
    limit: req.query.limit,
    populate: [
      { path: "patient doctor", select: "name role email" },
      { path: "prescription", select: "medicines" },
    ],
  });

  res.json(result);
});

//-----------------------------------------------------Get your own appointments (doctor + patient)---------------------------------------------------------------------------------------------------

exports.getOwnAppointments = catchAsync(async (req, res, next) => {
  const filter = {};

  if (req.user.role === "patient") {
    filter.patient = req.user.id;
  } else if (req.user.role === "doctor") {
    filter.doctor = req.user.id;
  }

  // Apply filters
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) filter.date.$lte = new Date(req.query.to);
  }

  let populateDoctor, populatePatient;
  if (req.user.role === "patient") {
    populateDoctor = { path: "doctor", select: "name email" };
  } else {
    populatePatient = { path: "patient", select: "name email" };
  }

  const result = await paginate(Appointment, filter, {
    page: req.query.page,
    limit: req.query.limit,
    populate: [
      populateDoctor || populatePatient,
      { path: "prescription", select: "issueDate medicines dosage duration" },
    ].filter(Boolean),
  });

  res.json(result);
});

//-----------------------------------------------------Add Prescription (doctor)---------------------------------------------------------------------------------------------------

exports.addPrescription = catchAsync(async (req, res, next) => {
  const { appointmentId, medicines = null } = req.body;

  const appointment = await Appointment.findOne(
    { _id: appointmentId, doctor: req.user.id }
  );

  if (!appointment) {
    return next(new AppError("Appointment not found or unauthorized", 403));
  }

  let newPrescription;

  if (appointment.prescription) {
    // Update existing prescription
    newPrescription = await Prescription.findByIdAndUpdate(
      appointment.prescription,
      {
        patient: appointment.patient,
        doctor: appointment.doctor,
        issueDate: new Date(),
        medicines,
      },
      { new: true }
    );
  } else {
    // Create new prescription
    newPrescription = await Prescription.create({
      patient: appointment.patient,
      doctor: appointment.doctor,
      issueDate: new Date(),
      medicines,
    });

    // Link it to the appointment
    appointment.prescription = newPrescription._id;
    await appointment.save();
  }

  res.json(await appointment.populate("prescription", "issueDate medicines"));
});

//-----------------------------------------------------Update appointment status (doctor, admin)---------------------------------------------------------------------------------------------------

exports.updateAppointmentStatus = catchAsync(async (req, res, next) => {
  let { appointmentId, status } = req.body;
  status = status.toLowerCase();

  let appt = await Appointment.findOneAndUpdate(
    { doctor: req.user.id, _id: appointmentId },
    { status },
    { new: true }
  )
    .populate("patient", "name email")
    .populate("prescription", "issueDate medicines dosage duration");

  if (!appt) {
    return next(new AppError("Could not find requested appointment", 403));
  }

  return res.json(appt);
});
