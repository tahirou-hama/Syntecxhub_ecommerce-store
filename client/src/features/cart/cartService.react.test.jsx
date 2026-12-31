import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../../api/axios";
import cartService from "./cartService";

vi.mock("../../api/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("cartService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gets the current cart", async () => {
    const cart = { items: [{ productId: "product-1", quantity: 2 }] };

    api.get.mockResolvedValue({ data: { data: cart } });

    await expect(cartService.getCart()).resolves.toEqual(cart);

    expect(api.get).toHaveBeenCalledWith("/cart");
  });

  it("adds an item with the default quantity of one", async () => {
    const cart = { items: [{ productId: "product-1", quantity: 1 }] };

    api.post.mockResolvedValue({ data: { data: cart } });

    await expect(
      cartService.addItem("product-1"),
    ).resolves.toEqual(cart);

    expect(api.post).toHaveBeenCalledWith("/cart/items", {
      productId: "product-1",
      quantity: 1,
    });
  });

  it("adds an item with a specified quantity", async () => {
    const cart = { items: [{ productId: "product-1", quantity: 3 }] };

    api.post.mockResolvedValue({ data: { data: cart } });

    await expect(
      cartService.addItem("product-1", 3),
    ).resolves.toEqual(cart);

    expect(api.post).toHaveBeenCalledWith("/cart/items", {
      productId: "product-1",
      quantity: 3,
    });
  });

  it("updates an item using an encoded product ID", async () => {
    const cart = { items: [{ productId: "product/1", quantity: 4 }] };

    api.patch.mockResolvedValue({ data: { data: cart } });

    await expect(
      cartService.updateItem("product/1", 4),
    ).resolves.toEqual(cart);

    expect(api.patch).toHaveBeenCalledWith(
      "/cart/items/product%2F1",
      { quantity: 4 },
    );
  });

  it("removes an item using an encoded product ID", async () => {
    const cart = { items: [] };

    api.delete.mockResolvedValue({ data: { data: cart } });

    await expect(
      cartService.removeItem("product/1"),
    ).resolves.toEqual(cart);

    expect(api.delete).toHaveBeenCalledWith(
      "/cart/items/product%2F1",
    );
  });

  it("clears the cart", async () => {
    const cart = { items: [] };

    api.delete.mockResolvedValue({ data: { data: cart } });

    await expect(cartService.clearCart()).resolves.toEqual(cart);

    expect(api.delete).toHaveBeenCalledWith("/cart");
  });

  it("propagates API errors to the caller", async () => {
    const error = new Error("Cart request failed");

    api.get.mockRejectedValue(error);

    await expect(cartService.getCart()).rejects.toBe(error);
  });
});
