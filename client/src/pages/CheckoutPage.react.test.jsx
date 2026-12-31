import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const {
  useAuthMock,
  useCartMock,
  checkoutMock,
  refreshCartMock,
} = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  useCartMock: vi.fn(),
  checkoutMock: vi.fn(),
  refreshCartMock: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: useAuthMock,
}));

vi.mock("../context/useCart", () => ({
  useCart: useCartMock,
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    checkout: checkoutMock,
  },
}));

import CheckoutPage from "./CheckoutPage.jsx";

const customerAuth = {
  user: {
    id: "customer-1",
    email: "customer@example.com",
    role: "customer",
  },
  isAuthenticated: true,
  isLoading: false,
};

const availableCart = {
  items: [
    {
      product: {
        _id: "product-1",
        name: "Mechanical Keyboard",
      },
      productId: "product-1",
      quantity: 2,
      isAvailable: true,
      lineTotal: {
        amount: 100,
        currency: "USD",
      },
    },
  ],
  subtotals: [
    {
      amount: 100,
      currency: "USD",
    },
  ],
};

const validAddress = {
  recipientName: "Tahirou Hama",
  phoneNumber: "+227 90000000",
  country: "Niger",
  region: "Niamey",
  city: "Niamey",
  addressLine1: "123 Main Street",
  addressLine2: "",
  postalCode: "",
  deliveryInstructions: "",
};

