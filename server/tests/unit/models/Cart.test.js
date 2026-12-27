import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Cart from "../../../src/models/Cart.js";

const userId = new mongoose.Types.ObjectId();
const productId = new mongoose.Types.ObjectId();

async function getValidationError(cart) {
  try {
    await cart.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("Cart model", () => {
  it("requires a cart owner", async () => {
    const cart = new Cart({ items: [] });
    const error = await getValidationError(cart);

    assert.ok(error.errors.user);
  });

  it("accepts an empty cart", async () => {
    const cart = new Cart({ user: userId });

    const error = await getValidationError(cart);

    assert.equal(error, null);
    assert.deepEqual(cart.items, []);
  });

  it("accepts valid cart items", async () => {
    const cart = new Cart({
      user: userId,
      items: [{ product: productId, quantity: 2 }],
    });

    const error = await getValidationError(cart);

    assert.equal(error, null);
    assert.equal(cart.items[0].quantity, 2);
  });

  it("rejects quantities below one", async () => {
    const cart = new Cart({
      user: userId,
      items: [{ product: productId, quantity: 0 }],
    });

    const error = await getValidationError(cart);

    assert.ok(error.errors["items.0.quantity"]);
  });

  it("rejects fractional quantities", async () => {
    const cart = new Cart({
      user: userId,
      items: [{ product: productId, quantity: 1.5 }],
    });

    const error = await getValidationError(cart);

    assert.ok(error.errors["items.0.quantity"]);
  });

  it("rejects unsafe integer quantities", async () => {
    const cart = new Cart({
      user: userId,
      items: [
        {
          product: productId,
          quantity: Number.MAX_SAFE_INTEGER + 1,
        },
      ],
    });

    const error = await getValidationError(cart);

    assert.ok(error.errors["items.0.quantity"]);
  });

  it("rejects duplicate products in the same cart", async () => {
    const cart = new Cart({
      user: userId,
      items: [
        { product: productId, quantity: 1 },
        { product: productId, quantity: 2 },
      ],
    });

    const error = await getValidationError(cart);

    assert.ok(error.errors.items);
  });

  it("defines a unique index for the cart owner", () => {
    const indexes = Cart.schema.indexes();

    assert.ok(
      indexes.some(
        ([fields, options]) =>
          fields.user === 1 && options.unique === true,
      ),
    );
  });

  it("enables optimistic concurrency", () => {
    assert.equal(
      Cart.schema.options.optimisticConcurrency,
      true,
    );
  });
});