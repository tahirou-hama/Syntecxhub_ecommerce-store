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
import "./OrderDetailsPage.css";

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

function OrderDetailsPage() {
  const { orderId } = useParams();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  const isCustomer = isAuthenticated && user?.role === "customer";

  useEffect(() => {
    if (isAuthLoading || !isCustomer) return undefined;

    let isCurrentRequest = true;

    const loadOrder = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await orderService.getCustomerOrder(orderId);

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
  }, [isAuthLoading, isCustomer, orderId, reloadCount]);

  const handleCancelOrder = async () => {
    if (!order || order.status !== "pending" || isCancelling) return;

    setIsCancelling(true);
    setError("");
    setFeedback("");

    try {
      const updatedOrder = await orderService.cancelCustomerOrder(orderId);

      setOrder(updatedOrder);
      setShowCancelConfirmation(false);
      setFeedback(
        "Your order has been cancelled successfully. The product inventory has been restored.",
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
      <main className="order-details-page">
        <p className="order-details-message">Checking your account...</p>
      </main>
    );
  }

  if (!isCustomer) {
    return (
      <main className="order-details-page">
        <section className="order-details-message">
          <AlertCircle size={30} />
          <h1>Customer account required</h1>
          <p>Sign in with your customer account to view your order details.</p>
          <Link to="/login" className="button button-primary">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="order-details-page">
        <p className="order-details-message">Loading order details...</p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="order-details-page">
        <section className="order-details-message" role="alert">
          <AlertCircle size={30} />
          <h1>Order unavailable</h1>
          <p>{error || "We could not find this order."}</p>
          <div className="order-details-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => setReloadCount((count) => count + 1)}
            >
              Try again
            </button>
            <Link to="/orders" className="button button-secondary">
              My Orders
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const orderReference = order._id || order.id || orderId;
  const shippingAddress = order.shippingAddress || {};
  const itemCount = (order.items || []).reduce(
    (total, item) => total + item.quantity,
    0,
  );

  return (
    <main className="order-details-page">
      <Link to="/orders" className="order-details-back-link">
        <ArrowLeft size={17} />
        Back to My Orders
      </Link>

      <header className="order-details-heading">
        <div>
          <p className="eyebrow">Order details</p>
          <h1>Your order</h1>
          <p className="order-details-reference">
            Reference: <strong>{orderReference}</strong>
          </p>
        </div>

        <span
          className={`order-details-status order-details-status-${order.status}`}
        >
          {STATUS_LABELS[order.status] || order.status}
        </span>
      </header>

      {error && (
        <div className="order-details-alert" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="order-details-success" role="status">
          <CheckCircle2 size={19} />
          <span>{feedback}</span>
        </div>
      )}

      <section className="order-details-section">
        <div className="order-details-section-heading">
          <PackageCheck size={21} />
          <h2>Order summary</h2>
        </div>

        <div className="order-details-meta">
          <span>
            <strong>Placed:</strong> {formatOrderDate(order.createdAt)}
          </span>
          <span>
            <strong>Items:</strong> {itemCount}
          </span>
          <span>
            <strong>Payment:</strong>{" "}
            {order.paymentStatus || "Pending"}
          </span>
        </div>

        <div className="order-details-items">
          {(order.items || []).map((item, index) => (
            <article
              className="order-details-item"
              key={`${item.productSku || item.productSlug || item.productName}-${index}`}
            >
              <div className="order-details-item-info">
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

              <strong className="order-details-line-total">
                {formatPrice(item.lineTotal, item.unitPrice?.currency)}
              </strong>
            </article>
          ))}
        </div>

        <div className="order-details-totals">
          <h2>Order totals</h2>
          {(order.totalsByCurrency || []).map((total) => (
            <div className="order-details-total-row" key={total.currency}>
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

      <section className="order-details-section">
        <h2>Shipping information</h2>

        <address className="order-details-address">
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

          {shippingAddress.deliveryInstructions && (
            <p>
              <strong>Delivery instructions:</strong>{" "}
              {shippingAddress.deliveryInstructions}
            </p>
          )}
        </address>
      </section>

      {order.status === "pending" && (
        <section className="order-details-cancellation">
          <h2>Cancel this order</h2>
          <p>
            You can cancel this order while it is still pending. If cancellation
            succeeds, the product inventory will be restored.
          </p>

          {!showCancelConfirmation ? (
            <button
              type="button"
              className="button button-danger"
              onClick={() => setShowCancelConfirmation(true)}
              disabled={isCancelling}
            >
              <XCircle size={17} />
              Cancel order
            </button>
          ) : (
            <div className="order-details-confirm-cancel">
              <p>Are you sure you want to cancel this order?</p>
              <div className="order-details-actions">
                <button
                  type="button"
                  className="button button-danger"
                  onClick={handleCancelOrder}
                  disabled={isCancelling}
                >
                  {isCancelling ? "Cancelling..." : "Confirm cancellation"}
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
        </section>
      )}

      <div className="order-details-footer">
        <Link to="/orders" className="button button-secondary">
          Back to My Orders
        </Link>
        <Link to="/products" className="button button-primary">
          Continue shopping
        </Link>
      </div>
    </main>
  );
}

export default OrderDetailsPage;