function ConfirmationProbe() {
  const location = useLocation();
  const order = location.state?.order;

  return (
    <div>
      <h1>Confirmation route reached</h1>
      <p data-testid="confirmation-path">{location.pathname}</p>
      <p data-testid="confirmation-order-id">
        {order?._id || order?.id || "No order"}
      </p>
    </div>
  );
}

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={["/checkout"]}>
      <Routes>
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route
          path="/orders/:orderId/confirmation"
          element={<ConfirmationProbe />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillRequiredAddress(user, overrides = {}) {
  const address = {
    ...validAddress,
    ...overrides,
  };

  for (const [field, value] of Object.entries(address)) {
    if (value) {
      await user.type(screen.getByLabelText(
        new RegExp(
          field === "recipientName"
            ? "Recipient name"
            : field === "phoneNumber"
              ? "Phone number"
              : field === "country"
                ? "Country"
                : field === "region"
                  ? "Region"
                  : field === "city"
                    ? "City"
                    : field === "addressLine1"
                      ? "Address line 1"
                      : field === "addressLine2"
                        ? "Address line 2"
                        : field === "postalCode"
                          ? "Postal code"
                          : "Delivery instructions",
        ),
      ), value);
    }
  }
}

describe("CheckoutPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuthMock.mockReturnValue(customerAuth);

    useCartMock.mockReturnValue({
      cart: availableCart,
      itemCount: 2,
      isLoading: false,
      error: null,
      refreshCart: refreshCartMock,
    });

    checkoutMock.mockResolvedValue({
      _id: "order-123",
      status: "pending",
    });

    refreshCartMock.mockResolvedValue(availableCart);

    vi.stubGlobal("crypto", {
      randomUUID: vi
        .fn()
        .mockReturnValueOnce("checkout-key-1")
        .mockReturnValueOnce("checkout-key-2")
        .mockReturnValueOnce("checkout-key-3"),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("displays an authentication loading state", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      isLoading: true,
    });

    renderCheckout();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your account...",
    );
  });

  it("requires a signed-in customer account", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      isAuthenticated: false,
      user: null,
    });

    renderCheckout();

    expect(
      screen.getByRole("heading", { name: "Customer checkout" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Sign in" }))
      .toHaveAttribute("href", "/login");

    expect(checkoutMock).not.toHaveBeenCalled();
  });

  it("denies checkout access to non-customer accounts", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      user: {
        id: "staff-1",
        role: "hr_staff",
      },
    });

    renderCheckout();

    expect(
      screen.getByRole("heading", { name: "Customer checkout" }),
    ).toBeInTheDocument();

    expect(checkoutMock).not.toHaveBeenCalled();
  });

  it("displays a cart loading state", () => {
    useCartMock.mockReturnValue({
      cart: { items: [], subtotals: [] },
      itemCount: 0,
      isLoading: true,
      error: null,
      refreshCart: refreshCartMock,
    });

    renderCheckout();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your cart...",
    );
  });

  it("displays an empty cart state", () => {
    useCartMock.mockReturnValue({
      cart: { items: [], subtotals: [] },
      itemCount: 0,
      isLoading: false,
      error: null,
      refreshCart: refreshCartMock,
    });

    renderCheckout();

    expect(
      screen.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Browse products" }),
    ).toHaveAttribute("href", "/products");
  });

  it("renders the available cart items and currency subtotals", () => {
    renderCheckout();

    expect(
      screen.getByRole("heading", { name: "Delivery details" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Mechanical Keyboard"))
      .toBeInTheDocument();

    expect(screen.getByText("Quantity: 2"))
      .toBeInTheDocument();

    expect(screen.getByText("USD"))
      .toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Place order" }),
    ).toBeEnabled();
  });

  it("prevents checkout when a cart item is unavailable", () => {
    useCartMock.mockReturnValue({
      cart: {
        ...availableCart,
        items: [
          {
            ...availableCart.items[0],
            isAvailable: false,
          },
        ],
      },
      itemCount: 2,
      isLoading: false,
      error: null,
      refreshCart: refreshCartMock,
    });

    renderCheckout();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Some products in your cart are unavailable.",
    );

    expect(
      screen.getByRole("button", { name: "Place order" }),
    ).toBeDisabled();

    expect(checkoutMock).not.toHaveBeenCalled();
  });

  it("submits a normalized address and navigates to order confirmation", async () => {
    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user, {
      recipientName: "  Tahirou Hama  ",
      city: "  Niamey  ",
      addressLine1: "  123 Main Street  ",
    });

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    await waitFor(() => {
      expect(checkoutMock).toHaveBeenCalledTimes(1);
    });

    expect(checkoutMock).toHaveBeenCalledWith(
      {
        ...validAddress,
        recipientName: "Tahirou Hama",
        city: "Niamey",
        addressLine1: "123 Main Street",
      },
      "checkout-key-1",
    );

    expect(refreshCartMock).toHaveBeenCalledTimes(1);

    expect(
      await screen.findByRole("heading", {
        name: "Confirmation route reached",
      }),
    ).toBeInTheDocument();

    expect(screen.getByTestId("confirmation-path"))
      .toHaveTextContent("/orders/order-123/confirmation");

    expect(screen.getByTestId("confirmation-order-id"))
      .toHaveTextContent("order-123");
  });

  it("displays an API error when checkout fails", async () => {
    checkoutMock.mockRejectedValueOnce({
      response: {
        data: {
          message: "Insufficient stock",
        },
      },
    });

    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user);

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Insufficient stock");

    expect(checkoutMock).toHaveBeenCalledTimes(1);
    expect(refreshCartMock).not.toHaveBeenCalled();
  });

  it("reuses the idempotency key when retrying an unchanged checkout", async () => {
    checkoutMock
      .mockRejectedValueOnce(new Error("Temporary network error"))
      .mockResolvedValueOnce({
        _id: "order-456",
      });

    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user);

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Temporary network error");

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    await waitFor(() => {
      expect(checkoutMock).toHaveBeenCalledTimes(2);
    });

    expect(checkoutMock.mock.calls[0][1]).toBe("checkout-key-1");
    expect(checkoutMock.mock.calls[1][1]).toBe("checkout-key-1");
  });

  it("generates a new idempotency key when the address changes", async () => {
    checkoutMock
      .mockRejectedValueOnce(new Error("Temporary network error"))
      .mockResolvedValueOnce({
        _id: "order-789",
      });

    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user);

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Temporary network error");

    const cityInput = screen.getByLabelText("City *");

    await user.clear(cityInput);
    await user.type(cityInput, "Dosso");

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    await waitFor(() => {
      expect(checkoutMock).toHaveBeenCalledTimes(2);
    });

    expect(checkoutMock.mock.calls[0][1]).toBe("checkout-key-1");
    expect(checkoutMock.mock.calls[1][1]).toBe("checkout-key-2");

    expect(checkoutMock.mock.calls[1][0].city).toBe("Dosso");
  });

  it("does not submit a second checkout while the first request is pending", async () => {
    let resolveCheckout;

    checkoutMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCheckout = resolve;
      }),
    );

    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user);

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    expect(
      await screen.findByRole("button", {
        name: "Placing your order...",
      }),
    ).toBeDisabled();

    expect(checkoutMock).toHaveBeenCalledTimes(1);

    await actResolveCheckout(resolveCheckout);

    expect(
      await screen.findByRole("heading", {
        name: "Confirmation route reached",
      }),
    ).toBeInTheDocument();

    expect(checkoutMock).toHaveBeenCalledTimes(1);
  });

  it("displays an error when the response does not contain an order ID", async () => {
    checkoutMock.mockResolvedValueOnce({
      status: "pending",
    });

    const user = userEvent.setup();

    renderCheckout();

    await fillRequiredAddress(user);

    await user.click(
      screen.getByRole("button", { name: "Place order" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your order may have been placed, but its confirmation details could not be retrieved.",
    );

    expect(refreshCartMock).not.toHaveBeenCalled();
  });
});

async function actResolveCheckout(resolveCheckout) {
  const { act } = await import("@testing-library/react");

  await act(async () => {
    resolveCheckout({
      _id: "order-pending-test",
    });
  });
}
