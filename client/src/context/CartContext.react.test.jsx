import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import authService from "../features/auth/authService";
import cartService from "../features/cart/cartService";
import { AuthProvider } from "./AuthContext.jsx";
import { CartProvider } from "./CartContext.jsx";
import { useAuth } from "./useAuth";
import { useCart } from "./useCart";

const customerSession = {
  user: {
    id: "customer-1",
    email: "customer@example.com",
    role: "customer",
  },
};
const secondCustomerSession = {
  user: {
    id: "customer-2",
    email: "second@example.com",
    role: "customer",
  },
};

const staffSession = {
  user: {
    id: "staff-1",
    email: "staff@example.com",
    role: "hr_staff",
  },
};

const initialCart = {
  items: [
    {
      product: { _id: "product-1", name: "Keyboard" },
      productId: "product-1",
      quantity: 2,
    },
  ],
  subtotals: [],
};

function CartConsumer() {
  const { login, logout } = useAuth();

  const {
    cart,
    itemCount,
    isLoading,
    error,
    addItem,
    updateItem,
    removeItem,
    clearCart,
  } = useCart();

  return (
    <div>
      <p data-testid="item-count">{String(itemCount)}</p>
      <p data-testid="cart-items">{String(cart.items.length)}</p>
      <p data-testid="loading">{String(isLoading)}</p>
      <p data-testid="error">{error || "No error"}</p>

<button onClick={() => login({
        email: "customer@example.com",
        password: "password123",
      })}>
        Login customer
      </button>

      <button onClick={() => login({
        email: "second@example.com",
        password: "password123",
      })}>
        Login second customer
      </button>
      <button onClick={() => login({
        email: "staff@example.com",
        password: "password123",
      })}>
        Login staff
      </button>

      <button onClick={logout}>Logout</button>

      <button onClick={() => addItem("product-2", 1).catch(() => {})}>
        Add item
      </button>

      <button onClick={() => updateItem("product-1", 3).catch(() => {})}>
        Update item
      </button>

      <button onClick={() => removeItem("product-1").catch(() => {})}>
        Remove item
      </button>

      <button onClick={() => clearCart().catch(() => {})}>
        Clear cart
      </button>
    </div>
  );
}

function renderProviders() {
  return render(
    <AuthProvider>
      <CartProvider>
        <CartConsumer />
      </CartProvider>
    </AuthProvider>,
  );
}

