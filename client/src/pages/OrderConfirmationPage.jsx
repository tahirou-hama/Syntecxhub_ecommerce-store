import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, PackageCheck } from "lucide-react";
import { useAuth } from "../context/useAuth";
import orderService from "../features/orders/orderService";
import { formatPrice } from "../utils/formatPrice";
import "./OrderConfirmationPage.css";

function OrderConfirmationPage() {
  const { orderId } = useParams();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const isCustomer = isAuthenticated && user?.role === "customer";

  useEffect(() => {
    if (isAuthLoading || !isCustomer) {
      return undefined;
    }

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
          setError(
            requestError.response?.data?.message ||
              "We could not retrieve this order. Please try again.",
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
  }, [orderId, isAuthLoading, isCustomer]);

  if (isAuthLoading) {
    return (
      <main className="order-confirmation-page">
        <p className="order-confirmation-message">
          Checking your account...
        </p>
      </main>
    );
  }

  if (!isAuthenticated || !isCustomer) {
    return (
      <main className="order-confirmation-page">
        <section className="order-confirmation-message">
          <AlertCircle size={28} />
          <h1>Customer access required</h1>
          <p>Please sign in with your customer account to view this order.</p>
          <Link className="button button-primary" to="/login">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="order-confirmation-page">
        <p className="order-confirmation-message">
          Loading your order details...
        </p>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="order-confirmation-page">
        <section className="order-confirmation-message order-confirmation-error">
          <AlertCircle size={28} />
          <h1>Order details unavailable</h1>
          <p>{error || "We could not find this order."}</p>
          <Link className="button button-primary" to="/products">
            Continue shopping
          </Link>
        </section>
      </main>
    );
  }

  const shippingAddress = order.shippingAddress || {};
  const items = order.items || [];
  const orderReference = order._id || order.id || orderId;

  const statusLabels = {
    pending: "Pending",
    confirmed: "Confirmed",
    processing: "Processing",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };

  return (
    <main className="order-confirmation-page">
      <header className="order-confirmation-heading">
        <div className="order-confirmation-icon">
          <CheckCircle2 size={34} />
        </div>

        <p className="eyebrow">Order received</p>
        <h1>Thank you for your order!</h1>
        <p>
          Your order has been created successfully. You can review its details
          below.
        </p>
      </header>

      <section className="order-confirmation-status">
        <div>
          <span className="order-detail-label">Order reference</span>
          <strong className="order-reference">{orderReference}</strong>
        </div>

        <div>
          <span className="order-detail-label">Order status</span>
          <strong className={`order-status order-status-${order.status}`}>
            {statusLabels[order.status] || order.status}
          </strong>
        </div>

        <div>
          <span className="order-detail-label">Payment status</span>
          <strong className="order-payment-status">
            {order.paymentStatus || "pending"}
          </strong>
        </div>
      </section>

      <div className="order-confirmation-layout">
        <section className="order-confirmation-card">
          <div className="order-confirmation-section-heading">
            <PackageCheck size={21} />
            <h2>Items ordered</h2>
          </div>

          <div className="order-confirmation-items">
            {items.map((item, index) => (
              <article
                className="order-confirmation-item"
                key={`${item.product || item.productSku}-${index}`}
              >
                <div className="order-item-information">
                  <h3>{item.productName}</h3>
                  <p>SKU: {item.productSku}</p>
                  <p>Quantity: {item.quantity}</p>
                  <p>
                    Unit price:{" "}
                    {formatPrice(
                      item.unitPrice.amount,
                      item.unitPrice.currency,
                    )}
                  </p>
                </div>

                <strong>
                  {formatPrice(
                    item.lineTotal,
                    item.unitPrice.currency,
                  )}
                </strong>
              </article>
            ))}
          </div>

          <div className="order-confirmation-totals">
            <h2>Order totals</h2>

            {order.totalsByCurrency?.map((total) => (
              <div className="order-total-row" key={total.currency}>
                <span>{total.currency} total</span>
                <strong>
                  {formatPrice(total.amount, total.currency)}
                </strong>
              </div>
            ))}
          </div>
        </section>

        <aside className="order-confirmation-card">
          <h2>Shipping information</h2>

          <div className="order-shipping-details">
            <strong>{shippingAddress.recipientName}</strong>
            <p>{shippingAddress.phoneNumber}</p>
            <p>{shippingAddress.addressLine1}</p>

            {shippingAddress.addressLine2 && (
              <p>{shippingAddress.addressLine2}</p>
            )}

            <p>
              {shippingAddress.city}, {shippingAddress.region}
            </p>
            <p>{shippingAddress.country}</p>

            {shippingAddress.postalCode && (
              <p>Postal code: {shippingAddress.postalCode}</p>
            )}

            {shippingAddress.deliveryInstructions && (
              <p>
                Delivery instructions:{" "}
                {shippingAddress.deliveryInstructions}
              </p>
            )}
          </div>

          <div className="order-payment-notice">
            <AlertCircle size={19} />
            <p>
              Online payment is not yet integrated. Your payment status is
              pending, and no payment has been collected by this application.
            </p>
          </div>
        </aside>
      </div>

      <div className="order-confirmation-actions">
        <Link className="button button-primary" to="/products">
          Continue shopping
        </Link>
      </div>
    </main>
  );
}

export default OrderConfirmationPage;
