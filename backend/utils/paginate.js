/**
 * Reusable pagination utility for Mongoose queries.
 *
 * @param {Model} model - Mongoose model to query
 * @param {Object} filter - Mongoose filter object
 * @param {Object} options
 * @param {number} options.page - Page number (default 1)
 * @param {number} options.limit - Items per page (default 20, max 100)
 * @param {Array}  options.populate - Array of populate arguments [{path, select}]
 * @param {Object} options.sort - Mongoose sort object (default { _id: -1 })
 * @returns {{ data: Array, pagination: { page, limit, total, totalPages } }}
 */
const paginate = async (model, filter = {}, options = {}) => {
  let page = parseInt(options.page, 10) || 1;
  let limit = parseInt(options.limit, 10) || 20;

  if (page < 1) page = 1;
  if (limit < 1) limit = 1;
  if (limit > 100) limit = 100;

  const skip = (page - 1) * limit;
  const sort = options.sort || { _id: -1 };

  let query = model.find(filter).sort(sort).skip(skip).limit(limit);

  if (options.populate) {
    for (const pop of options.populate) {
      query = query.populate(pop);
    }
  }

  const [data, total] = await Promise.all([
    query.exec(),
    model.countDocuments(filter),
  ]);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

module.exports = paginate;
