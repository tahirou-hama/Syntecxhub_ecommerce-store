import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import ProductDetailsPage from "./ProductDetailsPage.jsx";

const { mockGetProductBySlug, mockAddItem, mockAuth } = vi.hoisted(() => ({
  mockGetProductBySlug: vi.fn(),
  mockAddItem: vi.fn(),
  mockAuth: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: mockAuth,
}));

vi.mock("../context/useCart", () => ({
  useCart: () => ({
    addItem: mockAddItem,
  }),
}));

vi.mock("../features/products/productService", () => ({
  default: {
    getProductBySlug: mockGetProductBySlug,
  },
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mockGetProductBySlug.mockReset();
  mockAddItem.mockReset();

  mockAuth.mockReset();
  mockAuth.mockReturnValue({
    user: { id: "customer-1", role: "customer" },
    isAuthenticated: true,
    isLoading: false,
  });

  mockGetProductBySlug.mockResolvedValue({
    _id: "product-123",
    name: "Wireless Keyboard",
    slug: "wireless-keyboard",
    category: "Electronics",
    description: "A comfortable wireless keyboard.",
    sku: "KEY-001",
    price: {
      amount: 15000,
      currency: "XOF",
    },
    stockQuantity: 5,
    images: [
      "https://example.com/keyboard-front.jpg",
      "https://example.com/keyboard-side.jpg",
    ],
  });

  mockAddItem.mockResolvedValue({});
});

function renderProductDetails(slug = "wireless-keyboard") {
  return render(
    <MemoryRouter initialEntries={[`/products/${slug}`]}>
      <Routes>
        <Route
          path="/products/:slug"
          element={<ProductDetailsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProductDetailsPage", () => {
  it("displays a loading state while retrieving the product", () => {
    mockGetProductBySlug.mockReturnValue(new Promise(() => {}));

    renderProductDetails();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading product...",
    );
  });

  it("requests the product using the route slug", async () => {
    renderProductDetails("wireless-keyboard");

    await screen.findByRole("heading", {
      level: 1,
      name: "Wireless Keyboard",
    });

    expect(mockGetProductBySlug).toHaveBeenCalledWith(
      "wireless-keyboard",
    );
  });

  it("displays the product information and formatted price", async () => {
    renderProductDetails();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Wireless Keyboard",
      }),
    ).toBeInTheDocument();

    expect(screen.getAllByText("Electronics")).toHaveLength(2);
    expect(
      screen.getByText("A comfortable wireless keyboard."),
    ).toBeInTheDocument();
    expect(screen.getByText("KEY-001")).toBeInTheDocument();
    expect(screen.getByText("In stock")).toBeInTheDocument();
    expect(screen.getByText(/F\s*CFA\s*15,000/)).toBeInTheDocument();
  });

  it("displays all available product images with descriptive alt text", async () => {
    renderProductDetails();

    const images = await screen.findAllByRole("img");

    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute(
      "src",
      "https://example.com/keyboard-front.jpg",
    );
    expect(images[0]).toHaveAttribute(
      "alt",
      "Wireless Keyboard - image 1",
    );
    expect(images[1]).toHaveAttribute(
      "alt",
      "Wireless Keyboard - image 2",
    );
  });

  it("displays a placeholder when the product has no images", async () => {
    mockGetProductBySlug.mockResolvedValue({
      _id: "product-123",
      name: "Wireless Keyboard",
      category: "Electronics",
      description: "A comfortable wireless keyboard.",
      sku: "KEY-001",
      price: { amount: 15000, currency: "XOF" },
      stockQuantity: 5,
      images: [],
    });

    renderProductDetails();

    expect(
      await screen.findByText("No product image available"),
    ).toBeInTheDocument();
  });

  it("provides a link back to the products page", async () => {
    renderProductDetails();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(
      screen.getByRole("link", {
        name: /back to products/i,
      }),
    ).toHaveAttribute("href", "/products");
  });

  it("asks unauthenticated visitors to sign in before adding products", async () => {
    mockAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    renderProductDetails();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(
      screen.getByText(
        /sign in with a customer account to add this product/i,
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: /sign in to continue/i,
      }),
    ).toHaveAttribute("href", "/login");

    expect(
      screen.queryByRole("button", { name: /add to cart/i }),
    ).not.toBeInTheDocument();
  });

  it("displays an account-checking state while authentication is loading", async () => {
    mockAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: true,
    });

    renderProductDetails();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your account...",
    );
  });

  it("prevents staff accounts from adding products to their cart", async () => {
    mockAuth.mockReturnValue({
      user: { id: "staff-1", role: "admin" },
      isAuthenticated: true,
      isLoading: false,
    });

    renderProductDetails();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(
      screen.getByText(
        /available to customer accounts/i,
      ),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /add to cart/i }),
    ).not.toBeInTheDocument();
  });

  it("displays an out-of-stock state and hides purchase controls", async () => {
    mockGetProductBySlug.mockResolvedValue({
      _id: "product-123",
      name: "Wireless Keyboard",
      category: "Electronics",
      description: "A comfortable wireless keyboard.",
      sku: "KEY-001",
      price: { amount: 15000, currency: "XOF" },
      stockQuantity: 0,
      images: [],
    });

    renderProductDetails();

    expect(
      await screen.findByText("Out of stock"),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/currently out of stock/i),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /add to cart/i }),
    ).not.toBeInTheDocument();
  });

  it("allows customers to increase and decrease the requested quantity", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    const quantityInput = await screen.findByRole("spinbutton", {
      name: /quantity/i,
    });

    expect(quantityInput).toHaveValue(1);

    await user.click(
      screen.getByRole("button", {
        name: /increase quantity/i,
      }),
    );

    expect(quantityInput).toHaveValue(2);

    await user.click(
      screen.getByRole("button", {
        name: /decrease quantity/i,
      }),
    );

    expect(quantityInput).toHaveValue(1);
  });

  it("does not allow the quantity to exceed available stock", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    const quantityInput = await screen.findByRole("spinbutton", {
      name: /quantity/i,
    });

    for (let index = 0; index < 6; index += 1) {
      await user.click(
        screen.getByRole("button", {
          name: /increase quantity/i,
        }),
      );
    }

    expect(quantityInput).toHaveValue(5);

    expect(
      screen.getByRole("button", {
        name: /increase quantity/i,
      }),
    ).toBeDisabled();
  });

  it("does not allow the quantity to fall below one", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    const quantityInput = await screen.findByRole("spinbutton", {
      name: /quantity/i,
    });

    await user.click(
      screen.getByRole("button", {
        name: /decrease quantity/i,
      }),
    );

    expect(quantityInput).toHaveValue(1);

    expect(
      screen.getByRole("button", {
        name: /decrease quantity/i,
      }),
    ).toBeDisabled();
  });

  it("clamps manually entered quantities to the available stock", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    const quantityInput = await screen.findByRole("spinbutton", {
      name: /quantity/i,
    });

    await user.clear(quantityInput);
    await user.type(quantityInput, "10");

    expect(quantityInput).toHaveValue(5);

    await user.clear(quantityInput);

    // Clearing the controlled input resets the quantity to its minimum.
    expect(quantityInput).toHaveValue(1);
  });

  it("adds the selected quantity to the cart and displays success feedback", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.click(
      screen.getByRole("button", {
        name: /increase quantity/i,
      }),
    );

    await user.click(
      screen.getByRole("button", {
        name: /add to cart/i,
      }),
    );

    await waitFor(() => {
      expect(mockAddItem).toHaveBeenCalledWith(
        "product-123",
        2,
      );
    });

    expect(
      await screen.findByText(/2 items added to your cart/i),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /view cart/i }),
    ).toHaveAttribute("href", "/cart");
  });

  it("displays singular wording when one item is added", async () => {
    const user = userEvent.setup();

    renderProductDetails();

    await user.click(
      await screen.findByRole("button", {
        name: /add to cart/i,
      }),
    );

    expect(
      await screen.findByText(/1 item added to your cart/i),
    ).toBeInTheDocument();
  });

  it("displays the API error when adding a product to the cart fails", async () => {
    const user = userEvent.setup();

    mockAddItem.mockRejectedValue({
      response: {
        data: {
          message: "Insufficient stock available.",
        },
      },
    });

    renderProductDetails();

    await user.click(
      await screen.findByRole("button", {
        name: /add to cart/i,
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Insufficient stock available.");
  });

  it("displays a fallback error when the cart request has no API message", async () => {
    const user = userEvent.setup();

    mockAddItem.mockRejectedValue(new Error("Network unavailable"));

    renderProductDetails();

    await user.click(
      await screen.findByRole("button", {
        name: /add to cart/i,
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Network unavailable");
  });

  it("displays a not-found message when the product does not exist", async () => {
    mockGetProductBySlug.mockRejectedValue({
      response: { status: 404 },
    });

    renderProductDetails();

    expect(
      await screen.findByRole("heading", {
        name: "Product unavailable",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("This product could not be found.");

    expect(
      screen.queryByRole("button", { name: /try again/i }),
    ).not.toBeInTheDocument();
  });

  it("displays a retry button when the product request fails", async () => {
    mockGetProductBySlug.mockRejectedValue(
      new Error("Network unavailable"),
    );

    renderProductDetails();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We couldn't load this product. Please try again.",
    );

    expect(
      screen.getByRole("button", { name: /try again/i }),
    ).toBeInTheDocument();
  });

  it("retries loading the product when the user selects Try again", async () => {
    const user = userEvent.setup();

    mockGetProductBySlug
      .mockRejectedValueOnce(new Error("Temporary error"))
      .mockResolvedValueOnce({
        _id: "product-123",
        name: "Wireless Keyboard",
        category: "Electronics",
        description: "A comfortable wireless keyboard.",
        sku: "KEY-001",
        price: { amount: 15000, currency: "XOF" },
        stockQuantity: 5,
        images: [],
      });

    renderProductDetails();

    await screen.findByRole("button", {
      name: /try again/i,
    });

    await user.click(
      screen.getByRole("button", {
        name: /try again/i,
      }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Wireless Keyboard",
      }),
    ).toBeInTheDocument();

    expect(mockGetProductBySlug).toHaveBeenCalledTimes(2);
  });
});
