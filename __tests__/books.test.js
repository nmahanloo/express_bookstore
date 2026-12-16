/** Integration tests using a dedicated PostgreSQL test database. */

process.env.NODE_ENV = "test";

const assert = require("node:assert/strict");
const { after, afterEach, beforeEach, test } = require("node:test");
const request = require("supertest");
const { DB_URI } = require("../config");

// Clearing the books table must never affect the development database.
if (new URL(DB_URI).pathname !== "/books-test") {
  throw new Error("Integration tests require a database named books-test");
}

const app = require("../app");
const db = require("../db");

const sampleBook = {
  isbn: "0691161518",
  amazon_url: "http://a.co/eobPtX2",
  author: "Matthew Lane",
  language: "english",
  pages: 264,
  publisher: "Princeton University Press",
  title: "Power-Up: Unlocking the Hidden Mathematics in Video Games",
  year: 2017
};

const newBook = {
  isbn: "1234567890",
  amazon_url: "https://example.com/books/new",
  author: "Jordan Lee",
  language: "english",
  pages: 320,
  publisher: "Example Press",
  title: "A New Book",
  year: 2020
};

const { isbn: sampleIsbn, ...sampleUpdate } = sampleBook;
const missingIsbn = "0000000000";
const bookPath = `/books/${sampleIsbn}`;

