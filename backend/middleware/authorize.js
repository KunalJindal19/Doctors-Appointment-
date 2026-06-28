const AppError = require('../utils/AppError');

/**
 * Role-based authorization middleware.
 * Usage: authorize('patient', 'doctor') — allows both roles through.
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Role '${req.user?.role}' is not authorized to access this resource`,
          403
        )
      );
    }
    next();
  };
};

module.exports = authorize;
