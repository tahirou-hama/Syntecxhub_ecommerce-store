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
  useLocation,
} from "react-router-dom";

const {
  mockUseAuth,
  mockGetManagedCategories,
  mockCreateCategory,
  mockUpdateCategory,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockGetManagedCategories: vi.fn(),
  mockCreateCategory: vi.fn(),
  mockUpdateCategory: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: mockUseAuth,
}));

vi.mock("../features/categories/categoryService", () => ({
  default: {
    getManagedCategories: mockGetManagedCategories,
    createCategory: mockCreateCategory,
    updateCategory: mockUpdateCategory,
  },
}));

import AdminCategoryFormPage from "./AdminCategoryFormPage.jsx";

const adminUser = {
  id: "admin-123",
  role: "admin",
};

const staffUser = {
  id: "staff-123",
  role: "staff",
};

const customerUser = {
  id: "customer-123",
  role: "customer",
};

const categories = [
  {
    _id: "category-123",
    name: "Electronics",
    slug: "electronics",
    description: "Electronic devices and accessories.",
  },
  {
    _id: "category-456",
    name: "Home & Living",
    slug: "home-living",
    description: "Products for the home.",
  },
];

function LocationProbe() {
  const location = useLocation();

  return (
    <output data-testid="current-location">
      {location.pathname}
      {location.state?.message ? `|${location.state.message}` : ""}
    </output>
  );
}

