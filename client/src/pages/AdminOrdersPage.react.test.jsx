import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const { mockUseAuth, mockGetManagedOrders } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockGetManagedOrders: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: mockUseAuth,
}));

vi.mock("../features/orders/orderService", () => ({
  default: {
    getManagedOrders: mockGetManagedOrders,
  },
}));

import AdminOrdersPage from "./AdminOrdersPage.jsx";

const staffUser = {
  id: "staff-123",
  firstName: "Staff",
  lastName: "Member",
  email: "staff@example.com",
  role: "staff",
};

const adminUser = {
  id: "admin-123",
  firstName: "Admin",
  lastName: "Member",
  email: "admin@example.com",
  role: "admin",
};

const customerUser = {
  id: "customer-123",
  firstName: "Customer",
  lastName: "Member",
  email: "customer@example.com",
  role: "customer",
};

const createOrder = (overrides = {}) => ({
  _id: "order-123",
  status: "pending",
  paymentStatus: "pending",
  createdAt: "2026-12-20T10:30:00.000Z",
  customer: {
    firstName: "Amina",
    lastName: "Yusuf",
    email: "amina@example.com",
  },
  items: [
    {
      product: "product-1",
      name: "Laptop",
      quantity: 2,
      price: 250000,
    },
    {
      product: "product-2",
      name: "Mouse",
      quantity: 1,
      price: 15000,
    },
  ],
  totalsByCurrency: [
    {
      currency: "XOF",
      amount: 515000,
    },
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

const createResult = (orders = [createOrder()], pagination = {}) => ({
  orders,
  pagination: createPagination(pagination),
});

function LocationProbe() {
  const location = useLocation();

  return (
    <output data-testid="current-location">
      {location.pathname}
    </output>
  );
}

function renderPage(initialEntries = ["/manage/orders"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/manage/orders" element={<AdminOrdersPage />} />
        <Route
          path="/manage/orders/:orderId"
          element={<LocationProbe />}
        />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminOrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: staffUser,
    });

    mockGetManagedOrders.mockResolvedValue(createResult());
  });

  afterEach(() => {
    cleanup();
  });

  it("displays an authentication loading state", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      user: null,
    });

    renderPage();

    expect(screen.getByText("Checking your account...")).toBeInTheDocument();
    expect(mockGetManagedOrders).not.toHaveBeenCalled();
  });

  it("requires an authenticated staff or administrator account", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Staff access required",
    })).toBeInTheDocument();

    expect(screen.getByRole("link", {
      name: "Sign in",
    })).toHaveAttribute("href", "/login");

    expect(mockGetManagedOrders).not.toHaveBeenCalled();
  });

  it("denies customer accounts access to order management", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: customerUser,
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Staff access required",
    })).toBeInTheDocument();

    expect(mockGetManagedOrders).not.toHaveBeenCalled();
  });

  it("allows an administrator to access order management", async () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: adminUser,
    });

    renderPage();

    expect(screen.getByRole("heading", {
      name: "Order management",
    })).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenCalledWith(1, 10, undefined);
    });
  });

  it("displays a loading state while retrieving orders", () => {
    mockGetManagedOrders.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading orders...");
  });

  it("loads the first page with the default page size and no status filter", async () => {
    renderPage();

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenCalledWith(1, 10, undefined);
    });
  });

  it("displays order, customer, payment, item count, and currency totals", async () => {
    renderPage();

    expect(await screen.findByText("order-123")).toBeInTheDocument();
    expect(screen.getByText("Amina Yusuf")).toBeInTheDocument();
    expect(screen.getByText("amina@example.com")).toBeInTheDocument();
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    expect(screen.getByText("Payment: pending")).toBeInTheDocument();
    expect(screen.getByText("3 items")).toBeInTheDocument();
    expect(screen.getByText("XOF")).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent.replace(/\s+/g, " ").trim() === "1 order found")).toBeInTheDocument();

    expect(screen.getByRole("link", {
      name: "Manage order",
    })).toHaveAttribute("href", "/manage/orders/order-123");
  });

  it("displays a singular item count for an order containing one item", async () => {
    mockGetManagedOrders.mockResolvedValue(
      createResult([
        createOrder({
          items: [{ product: "product-1", quantity: 1 }],
        }),
      ]),
    );

    renderPage();

    expect(await screen.findByText("1 item")).toBeInTheDocument();
  });

  it("uses fallback text when customer information is unavailable", async () => {
    mockGetManagedOrders.mockResolvedValue(
      createResult([
        createOrder({
          customer: {},
        }),
      ]),
    );

    renderPage();

    expect(
      await screen.findByText("Customer information unavailable"),
    ).toBeInTheDocument();

    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("displays an empty state when there are no orders", async () => {
    mockGetManagedOrders.mockResolvedValue(
      createResult([], {
        total: 0,
        pages: 0,
      }),
    );

    renderPage();

    expect(await screen.findByRole("heading", {
      name: "No orders found",
    })).toBeInTheDocument();

    expect(
      screen.getByText("Customer orders will appear here when they are placed."),
    ).toBeInTheDocument();
  });

  it("filters orders by status and requests the first page", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByText("order-123");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by status" }),
      "pending",
    );

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenLastCalledWith(
        1,
        10,
        "pending",
      );
    });
  });

  it("shows a status-specific empty message when the filtered result is empty", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders.mockImplementation(async (_page, _limit, selectedStatus) => {
      if (selectedStatus) {
        return createResult([], {
          total: 0,
          pages: 0,
        });
      }

      return createResult([createOrder()], {
        total: 1,
        pages: 1,
      });
    });

    renderPage();

    await screen.findByText("order-123");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by status" }),
      "cancelled",
    );

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenLastCalledWith(
        1,
        10,
        "cancelled",
      );
    });

    expect(
      await screen.findByText("There are currently no cancelled orders."),
    ).toBeInTheDocument();
  });

  it("displays an error and retries a failed request", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders
      .mockRejectedValueOnce({
        response: {
          data: {
            message: "Unable to retrieve orders.",
          },
        },
      })
      .mockResolvedValueOnce(createResult());

    renderPage();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Unable to retrieve orders.");

    await user.click(screen.getByRole("button", {
      name: "Try again",
    }));

    expect(await screen.findByText("order-123")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenCalledTimes(2);
    });
  });

  it("uses a fallback message when an API error has no message", async () => {
    mockGetManagedOrders.mockRejectedValueOnce(new Error("Network failure"));

    renderPage();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We could not retrieve the orders. Please try again.",
    );
  });

  it("displays pagination when multiple pages are available", async () => {
    mockGetManagedOrders.mockResolvedValue(
      createResult([createOrder()], {
        page: 1,
        total: 21,
        pages: 3,
      }),
    );

    renderPage();

    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();

    expect(screen.getByRole("button", {
      name: "Previous",
    })).toBeDisabled();

    expect(screen.getByRole("button", {
      name: "Next",
    })).toBeEnabled();
  });

  it("loads the next page when the Next button is clicked", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders.mockImplementation(async (page) =>
      createResult(
        [createOrder({ _id: `order-page-${page}` })],
        {
          page,
          total: 21,
          pages: 3,
        },
      ),
    );

    renderPage();

    await screen.findByText("order-page-1");

    await user.click(screen.getByRole("button", {
      name: "Next",
    }));

    expect(await screen.findByText("order-page-2")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenLastCalledWith(
        2,
        10,
        undefined,
      );
    });
  });

  it("loads the previous page when the Previous button is clicked", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders.mockImplementation(async (page) =>
      createResult(
        [createOrder({ _id: `order-page-${page}` })],
        {
          page,
          total: 21,
          pages: 3,
        },
      ),
    );

    renderPage();

    await screen.findByText("order-page-1");

    await user.click(screen.getByRole("button", {
      name: "Next",
    }));

    await screen.findByText("order-page-2");

    await user.click(screen.getByRole("button", {
      name: "Previous",
    }));

    expect(await screen.findByText("order-page-1")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenLastCalledWith(
        1,
        10,
        undefined,
      );
    });
  });

  it("resets pagination to page one when the status filter changes", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders.mockImplementation(async (page) =>
      createResult(
        [createOrder({ _id: `order-page-${page}` })],
        {
          page,
          total: 21,
          pages: 3,
        },
      ),
    );

    renderPage();

    await screen.findByText("order-page-1");

    await user.click(screen.getByRole("button", {
      name: "Next",
    }));

    await screen.findByText("order-page-2");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by status" }),
      "shipped",
    );

    await waitFor(() => {
      expect(mockGetManagedOrders).toHaveBeenLastCalledWith(
        1,
        10,
        "shipped",
      );
    });

    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();
  });

  it("navigates to the encoded order management URL", async () => {
    const user = userEvent.setup();

    mockGetManagedOrders.mockResolvedValue(
      createResult([
        createOrder({
          _id: "order/with/slashes",
        }),
      ]),
    );

    renderPage();

    await screen.findByText("order/with/slashes");

    await user.click(screen.getByRole("link", {
      name: "Manage order",
    }));

    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/manage/orders/order%2Fwith%2Fslashes",
    );
  });
});
