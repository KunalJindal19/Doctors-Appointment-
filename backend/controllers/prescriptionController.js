const Prescription = require("../models/Prescription");
const catchAsync = require("../utils/catchAsync");

//------------------------------------------------------Get prescription (patient + pharmacy)-------------------------------------------------------------------------------------

exports.getPrescription = catchAsync(async (req, res, next) => {
  const prescriptions = await Prescription.find({ patient: req.user._id });
  res.json(prescriptions);
});
