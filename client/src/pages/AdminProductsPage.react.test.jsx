import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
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

import AdminProductsPage from "./AdminProductsPage.jsx";
import { useAuth } from "../context/useAuth";
import productService from "../features/products/productService";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../features/products/productService", () => ({
  default: {
    getManagedProducts: vi.fn(),
    archiveProduct: vi.fn(),
    restoreProduct: vi.fn(),
  },
}));

function LocationProbe() {
  const location = useLocation();

  return (
    <output data-testid="current-search">
      {location.search}
    </output>
  );
}

const createProduct = (overrides = {}) => ({
  _id: "product-123",
  name: "Wireless Keyboard",
  category: "Electronics",
  sku: "KEY-001",
  price: {
    amount: 15000,
    currency: "XOF",
  },
  stockQuantity: 25,
  isActive: true,
  images: [],
  ...overrides,
});

const createResult = ({
  products = [createProduct()],
  page = 1,
  pages = 1,
  total = products.length,
} = {}) => ({
  products,
  pagination: {
    page,
    limit: 10,
    pages,
    total,
  },
});

function renderPage({
  role = "admin",
  isAuthenticated = true,
  isLoading = false,
  initialEntry = "/manage/products",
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
          path="/manage/products"
          element={
            <>
              <AdminProductsPage />
              <LocationProbe />
            </>
          }
        />
        <Route
          path="/login"
          element={<h1>Login page</h1>}
        />
        <Route
          path="/manage/products/new"
          element={<h1>New product page</h1>}
        />
        <Route
          path="/manage/products/:productId/edit"
          element={<h1>Edit product page</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminProductsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    productService.getManagedProducts.mockResolvedValue(
      createResult(),
    );

    productService.archiveProduct.mockResolvedValue({
      message: "Product archived",
    });

    productService.restoreProduct.mockResolvedValue({
      message: "Product restored",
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
      productService.getManagedProducts,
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
      productService.getManagedProducts,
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
      productService.getManagedProducts,
    ).not.toHaveBeenCalled();
  });

  it("allows staff accounts to view managed products", async () => {
    renderPage({ role: "staff" });

    expect(
      await screen.findByRole("heading", {
        name: "Product management",
      }),
    ).toBeInTheDocument();

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledWith({ limit: 10 });
  });

  it("allows administrator accounts to view managed products", async () => {
    renderPage({ role: "admin" });

    expect(
      await screen.findByRole("heading", {
        name: "Product management",
      }),
    ).toBeInTheDocument();

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledWith({ limit: 10 });
  });

  it("displays a loading state while products are being fetched", () => {
    productService.getManagedProducts.mockReturnValue(
      new Promise(() => {}),
    );

    renderPage();

    expect(
      screen.getByText("Loading products..."),
    ).toBeInTheDocument();
  });

  it("displays product information and formatted price", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Wireless Keyboard",
      }),
    ).toBeInTheDocument();

    expect(screen.getByText("Electronics")).toBeInTheDocument();
    expect(screen.getByText("SKU: KEY-001")).toBeInTheDocument();
    expect(screen.getByText("Stock: 25")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText(/F\s*CFA 15,000/)).toBeInTheDocument();
    expect(screen.getByText(/1\s+product\s+found/)).toBeInTheDocument();
  });

  it("displays an image when the product has one", async () => {
    productService.getManagedProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({
            images: ["https://example.com/keyboard.jpg"],
          }),
        ],
      }),
    );

    renderPage();

    const image = await screen.findByRole("img", {
      name: "Wireless Keyboard",
    });

    expect(image).toHaveAttribute(
      "src",
      "https://example.com/keyboard.jpg",
    );
  });

  it("displays unavailable stock when stock quantity is missing", async () => {
    productService.getManagedProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({ stockQuantity: undefined }),
        ],
      }),
    );

    renderPage();

    expect(
      await screen.findByText("Stock: Unavailable"),
    ).toBeInTheDocument();
  });

  it("displays an archived product and its restore action", async () => {
    productService.getManagedProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({ isActive: false }),
        ],
      }),
    );

    renderPage({ role: "admin" });

    expect(
      await screen.findByText("Archived"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Restore" }),
    ).toBeInTheDocument();
  });

  it("provides a link to create a new product", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Product management",
    });

    await user.click(
      screen.getByRole("link", { name: "Add product" }),
    );

    expect(
      screen.getByRole("heading", { name: "New product page" }),
    ).toBeInTheDocument();
  });

  it("provides an encoded link to edit a product", async () => {
    const user = userEvent.setup();

    productService.getManagedProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({ _id: "product/with spaces" }),
        ],
      }),
    );

    renderPage();

    await user.click(
      await screen.findByRole("link", {
        name: "Edit product",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Edit product page" }),
    ).toBeInTheDocument();
  });

  it("displays an empty state when no products are found", async () => {
    productService.getManagedProducts.mockResolvedValue(
      createResult({ products: [], total: 0 }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "No products found",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("0 products found"),
    ).toBeInTheDocument();
  });

  it("displays an API error and allows the user to retry", async () => {
    const user = userEvent.setup();

    productService.getManagedProducts
      .mockRejectedValueOnce({
        response: {
          data: { message: "Unable to retrieve products." },
        },
      })
      .mockResolvedValueOnce(createResult());

    renderPage();

    expect(
      await screen.findByText("Unable to retrieve products."),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Try again" }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Wireless Keyboard",
      }),
    ).toBeInTheDocument();

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(2);
  });

  it("displays a fallback message when the API provides no error message", async () => {
    productService.getManagedProducts.mockRejectedValue(
      new Error("Network error"),
    );

    renderPage();

    expect(
      await screen.findByText(
        "We couldn't load the products. Please try again.",
      ),
    ).toBeInTheDocument();
  });

  it("initializes filters from the URL query parameters", async () => {
    renderPage({
      initialEntry:
        "/manage/products?search=keyboard&category=Electronics&currency=USD&minPrice=1250&maxPrice=5000&sortBy=price&sortOrder=asc",
    });

    expect(
      await screen.findByRole("heading", {
        name: "Product management",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Search products"),
    ).toHaveValue("keyboard");

    expect(
      screen.getByLabelText("Category"),
    ).toHaveValue("Electronics");

    expect(
      screen.getByLabelText("Currency"),
    ).toHaveValue("USD");

    expect(
      screen.getByLabelText("Minimum price"),
    ).toHaveValue(12.5);

    expect(
      screen.getByLabelText("Maximum price"),
    ).toHaveValue(50);

    expect(
      screen.getByLabelText("Sort by"),
    ).toHaveValue("price");

    expect(
      screen.getByLabelText("Sort order"),
    ).toHaveValue("asc");

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledWith({
      search: "keyboard",
      category: "Electronics",
      currency: "USD",
      minPrice: "1250",
      maxPrice: "5000",
      sortBy: "price",
      sortOrder: "asc",
      limit: 10,
    });
  });

  it("applies search and category filters to the URL and API request", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.type(
      screen.getByLabelText("Search products"),
      "keyboard",
    );

    await user.type(
      screen.getByLabelText("Category"),
      "Electronics",
    );

    await user.click(
      screen.getByRole("button", { name: "Apply filters" }),
    );

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenLastCalledWith({
        search: "keyboard",
        category: "Electronics",
        sortBy: "createdAt",
        sortOrder: "desc",
        page: "1",
        limit: 10,
      });
    });

    expect(
      screen.getByTestId("current-search"),
    ).toHaveTextContent(
      "search=keyboard&category=Electronics",
    );
  });

  it("converts USD price filters into the smallest currency unit", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(
      screen.getByLabelText("Currency"),
      "USD",
    );

    await user.type(
      screen.getByLabelText("Minimum price"),
      "12.50",
    );

    await user.type(
      screen.getByLabelText("Maximum price"),
      "50.00",
    );

    await user.click(
      screen.getByRole("button", { name: "Apply filters" }),
    );

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenLastCalledWith({
        currency: "USD",
        minPrice: "1250",
        maxPrice: "5000",
        sortBy: "createdAt",
        sortOrder: "desc",
        page: "1",
        limit: 10,
      });
    });
  });

  it("requires a currency before applying price filters", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.type(
      screen.getByLabelText("Minimum price"),
      "100",
    );

    await user.click(
      screen.getByRole("button", { name: "Apply filters" }),
    );

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Choose a currency before using price filters or sorting.",
    );

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(1);
  });

  it("requires the minimum price not to exceed the maximum price", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(
      screen.getByLabelText("Currency"),
      "XOF",
    );

    await user.type(
      screen.getByLabelText("Minimum price"),
      "500",
    );

    await user.type(
      screen.getByLabelText("Maximum price"),
      "100",
    );

    await user.click(
      screen.getByRole("button", { name: "Apply filters" }),
    );

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "The minimum price cannot exceed the maximum price.",
    );

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(1);
  });

  it("validates the number of decimal places for a currency", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(
      screen.getByLabelText("Currency"),
      "XOF",
    );

    await user.type(
      screen.getByLabelText("Minimum price"),
      "12.50",
    );

    fireEvent.submit(
      screen.getByRole("button", { name: "Apply filters" }).closest("form"),
    );

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Enter a valid price with no more than 0 decimal places.",
    );

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(1);
  });

  it("requires a currency when sorting by price", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(
      screen.getByLabelText("Sort by"),
      "price",
    );

    await user.click(
      screen.getByRole("button", { name: "Apply filters" }),
    );

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Choose a currency before using price filters or sorting.",
    );

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(1);
  });

  it("clears filters and reloads the unfiltered product list", async () => {
    const user = userEvent.setup();

    renderPage({
      initialEntry:
        "/manage/products?search=keyboard&category=Electronics&page=2",
    });

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.click(
      screen.getByRole("button", { name: "Clear filters" }),
    );

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenLastCalledWith({ limit: 10 });
    });

    expect(
      screen.getByTestId("current-search"),
    ).toBeEmptyDOMElement();

    expect(
      screen.getByLabelText("Search products"),
    ).toHaveValue("");
  });

  it("displays pagination when multiple pages are available", async () => {
    productService.getManagedProducts.mockResolvedValue(
      createResult({ page: 2, pages: 3, total: 25 }),
    );

    renderPage();

    expect(
      await screen.findByRole("navigation", {
        name: "Product pages",
      }),
    ).toBeInTheDocument();

    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("loads the next product page", async () => {
    const user = userEvent.setup();

    productService.getManagedProducts
      .mockResolvedValueOnce(
        createResult({ page: 1, pages: 3, total: 25 }),
      )
      .mockResolvedValue(
        createResult({ page: 2, pages: 3, total: 25 }),
      );

    renderPage();

    await screen.findByText("Page 1 of 3");

    await user.click(
      screen.getByRole("button", { name: "Next" }),
    );

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenLastCalledWith({
        page: "2",
        limit: 10,
      });
    });

    expect(
      screen.getByTestId("current-search"),
    ).toHaveTextContent("page=2");
  });

  it("loads the previous product page", async () => {
    const user = userEvent.setup();

    productService.getManagedProducts
      .mockResolvedValueOnce(
        createResult({ page: 2, pages: 3, total: 25 }),
      )
      .mockResolvedValue(
        createResult({ page: 1, pages: 3, total: 25 }),
      );

    renderPage({
      initialEntry: "/manage/products?page=2",
    });

    await screen.findByText("Page 2 of 3");

    await user.click(
      screen.getByRole("button", { name: "Previous" }),
    );

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenLastCalledWith({
        page: "1",
        limit: 10,
      });
    });
  });

  it("does not show archive or restore actions to staff accounts", async () => {
    renderPage({ role: "staff" });

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(
      screen.getByRole("link", { name: "Edit product" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Archive" }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Restore" }),
    ).not.toBeInTheDocument();
  });

  it("archives an active product after administrator confirmation", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi
      .spyOn(window, "confirm")
      .mockReturnValue(true);

    renderPage({ role: "admin" });

    await user.click(
      await screen.findByRole("button", { name: "Archive" }),
    );

    expect(confirmSpy).toHaveBeenCalledWith(
      'Archive "Wireless Keyboard"? It will no longer appear in the public shop.',
    );

    await waitFor(() => {
      expect(
        productService.archiveProduct,
      ).toHaveBeenCalledWith("product-123");
    });

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenCalledTimes(2);
    });
  });

  it("does not archive a product when the administrator cancels confirmation", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(false);

    renderPage({ role: "admin" });

    await user.click(
      await screen.findByRole("button", { name: "Archive" }),
    );

    expect(
      productService.archiveProduct,
    ).not.toHaveBeenCalled();

    expect(
      productService.getManagedProducts,
    ).toHaveBeenCalledTimes(1);
  });

  it("restores an archived product after administrator confirmation", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    productService.getManagedProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({ isActive: false }),
        ],
      }),
    );

    renderPage({ role: "admin" });

    await user.click(
      await screen.findByRole("button", { name: "Restore" }),
    );

    expect(window.confirm).toHaveBeenCalledWith(
      'Restore "Wireless Keyboard"? It will become visible in the public shop again.',
    );

    await waitFor(() => {
      expect(
        productService.restoreProduct,
      ).toHaveBeenCalledWith("product-123");
    });

    await waitFor(() => {
      expect(
        productService.getManagedProducts,
      ).toHaveBeenCalledTimes(2);
    });
  });

  it("displays an error when archiving a product fails", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    productService.archiveProduct.mockRejectedValue({
      response: {
        data: { message: "Product archive failed." },
      },
    });

    renderPage({ role: "admin" });

    await user.click(
      await screen.findByRole("button", { name: "Archive" }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Product archive failed.");
  });

  it("displays a fallback error when archiving fails without an API message", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    productService.archiveProduct.mockRejectedValue(
      new Error("Network error"),
    );

    renderPage({ role: "admin" });

    await user.click(
      await screen.findByRole("button", { name: "Archive" }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We couldn't archive this product. Please try again.",
    );
  });
});
