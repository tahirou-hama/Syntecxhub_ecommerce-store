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
import AdminOrderDetailsPage from "./AdminOrderDetailsPage";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    getManagedOrder: vi.fn(),
    updateManagedOrderStatus: vi.fn(),
    cancelManagedOrder: vi.fn(),
  },
}));

const staff = {
  id: "staff-1",
  email: "staff@example.com",
  role: "staff",
};

const admin = {
  id: "admin-1",
  email: "admin@example.com",
  role: "admin",
};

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
  customer: {
    firstName: "Test",
    lastName: "Customer",
    email: "customer@example.com",
  },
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

const renderPage = (initialEntry = "/manage/orders/order-123") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/manage/orders/:orderId"
          element={<AdminOrderDetailsPage />}
        />
        <Route
          path="/manage/orders"
          element={<h1>All managed orders</h1>}
        />
        <Route path="/login" element={<h1>Login route</h1>} />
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

describe("AdminOrderDetailsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({
      user: staff,
      isAuthenticated: true,
      isLoading: false,
    });

    orderService.getManagedOrder.mockResolvedValue(createOrder());

    orderService.updateManagedOrderStatus.mockResolvedValue(
      createOrder({ status: "confirmed" }),
    );

    orderService.cancelManagedOrder.mockResolvedValue(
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
    expect(orderService.getManagedOrder).not.toHaveBeenCalled();
  });

  it("requires a signed-in staff or administrator account", () => {
    useAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Staff access required" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );

    expect(orderService.getManagedOrder).not.toHaveBeenCalled();
  });

  it("denies customer accounts access to managed order details", () => {
    useAuth.mockReturnValue({
      user: customer,
      isAuthenticated: true,
      isLoading: false,
    });

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Staff access required" }),
    ).toBeInTheDocument();

    expect(orderService.getManagedOrder).not.toHaveBeenCalled();
  });

  it("allows an administrator to access managed order details", async () => {
    useAuth.mockReturnValue({
      user: admin,
      isAuthenticated: true,
      isLoading: false,
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(orderService.getManagedOrder).toHaveBeenCalledWith("order-123");
  });

  it("displays a loading state while retrieving order details", () => {
    const request = deferred();

    orderService.getManagedOrder.mockReturnValue(request.promise);

    renderPage();

    expect(screen.getByText("Loading order details...")).toBeInTheDocument();

    request.resolve(createOrder());

    return waitFor(() => {
      expect(
        screen.queryByText("Loading order details..."),
      ).not.toBeInTheDocument();
    });
  });

  it("displays order, customer, item snapshot, totals, and shipping information", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(screen.getByText("order-123")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();

    expect(screen.getByText("Laptop")).toBeInTheDocument();
    expect(screen.getByText("SKU: LAP-001")).toBeInTheDocument();
    expect(screen.getByText("Quantity: 2")).toBeInTheDocument();

    expect(screen.getAllByText("Test Customer")).toHaveLength(2);
    expect(screen.getByText("customer@example.com")).toBeInTheDocument();

    expect(screen.getByText("123 Test Street")).toBeInTheDocument();
    expect(screen.getByText("Apartment 2")).toBeInTheDocument();
    expect(screen.getByText("Call before delivery")).toBeInTheDocument();

    expect(screen.getByText("XOF")).toBeInTheDocument();

    expect(
      screen.getByText(/Payment is not processed online/),
    ).toBeInTheDocument();

    expect(orderService.getManagedOrder).toHaveBeenCalledWith("order-123");
  });

  it("does not display the pagination seed marker as delivery instructions", async () => {
    orderService.getManagedOrder.mockResolvedValue(
      createOrder({
        shippingAddress: {
          ...createOrder().shippingAddress,
          deliveryInstructions: "ADMIN_ORDER_PAGINATION_TEST_FIXTURE",
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("ADMIN_ORDER_PAGINATION_TEST_FIXTURE"),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText("Delivery instructions:"),
    ).not.toBeInTheDocument();
  });

  it("shows an unavailable state and allows retrying a failed request", async () => {
    orderService.getManagedOrder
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
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(orderService.getManagedOrder).toHaveBeenCalledTimes(2);
  });

  it("advances a pending order to confirmed", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Mark as Confirmed" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Order status successfully updated to Confirmed.",
    );

    expect(orderService.updateManagedOrderStatus).toHaveBeenCalledWith(
      "order-123",
      "confirmed",
    );

    expect(screen.getByText("Confirmed")).toBeInTheDocument();
  });

  it("advances a confirmed order to processing", async () => {
    orderService.getManagedOrder.mockResolvedValue(
      createOrder({ status: "confirmed" }),
    );

    orderService.updateManagedOrderStatus.mockResolvedValue(
      createOrder({ status: "processing" }),
    );

    renderPage();

    expect(
      await screen.findByRole("button", { name: "Mark as Processing" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Mark as Processing" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Order status successfully updated to Processing.",
    );

    expect(orderService.updateManagedOrderStatus).toHaveBeenCalledWith(
      "order-123",
      "processing",
    );
  });

  it("does not offer a status update for a delivered order", async () => {
    orderService.getManagedOrder.mockResolvedValue(
      createOrder({ status: "delivered" }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Delivered")).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", { name: "Order actions" }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /Mark as/ }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Cancel order" }),
    ).not.toBeInTheDocument();
  });

  it("does not offer cancellation for a shipped order", async () => {
    orderService.getManagedOrder.mockResolvedValue(
      createOrder({ status: "shipped" }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Manage order" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Cancel order" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Mark as Delivered" }),
    ).toBeInTheDocument();
  });

  it("asks for confirmation before cancelling an order", async () => {
    renderPage();

    expect(
      await screen.findByRole("button", { name: "Cancel order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    expect(
      screen.getByText(/Are you sure you want to cancel this order/),
    ).toBeInTheDocument();

    expect(orderService.cancelManagedOrder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keep order" }));

    expect(
      screen.queryByText(/Are you sure you want to cancel this order/),
    ).not.toBeInTheDocument();

    expect(orderService.cancelManagedOrder).not.toHaveBeenCalled();
  });

  it("cancels an eligible order after confirmation", async () => {
    renderPage();

    expect(
      await screen.findByRole("button", { name: "Cancel order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Order cancelled successfully. The product inventory has been restored.",
    );

    expect(orderService.cancelManagedOrder).toHaveBeenCalledWith("order-123");

    expect(screen.getByText("Cancelled")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Cancel order" }),
    ).not.toBeInTheDocument();
  });

  it("displays an error when status updating fails", async () => {
    orderService.updateManagedOrderStatus.mockRejectedValue({
      response: {
        data: { message: "This status transition is not permitted." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("button", { name: "Mark as Confirmed" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Mark as Confirmed" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This status transition is not permitted.",
    );

    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("displays an error when cancellation fails", async () => {
    orderService.cancelManagedOrder.mockRejectedValue({
      response: {
        data: { message: "Cancellation is not permitted." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("button", { name: "Cancel order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cancellation is not permitted.",
    );

    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(orderService.cancelManagedOrder).toHaveBeenCalledTimes(1);
  });

  it("reloads the order after a status update conflict", async () => {
    orderService.getManagedOrder
      .mockResolvedValueOnce(createOrder())
      .mockResolvedValueOnce(createOrder({ status: "shipped" }));

    orderService.updateManagedOrderStatus.mockRejectedValue({
      response: {
        status: 409,
        data: { message: "The order has already changed." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("button", { name: "Mark as Confirmed" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Mark as Confirmed" }),
    );

    await waitFor(() => {
      expect(orderService.getManagedOrder).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText("Shipped")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Mark as Delivered" }),
    ).toBeInTheDocument();
  });

  it("reloads the order after a cancellation conflict", async () => {
    orderService.getManagedOrder
      .mockResolvedValueOnce(createOrder())
      .mockResolvedValueOnce(createOrder({ status: "shipped" }));

    orderService.cancelManagedOrder.mockRejectedValue({
      response: {
        status: 409,
        data: { message: "The order can no longer be cancelled." },
      },
    });

    renderPage();

    expect(
      await screen.findByRole("button", { name: "Cancel order" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );

    await waitFor(() => {
      expect(orderService.getManagedOrder).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText("Shipped")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Cancel order" }),
    ).not.toBeInTheDocument();
  });
});
