const { validate } = require("jsonschema");

/** Validate a book and report every schema violation in one response. */
function validateBook(data, schema) {
  const validation = validate(data, schema);

  if (!validation.valid) {
    const errors = validation.errors.map(error => error.stack);
    throw {
      status: 400,
      message: errors.join("; "),
      errors
    };
  }
}

module.exports = { validateBook };
