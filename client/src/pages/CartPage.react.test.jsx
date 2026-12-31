import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import CartPage from "./CartPage.jsx";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useCart: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../context/useCart", () => ({
  useCart: mocks.useCart,
}));

const createCartItem = (overrides = {}) => ({
  productId: "product-1",
  quantity: 2,
  isAvailable: true,
  unavailableReason: null,
  product: {
    _id: "product-1",
    name: "Wireless Keyboard",
    slug: "wireless-keyboard",
    sku: "KEY-001",
    stockQuantity: 5,
    images: ["https://example.com/keyboard.jpg"],
  },
  unitPrice: {
    amount: 15000,
    currency: "XOF",
  },
  lineTotal: {
    amount: 30000,
    currency: "XOF",
  },
  ...overrides,
});

const createCart = (items = [createCartItem()]) => ({
  items,
  subtotals: items.length
    ? [{ currency: "XOF", amount: 30000 }]
    : [],
});

const defaultAuth = {
  user: {
    id: "customer-1",
    role: "customer",
  },
  isAuthenticated: true,
  isLoading: false,
};

const defaultCart = {
  cart: createCart(),
  itemCount: 2,
  isLoading: false,
  error: "",
  refreshCart: vi.fn().mockResolvedValue(createCart()),
  updateItem: vi.fn().mockResolvedValue(createCart()),
  removeItem: vi.fn().mockResolvedValue(createCart([])),
  clearCart: vi.fn().mockResolvedValue(createCart([])),
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <CartPage />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
});

