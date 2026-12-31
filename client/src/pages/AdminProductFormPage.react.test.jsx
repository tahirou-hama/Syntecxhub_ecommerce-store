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
  mockGetCategories,
  mockGetManagedProductById,
  mockCreateProduct,
  mockUpdateProduct,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockGetCategories: vi.fn(),
  mockGetManagedProductById: vi.fn(),
  mockCreateProduct: vi.fn(),
  mockUpdateProduct: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: mockUseAuth,
}));

vi.mock("../features/categories/categoryService", () => ({
  default: {
    getCategories: mockGetCategories,
  },
}));

vi.mock("../features/products/productService", () => ({
  default: {
    getManagedProductById: mockGetManagedProductById,
    createProduct: mockCreateProduct,
    updateProduct: mockUpdateProduct,
  },
}));

import AdminProductFormPage from "./AdminProductFormPage.jsx";

const categories = [
  {
    _id: "category-123",
    name: "Electronics",
  },
  {
    _id: "category-456",
    name: "Accessories",
  },
];

const existingProduct = {
  _id: "product-123",
  name: "Wireless Keyboard",
  slug: "wireless-keyboard",
  description: "A comfortable wireless keyboard for everyday use.",
  sku: "KEY-001",
  category: "Electronics",
  price: {
    amount: 15000,
    currency: "XOF",
  },
  stockQuantity: 25,
  images: [
    "https://example.com/keyboard-front.jpg",
    "https://example.com/keyboard-side.jpg",
  ],
};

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
  initialEntry = "/manage/products/new",
} = {}) {
  mockUseAuth.mockReturnValue({
    isAuthenticated,
    isLoading,
    user: role ? { id: `${role}-123`, role } : null,
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/manage/products/new"
          element={<AdminProductFormPage />}
        />
        <Route
          path="/manage/products/:productId/edit"
          element={<AdminProductFormPage />}
        />
        <Route
          path="/manage/products"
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

async function fillValidProductForm(user) {
  await user.type(
    screen.getByLabelText("Product name"),
    "Wireless Mouse",
  );

  await user.type(
    screen.getByLabelText("Description"),
    "A reliable wireless mouse for everyday computer use.",
  );

  await user.type(
    screen.getByLabelText("SKU"),
    "MOUSE-001",
  );

  await user.selectOptions(
    screen.getByLabelText("Category"),
    "Electronics",
  );

  await user.type(
    screen.getByLabelText("Price"),
    "1500",
  );

  await user.type(
    screen.getByLabelText("Stock quantity"),
    "12",
  );
}

describe("AdminProductFormPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockGetCategories.mockResolvedValue(categories);
    mockGetManagedProductById.mockResolvedValue(existingProduct);

    mockCreateProduct.mockResolvedValue({
      ...existingProduct,
      _id: "created-product-123",
    });

    mockUpdateProduct.mockResolvedValue(existingProduct);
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

    expect(mockGetCategories).not.toHaveBeenCalled();
    expect(mockCreateProduct).not.toHaveBeenCalled();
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

    expect(mockGetCategories).not.toHaveBeenCalled();
  });

  it("denies customer accounts access to the product form", () => {
    renderPage({ role: "customer" });

    expect(
      screen.getByRole("heading", {
        name: "Staff access required",
      }),
    ).toBeInTheDocument();

    expect(mockGetCategories).not.toHaveBeenCalled();
  });

  it("allows staff accounts to access the product form", async () => {
    renderPage({ role: "staff" });

    expect(
      await screen.findByRole("heading", {
        name: /create product/i,
      }),
    ).toBeInTheDocument();

    expect(mockGetCategories).toHaveBeenCalledTimes(1);
  });

  it("loads active categories for the form", async () => {
    renderPage();

    expect(
      await screen.findByRole("option", {
        name: "Electronics",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: "Accessories",
      }),
    ).toBeInTheDocument();
  });

  it("automatically generates a URL slug from the product name", async () => {
    const user = userEvent.setup();

    renderPage();

    const nameInput = screen.getByLabelText("Product name");
    const slugInput = screen.getByLabelText("URL slug");

    await user.type(nameInput, "Wireless Keyboard");

    expect(slugInput).toHaveValue("wireless-keyboard");
  });

  it("allows the user to edit the automatically generated slug", async () => {
    const user = userEvent.setup();

    renderPage();

    const nameInput = screen.getByLabelText("Product name");
    const slugInput = screen.getByLabelText("URL slug");

    await user.type(nameInput, "Wireless Keyboard");
    await user.clear(slugInput);
    await user.type(slugInput, "custom-keyboard");

    await user.clear(nameInput);
    await user.type(nameInput, "Updated Keyboard");

    expect(slugInput).toHaveValue("custom-keyboard");
  });

  it("creates a product with normalized data and navigates to product management", async () => {
    const user = userEvent.setup();

    renderPage();

    await fillValidProductForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create product",
      }),
    );

    await waitFor(() => {
      expect(mockCreateProduct).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateProduct).toHaveBeenCalledWith({
      name: "Wireless Mouse",
      slug: "wireless-mouse",
      description: "A reliable wireless mouse for everyday computer use.",
      sku: "MOUSE-001",
      category: "Electronics",
      price: {
        amount: 1500,
        currency: "XOF",
      },
      stockQuantity: 12,
      images: [],
    });

    expect(
      await screen.findByTestId("current-location"),
    ).toHaveTextContent(
      "/manage/products|Product created successfully.",
    );
  });

  it("converts a USD price into the smallest currency unit", async () => {
    const user = userEvent.setup();

    renderPage();

    await fillValidProductForm(user);

    await user.selectOptions(
      screen.getByLabelText("Currency"),
      "USD",
    );

    await user.type(
      screen.getByLabelText("Price"),
      "19.99",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create product",
      }),
    );

    await waitFor(() => {
      expect(mockCreateProduct).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateProduct.mock.calls[0][0].price).toEqual({
      amount: 1999,
      currency: "USD",
    });
  });

  it("submits valid HTTP and HTTPS image URLs", async () => {
    const user = userEvent.setup();

    renderPage();

    await fillValidProductForm(user);

    await user.type(
      screen.getByLabelText("Image URLs"),
      "https://example.com/mouse-front.jpg\nhttp://example.com/mouse-side.jpg",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create product",
      }),
    );

    await waitFor(() => {
      expect(mockCreateProduct).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateProduct.mock.calls[0][0].images).toEqual([
      "https://example.com/mouse-front.jpg",
      "http://example.com/mouse-side.jpg",
    ]);
  });

  it("rejects an invalid image URL", async () => {
    const user = userEvent.setup();

    renderPage();

    await fillValidProductForm(user);

    await user.type(
      screen.getByLabelText("Image URLs"),
      "javascript:alert(1)",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create product",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toBeInTheDocument();

    expect(mockCreateProduct).not.toHaveBeenCalled();
  });

  it("does not submit when required product information is missing", async () => {

    renderPage();

    expect(screen.getByLabelText("Product name")).toBeRequired();
    expect(screen.getByLabelText("Description")).toBeRequired();
    expect(screen.getByLabelText("SKU")).toBeRequired();
    expect(screen.getByLabelText("Category")).toBeRequired();
    expect(screen.getByLabelText("Price")).toBeRequired();
    expect(screen.getByLabelText("Stock quantity")).toBeRequired();

    expect(mockCreateProduct).not.toHaveBeenCalled();
  });

  it("displays a category loading error", async () => {
    mockGetCategories.mockRejectedValue(
      new Error("Unable to load categories"),
    );

    renderPage();

    expect(
      await screen.findByText(/could not retrieve active categories/i),
    ).toBeInTheDocument();
  });

  it("displays an API error when product creation fails", async () => {
    const user = userEvent.setup();

    mockCreateProduct.mockRejectedValue({
      response: {
        data: {
          message: "The product SKU already exists.",
        },
      },
    });

    renderPage();

    await fillValidProductForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create product",
      }),
    );

    expect(
      await screen.findByText("The product SKU already exists."),
    ).toBeInTheDocument();
  });

  it("displays the edit loading state while retrieving a product", () => {
    mockGetManagedProductById.mockReturnValue(
      new Promise(() => {}),
    );

    renderPage({
      initialEntry: "/manage/products/product-123/edit",
    });

    expect(
      screen.getByText("Loading product..."),
    ).toBeInTheDocument();

    expect(mockGetManagedProductById).toHaveBeenCalledWith(
      "product-123",
    );
  });

  it("loads an existing product and populates the edit form", async () => {
    renderPage({
      initialEntry: "/manage/products/product-123/edit",
    });

    expect(
      await screen.findByDisplayValue("Wireless Keyboard"),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("URL slug")).toHaveValue(
      "wireless-keyboard",
    );

    expect(screen.getByLabelText("SKU")).toHaveValue("KEY-001");

    expect(screen.getByLabelText("Category")).toHaveValue(
      "Electronics",
    );

    expect(screen.getByLabelText("Price")).toHaveValue(15000);

    expect(screen.getByLabelText("Stock quantity")).toHaveValue(
      25,
    );

    expect(screen.getByLabelText("Image URLs")).toHaveValue(
      "https://example.com/keyboard-front.jpg\nhttps://example.com/keyboard-side.jpg",
    );

    expect(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    ).toBeInTheDocument();
  });

  it("updates an existing product and navigates back to product management", async () => {
    const user = userEvent.setup();

    renderPage({
      initialEntry: "/manage/products/product-123/edit",
    });

    const nameInput = await screen.findByDisplayValue(
      "Wireless Keyboard",
    );

    await user.clear(nameInput);
    await user.type(nameInput, "Updated Wireless Keyboard");

    await user.click(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    );

    await waitFor(() => {
      expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdateProduct).toHaveBeenCalledWith(
      "product-123",
      expect.objectContaining({
        name: "Updated Wireless Keyboard",
        slug: "wireless-keyboard",
        sku: "KEY-001",
        category: "Electronics",
      }),
    );

    expect(
      await screen.findByTestId("current-location"),
    ).toHaveTextContent(
      "/manage/products|Product updated successfully.",
    );
  });

  it("displays an error when the existing product cannot be loaded", async () => {
    mockGetManagedProductById.mockRejectedValue(
      new Error("Product not found"),
    );

    renderPage({
      initialEntry: "/manage/products/product-missing/edit",
    });

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load product",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: /back to products/i,
      }),
    ).toBeInTheDocument();
  });
});
