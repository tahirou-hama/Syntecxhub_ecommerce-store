import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronLeft, ChevronRight, Package } from "lucide-react";
import { useAuth } from "../context/useAuth";
import orderService from "../features/orders/orderService";
import { formatPrice } from "../utils/formatPrice";
import "./AdminOrdersPage.css";

const PAGE_SIZE = 10;

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const formatOrderDate = (dateValue) => {
  if (!dateValue) return "Date unavailable";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

function AdminOrdersPage() {
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    pages: 0,
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  const canManageOrders =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  useEffect(() => {
    if (isAuthLoading || !canManageOrders) return undefined;

    let isCurrentRequest = true;

    const loadOrders = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await orderService.getManagedOrders(
          page,
          PAGE_SIZE,
          status || undefined,
        );

        if (isCurrentRequest) {
          setOrders(result.orders);
          setPagination(result.pagination);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setOrders([]);
          setError(
            requestError.response?.data?.message ||
              "We could not retrieve the orders. Please try again.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadOrders();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageOrders, page, status, reloadCount]);

  const handleStatusChange = (event) => {
    setStatus(event.target.value);
    setPage(1);
  };

  if (isAuthLoading) {
    return (
      <main className="admin-orders-page">
        <p className="admin-orders-message">Checking your account...</p>
      </main>
    );
  }

  if (!canManageOrders) {
    return (
      <main className="admin-orders-page">
        <section className="admin-orders-message">
          <AlertCircle size={30} />
          <h1>Staff access required</h1>
          <p>
            Sign in with an authorized staff or administrator account to
            manage orders.
          </p>
          <Link to="/login" className="button button-primary">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-orders-page">
      <header className="admin-orders-heading">
        <div>
          <p className="eyebrow">Store administration</p>
          <h1>Order management</h1>
          <p>
            Review customer orders, monitor their progress, and manage
            fulfillment.
          </p>
        </div>

        <div className="admin-orders-heading-icon" aria-hidden="true">
          <Package size={28} />
        </div>
      </header>

      <section className="admin-orders-toolbar">
        <div>
          <label htmlFor="admin-order-status">Filter by status</label>
          <select
            id="admin-order-status"
            value={status}
            onChange={handleStatusChange}
            disabled={isLoading && orders.length === 0}
          >
            <option value="">All orders</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <p>
          {pagination.total}{" "}
          {pagination.total === 1 ? "order" : "orders"} found
        </p>
      </section>

      {error && (
        <div className="admin-orders-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadCount((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="admin-orders-state" role="status">
          Loading orders...
        </div>
      ) : orders.length === 0 ? (
        <section className="admin-orders-empty">
          <Package size={32} />
          <h2>No orders found</h2>
          <p>
            {status
              ? `There are currently no ${STATUS_LABELS[status]?.toLowerCase()} orders.`
              : "Customer orders will appear here when they are placed."}
          </p>
        </section>
      ) : (
        <>
          <section className="admin-orders-list" aria-label="Orders">
            {orders.map((order) => {
              const orderReference = order._id;
              const customer = order.customer || {};
              const itemCount = (order.items || []).reduce(
                (total, item) => total + item.quantity,
                0,
              );

              return (
                <article className="admin-order-card" key={orderReference}>
                  <div className="admin-order-card-header">
                    <div className="admin-order-reference">
                      <span>Order reference</span>
                      <strong>{orderReference}</strong>
                    </div>

                    <span
                      className={`admin-order-status admin-order-status-${order.status}`}
                    >
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>

                  <div className="admin-order-customer">
                    <div>
                      <span>Customer</span>
                      <strong>
                        {[customer.firstName, customer.lastName]
                          .filter(Boolean)
                          .join(" ") || "Customer information unavailable"}
                      </strong>
                    </div>

                    <div>
                      <span>Email</span>
                      <strong>{customer.email || "Unavailable"}</strong>
                    </div>
                  </div>

                  <div className="admin-order-meta">
                    <span>Placed {formatOrderDate(order.createdAt)}</span>
                    <span>
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </span>
                    <span>
                      Payment: {order.paymentStatus || "Pending"}
                    </span>
                  </div>

                  <div className="admin-order-card-footer">
                    <div className="admin-order-totals">
                      {(order.totalsByCurrency || []).map((total) => (
                        <div key={total.currency}>
                          <span>{total.currency}</span>
                          <strong>
                            {formatPrice(total.amount, total.currency)}
                          </strong>
                        </div>
                      ))}
                    </div>

                    <Link
                      className="button button-secondary"
                      to={`/manage/orders/${encodeURIComponent(orderReference)}`}
                    >
                      Manage order
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>

          {pagination.pages > 1 && (
            <nav
              className="admin-orders-pagination"
              aria-label="Order pages"
            >
              <button
                type="button"
                className="button button-secondary"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((currentPage) => currentPage - 1)}
              >
                <ChevronLeft size={18} />
                Previous
              </button>

              <span>
                Page {pagination.page} of {pagination.pages}
              </span>

              <button
                type="button"
                className="button button-secondary"
                disabled={page >= pagination.pages || isLoading}
                onClick={() => setPage((currentPage) => currentPage + 1)}
              >
                Next
                <ChevronRight size={18} />
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

export default AdminOrdersPage;