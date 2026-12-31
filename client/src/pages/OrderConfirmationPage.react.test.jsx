import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
} from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { useAuthMock, getCustomerOrderMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  getCustomerOrderMock: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: useAuthMock,
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    getCustomerOrder: getCustomerOrderMock,
  },
}));

import OrderConfirmationPage from "./OrderConfirmationPage.jsx";

const customerAuth = {
  user: {
    id: "customer-1",
    email: "customer@example.com",
    role: "customer",
  },
  isAuthenticated: true,
  isLoading: false,
};

const sampleOrder = {
  _id: "order-123",
  status: "confirmed",
  paymentStatus: "pending",
  items: [
    {
      product: "product-1",
      productName: "Mechanical Keyboard",
      productSku: "KEYBOARD-001",
      quantity: 2,
      unitPrice: {
        amount: 129900,
        currency: "XOF",
      },
      lineTotal: 259800,
    },
  ],
  totalsByCurrency: [
    {
      currency: "XOF",
      amount: 259800,
    },
  ],
  shippingAddress: {
    recipientName: "Tahirou Hama",
    phoneNumber: "+227 90000000",
    addressLine1: "123 Main Street",
    addressLine2: "Near the central market",
    city: "Niamey",
    region: "Niamey",
    country: "Niger",
    postalCode: "8000",
    deliveryInstructions: "Call before delivery",
  },
};

