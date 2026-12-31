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
import MyOrdersPage from "./MyOrdersPage";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    getCustomerOrders: vi.fn(),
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
  createdAt: "2026-12-30T10:00:00.000Z",
  items: [
    { productName: "Laptop", quantity: 2 },
    { productName: "Mouse", quantity: 1 },
  ],
  totalsByCurrency: [
    { currency: "XOF", amount: 25000 },
  ],
  ...overrides,
});

const createPagination = (overrides = {}) => ({
  page: 1,
  limit: 10,
  total: 1,
  pages: 1,
  ...overrides,
});

const createResult = (orders = [], pagination = {}) => ({
  orders,
  pagination: createPagination(pagination),
});

const renderPage = (initialEntry = "/orders") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/orders" element={<MyOrdersPage />} />
        <Route
          path="/orders/:orderId"
          element={<h1>Order details route</h1>}
        />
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

describe("MyOrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({
      user: customer,
      isAuthenticated: true,
      isLoading: false,
    });

    orderService.getCustomerOrders.mockResolvedValue(createResult());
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
    expect(orderService.getCustomerOrders).not.toHaveBeenCalled();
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

    expect(orderService.getCustomerOrders).not.toHaveBeenCalled();
  });

  it("denies order history access to non-customer accounts", () => {
    useAuth.mockReturnValue({
      user: { id: "admin-1", role: "admin" },
      isAuthenticated: true,
      isLoading: false,
    });

    renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Customer account required",
      }),
    ).toBeInTheDocument();

    expect(orderService.getCustomerOrders).not.toHaveBeenCalled();
  });

  it("displays a loading state while retrieving orders", () => {
    const request = deferred();

    orderService.getCustomerOrders.mockReturnValue(request.promise);

    renderPage();

    expect(screen.getByText("Loading your orders...")).toBeInTheDocument();

    request.resolve(createResult());

    return waitFor(() => {
      expect(
        screen.queryByText("Loading your orders..."),
      ).not.toBeInTheDocument();
    });
  });

  it("displays an empty state when the customer has no orders", async () => {
    orderService.getCustomerOrders.mockResolvedValue(
      createResult([], { total: 0, pages: 0 }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "No orders yet" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Explore products" }),
    ).toHaveAttribute("href", "/products");
  });

  it("displays order information, item counts, status, and totals", async () => {
    orderService.getCustomerOrders.mockResolvedValue(
      createResult(
        [
          createOrder({
            totalsByCurrency: [
              { currency: "XOF", amount: 25000 },
              { currency: "USD", amount: 40 },
            ],
          }),
        ],
        { total: 1, pages: 1 },
      ),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "My Orders" }),
    ).toBeInTheDocument();

    expect(screen.getByText("order-123")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("3 items")).toBeInTheDocument();

    expect(screen.getByText("1 order found")).toBeInTheDocument();

    expect(screen.getByText("XOF")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute(
      "href",
      "/orders/order-123",
    );
  });

  it("uses the order ID when the order reference contains an ID with special characters", async () => {
    orderService.getCustomerOrders.mockResolvedValue(
      createResult([
        createOrder({
          _id: "order/123",
        }),
      ]),
    );

    renderPage();

    expect(await screen.findByText("order/123")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute(
      "href",
      "/orders/order%2F123",
    );
  });

  it("loads the next and previous order-history pages", async () => {
    orderService.getCustomerOrders
      .mockResolvedValueOnce(
        createResult([createOrder()], {
          page: 1,
          total: 15,
          pages: 2,
        }),
      )
      .mockResolvedValueOnce(
        createResult(
          [createOrder({ _id: "order-456", status: "shipped" })],
          {
            page: 2,
            total: 15,
            pages: 2,
          },
        ),
      )
      .mockResolvedValueOnce(
        createResult([createOrder()], {
          page: 1,
          total: 15,
          pages: 2,
        }),
      );

    renderPage();

    expect(await screen.findByText("order-123")).toBeInTheDocument();

    expect(orderService.getCustomerOrders).toHaveBeenNthCalledWith(1, 1, 10);

    const previousButton = screen.getByRole("button", { name: /previous/i });
    const nextButton = screen.getByRole("button", { name: /next/i });

    expect(previousButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    fireEvent.click(nextButton);

    expect(await screen.findByText("order-456")).toBeInTheDocument();

    expect(orderService.getCustomerOrders).toHaveBeenNthCalledWith(2, 2, 10);

    expect(
      screen.getByRole("button", { name: /previous/i }),
    ).toBeEnabled();

    expect(
      screen.getByRole("button", { name: /next/i }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /previous/i }));

    await waitFor(() => {
      expect(orderService.getCustomerOrders).toHaveBeenNthCalledWith(3, 1, 10);
    });

    expect(await screen.findByText("order-123")).toBeInTheDocument();
  });

  it("displays an error and allows the customer to retry", async () => {
    orderService.getCustomerOrders
      .mockRejectedValueOnce({
        response: {
          data: { message: "Unable to connect to the server." },
        },
      })
      .mockResolvedValueOnce(
        createResult([createOrder()]),
      );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load your orders",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Unable to connect to the server."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("order-123")).toBeInTheDocument();

    expect(orderService.getCustomerOrders).toHaveBeenCalledTimes(2);
  });

  it("ignores a delayed response from an outdated page request", async () => {
    const firstRequest = deferred();

    orderService.getCustomerOrders
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce(
        createResult(
          [createOrder({ _id: "order-page-2" })],
          {
            page: 2,
            total: 15,
            pages: 2,
          },
        ),
      );

    const { unmount } = renderPage();

    expect(screen.getByText("Loading your orders...")).toBeInTheDocument();

    // Unmounting invalidates the pending request.
    unmount();

    firstRequest.resolve(
      createResult([createOrder({ _id: "outdated-order" })]),
    );

    await waitFor(() => {
      expect(orderService.getCustomerOrders).toHaveBeenCalledTimes(1);
    });
  });
});
