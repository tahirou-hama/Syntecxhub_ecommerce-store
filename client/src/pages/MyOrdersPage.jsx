import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronLeft, ChevronRight, Package } from "lucide-react";
import { useAuth } from "../context/useAuth";
import orderService from "../features/orders/orderService";
import { formatPrice } from "../utils/formatPrice";
import "./MyOrdersPage.css";

const ORDERS_PER_PAGE = 10;

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const formatOrderDate = (dateValue) => {
  if (!dateValue) {
    return "Date unavailable";
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

function MyOrdersPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: ORDERS_PER_PAGE,
    total: 0,
    pages: 0,
  });
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const isCustomer = isAuthenticated && user?.role === "customer";

  useEffect(() => {
    if (isAuthLoading || !isCustomer) {
      return undefined;
    }

    let isCurrentRequest = true;

    const loadOrders = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await orderService.getCustomerOrders(
          page,
          ORDERS_PER_PAGE,
        );

        if (isCurrentRequest) {
          setOrders(result.orders);
          setPagination(result.pagination);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setError(
            requestError.response?.data?.message ||
              "We could not retrieve your orders. Please try again.",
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
  }, [isAuthLoading, isCustomer, page, reloadCount]);

  if (isAuthLoading) {
    return (
      <main className="my-orders-page">
        <p className="my-orders-message">Checking your account...</p>
      </main>
    );
  }

  if (!isCustomer) {
    return (
      <main className="my-orders-page">
        <section className="my-orders-message">
          <AlertCircle size={28} />
          <h1>Customer account required</h1>
          <p>Sign in with a customer account to view your order history.</p>
          <Link className="button button-primary" to="/login">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="my-orders-page">
      <header className="my-orders-heading">
        <p className="eyebrow">Your account</p>
        <h1>My Orders</h1>
        <p>Review your purchases and track their current status.</p>
      </header>

      {error && (
        <section className="my-orders-message my-orders-error" role="alert">
          <AlertCircle size={26} />
          <h2>Unable to load your orders</h2>
          <p>{error}</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => setReloadCount((count) => count + 1)}
          >
            Try again
          </button>
        </section>
      )}

      {isLoading && !error && (
        <p className="my-orders-message">Loading your orders...</p>
      )}

      {!isLoading && !error && orders.length === 0 && (
        <section className="my-orders-message my-orders-empty">
          <Package size={34} />
          <h2>No orders yet</h2>
          <p>Your purchases will appear here after you place an order.</p>
          <Link className="button button-primary" to="/products">
            Explore products
          </Link>
        </section>
      )}

      {!isLoading && !error && orders.length > 0 && (
        <>
          <div className="my-orders-summary">
            <span>
              {pagination.total}{" "}
              {pagination.total === 1 ? "order" : "orders"} found
            </span>
            <span>
              Page {pagination.page} of {Math.max(pagination.pages, 1)}
            </span>
          </div>

          <section className="my-orders-list" aria-label="Your orders">
            {orders.map((order) => {
              const orderReference = order._id || order.id;
              const itemCount = (order.items || []).reduce(
                (total, item) => total + item.quantity,
                0,
              );

              return (
                <article className="my-order-card" key={orderReference}>
                  <div className="my-order-card-header">
                    <div className="my-order-reference">
                      <span className="my-order-label">Order reference</span>
                      <strong>{orderReference}</strong>
                    </div>

                    <span
                      className={`my-order-status my-order-status-${order.status}`}
                    >
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>

                  <div className="my-order-meta">
                    <span>Placed {formatOrderDate(order.createdAt)}</span>
                    <span>
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </span>
                  </div>

                  <div className="my-order-card-footer">
                    <div className="my-order-totals">
                      {order.totalsByCurrency?.map((total) => (
                        <div
                          className="my-order-total"
                          key={total.currency}
                        >
                          <span>{total.currency}</span>
                          <strong>
                            {formatPrice(total.amount, total.currency)}
                          </strong>
                        </div>
                      ))}
                    </div>

                    <Link
                      className="button button-secondary"
                      to={`/orders/${encodeURIComponent(orderReference)}`}
                    >
                      View details
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>

          {pagination.pages > 1 && (
            <nav className="my-orders-pagination" aria-label="Order pages">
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

export default MyOrdersPage;
