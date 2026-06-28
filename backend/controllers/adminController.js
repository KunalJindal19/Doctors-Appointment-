const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

//-----------------------------------------------------Set Consultation fee---------------------------------------------------------------------------------------------------

exports.setConsultationFee = catchAsync(async (req, res, next) => {
  const { doctorId, fee } = req.body;

  if (!doctorId || !fee) {
    return next(new AppError('Doctor id and Consultation fee are required', 400));
  }

  const doctor = await User.findByIdAndUpdate(
    doctorId,
    { consultationFee: fee },
    { new: true }
  );

  if (!doctor) {
    return next(new AppError('Doctor not found', 404));
  }

  res.json(doctor);
});
