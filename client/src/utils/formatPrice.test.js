import test from "node:test";
import assert from "node:assert/strict";

import {
  formatPriceInput,
  getPriceInputStep,
  parsePriceInput,
} from "./formatPrice.js";

test("converts USD major units to smallest units", () => {
  assert.equal(parsePriceInput("19.99", "USD"), 1999);
});

test("converts EUR and INR using two decimal places", () => {
  assert.equal(parsePriceInput("12.50", "EUR"), 1250);
  assert.equal(parsePriceInput("250.75", "INR"), 25075);
});

test("converts XOF without decimal places", () => {
  assert.equal(parsePriceInput("1500", "XOF"), 1500);
});

test("converts KWD using three decimal places", () => {
  assert.equal(parsePriceInput("1.250", "KWD"), 1250);
});

test("rejects excess decimal precision", () => {
  assert.throws(() => parsePriceInput("19.999", "USD"), RangeError);
  assert.throws(() => parsePriceInput("100.5", "XOF"), RangeError);
  assert.throws(() => parsePriceInput("1.2501", "KWD"), RangeError);
});

test("rejects invalid and unsafe values", () => {
  assert.throws(() => parsePriceInput("-1", "USD"), RangeError);
  assert.throws(() => parsePriceInput("abc", "USD"), RangeError);
  assert.throws(
    () => parsePriceInput("9007199254740992", "XOF"),
    RangeError,
  );
});

test("returns null for an empty price input", () => {
  assert.equal(parsePriceInput("", "USD"), null);
});

test("formats smallest units back into readable input values", () => {
  assert.equal(formatPriceInput(1999, "USD"), "19.99");
  assert.equal(formatPriceInput(1000, "KWD"), "1");
  assert.equal(formatPriceInput(1250, "KWD"), "1.25");
  assert.equal(formatPriceInput(1500, "XOF"), "1500");
});

test("uses the correct input precision for each currency", () => {
  assert.equal(getPriceInputStep("USD"), "0.01");
  assert.equal(getPriceInputStep("EUR"), "0.01");
  assert.equal(getPriceInputStep("INR"), "0.01");
  assert.equal(getPriceInputStep("XOF"), "1");
  assert.equal(getPriceInputStep("KWD"), "0.001");
});
