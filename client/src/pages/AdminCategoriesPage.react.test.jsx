import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
} from "react-router-dom";

import AdminCategoriesPage from "./AdminCategoriesPage.jsx";
import { useAuth } from "../context/useAuth";
import categoryService from "../features/categories/categoryService";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../features/categories/categoryService", () => ({
  default: {
    getManagedCategories: vi.fn(),
    deactivateCategory: vi.fn(),
    reactivateCategory: vi.fn(),
  },
}));

const createCategory = (overrides = {}) => ({
  _id: "category-123",
  name: "Electronics",
  slug: "electronics",
  description: "Electronic devices and accessories.",
  isActive: true,
  ...overrides,
});

const categories = [
  createCategory(),
  createCategory({
    _id: "category-456",
    name: "Home and Kitchen",
    slug: "home-and-kitchen",
    description: "Products for the home.",
  }),
  createCategory({
    _id: "category-789",
    name: "Archived Products",
    slug: "archived-products",
    description: "An inactive category.",
    isActive: false,
  }),
];

function renderPage({
  role = "admin",
  isAuthenticated = true,
  isLoading = false,
  initialEntry = "/manage/categories",
} = {}) {
  useAuth.mockReturnValue({
    isAuthenticated,
    isLoading,
    user: role ? { id: "user-123", role } : null,
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/manage/categories"
          element={<AdminCategoriesPage />}
        />
        <Route
          path="/login"
          element={<h1>Login page</h1>}
        />
        <Route
          path="/manage/categories/new"
          element={<h1>New category page</h1>}
        />
        <Route
          path="/manage/categories/:categoryId/edit"
          element={<h1>Edit category page</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminCategoriesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    categoryService.getManagedCategories.mockResolvedValue(
      categories,
    );

    categoryService.deactivateCategory.mockResolvedValue({
      message: "Category deactivated",
    });

    categoryService.reactivateCategory.mockResolvedValue({
      message: "Category reactivated",
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("displays an authentication loading state", () => {
    renderPage({ isLoading: true });

    expect(
      screen.getByText("Checking your account..."),
    ).toBeInTheDocument();

    expect(
      categoryService.getManagedCategories,
    ).not.toHaveBeenCalled();
  });

  it("requires an authenticated staff or administrator account", () => {
    renderPage({
      isAuthenticated: false,
      role: "admin",
    });

    expect(
      screen.getByRole("heading", {
        name: "Staff access required",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");

    expect(
      categoryService.getManagedCategories,
    ).not.toHaveBeenCalled();
  });

  it("denies customer accounts", () => {
    renderPage({ role: "customer" });

    expect(
      screen.getByRole("heading", {
        name: "Staff access required",
      }),
    ).toBeInTheDocument();

    expect(
      categoryService.getManagedCategories,
    ).not.toHaveBeenCalled();
  });

  it("allows staff accounts to view categories", async () => {
    renderPage({ role: "staff" });

    expect(
      await screen.findByRole("heading", {
        name: "Category management",
      }),
    ).toBeInTheDocument();

    expect(
      categoryService.getManagedCategories,
    ).toHaveBeenCalledTimes(1);
  });

  it("displays a loading state while retrieving categories", () => {
    categoryService.getManagedCategories.mockReturnValue(
      new Promise(() => {}),
    );

    renderPage();

    expect(
      screen.getByText("Loading categories..."),
    ).toBeInTheDocument();
  });

  it("loads and displays category information", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Electronics",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Electronic devices and accessories."),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Slug: electronics"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Home and Kitchen",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Archived Products",
      }),
    ).toBeInTheDocument();
  });

  it("displays total, active, and inactive category counts", async () => {
    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    const summary = document.querySelector(
      ".admin-categories-summary",
    );

    expect(summary).toHaveTextContent("Total categories");
    expect(summary).toHaveTextContent("Active");
    expect(summary).toHaveTextContent("Inactive");
    expect(summary.querySelectorAll("strong")[0]).toHaveTextContent("3");
    expect(summary.querySelectorAll("strong")[1]).toHaveTextContent("2");
    expect(summary.querySelectorAll("strong")[2]).toHaveTextContent("1");

    const categoryList = screen.getByRole("region", {
      name: "Categories",
    });

    expect(categoryList).toBeInTheDocument();
  });

  it("uses a fallback when a category has no description", async () => {
    categoryService.getManagedCategories.mockResolvedValue([
      createCategory({ description: "" }),
    ]);

    renderPage();

    expect(
      await screen.findByText("No description provided."),
    ).toBeInTheDocument();
  });

  it("displays an empty state when no categories exist", async () => {
    categoryService.getManagedCategories.mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "No categories yet",
      }),
    ).toBeInTheDocument();

    const addLinks = screen.getAllByRole("link", {
      name: "Add category",
    });

    expect(addLinks).toHaveLength(2);

    addLinks.forEach((link) => {
      expect(link).toHaveAttribute(
        "href",
        "/manage/categories/new",
      );
    });
  });

  it("provides a link to create a category", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    const addLinks = screen.getAllByRole("link", {
      name: "Add category",
    });

    await user.click(addLinks[0]);

    expect(
      screen.getByRole("heading", {
        name: "New category page",
      }),
    ).toBeInTheDocument();
  });

  it("provides an encoded edit link for each category", async () => {
    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    const editLinks = screen.getAllByRole("link", {
      name: "Edit category",
    });

    expect(editLinks).toHaveLength(3);

    expect(editLinks[0]).toHaveAttribute(
      "href",
      "/manage/categories/category-123/edit",
    );
  });

  it("displays a success message passed through navigation state", async () => {
    renderPage({
      initialEntry: {
        pathname: "/manage/categories",
        state: {
          message: "Category created successfully.",
        },
      },
    });

    expect(
      await screen.findByRole("status"),
    ).toHaveTextContent("Category created successfully.");
  });

  it("displays an API error and retries loading categories", async () => {
    const user = userEvent.setup();

    categoryService.getManagedCategories
      .mockRejectedValueOnce({
        response: {
          data: {
            message: "Unable to retrieve categories.",
          },
        },
      })
      .mockResolvedValueOnce(categories);

    renderPage();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Unable to retrieve categories.");

    await user.click(
      screen.getByRole("button", { name: "Try again" }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Electronics",
      }),
    ).toBeInTheDocument();

    expect(
      categoryService.getManagedCategories,
    ).toHaveBeenCalledTimes(2);
  });

  it("displays a fallback message when category loading fails without an API message", async () => {
    categoryService.getManagedCategories.mockRejectedValue(
      new Error("Network error"),
    );

    renderPage();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We couldn't load the categories. Please try again.",
    );
  });

  it("hides category status actions from staff accounts", async () => {
    renderPage({ role: "staff" });

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    expect(
      screen.queryByRole("button", { name: "Deactivate" }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Reactivate" }),
    ).not.toBeInTheDocument();
  });

  it("allows an administrator to deactivate an active category", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi
      .spyOn(window, "confirm")
      .mockReturnValue(true);

    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    await user.click(
      screen.getAllByRole("button", {
        name: "Deactivate",
      })[0],
    );

    expect(confirmSpy).toHaveBeenCalledWith(
      'Deactivate "Electronics"? It will no longer be available for new product selections.',
    );

    await waitFor(() => {
      expect(
        categoryService.deactivateCategory,
      ).toHaveBeenCalledWith("category-123");
    });

    await waitFor(() => {
      expect(
        categoryService.getManagedCategories,
      ).toHaveBeenCalledTimes(2);
    });
  });

  it("does not deactivate a category when confirmation is declined", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(false);

    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    await user.click(
      screen.getAllByRole("button", {
        name: "Deactivate",
      })[0],
    );

    expect(
      categoryService.deactivateCategory,
    ).not.toHaveBeenCalled();

    expect(
      categoryService.getManagedCategories,
    ).toHaveBeenCalledTimes(1);
  });

  it("allows an administrator to reactivate an inactive category", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderPage();

    await screen.findByRole("heading", {
      name: "Archived Products",
    });

    await user.click(
      screen.getByRole("button", {
        name: "Reactivate",
      }),
    );

    expect(
      categoryService.reactivateCategory,
    ).toHaveBeenCalledWith("category-789");

    await waitFor(() => {
      expect(
        categoryService.getManagedCategories,
      ).toHaveBeenCalledTimes(2);
    });
  });

  it("displays an error when category deactivation fails", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    categoryService.deactivateCategory.mockRejectedValue({
      response: {
        data: {
          message: "This category cannot be deactivated.",
        },
      },
    });

    renderPage();

    await screen.findByRole("heading", {
      name: "Electronics",
    });

    await user.click(
      screen.getAllByRole("button", {
        name: "Deactivate",
      })[0],
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "This category cannot be deactivated.",
    );
  });
});
