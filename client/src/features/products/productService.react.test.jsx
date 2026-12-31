import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../../api/axios";
import productService from "./productService";

vi.mock("../../api/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe("productService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gets public products with query parameters", async () => {
    const products = [{ id: "product-1", name: "Keyboard" }];
    const params = { page: 2, limit: 10, search: "keyboard" };

    api.get.mockResolvedValue({ data: { data: products } });

    await expect(productService.getProducts(params)).resolves.toEqual(products);
    expect(api.get).toHaveBeenCalledWith("/products", { params });
  });

  it("gets managed products with query parameters", async () => {
    const products = [{ id: "product-1", name: "Keyboard" }];
    const params = { page: 1, includeArchived: true };

    api.get.mockResolvedValue({ data: { data: products } });

    await expect(
      productService.getManagedProducts(params),
    ).resolves.toEqual(products);

    expect(api.get).toHaveBeenCalledWith("/products/manage", { params });
  });

  it("gets a managed product by an encoded ID", async () => {
    const product = { id: "product/1", name: "Keyboard" };

    api.get.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.getManagedProductById("product/1"),
    ).resolves.toEqual(product);

    expect(api.get).toHaveBeenCalledWith("/products/manage/product%2F1");
  });

  it("gets a public product by an encoded slug", async () => {
    const product = { id: "product-1", slug: "wireless keyboard" };

    api.get.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.getProductBySlug("wireless keyboard"),
    ).resolves.toEqual(product);

    expect(api.get).toHaveBeenCalledWith(
      "/products/wireless%20keyboard",
    );
  });

  it("creates a product and returns the created product", async () => {
    const productData = { name: "Keyboard", price: 25000 };
    const product = { id: "product-1", ...productData };

    api.post.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.createProduct(productData),
    ).resolves.toEqual(product);

    expect(api.post).toHaveBeenCalledWith("/products", productData);
  });

  it("updates a product using an encoded ID", async () => {
    const productData = { name: "Updated Keyboard" };
    const product = { id: "product/1", ...productData };

    api.patch.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.updateProduct("product/1", productData),
    ).resolves.toEqual(product);

    expect(api.patch).toHaveBeenCalledWith(
      "/products/product%2F1",
      productData,
    );
  });

  it("archives a product", async () => {
    const product = { id: "product-1", isArchived: true };

    api.patch.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.archiveProduct("product-1"),
    ).resolves.toEqual(product);

    expect(api.patch).toHaveBeenCalledWith(
      "/products/product-1/archive",
    );
  });

  it("restores a product", async () => {
    const product = { id: "product-1", isArchived: false };

    api.patch.mockResolvedValue({ data: { data: { product } } });

    await expect(
      productService.restoreProduct("product-1"),
    ).resolves.toEqual(product);

    expect(api.patch).toHaveBeenCalledWith(
      "/products/product-1/restore",
    );
  });

  it("propagates API errors to the caller", async () => {
    const error = new Error("Product request failed");

    api.get.mockRejectedValue(error);

    await expect(productService.getProducts()).rejects.toBe(error);
  });
});
