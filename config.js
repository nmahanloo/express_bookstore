/** Common config for bookstore. */


let DB_URI = `postgresql://`;

if (process.env.NODE_ENV === "test") {
  DB_URI = `${DB_URI}/books-test`;
} else {
  DB_URI = process.env.DATABASE_URL || `${DB_URI}/books`;
}


if (process.env.NODE_ENV === "test" && process.env.TEST_DATABASE_URL) {
  DB_URI = process.env.TEST_DATABASE_URL;
}


module.exports = { DB_URI };