beforeEach(async () => {
  await db.query("DELETE FROM books");
  await db.query(
    `INSERT INTO books (isbn, amazon_url, author, language, pages, publisher, title, year)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      sampleBook.isbn, sampleBook.amazon_url, sampleBook.author,
      sampleBook.language, sampleBook.pages, sampleBook.publisher,
      sampleBook.title, sampleBook.year
    ]
  );
});

afterEach(async () => {
  await db.query("DELETE FROM books");
});

after(async () => {
  await db.end();
});

function assertValidationErrors(response, fields) {
  assert.equal(response.status, 400);
  const errors = response.body.error.errors;
  assert.ok(Array.isArray(errors), "Expected an array of validation errors");
  assert.ok(errors.length >= fields.length);
  for (const field of fields) {
    assert.ok(errors.some(error => error.includes(field)), `Missing error for ${field}`);
  }
  assert.equal(response.body.message, errors.join("; "));
}

async function assertSampleUnchanged() {
  const result = await request(app).get(bookPath);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { book: sampleBook });
}

async function assertOnlySampleExists() {
  const result = await request(app).get("/books");
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { books: [sampleBook] });
}

test("GET /books returns all books", async () => {
  await assertOnlySampleExists();
});

test("GET /books returns an empty array when no books exist", async () => {
  await db.query("DELETE FROM books");
  const response = await request(app).get("/books");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { books: [] });
});

test("GET /books returns multiple books sorted by title", async () => {
  const created = await request(app).post("/books").send(newBook);
  assert.equal(created.status, 201);
  const response = await request(app).get("/books");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { books: [newBook, sampleBook] });
});

test("GET /books/:isbn returns the requested book", async () => {
  await assertSampleUnchanged();
});

test("GET /books/:isbn returns 404 for an unknown ISBN", async () => {
  const response = await request(app).get(`/books/${missingIsbn}`);
  assert.equal(response.status, 404);
  assert.match(response.body.message, /There is no book/);
});

test("POST /books creates a book and returns status 201", async () => {
  const response = await request(app).post("/books").send(newBook);
  assert.equal(response.status, 201);
  assert.deepEqual(response.body, { book: newBook });
  const saved = await request(app).get(`/books/${newBook.isbn}`);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { book: newBook });
});

test("POST /books permits omitted optional fields", async () => {
  const { amazon_url, publisher, ...requiredFields } = newBook;
  const response = await request(app).post("/books").send(requiredFields);
  assert.equal(response.status, 201);
  assert.deepEqual(response.body.book, {
    ...requiredFields,
    amazon_url: null,
    publisher: null
  });
});

test("POST /books reports every missing required field", async () => {
  const response = await request(app).post("/books").send({});
  assertValidationErrors(response, ["isbn", "author", "language", "pages", "title", "year"]);
  await assertOnlySampleExists();
});

test("POST /books reports multiple invalid field types", async () => {
  const response = await request(app).post("/books").send({
    ...newBook, isbn: 123, author: false, pages: "320", year: "2020"
  });
  assertValidationErrors(response, ["isbn", "author", "pages", "year"]);
  await assertOnlySampleExists();
});

test("POST /books rejects invalid page counts, years, URLs, and blank titles", async () => {
  const response = await request(app).post("/books").send({
    ...newBook, pages: 0, year: 1.5, amazon_url: "not-a-url", title: "   "
  });
  assertValidationErrors(response, ["pages", "year", "amazon_url", "title"]);
  await assertOnlySampleExists();
});

test("POST /books rejects numbers outside PostgreSQL integer range", async () => {
  const response = await request(app).post("/books").send({
    ...newBook, pages: 2147483648, year: 2147483648
  });
  assertValidationErrors(response, ["pages", "year"]);
  await assertOnlySampleExists();
});

test("POST /books rejects unexpected properties", async () => {
  const response = await request(app).post("/books").send({
    ...newBook, unexpected: "value"
  });
  assertValidationErrors(response, ["unexpected"]);
  await assertOnlySampleExists();
});

test("POST /books rejects a non-object body", async () => {
  const response = await request(app).post("/books").send([newBook]);
  assertValidationErrors(response, ["object"]);
  await assertOnlySampleExists();
});

test("POST /books rejects malformed JSON", async () => {
  const response = await request(app).post("/books")
    .set("Content-Type", "application/json").send('{"title":');
  assert.equal(response.status, 400);
  await assertOnlySampleExists();
});

test("POST /books returns 409 for a duplicate ISBN", async () => {
  const response = await request(app).post("/books").send({
    ...newBook, isbn: sampleIsbn
  });
  assert.equal(response.status, 409);
  assert.match(response.body.message, /ISBN already exists/);
  await assertOnlySampleExists();
});

test("PUT /books/:isbn updates the book without changing its ISBN", async () => {
  const updated = { ...sampleUpdate, title: "Updated Book", pages: 400 };
  const expected = { isbn: sampleIsbn, ...updated };
  const response = await request(app).put(bookPath).send(updated);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { book: expected });
  const saved = await request(app).get(bookPath);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { book: expected });
});

test("PUT /books/:isbn reports missing fields in an incomplete update", async () => {
  const response = await request(app).put(bookPath).send({ title: "Incomplete" });
  assertValidationErrors(response, ["author", "language", "pages", "year"]);
  await assertSampleUnchanged();
});

test("PUT /books/:isbn reports multiple invalid field values", async () => {
  const response = await request(app).put(bookPath).send({
    ...sampleUpdate, pages: -1, year: "bad", publisher: 42
  });
  assertValidationErrors(response, ["pages", "year", "publisher"]);
  await assertSampleUnchanged();
});

test("PUT /books/:isbn rejects an attempt to change the ISBN", async () => {
  const response = await request(app).put(bookPath).send({
    ...sampleUpdate, isbn: newBook.isbn
  });
  assertValidationErrors(response, ["isbn"]);
  await assertSampleUnchanged();
});

test("PUT /books/:isbn rejects unexpected properties", async () => {
  const response = await request(app).put(bookPath).send({
    ...sampleUpdate, badField: "value"
  });
  assertValidationErrors(response, ["badField"]);
  await assertSampleUnchanged();
});

test("PUT /books/:isbn returns 404 for a valid update to a missing book", async () => {
  const response = await request(app).put(`/books/${missingIsbn}`).send(sampleUpdate);
  assert.equal(response.status, 404);
  assert.match(response.body.message, /There is no book/);
  await assertOnlySampleExists();
});

test("PUT /books/:isbn permits omitted optional fields", async () => {
  const { amazon_url, publisher, ...requiredFields } = sampleUpdate;
  const response = await request(app).put(bookPath).send(requiredFields);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.book, {
    isbn: sampleIsbn, ...requiredFields, amazon_url: null, publisher: null
  });
});

test("DELETE /books/:isbn deletes a book and returns the expected message", async () => {
  const response = await request(app).delete(bookPath);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { message: "Book deleted" });
  const deleted = await request(app).get(bookPath);
  assert.equal(deleted.status, 404);
});

test("DELETE /books/:isbn returns 404 for an unknown ISBN", async () => {
  const response = await request(app).delete(`/books/${missingIsbn}`);
  assert.equal(response.status, 404);
  await assertSampleUnchanged();
});

test("DELETE /books/:isbn returns 404 on a repeated deletion", async () => {
  assert.equal((await request(app).delete(bookPath)).status, 200);
  assert.equal((await request(app).delete(bookPath)).status, 404);
});
