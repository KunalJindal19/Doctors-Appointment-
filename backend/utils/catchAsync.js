/**
 * Wraps an async route handler so that any thrown error is automatically
 * passed to Express's next() — no try-catch needed in controllers.
 */
const catchAsync = (fn) => (req, res, next) => {
  fn(req, res, next).catch(next);
};

module.exports = catchAsync;
