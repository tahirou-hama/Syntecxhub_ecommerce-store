import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { useAuth } from "../context/useAuth";
import orderService from "../features/orders/orderService";
import OrderDetailsPage from "./OrderDetailsPage";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    getCustomerOrder: vi.fn(),
    cancelCustomerOrder: vi.fn(),
  },
}));

const customer = {
  id: "customer-1",
  email: "customer@example.com",
  role: "customer",
};

const createOrder = (overrides = {}) => ({
  _id: "order-123",
  status: "pending",
  paymentStatus: "pending",
  createdAt: "2026-12-30T10:00:00.000Z",
  items: [
    {
      productName: "Laptop",
      productSku: "LAP-001",
      quantity: 2,
      unitPrice: { amount: 250000, currency: "XOF" },
      lineTotal: 500000,
    },
  ],
  totalsByCurrency: [
    { currency: "XOF", amount: 500000 },
  ],
  shippingAddress: {
    recipientName: "Test Customer",
    phoneNumber: "+22790000000",
    addressLine1: "123 Test Street",
    addressLine2: "Apartment 2",
    city: "Niamey",
    region: "Niamey",
    country: "Niger",
    postalCode: "8000",
    deliveryInstructions: "Call before delivery",
  },
  ...overrides,
});

const renderPage = (initialEntry = "/orders/order-123") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetailsPage />} />
        <Route path="/orders" element={<h1>My Orders route</h1>} />
        <Route path="/login" element={<h1>Login route</h1>} />
        <Route path="/products" element={<h1>Products route</h1>} />
      </Routes>
    </MemoryRouter>,
  );

const deferred = () => {
  let resolve;
  let reject;

  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
};

describe("OrderDetailsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({
      user: customer,
      isAuthenticated: true,
      isLoading: false,
    });

    orderService.getCustomerOrder.mockResolvedValue(createOrder());
    orderService.cancelCustomerOrder.mockResolvedValue(
      createOrder({ status: "cancelled" }),
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("displays an authentication loading state", () => {
    useAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: true,
    });

    renderPage();

    expect(screen.getByText("Checking your account...")).toBeInTheDocument();
    expect(orderService.getCustomerOrder).not.toHaveBeenCalled();
  });

  it("requires a signed-in customer account", () => {
    useAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Customer account required",
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );

    expect(orderService.getCustomerOrder).not.toHaveBeenCalled();
  });

  it("denies order details access to non-customer accounts", () => {
    useAuth.mockReturnValue({
      user: { id: "staff-1", role: "admin" },
      isAuthenticated: true,
      isLoading: false,
    });

    renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Customer account required",
      }),
    ).toBeInTheDocument();

    expect(orderService.getCustomerOrder).not.toHaveBeenCalled();
  });

  it("displays a loading state while retrieving order details", () => {
    const request = deferred();

    orderService.getCustomerOrder.mockReturnValue(request.promise);

    renderPage();

    expect(screen.getByText("Loading order details...")).toBeInTheDocument();

    request.resolve(createOrder());

    return waitFor(() => {
      expect(
        screen.queryByText("Loading order details..."),
      ).not.toBeInTheDocument();
    });
  });

  it("displays order details, item snapshots, totals, and shipping information", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Your order" }),
    ).toBeInTheDocument();

    expect(screen.getByText("order-123")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Laptop")).toBeInTheDocument();
    expect(screen.getByText("SKU: LAP-001")).toBeInTheDocument();
    expect(screen.getByText("Quantity: 2")).toBeInTheDocument();

    expect(screen.getByText("Test Customer")).toBeInTheDocument();
    expect(screen.getByText("123 Test Street")).toBeInTheDocument();
    expect(screen.getByText("Apartment 2")).toBeInTheDocument();
    expect(screen.getByText("Call before delivery")).toBeInTheDocument();

    expect(screen.getByText("XOF")).toBeInTheDocument();

    expect(
      screen.getByText(/Payment is not processed online/),
    ).toBeInTheDocument();

    expect(orderService.getCustomerOrder).toHaveBeenCalledWith("order-123");
  });

  it("shows an unavailable state and allows retrying a failed order request", async () => {
    orderService.getCustomerOrder
      .mockRejectedValueOnce({
        response: {
          data: { message: "Order could not be found." },
        },
      })
      .mockResolvedValueOnce(createOrder());

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Order unavailable" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Order could not be found.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: "Your order" }),
    ).toBeInTheDocument();

    expect(orderService.getCustomerOrder).toHaveBeenCalledTimes(2);
  });

  it("does not offer cancellation for an order that is not pending", async () => {
    orderService.getCustomerOrder.mockResolvedValue(
      createOrder({ status: "processing" }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Your order" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Processing")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Cancel this order" }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Cancel order" }),
    ).not.toBeInTheDocument();
  });

  it("asks for confirmation before cancelling an order", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Cancel this order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    expect(
      screen.getByText("Are you sure you want to cancel this order?"),
    ).toBeInTheDocument();

    expect(orderService.cancelCustomerOrder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keep order" }));

    expect(
      screen.queryByText("Are you sure you want to cancel this order?"),
    ).not.toBeInTheDocument();

    expect(orderService.cancelCustomerOrder).not.toHaveBeenCalled();
  });

  it("cancels a pending order after confirmation", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Cancel this order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    expect(
      await screen.findByRole("status"),
    ).toHaveTextContent(
      "Your order has been cancelled successfully. The product inventory has been restored.",
    );

    expect(orderService.cancelCustomerOrder).toHaveBeenCalledWith("order-123");

    expect(screen.getByText("Cancelled")).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", { name: "Cancel this order" }),
    ).not.toBeInTheDocument();
  });

  it("displays an error when cancellation fails", async () => {
    orderService.cancelCustomerOrder.mockRejectedValue({
      response: {
        data: { message: "Cancellation is not permitted." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Cancel this order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Cancellation is not permitted.");

    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(orderService.cancelCustomerOrder).toHaveBeenCalledTimes(1);
  });

  it("reloads the order after a cancellation conflict", async () => {
    orderService.getCustomerOrder
      .mockResolvedValueOnce(createOrder())
      .mockResolvedValueOnce(createOrder({ status: "shipped" }));

    orderService.cancelCustomerOrder.mockRejectedValue({
      response: {
        status: 409,
        data: { message: "The order can no longer be cancelled." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Cancel this order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    await waitFor(() => {
      expect(orderService.getCustomerOrder).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText("Shipped")).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", { name: "Cancel this order" }),
    ).not.toBeInTheDocument();
  });
});