describe("CartProvider", () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(authService, "refreshSession").mockResolvedValue(null);
    vi.spyOn(authService, "login").mockResolvedValue(customerSession);
    vi.spyOn(authService, "logout").mockResolvedValue({ success: true });
    vi.spyOn(authService, "register").mockResolvedValue(null);

    vi.spyOn(cartService, "getCart").mockResolvedValue({
      items: [],
      subtotals: [],
    });
    vi.spyOn(cartService, "addItem").mockResolvedValue(initialCart);
    vi.spyOn(cartService, "updateItem").mockResolvedValue(initialCart);
    vi.spyOn(cartService, "removeItem").mockResolvedValue({
      items: [],
      subtotals: [],
    });
    vi.spyOn(cartService, "clearCart").mockResolvedValue({
      items: [],
      subtotals: [],
    });
  });

  afterEach(async () => {
    const logoutButton = screen.queryByRole("button", { name: "Logout" });

    if (logoutButton) {
      const user = userEvent.setup();
      await user.click(logoutButton);
    }

    cleanup();
  });

  it("loads the cart after a customer authenticates", async () => {
    cartService.getCart.mockResolvedValue(initialCart);

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    expect(await screen.findByTestId("item-count")).toHaveTextContent("2");
    expect(screen.getByTestId("cart-items")).toHaveTextContent("1");
    expect(cartService.getCart).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
  });

  it("does not load a cart for a non-customer account", async () => {
    authService.login.mockResolvedValue(staffSession);

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login staff" }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledTimes(1);
    });

    expect(cartService.getCart).not.toHaveBeenCalled();
    expect(screen.getByTestId("item-count")).toHaveTextContent("0");
  });

  it("supports adding, updating, removing, and clearing cart items", async () => {
    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    await waitFor(() => {
      expect(cartService.getCart).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "Add item" }));

    await waitFor(() => {
      expect(cartService.addItem).toHaveBeenCalledWith("product-2", 1);
      expect(screen.getByTestId("item-count")).toHaveTextContent("2");
    });

    await user.click(screen.getByRole("button", { name: "Update item" }));

    await waitFor(() => {
      expect(cartService.updateItem).toHaveBeenCalledWith("product-1", 3);
    });

    await user.click(screen.getByRole("button", { name: "Remove item" }));

    await waitFor(() => {
      expect(cartService.removeItem).toHaveBeenCalledWith("product-1");
      expect(screen.getByTestId("item-count")).toHaveTextContent("0");
    });

    await user.click(screen.getByRole("button", { name: "Clear cart" }));

    await waitFor(() => {
      expect(cartService.clearCart).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("cart-items")).toHaveTextContent("0");
    });
  });

  it("displays an error when the initial cart request fails", async () => {
    cartService.getCart.mockRejectedValue({
      response: {
        data: {
          message: "Cart service unavailable",
        },
      },
    });

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    expect(await screen.findByTestId("error")).toHaveTextContent(
      "Cart service unavailable",
    );

    expect(screen.getByTestId("loading")).toHaveTextContent("false");
  });

  it("refreshes the cart after a conflict response", async () => {
    const refreshedCart = {
      items: [
        {
          product: { _id: "product-3", name: "Mouse" },
          productId: "product-3",
          quantity: 4,
        },
      ],
      subtotals: [],
    };

    cartService.getCart
      .mockResolvedValueOnce({ items: [], subtotals: [] })
      .mockResolvedValueOnce(refreshedCart);

    cartService.addItem.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message: "Cart has changed",
        },
      },
    });

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    await waitFor(() => {
      expect(cartService.getCart).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "Add item" }));

    await waitFor(() => {
      expect(cartService.getCart).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("item-count")).toHaveTextContent("4");
    });
  });
  it("isolates cart data when switching between customers", async () => {
    const firstCustomerCart = {
      items: [
        {
          product: { _id: "product-a", name: "Customer A product" },
          productId: "product-a",
          quantity: 2,
        },
      ],
      subtotals: [],
    };

    const secondCustomerCart = {
      items: [
        {
          product: { _id: "product-b", name: "Customer B product" },
          productId: "product-b",
          quantity: 5,
        },
      ],
      subtotals: [],
    };

    authService.login.mockImplementation((credentials) => (
      Promise.resolve(
        credentials.email === "second@example.com"
          ? secondCustomerSession
          : customerSession
      )
    ));

    cartService.getCart
      .mockResolvedValueOnce(firstCustomerCart)
      .mockResolvedValueOnce(secondCustomerCart);

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    await waitFor(() => {
      expect(screen.getByTestId("item-count")).toHaveTextContent("2");
    });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(screen.getByTestId("item-count")).toHaveTextContent("0");
    });

    await user.click(
      screen.getByRole("button", { name: "Login second customer" })
    );

    await waitFor(() => {
      expect(screen.getByTestId("item-count")).toHaveTextContent("5");
    });

    expect(cartService.getCart).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("cart-items")).toHaveTextContent("1");
  });

  it("ignores a delayed cart response from a previous customer", async () => {
    let resolveFirstCart;

    const firstCustomerCartRequest = new Promise((resolve) => {
      resolveFirstCart = resolve;
    });

    const staleFirstCustomerCart = {
      items: [
        {
          product: { _id: "product-old", name: "Old customer product" },
          productId: "product-old",
          quantity: 99,
        },
      ],
      subtotals: [],
    };

    const secondCustomerCart = {
      items: [
        {
          product: { _id: "product-new", name: "New customer product" },
          productId: "product-new",
          quantity: 5,
        },
      ],
      subtotals: [],
    };

    authService.login.mockImplementation((credentials) => (
      Promise.resolve(
        credentials.email === "second@example.com"
          ? secondCustomerSession
          : customerSession
      )
    ));

    cartService.getCart
      .mockReturnValueOnce(firstCustomerCartRequest)
      .mockResolvedValueOnce(secondCustomerCart);

    const user = userEvent.setup();
    renderProviders();

    await user.click(screen.getByRole("button", { name: "Login customer" }));

    await waitFor(() => {
      expect(cartService.getCart).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await user.click(
      screen.getByRole("button", { name: "Login second customer" })
    );

    await waitFor(() => {
      expect(cartService.getCart).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("item-count")).toHaveTextContent("5");
    });

    await act(async () => {
      resolveFirstCart(staleFirstCustomerCart);
      await firstCustomerCartRequest;
    });

    expect(screen.getByTestId("item-count")).toHaveTextContent("5");
    expect(screen.getByTestId("cart-items")).toHaveTextContent("1");
  });
});