function renderConfirmation(initialPath = "/orders/order-123/confirmation") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/orders/:orderId/confirmation"
          element={
            <>
              <Link to="/orders/order-456/confirmation">
                Switch order
              </Link>
              <OrderConfirmationPage />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

function createDeferredPromise() {
  let resolve;
  let reject;

  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

describe("OrderConfirmationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuthMock.mockReturnValue(customerAuth);
    getCustomerOrderMock.mockResolvedValue(sampleOrder);
  });

  afterEach(() => {
    cleanup();
  });

  it("displays an authentication loading state", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      isLoading: true,
    });

    renderConfirmation();

    expect(screen.getByText("Checking your account..."))
      .toBeInTheDocument();

    expect(getCustomerOrderMock).not.toHaveBeenCalled();
  });

  it("requires a signed-in customer account", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      isAuthenticated: false,
      user: null,
    });

    renderConfirmation();

    expect(
      screen.getByRole("heading", {
        name: "Customer access required",
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Sign in" }))
      .toHaveAttribute("href", "/login");

    expect(getCustomerOrderMock).not.toHaveBeenCalled();
  });

  it("denies access to non-customer accounts", () => {
    useAuthMock.mockReturnValue({
      ...customerAuth,
      user: {
        id: "staff-1",
        role: "hr_staff",
      },
    });

    renderConfirmation();

    expect(
      screen.getByRole("heading", {
        name: "Customer access required",
      }),
    ).toBeInTheDocument();

    expect(getCustomerOrderMock).not.toHaveBeenCalled();
  });

  it("displays a loading state while retrieving the order", () => {
    getCustomerOrderMock.mockReturnValue(new Promise(() => {}));

    renderConfirmation();

    expect(
      screen.getByText("Loading your order details..."),
    ).toBeInTheDocument();

    expect(getCustomerOrderMock)
      .toHaveBeenCalledWith("order-123");
  });

  it("renders the order reference, statuses, items, totals, and shipping information", async () => {
    renderConfirmation();

    expect(
      await screen.findByRole("heading", {
        name: "Thank you for your order!",
      }),
    ).toBeInTheDocument();

    expect(screen.getByText("order-123")).toBeInTheDocument();
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Items ordered" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Mechanical Keyboard"))
      .toBeInTheDocument();

    expect(screen.getByText("SKU: KEYBOARD-001"))
      .toBeInTheDocument();

    expect(screen.getByText("Quantity: 2"))
      .toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Order totals" }),
    ).toBeInTheDocument();

    expect(screen.getByText("XOF total"))
      .toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Shipping information",
      }),
    ).toBeInTheDocument();

    expect(screen.getByText("Tahirou Hama"))
      .toBeInTheDocument();

    expect(screen.getByText("+227 90000000"))
      .toBeInTheDocument();

    expect(screen.getByText("123 Main Street"))
      .toBeInTheDocument();

    expect(screen.getByText("Near the central market"))
      .toBeInTheDocument();

    expect(screen.getByText("Niamey, Niamey"))
      .toBeInTheDocument();

    expect(screen.getByText("Niger"))
      .toBeInTheDocument();

    expect(screen.getByText("Postal code: 8000"))
      .toBeInTheDocument();

    expect(
      screen.getByText("Delivery instructions: Call before delivery"),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/no payment has been collected/i),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Continue shopping" }),
    ).toHaveAttribute("href", "/products");

    expect(getCustomerOrderMock)
      .toHaveBeenCalledWith("order-123");
  });

  it("uses the route order ID when the returned order has no ID", async () => {
    getCustomerOrderMock.mockResolvedValueOnce({
      ...sampleOrder,
      _id: undefined,
      id: undefined,
    });

    renderConfirmation("/orders/route-order-789/confirmation");

    expect(await screen.findByText("route-order-789"))
      .toBeInTheDocument();

    expect(getCustomerOrderMock)
      .toHaveBeenCalledWith("route-order-789");
  });

  it("uses pending as the default payment status", async () => {
    getCustomerOrderMock.mockResolvedValueOnce({
      ...sampleOrder,
      paymentStatus: undefined,
    });

    renderConfirmation();

    expect(await screen.findByText("pending"))
      .toBeInTheDocument();
  });

  it("displays the API error when order retrieval fails", async () => {
    getCustomerOrderMock.mockRejectedValueOnce({
      response: {
        data: {
          message: "You do not have access to this order.",
        },
      },
    });

    renderConfirmation();

    expect(
      await screen.findByRole("heading", {
        name: "Order details unavailable",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("You do not have access to this order."),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Continue shopping" }),
    ).toHaveAttribute("href", "/products");
  });

  it("displays a fallback message when the order does not exist", async () => {
    getCustomerOrderMock.mockResolvedValueOnce(null);

    renderConfirmation();

    expect(
      await screen.findByRole("heading", {
        name: "Order details unavailable",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("We could not find this order."),
    ).toBeInTheDocument();
  });

  it("ignores an earlier order response after the customer switches orders", async () => {
    const firstRequest = createDeferredPromise();
    const secondRequest = createDeferredPromise();

    getCustomerOrderMock
      .mockReturnValueOnce(firstRequest.promise)
      .mockReturnValueOnce(secondRequest.promise);

    const user = userEvent.setup();

    renderConfirmation();

    expect(getCustomerOrderMock)
      .toHaveBeenCalledWith("order-123");

    await user.click(
      screen.getByRole("link", { name: "Switch order" }),
    );

    expect(getCustomerOrderMock)
      .toHaveBeenLastCalledWith("order-456");

    await act(async () => {
      secondRequest.resolve({
        ...sampleOrder,
        _id: "order-456",
        status: "shipped",
        items: [],
        totalsByCurrency: [],
      });
    });

    expect(await screen.findByText("order-456"))
      .toBeInTheDocument();

    expect(screen.getByText("Shipped"))
      .toBeInTheDocument();

    await act(async () => {
      firstRequest.resolve({
        ...sampleOrder,
        _id: "order-123",
        status: "confirmed",
      });
    });

    await waitFor(() => {
      expect(screen.getByText("order-456"))
        .toBeInTheDocument();
    });

    expect(screen.queryByText("order-123"))
      .not.toBeInTheDocument();

    expect(screen.getByText("Shipped"))
      .toBeInTheDocument();

    expect(getCustomerOrderMock).toHaveBeenCalledTimes(2);
  });
});
