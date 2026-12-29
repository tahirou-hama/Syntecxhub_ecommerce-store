import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";

import { useAuth } from "../context/useAuth";
import { useCart } from "../context/useCart";
import { formatPrice } from "../utils/formatPrice";

function CartPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const {
    cart,
    itemCount,
    isLoading,
    error,
    refreshCart,
    updateItem,
    removeItem,
    clearCart,
  } = useCart();

  const [busyAction, setBusyAction] = useState("");
  const [actionError, setActionError] = useState("");

  const isCustomer = isAuthenticated && user?.role === "customer";

  const runAction = async (actionKey, operation) => {
    setBusyAction(actionKey);
    setActionError("");

    try {
      await operation();
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          requestError.message ||
          "The cart could not be updated. Please try again.",
      );
    } finally {
      setBusyAction("");
    }
  };

  const handleQuantityChange = (item, change) => {
    const productId = item.productId;
    const nextQuantity = item.quantity + change;

    if (
      !item.isAvailable ||
      !item.product ||
      nextQuantity < 1 ||
      nextQuantity > item.product.stockQuantity
    ) {
      return;
    }

    runAction(`quantity-${productId}`, () =>
      updateItem(productId, nextQuantity),
    );
  };

  if (isAuthLoading) {
    return (
      <main className="cart-page">
        <div className="cart-status" role="status">
          Checking your account...
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="cart-page">
        <div className="cart-access-message">
          <ShoppingBag size={42} aria-hidden="true" />
          <h1>Your shopping cart</h1>
          <p>Sign in with your customer account to view and manage your cart.</p>
          <Link className="button button-primary" to="/login">
            Sign in
          </Link>
          <Link className="cart-secondary-link" to="/products">
            Continue shopping
          </Link>
        </div>
      </main>
    );
  }

  if (!isCustomer) {
    return (
      <main className="cart-page">
        <div className="cart-access-message">
          <ShoppingBag size={42} aria-hidden="true" />
          <h1>Customer cart</h1>
          <p>
            Shopping carts are available to customer accounts. Please sign in
            with a customer account to manage a cart.
          </p>
          <Link className="button button-primary" to="/products">
            Browse products
          </Link>
        </div>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="cart-page">
        <div className="cart-status" role="status">
          Loading your cart...
        </div>
      </main>
    );
  }

  const items = cart.items || [];
  const hasItems = items.length > 0;
  const hasUnavailableItems = items.some(
    (item) => !item.isAvailable || !item.product,
  );
  const canCheckout =
    hasItems && !hasUnavailableItems && !error && !busyAction;

  return (
    <main className="cart-page">
      <div className="cart-page-heading">
        <div>
          <span className="eyebrow">YOUR STORE</span>
          <h1>Your shopping cart</h1>
          <p>
            {itemCount} {itemCount === 1 ? "item" : "items"} in your cart
          </p>
        </div>

        {hasItems && (
          <button
            className="button button-secondary cart-clear-button"
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              runAction("clear", () => clearCart())
            }
          >
            <Trash2 size={16} aria-hidden="true" />
            Clear cart
          </button>
        )}
      </div>

      {(error || actionError) && (
        <div className="cart-error" role="alert">
          <AlertCircle size={19} aria-hidden="true" />
          <span>{actionError || error}</span>
          {!actionError && (
            <button
              className="cart-retry-button"
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => refreshCart().catch(() => {})}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {!hasItems ? (
        <section className="cart-empty">
          <ShoppingBag size={48} aria-hidden="true" />
          <h2>Your cart is empty</h2>
          <p>Explore the catalogue and add products you would like to buy.</p>
          <Link className="button button-primary" to="/products">
            Browse products
          </Link>
        </section>
      ) : (
        <div className="cart-layout">
          <section className="cart-items" aria-label="Cart items">
            {items.map((item) => {
              const product = item.product;
              const productId = item.productId;
              const isUnavailable = !item.isAvailable || !product;
              const isBusy = busyAction === `quantity-${productId}` ||
                busyAction === `remove-${productId}`;

              let availabilityMessage = "";

              if (!product) {
                availabilityMessage = "This product is no longer available.";
              } else if (item.unavailableReason === "product_unavailable") {
                availabilityMessage = "This product is currently unavailable.";
              } else if (item.unavailableReason === "out_of_stock") {
                availabilityMessage = "This product is out of stock.";
              } else if (item.unavailableReason === "insufficient_stock") {
                availabilityMessage =
                  `Only ${product.stockQuantity} item(s) are currently available.`;
              }

              return (
                <article className="cart-item" key={productId}>
                  <div className="cart-item-image">
                    {product?.images?.[0] ? (
                      <img src={product.images[0]} alt={product.name} />
                    ) : (
                      <Package size={32} aria-hidden="true" />
                    )}
                  </div>

                  <div className="cart-item-information">
                    {product ? (
                      <Link
                        className="cart-item-name"
                        to={`/products/${product.slug}`}
                      >
                        {product.name}
                      </Link>
                    ) : (
                      <h2 className="cart-item-name">
                        Unavailable product
                      </h2>
                    )}

                    {product?.sku && (
                      <p className="cart-item-sku">SKU: {product.sku}</p>
                    )}

                    {item.unitPrice && (
                      <p className="cart-item-unit-price">
                        {formatPrice(
                          item.unitPrice.amount,
                          item.unitPrice.currency,
                        )}{" "}
                        each
                      </p>
                    )}

                    {availabilityMessage && (
                      <p className="cart-item-warning" role="status">
                        {availabilityMessage}
                      </p>
                    )}

                    <div className="cart-item-actions">
                      <div className="cart-quantity-control">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${product?.name || "unavailable product"}`}
                          disabled={
                            isUnavailable ||
                            isBusy ||
                            Boolean(busyAction) ||
                            item.quantity <= 1
                          }
                          onClick={() => handleQuantityChange(item, -1)}
                        >
                          <Minus size={15} aria-hidden="true" />
                        </button>

                        <span aria-label={`Quantity: ${item.quantity}`}>
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          aria-label={`Increase quantity of ${product?.name || "unavailable product"}`}
                          disabled={
                            isUnavailable ||
                            isBusy ||
                            Boolean(busyAction) ||
                            item.quantity >= product?.stockQuantity
                          }
                          onClick={() => handleQuantityChange(item, 1)}
                        >
                          <Plus size={15} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        className="cart-remove-button"
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          runAction(`remove-${productId}`, () =>
                            removeItem(productId),
                          )
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="cart-item-total">
                    {item.lineTotal ? (
                      <strong>
                        {formatPrice(
                          item.lineTotal.amount,
                          item.lineTotal.currency,
                        )}
                      </strong>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="cart-summary">
            <h2>Order summary</h2>

            <div className="cart-summary-lines">
              <span>Items</span>
              <strong>{itemCount}</strong>
            </div>

            <div className="cart-summary-subtotals">
              <h3>Subtotal by currency</h3>
              {cart.subtotals?.length > 0 ? (
                cart.subtotals.map((subtotal) => (
                  <div
                    className="cart-summary-lines"
                    key={subtotal.currency}
                  >
                    <span>{subtotal.currency}</span>
                    <strong>
                      {formatPrice(subtotal.amount, subtotal.currency)}
                    </strong>
                  </div>
                ))
              ) : (
                <p>No available item subtotals.</p>
              )}
            </div>

            <p className="cart-summary-note">
              Shipping costs are not included in these subtotals. Payment
              integration is not yet enabled; payment will remain pending.
            </p>

            {canCheckout && (
              <Link
                className="button button-primary cart-continue-button"
                to="/checkout"
              >
                Proceed to checkout
              </Link>
            )}

            <Link className="button button-secondary cart-continue-button" to="/products">
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
}

export default CartPage;