describe("CartPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.useAuth.mockReturnValue({
      ...defaultAuth,
    });

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart(),
      refreshCart: vi.fn().mockResolvedValue(createCart()),
      updateItem: vi.fn().mockResolvedValue(createCart()),
      removeItem: vi.fn().mockResolvedValue(createCart([])),
      clearCart: vi.fn().mockResolvedValue(createCart([])),
    });
  });

  it("displays an authentication loading state", () => {
    mocks.useAuth.mockReturnValue({
      ...defaultAuth,
      isLoading: true,
      isAuthenticated: false,
      user: null,
    });

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your account...",
    );
  });

  it("requires a signed-in customer account", () => {
    mocks.useAuth.mockReturnValue({
      ...defaultAuth,
      isAuthenticated: false,
      user: null,
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Your shopping cart",
    })).toBeInTheDocument();

    expect(
      screen.getByText(/sign in with your customer account/i),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Sign in" }))
      .toHaveAttribute("href", "/login");

    expect(screen.getByRole("link", { name: "Continue shopping" }))
      .toHaveAttribute("href", "/products");
  });

  it("denies cart access to non-customer accounts", () => {
    mocks.useAuth.mockReturnValue({
      ...defaultAuth,
      user: {
        id: "staff-1",
        role: "staff",
      },
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Customer cart",
    })).toBeInTheDocument();

    expect(
      screen.getByText(/shopping carts are available to customer accounts/i),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Browse products" }))
      .toHaveAttribute("href", "/products");
  });

  it("displays a loading state while the cart is loading", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      isLoading: true,
    });

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your cart...",
    );
  });

  it("displays an empty cart and a link to browse products", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([]),
      itemCount: 0,
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Your cart is empty",
    })).toBeInTheDocument();

    expect(
      screen.getByText(/explore the catalogue and add products/i),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Browse products" }))
      .toHaveAttribute("href", "/products");

    expect(
      screen.queryByRole("link", { name: "Proceed to checkout" }),
    ).not.toBeInTheDocument();
  });

  it("displays cart product details and the order summary", () => {
    renderPage();

    expect(screen.getByRole("heading", {
      name: "Your shopping cart",
    })).toBeInTheDocument();

    expect(screen.getByText("2 items in your cart")).toBeInTheDocument();

    expect(screen.getByRole("link", {
      name: "Wireless Keyboard",
    })).toHaveAttribute("href", "/products/wireless-keyboard");

    expect(screen.getByText("SKU: KEY-001")).toBeInTheDocument();

    expect(screen.getByText(/F\s*CFA 15,000\s+each/)).toBeInTheDocument();

    expect(screen.getByRole("heading", {
      name: "Order summary",
    })).toBeInTheDocument();

    expect(screen.getByText("Subtotal by currency")).toBeInTheDocument();

    expect(screen.getByText("XOF")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Proceed to checkout" }),
    ).toHaveAttribute("href", "/checkout");
  });

  it("displays the product image when an image is available", () => {
    renderPage();

    expect(screen.getByRole("img", {
      name: "Wireless Keyboard",
    })).toHaveAttribute("src", "https://example.com/keyboard.jpg");
  });

  it("displays a fallback icon when the product has no image", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([
        createCartItem({
          product: {
            ...createCartItem().product,
            images: [],
          },
        }),
      ]),
    });

    renderPage();

    expect(screen.getByRole("link", {
      name: "Wireless Keyboard",
    })).toBeInTheDocument();

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("increases a product quantity when stock is available", async () => {
    const user = userEvent.setup();
    const updateItem = vi.fn().mockResolvedValue(createCart());

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      updateItem,
    });

    renderPage();

    await user.click(
      screen.getByRole("button", {
        name: "Increase quantity of Wireless Keyboard",
      }),
    );

    expect(updateItem).toHaveBeenCalledWith("product-1", 3);
  });

  it("decreases a product quantity without going below one", async () => {
    const user = userEvent.setup();
    const updateItem = vi.fn().mockResolvedValue(createCart());

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      updateItem,
    });

    renderPage();

    await user.click(
      screen.getByRole("button", {
        name: "Decrease quantity of Wireless Keyboard",
      }),
    );

    expect(updateItem).toHaveBeenCalledWith("product-1", 1);
  });

  it("disables the decrease button when quantity is one", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([
        createCartItem({ quantity: 1 }),
      ]),
      itemCount: 1,
    });

    renderPage();

    expect(
      screen.getByRole("button", {
        name: "Decrease quantity of Wireless Keyboard",
      }),
    ).toBeDisabled();
  });

  it("disables the increase button when quantity reaches available stock", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([
        createCartItem({
          quantity: 5,
          product: {
            ...createCartItem().product,
            stockQuantity: 5,
          },
        }),
      ]),
      itemCount: 5,
    });

    renderPage();

    expect(
      screen.getByRole("button", {
        name: "Increase quantity of Wireless Keyboard",
      }),
    ).toBeDisabled();
  });

  it("removes a product from the cart", async () => {
    const user = userEvent.setup();
    const removeItem = vi.fn().mockResolvedValue(createCart([]));

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      removeItem,
    });

    renderPage();

    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(removeItem).toHaveBeenCalledWith("product-1");
  });

  it("clears the cart when the customer selects Clear cart", async () => {
    const user = userEvent.setup();
    const clearCart = vi.fn().mockResolvedValue(createCart([]));

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      clearCart,
    });

    renderPage();

    await user.click(screen.getByRole("button", { name: "Clear cart" }));

    expect(clearCart).toHaveBeenCalledOnce();
  });

  it("displays an error and retries when the cart cannot be loaded", async () => {
    const user = userEvent.setup();
    const refreshCart = vi.fn().mockResolvedValue(createCart());

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      error: "Unable to load your shopping cart.",
      refreshCart,
    });

    renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load your shopping cart.",
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(refreshCart).toHaveBeenCalledOnce();
  });

  it("displays an error when a cart action fails", async () => {
    const user = userEvent.setup();
    const updateItem = vi.fn().mockRejectedValue(
      new Error("Unable to update the quantity."),
    );

    mocks.useCart.mockReturnValue({
      ...defaultCart,
      updateItem,
    });

    renderPage();

    await user.click(
      screen.getByRole("button", {
        name: "Increase quantity of Wireless Keyboard",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to update the quantity.",
    );
  });

  it("prevents checkout when a cart item is unavailable", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([
        createCartItem({
          isAvailable: false,
          unavailableReason: "out_of_stock",
        }),
      ]),
    });

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent(
      "This product is out of stock.",
    );

    expect(
      screen.queryByRole("link", { name: "Proceed to checkout" }),
    ).not.toBeInTheDocument();
  });

  it("handles cart items whose product no longer exists", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      cart: createCart([
        createCartItem({
          product: null,
          isAvailable: false,
        }),
      ]),
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Unavailable product",
    })).toBeInTheDocument();

    expect(screen.getByRole("status")).toHaveTextContent(
      "This product is no longer available.",
    );

    expect(
      screen.queryByRole("link", { name: "Proceed to checkout" }),
    ).not.toBeInTheDocument();
  });

  it("does not display checkout when the cart has a loading error", () => {
    mocks.useCart.mockReturnValue({
      ...defaultCart,
      error: "Unable to load your shopping cart.",
    });

    renderPage();

    expect(
      screen.queryByRole("link", { name: "Proceed to checkout" }),
    ).not.toBeInTheDocument();
  });
});