function renderPage({
  role = "admin",
  isAuthenticated = true,
  isLoading = false,
  initialEntry = "/manage/categories/new",
} = {}) {
  const user = {
    admin: adminUser,
    staff: staffUser,
    customer: customerUser,
  }[role] ?? null;

  mockUseAuth.mockReturnValue({
    isAuthenticated,
    isLoading,
    user,
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/manage/categories/new"
          element={<AdminCategoryFormPage />}
        />
        <Route
          path="/manage/categories/:categoryId/edit"
          element={<AdminCategoryFormPage />}
        />
        <Route
          path="/manage/categories"
          element={<LocationProbe />}
        />
        <Route
          path="/login"
          element={<h1>Login page</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillValidCategoryForm(user) {
  await user.type(
    screen.getByLabelText("Category name"),
    "Wireless Accessories",
  );

  await user.type(
    screen.getByLabelText("Description"),
    "Accessories for wireless electronic devices.",
  );
}

describe("AdminCategoryFormPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockGetManagedCategories.mockResolvedValue(categories);

    mockCreateCategory.mockResolvedValue({
      _id: "created-category-123",
      name: "Wireless Accessories",
      slug: "wireless-accessories",
      description: "Accessories for wireless electronic devices.",
    });

    mockUpdateCategory.mockResolvedValue(categories[0]);
  });

  afterEach(() => {
    cleanup();
  });

  it("displays an authentication loading state", () => {
    renderPage({
      isAuthenticated: false,
      isLoading: true,
      role: null,
    });

    expect(
      screen.getByText("Checking your account..."),
    ).toBeInTheDocument();

    expect(mockGetManagedCategories).not.toHaveBeenCalled();
    expect(mockCreateCategory).not.toHaveBeenCalled();
  });

  it("requires an authenticated staff or administrator account", () => {
    renderPage({
      isAuthenticated: false,
      role: null,
    });

    expect(
      screen.getByRole("heading", {
        name: "Staff access required",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");

    expect(mockGetManagedCategories).not.toHaveBeenCalled();
  });

  it("denies customer accounts access to the category form", () => {
    renderPage({ role: "customer" });

    expect(
      screen.getByRole("heading", {
        name: "Staff access required",
      }),
    ).toBeInTheDocument();

    expect(mockGetManagedCategories).not.toHaveBeenCalled();
  });

  it("allows staff accounts to access the category form", () => {
    renderPage({ role: "staff" });

    expect(
      screen.getByRole("heading", {
        name: "Create category",
      }),
    ).toBeInTheDocument();

    expect(mockGetManagedCategories).not.toHaveBeenCalled();
  });

  it("displays the category creation form", () => {
    renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Create category",
      }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Category name")).toBeInTheDocument();
    expect(screen.getByLabelText("URL slug")).toBeInTheDocument();
    expect(screen.getByLabelText("Description")).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Create category",
      }),
    ).toBeInTheDocument();
  });

  it("marks the category name and slug as required", () => {
    renderPage();

    expect(screen.getByLabelText("Category name")).toBeRequired();
    expect(screen.getByLabelText("URL slug")).toBeRequired();

    expect(screen.getByLabelText("Description")).not.toBeRequired();
  });

  it("automatically generates a normalized slug from the category name", async () => {
    const user = userEvent.setup();

    renderPage();

    await user.type(
      screen.getByLabelText("Category name"),
      "Café & Home",
    );

    expect(screen.getByLabelText("URL slug")).toHaveValue("cafe-home");
  });

  it("preserves a manually edited slug when the category name changes", async () => {
    const user = userEvent.setup();

    renderPage();

    const nameInput = screen.getByLabelText("Category name");
    const slugInput = screen.getByLabelText("URL slug");

    await user.type(nameInput, "Wireless Accessories");
    await user.clear(slugInput);
    await user.type(slugInput, "custom-accessories");

    await user.clear(nameInput);
    await user.type(nameInput, "Updated Accessories");

    expect(slugInput).toHaveValue("custom-accessories");
  });

  it("creates a category with normalized data and navigates to category management", async () => {
    const user = userEvent.setup();

    renderPage();

    await user.type(
      screen.getByLabelText("Category name"),
      "  Wireless Accessories  ",
    );

    await user.type(
      screen.getByLabelText("Description"),
      "  Accessories for wireless electronic devices.  ",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create category",
      }),
    );

    await waitFor(() => {
      expect(mockCreateCategory).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateCategory).toHaveBeenCalledWith({
      name: "Wireless Accessories",
      slug: "wireless-accessories",
      description: "Accessories for wireless electronic devices.",
    });

    expect(
      await screen.findByTestId("current-location"),
    ).toHaveTextContent(
      "/manage/categories|Category created successfully.",
    );
  });

  it("allows an optional empty category description", async () => {
    const user = userEvent.setup();

    renderPage();

    await user.type(
      screen.getByLabelText("Category name"),
      "Office Supplies",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create category",
      }),
    );

    await waitFor(() => {
      expect(mockCreateCategory).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateCategory).toHaveBeenCalledWith({
      name: "Office Supplies",
      slug: "office-supplies",
      description: "",
    });
  });

  it("rejects an invalid slug", async () => {
    const user = userEvent.setup();

    renderPage();

    await user.type(
      screen.getByLabelText("Category name"),
      "Wireless Accessories",
    );

    await user.clear(screen.getByLabelText("URL slug"));

    await user.type(
      screen.getByLabelText("URL slug"),
      "Invalid Slug",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create category",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Enter a valid slug using lowercase letters, numbers, and single hyphens.",
    );

    expect(mockCreateCategory).not.toHaveBeenCalled();
  });

  it("displays a duplicate category error returned by the API", async () => {
    const user = userEvent.setup();

    mockCreateCategory.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message: "A category with this slug already exists.",
        },
      },
    });

    renderPage();

    await fillValidCategoryForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create category",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "A category with this slug already exists.",
    );
  });

  it("displays a fallback error when category creation fails", async () => {
    const user = userEvent.setup();

    mockCreateCategory.mockRejectedValue(new Error("Network failure"));

    renderPage();

    await fillValidCategoryForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create category",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We could not create this category. Please try again.",
    );
  });

  it("displays the edit loading state while retrieving a category", () => {
    mockGetManagedCategories.mockReturnValue(
      new Promise(() => {}),
    );

    renderPage({
      initialEntry: "/manage/categories/category-123/edit",
    });

    expect(
      screen.getByRole("status"),
    ).toHaveTextContent("Loading category...");

    expect(mockGetManagedCategories).toHaveBeenCalledTimes(1);
  });

  it("loads an existing category and populates the edit form", async () => {
    renderPage({
      initialEntry: "/manage/categories/category-123/edit",
    });

    expect(
      await screen.findByDisplayValue("Electronics"),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("URL slug")).toHaveValue(
      "electronics",
    );

    expect(screen.getByLabelText("Description")).toHaveValue(
      "Electronic devices and accessories.",
    );

    expect(
      screen.getByRole("heading", {
        name: "Edit category",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    ).toBeInTheDocument();
  });

  it("preserves the existing slug when the category name changes during editing", async () => {
    const user = userEvent.setup();

    renderPage({
      initialEntry: "/manage/categories/category-123/edit",
    });

    const nameInput = await screen.findByDisplayValue("Electronics");

    await user.clear(nameInput);
    await user.type(nameInput, "Consumer Electronics");

    expect(screen.getByLabelText("URL slug")).toHaveValue(
      "electronics",
    );
  });

  it("updates an existing category and navigates back to category management", async () => {
    const user = userEvent.setup();

    renderPage({
      initialEntry: "/manage/categories/category-123/edit",
    });

    const nameInput = await screen.findByDisplayValue("Electronics");

    await user.clear(nameInput);
    await user.type(nameInput, "Consumer Electronics");

    await user.clear(screen.getByLabelText("Description"));
    await user.type(
      screen.getByLabelText("Description"),
      "Updated electronic products.",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    );

    await waitFor(() => {
      expect(mockUpdateCategory).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdateCategory).toHaveBeenCalledWith(
      "category-123",
      {
        name: "Consumer Electronics",
        slug: "electronics",
        description: "Updated electronic products.",
      },
    );

    expect(
      await screen.findByTestId("current-location"),
    ).toHaveTextContent(
      "/manage/categories|Category updated successfully.",
    );
  });

  it("displays an error when the requested category does not exist", async () => {
    renderPage({
      initialEntry: "/manage/categories/missing-category/edit",
    });

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load category",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Category not found.");

    expect(
      screen.getByRole("link", {
        name: "Back to categories",
      }),
    ).toHaveAttribute("href", "/manage/categories");
  });

  it("displays an API error when the existing category cannot be loaded", async () => {
    mockGetManagedCategories.mockRejectedValue({
      response: {
        data: {
          message: "Unable to retrieve categories.",
        },
      },
    });

    renderPage({
      initialEntry: "/manage/categories/category-123/edit",
    });

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load category",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Unable to retrieve categories.");
  });
});
