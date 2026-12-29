import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, LockKeyhole } from "lucide-react";

import { useAuth } from "../context/useAuth";
import { useCart } from "../context/useCart";
import orderService from "../features/orders/orderService";
import { formatPrice } from "../utils/formatPrice";
import "./CheckoutPage.css";

const INITIAL_ADDRESS = {
  recipientName: "",
  phoneNumber: "",
  country: "",
  region: "",
  city: "",
  addressLine1: "",
  addressLine2: "",
  postalCode: "",
  deliveryInstructions: "",
};

const REQUIRED_FIELDS = [
  "recipientName",
  "phoneNumber",
  "country",
  "region",
  "city",
  "addressLine1",
];

function CheckoutPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { cart, itemCount, isLoading: isCartLoading, error: cartError, refreshCart } = useCart();

  const [shippingAddress, setShippingAddress] = useState(INITIAL_ADDRESS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Keep the key after a failed request so an unchanged retry cannot
  // accidentally create a second order.
  const checkoutAttemptRef = useRef({
    fingerprint: "",
    idempotencyKey: "",
  });

  const isCustomer = isAuthenticated && user?.role === "customer";
  const items = cart.items || [];
  const hasUnavailableItems = items.some(
    (item) => !item.isAvailable || !item.product,
  );
  const canCheckout = items.length > 0 && !hasUnavailableItems && !cartError;

  const updateField = (event) => {
    const { name, value } = event.target;

    setShippingAddress((current) => ({
      ...current,
      [name]: value,
    }));

    setSubmitError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError("");

    if (!canCheckout) {
      setSubmitError(
        "Please remove unavailable products or update their quantities before checking out.",
      );
      return;
    }

    const normalizedAddress = Object.fromEntries(
      Object.entries(shippingAddress).map(([key, value]) => [
        key,
        value.trim(),
      ]),
    );

    const missingField = REQUIRED_FIELDS.find(
      (field) => !normalizedAddress[field],
    );

    if (missingField) {
      setSubmitError("Please complete all required shipping address fields.");
      return;
    }

    const cartFingerprint = items
      .map((item) => ({
        productId: String(item.productId),
        quantity: item.quantity,
      }))
      .sort((a, b) => a.productId.localeCompare(b.productId));

    const fingerprint = JSON.stringify({
      shippingAddress: normalizedAddress,
      items: cartFingerprint,
    });

    if (checkoutAttemptRef.current.fingerprint !== fingerprint) {
      checkoutAttemptRef.current = {
        fingerprint,
        idempotencyKey: crypto.randomUUID(),
      };
    }

    setIsSubmitting(true);

    try {
      const order = await orderService.checkout(
        normalizedAddress,
        checkoutAttemptRef.current.idempotencyKey,
      );

      const orderId = order?._id || order?.id;

      if (!orderId) {
        throw new Error(
          "Your order may have been placed, but its confirmation details could not be retrieved. Please retry without changing your address or cart.",
        );
      }

      // The backend already cleared the cart as part of the checkout
      // transaction. Refresh the frontend state; do not clear it again.
      refreshCart().catch(() => {});

      navigate(`/orders/${orderId}/confirmation`, {
        state: { order },
      });
    } catch (requestError) {
      setSubmitError(
        requestError.response?.data?.message ||
          requestError.message ||
          "We could not complete your checkout. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <main className="checkout-page">
        <p className="checkout-status" role="status">
          Checking your account...
        </p>
      </main>
    );
  }

  if (!isAuthenticated || !isCustomer) {
    return (
      <main className="checkout-page">
        <section className="checkout-access-message">
          <h1>Customer checkout</h1>
          <p>
            Checkout is available to signed-in customer accounts.
          </p>
          <Link className="button button-primary" to="/login">
            Sign in
          </Link>
          <Link className="checkout-back-link" to="/cart">
            Return to cart
          </Link>
        </section>
      </main>
    );
  }

  if (isCartLoading) {
    return (
      <main className="checkout-page">
        <p className="checkout-status" role="status">
          Loading your cart...
        </p>
      </main>
    );
  }

  if (!items.length) {
    return (
      <main className="checkout-page">
        <section className="checkout-access-message">
          <h1>Your cart is empty</h1>
          <p>Add products to your cart before proceeding to checkout.</p>
          <Link className="button button-primary" to="/products">
            Browse products
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="checkout-page">
      <div className="checkout-heading">
        <span className="eyebrow">SECURE CHECKOUT</span>
        <h1>Delivery details</h1>
        <p>Tell us where your order should be delivered.</p>
      </div>

      {(submitError || cartError || hasUnavailableItems) && (
        <div className="checkout-alert" role="alert">
          <AlertCircle size={19} aria-hidden="true" />
          <span>
            {submitError ||
              cartError ||
              "Some products in your cart are unavailable. Return to your cart to review them."}
          </span>
        </div>
      )}

      <div className="checkout-layout">
        <section className="checkout-form-card">
          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="checkout-section-heading">
              <h2>Shipping address</h2>
              <p>Fields marked with * are required.</p>
            </div>

            <div className="form-field">
              <label htmlFor="recipientName">Recipient name *</label>
              <input
                id="recipientName"
                name="recipientName"
                type="text"
                autoComplete="name"
                minLength={2}
                maxLength={100}
                required
                value={shippingAddress.recipientName}
                onChange={updateField}
              />
            </div>

            <div className="form-field">
              <label htmlFor="phoneNumber">Phone number *</label>
              <input
                id="phoneNumber"
                name="phoneNumber"
                type="tel"
                autoComplete="tel"
                minLength={5}
                maxLength={30}
                required
                value={shippingAddress.phoneNumber}
                onChange={updateField}
              />
            </div>

            <div className="checkout-form-row">
              <div className="form-field">
                <label htmlFor="country">Country *</label>
                <input
                  id="country"
                  name="country"
                  type="text"
                  autoComplete="country-name"
                  minLength={2}
                  maxLength={100}
                  required
                  value={shippingAddress.country}
                  onChange={updateField}
                />
              </div>

              <div className="form-field">
                <label htmlFor="region">Region / State *</label>
                <input
                  id="region"
                  name="region"
                  type="text"
                  autoComplete="address-level1"
                  minLength={2}
                  maxLength={100}
                  required
                  value={shippingAddress.region}
                  onChange={updateField}
                />
              </div>
            </div>

            <div className="checkout-form-row">
              <div className="form-field">
                <label htmlFor="city">City *</label>
                <input
                  id="city"
                  name="city"
                  type="text"
                  autoComplete="address-level2"
                  minLength={2}
                  maxLength={100}
                  required
                  value={shippingAddress.city}
                  onChange={updateField}
                />
              </div>

              <div className="form-field">
                <label htmlFor="postalCode">Postal code</label>
                <input
                  id="postalCode"
                  name="postalCode"
                  type="text"
                  autoComplete="postal-code"
                  maxLength={30}
                  value={shippingAddress.postalCode}
                  onChange={updateField}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="addressLine1">Address line 1 *</label>
              <input
                id="addressLine1"
                name="addressLine1"
                type="text"
                autoComplete="address-line1"
                minLength={3}
                maxLength={200}
                required
                value={shippingAddress.addressLine1}
                onChange={updateField}
              />
            </div>

            <div className="form-field">
              <label htmlFor="addressLine2">Address line 2</label>
              <input
                id="addressLine2"
                name="addressLine2"
                type="text"
                autoComplete="address-line2"
                maxLength={200}
                value={shippingAddress.addressLine2}
                onChange={updateField}
              />
            </div>

            <div className="form-field">
              <label htmlFor="deliveryInstructions">
                Delivery instructions
              </label>
              <input
                id="deliveryInstructions"
                name="deliveryInstructions"
                type="text"
                maxLength={500}
                placeholder="Optional directions for the delivery person"
                value={shippingAddress.deliveryInstructions}
                onChange={updateField}
              />
            </div>

            <button
              className="button button-primary auth-submit"
              type="submit"
              disabled={isSubmitting || !canCheckout}
            >
              {isSubmitting ? "Placing your order..." : "Place order"}
            </button>

            <p className="checkout-security-note">
              <LockKeyhole size={15} aria-hidden="true" />
              Your checkout request is securely submitted.
            </p>
          </form>
        </section>

        <aside className="checkout-summary">
          <h2>Order summary</h2>
          <p className="checkout-summary-count">
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </p>

          <div className="checkout-summary-items">
            {items.map((item) => (
              <div className="checkout-summary-item" key={item.productId}>
                <div>
                  <strong>{item.product?.name || "Unavailable product"}</strong>
                  <span>Quantity: {item.quantity}</span>
                </div>
                <strong>
                  {item.lineTotal
                    ? formatPrice(
                        item.lineTotal.amount,
                        item.lineTotal.currency,
                      )
                    : "—"}
                </strong>
              </div>
            ))}
          </div>

          <div className="checkout-summary-totals">
            <h3>Subtotal by currency</h3>
            {cart.subtotals?.map((subtotal) => (
              <div className="checkout-summary-total" key={subtotal.currency}>
                <span>{subtotal.currency}</span>
                <strong>
                  {formatPrice(subtotal.amount, subtotal.currency)}
                </strong>
              </div>
            ))}
          </div>

          <p className="checkout-summary-note">
            Shipping costs are not included in these subtotals. Payment
            integration is not yet enabled; the order will be created with
            payment pending.
          </p>

          <Link className="checkout-back-link" to="/cart">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to cart
          </Link>
        </aside>
      </div>
    </main>
  );
}

export default CheckoutPage;
