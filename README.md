# Express Bookstore

A REST API for storing books in PostgreSQL, with JSON Schema request validation
and integration tests for all five routes.

## Requirements

- Node.js 20 or later
- npm
- PostgreSQL (with the `psql` and `createdb` commands available)

## Installation

From the project directory:

```powershell
npm ci
createdb -U postgres books
createdb -U postgres books-test
psql -U postgres -d books -f data.sql
psql -U postgres -d books-test -f data.sql
```

Create the databases and load the schema once. If a database and its books table
already exist, skip the corresponding creation and schema-loading commands.

The application uses the `books` development database and a separate
`books-test` database for integration tests.

### Database connection (Windows PowerShell)

Replace `YOUR_PASSWORD` with the PostgreSQL password:

```powershell
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/books"
$env:TEST_DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/books-test"
```

For passwords containing URI-reserved characters, percent-encode those
characters in the connection URI. Do not commit credentials.

Without these variables, the starter configuration uses the local PostgreSQL
connection defaults for `books` and `books-test`.

### Start the application

```powershell
npm start
```

The server listens on http://localhost:3000.

### Run integration tests

In the project directory, with the test database configured and initialized:

```powershell
npm run test:integration
```

The test file sets `process.env.NODE_ENV = "test"` before importing the
application. It uses Supertest, Node's built-in test runner, and an actual
PostgreSQL database. The tests clear and seed the dedicated test database;
do not point the test connection at a database containing important data.
The tests explicitly require the database name `books-test`.

The original starter's placeholder `npm test` command is unchanged to
preserve every starter line. Use `npm run test:integration` for the working tests.

## API routes

| Method | Path | Success status | Response |
| --- | --- | --- | --- |
| GET | /books | 200 | `{ books: [...] }` |
| POST | /books | 201 | `{ book: {...} }` |
| GET | /books/:isbn | 200 | `{ book: {...} }` |
| PUT | /books/:isbn | 200 | `{ book: {...} }` |
| DELETE | /books/:isbn | 200 | `{ message: "Book deleted" }` |

### Example book

```json
{
  "isbn": "0691161518",
  "amazon_url": "http://a.co/eobPtX2",
  "author": "Matthew Lane",
  "language": "english",
  "pages": 264,
  "publisher": "Princeton University Press",
  "title": "Power-Up: Unlocking the Hidden Mathematics in Video Games",
  "year": 2017
}
```

### Validation rules

- POST requires ISBN, author, language, pages, title, and year.
- PUT requires the same fields except ISBN and cannot change the ISBN.
- ISBN, author, language, and title must be nonblank strings.
- Pages and year must be positive integers within PostgreSQL's INTEGER range.
- The optional `amazon_url` must be an HTTP or HTTPS URI when supplied.
- The optional publisher must be a string when supplied.
- Unknown fields are rejected on both POST and PUT.
- A rejected request returns HTTP 400 with every schema violation listed in
  the response's `error.errors` array and combined in `message`.
- Duplicate ISBN creation returns HTTP 409.
- Requests for an unknown ISBN return HTTP 404.

PUT is a full update, not a partial update. Optional fields omitted from
a create or full update are stored as NULL.

### Example PowerShell requests

After starting the server:

```powershell
$book = @{
  isbn = "0691161518"
  amazon_url = "http://a.co/eobPtX2"
  author = "Matthew Lane"
  language = "english"
  pages = 264
  publisher = "Princeton University Press"
  title = "Power-Up: Unlocking the Hidden Mathematics in Video Games"
  year = 2017
}

Invoke-RestMethod -Uri "http://localhost:3000/books" -Method Post `
  -ContentType "application/json" -Body ($book | ConvertTo-Json)
Invoke-RestMethod -Uri "http://localhost:3000/books"
Invoke-RestMethod -Uri "http://localhost:3000/books/0691161518"

$book.Remove("isbn")
$book.title = "Updated Book"
Invoke-RestMethod -Uri "http://localhost:3000/books/0691161518" -Method Put `
  -ContentType "application/json" -Body ($book | ConvertTo-Json)
Invoke-RestMethod -Uri "http://localhost:3000/books/0691161518" -Method Delete
```

## Project additions

- `schemas/bookSchemaNew.json`: POST validation rules.
- `schemas/bookSchemaUpdate.json`: PUT validation rules.
- `schemas/validateBook.js`: aggregates JSON Schema errors.
- `__tests__/books.test.js`: integration tests covering success responses,
  missing resources, invalid and duplicate inputs, and database persistence.
- `package-lock.json`: reproducible dependency installation.
- `README.md`: setup, testing, and API documentation.
- `.gitignore`: excludes local dependencies, credentials, and logs.

The starter files `routes/books.js`, `config.js`, and `package.json` have
additions only. All original lines and the other starter files are preserved.
