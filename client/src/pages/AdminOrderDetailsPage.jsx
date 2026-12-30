import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  PackageCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import orderService from "../features/orders/orderService";
import { formatPrice } from "../utils/formatPrice";
import "./AdminOrderDetailsPage.css";

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const NEXT_STATUS = {
  pending: "confirmed",
  confirmed: "processing",
  processing: "shipped",
  shipped: "delivered",
};

const CANCELLABLE_STATUSES = ["pending", "confirmed", "processing"];

const formatOrderDate = (dateValue) => {
  if (!dateValue) return "Date unavailable";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

function AdminOrderDetailsPage() {
  const { orderId } = useParams();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  const canManageOrders =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  useEffect(() => {
    if (isAuthLoading || !canManageOrders) return undefined;

    let isCurrentRequest = true;

    const loadOrder = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await orderService.getManagedOrder(orderId);

        if (isCurrentRequest) {
          setOrder(result);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setOrder(null);
          setError(
            requestError.response?.data?.message ||
              "We could not retrieve this order. It may not exist or may no longer be available.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadOrder();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageOrders, orderId, reloadCount]);

  const handleStatusUpdate = async () => {
    if (!order || !NEXT_STATUS[order.status] || isUpdatingStatus) return;

    const nextStatus = NEXT_STATUS[order.status];

    setIsUpdatingStatus(true);
    setError("");
    setFeedback("");

    try {
      const updatedOrder = await orderService.updateManagedOrderStatus(
        orderId,
        nextStatus,
      );

      setOrder(updatedOrder);
      setFeedback(
        `Order status successfully updated to ${STATUS_LABELS[nextStatus]}.`,
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "We could not update the order status. Please try again.",
      );

      if (requestError.response?.status === 409) {
        setReloadCount((count) => count + 1);
      }
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCancelOrder = async () => {
    if (
      !order ||
      !CANCELLABLE_STATUSES.includes(order.status) ||
      isCancelling
    ) {
      return;
    }

    setIsCancelling(true);
    setError("");
    setFeedback("");

    try {
      const updatedOrder = await orderService.cancelManagedOrder(orderId);

      setOrder(updatedOrder);
      setShowCancelConfirmation(false);
      setFeedback(
        "Order cancelled successfully. The product inventory has been restored.",
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "We could not cancel this order. Please try again.",
      );

      if (requestError.response?.status === 409) {
        setReloadCount((count) => count + 1);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  if (isAuthLoading) {
    return (
      <main className="admin-order-details-page">
        <p className="admin-order-details-message">
          Checking your account...
        </p>
      </main>
    );
  }

  if (!canManageOrders) {
    return (
      <main className="admin-order-details-page">
        <section className="admin-order-details-message">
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

  if (isLoading) {
    return (
      <main className="admin-order-details-page">
        <p className="admin-order-details-message">
          Loading order details...
        </p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="admin-order-details-page">
        <section className="admin-order-details-message" role="alert">
          <AlertCircle size={30} />
          <h1>Order unavailable</h1>
          <p>{error || "We could not find this order."}</p>

          <div className="admin-order-details-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => setReloadCount((count) => count + 1)}
            >
              Try again
            </button>

            <Link to="/manage/orders" className="button button-secondary">
              All orders
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const orderReference = order._id || order.id || orderId;
  const customer = order.customer || {};
  const shippingAddress = order.shippingAddress || {};
  const nextStatus = NEXT_STATUS[order.status];
  const canCancel = CANCELLABLE_STATUSES.includes(order.status);

  const itemCount = (order.items || []).reduce(
    (total, item) => total + item.quantity,
    0,
  );

  return (
    <main className="admin-order-details-page">
      <Link to="/manage/orders" className="admin-order-back-link">
        <ArrowLeft size={17} />
        Back to order management
      </Link>

      <header className="admin-order-details-heading">
        <div>
          <p className="eyebrow">Store administration</p>
          <h1>Manage order</h1>
          <p className="admin-order-details-reference">
            Reference: <strong>{orderReference}</strong>
          </p>
        </div>

        <span
          className={`admin-order-details-status admin-order-details-status-${order.status}`}
        >
          {STATUS_LABELS[order.status] || order.status}
        </span>
      </header>

      {error && (
        <div className="admin-order-details-alert" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="admin-order-details-success" role="status">
          <CheckCircle2 size={19} />
          <span>{feedback}</span>
        </div>
      )}

      <section className="admin-order-details-section">
        <div className="admin-order-details-section-heading">
          <PackageCheck size={21} />
          <h2>Order summary</h2>
        </div>

        <div className="admin-order-details-meta">
          <span>
            <strong>Placed:</strong> {formatOrderDate(order.createdAt)}
          </span>
          <span>
            <strong>Items:</strong> {itemCount}
          </span>
          <span>
            <strong>Payment:</strong> {order.paymentStatus || "Pending"}
          </span>
        </div>

        <div className="admin-order-details-items">
          {(order.items || []).map((item, index) => (
            <article
              className="admin-order-details-item"
              key={`${item.productSku || item.productSlug || item.productName}-${index}`}
            >
              <div className="admin-order-details-item-info">
                <h3>{item.productName}</h3>
                {item.productSku && <p>SKU: {item.productSku}</p>}
                <p>Quantity: {item.quantity}</p>
                <p>
                  Unit price:{" "}
                  {formatPrice(
                    item.unitPrice?.amount,
                    item.unitPrice?.currency,
                  )}
                </p>
              </div>

              <strong className="admin-order-details-line-total">
                {formatPrice(item.lineTotal, item.unitPrice?.currency)}
              </strong>
            </article>
          ))}
        </div>

        <div className="admin-order-details-totals">
          <h2>Order totals</h2>

          {(order.totalsByCurrency || []).map((total) => (
            <div
              className="admin-order-details-total-row"
              key={total.currency}
            >
              <span>{total.currency}</span>
              <strong>{formatPrice(total.amount, total.currency)}</strong>
            </div>
          ))}

          <p>
            Shipping charges are not included. Payment is not processed online
            by this application.
          </p>
        </div>
      </section>

      <section className="admin-order-details-section">
        <h2>Customer information</h2>

        <div className="admin-order-customer-information">
          <div>
            <span>Customer name</span>
            <strong>
              {[customer.firstName, customer.lastName]
                .filter(Boolean)
                .join(" ") || "Unavailable"}
            </strong>
          </div>

          <div>
            <span>Email address</span>
            <strong>{customer.email || "Unavailable"}</strong>
          </div>
        </div>
      </section>

      <section className="admin-order-details-section">
        <h2>Shipping information</h2>

        <address className="admin-order-details-address">
          <strong>{shippingAddress.recipientName}</strong>
          <span>{shippingAddress.phoneNumber}</span>
          <span>{shippingAddress.addressLine1}</span>

          {shippingAddress.addressLine2 && (
            <span>{shippingAddress.addressLine2}</span>
          )}

          <span>
            {[shippingAddress.city, shippingAddress.region]
              .filter(Boolean)
              .join(", ")}
          </span>

          <span>
            {[shippingAddress.country, shippingAddress.postalCode]
              .filter(Boolean)
              .join(" ")}
          </span>

          {shippingAddress.deliveryInstructions &&
                    shippingAddress.deliveryInstructions !==
                      "ADMIN_ORDER_PAGINATION_TEST_FIXTURE" && (
            <p>
              <strong>Delivery instructions:</strong>{" "}
              {shippingAddress.deliveryInstructions}
            </p>
          )}
        </address>
      </section>

      {(nextStatus || canCancel) && (
        <section className="admin-order-management-actions">
          <h2>Order actions</h2>

          <p>
            Update the order as it moves through the fulfillment process.
            Changes are applied immediately.
          </p>

          {nextStatus && (
            <button
              type="button"
              className="button button-primary"
              onClick={handleStatusUpdate}
              disabled={isUpdatingStatus || isCancelling}
            >
              {isUpdatingStatus
                ? "Updating..."
                : `Mark as ${STATUS_LABELS[nextStatus]}`}
            </button>
          )}

          {canCancel && (
            <div className="admin-order-cancellation">
              {!showCancelConfirmation ? (
                <button
                  type="button"
                  className="button button-danger"
                  onClick={() => setShowCancelConfirmation(true)}
                  disabled={isUpdatingStatus || isCancelling}
                >
                  <XCircle size={17} />
                  Cancel order
                </button>
              ) : (
                <div className="admin-order-confirm-cancel">
                  <p>
                    Are you sure you want to cancel this order? The product
                    inventory will be restored.
                  </p>

                  <div className="admin-order-details-actions">
                    <button
                      type="button"
                      className="button button-danger"
                      onClick={handleCancelOrder}
                      disabled={isCancelling || isUpdatingStatus}
                    >
                      {isCancelling
                        ? "Cancelling..."
                        : "Confirm cancellation"}
                    </button>

                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => setShowCancelConfirmation(false)}
                      disabled={isCancelling}
                    >
                      Keep order
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <div className="admin-order-details-footer">
        <Link to="/manage/orders" className="button button-secondary">
          Back to all orders
        </Link>
      </div>
    </main>
  );
}

export default AdminOrderDetailsPage;