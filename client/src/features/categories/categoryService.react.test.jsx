import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../../api/axios";
import categoryService from "./categoryService";

vi.mock("../../api/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe("categoryService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gets public categories", async () => {
    const categories = [{ id: "category-1", name: "Electronics" }];

    api.get.mockResolvedValue({ data: { data: { categories } } });

    await expect(categoryService.getCategories()).resolves.toEqual(
      categories,
    );

    expect(api.get).toHaveBeenCalledWith("/categories");
  });

  it("gets managed categories", async () => {
    const categories = [
      { id: "category-1", name: "Electronics", isActive: false },
    ];

    api.get.mockResolvedValue({ data: { data: { categories } } });

    await expect(categoryService.getManagedCategories()).resolves.toEqual(
      categories,
    );

    expect(api.get).toHaveBeenCalledWith("/categories/manage");
  });

  it("creates a category", async () => {
    const categoryData = { name: "Electronics", description: "Devices" };
    const category = { id: "category-1", ...categoryData };

    api.post.mockResolvedValue({ data: { data: { category } } });

    await expect(
      categoryService.createCategory(categoryData),
    ).resolves.toEqual(category);

    expect(api.post).toHaveBeenCalledWith("/categories", categoryData);
  });

  it("updates a category using an encoded ID", async () => {
    const categoryData = { name: "Home appliances" };
    const category = { id: "category/1", ...categoryData };

    api.patch.mockResolvedValue({ data: { data: { category } } });

    await expect(
      categoryService.updateCategory("category/1", categoryData),
    ).resolves.toEqual(category);

    expect(api.patch).toHaveBeenCalledWith(
      "/categories/category%2F1",
      categoryData,
    );
  });

  it("deactivates a category", async () => {
    const category = { id: "category-1", isActive: false };

    api.patch.mockResolvedValue({ data: { data: { category } } });

    await expect(
      categoryService.deactivateCategory("category-1"),
    ).resolves.toEqual(category);

    expect(api.patch).toHaveBeenCalledWith(
      "/categories/category-1/deactivate",
    );
  });

  it("reactivates a category", async () => {
    const category = { id: "category-1", isActive: true };

    api.patch.mockResolvedValue({ data: { data: { category } } });

    await expect(
      categoryService.reactivateCategory("category-1"),
    ).resolves.toEqual(category);

    expect(api.patch).toHaveBeenCalledWith(
      "/categories/category-1/reactivate",
    );
  });

  it("propagates API errors to the caller", async () => {
    const error = new Error("Category request failed");

    api.get.mockRejectedValue(error);

    await expect(categoryService.getCategories()).rejects.toBe(error);
  });
});
