import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  Minus,
  Package,
  Plus,
  ShoppingBag,
} from "lucide-react";

import { useAuth } from "../context/useAuth";
import { useCart } from "../context/useCart";
import productService from "../features/products/productService";
import { formatPrice } from "../utils/formatPrice";

function ProductDetailsPage() {
  const { slug } = useParams();

  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addItem } = useCart();

  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [cartError, setCartError] = useState("");

  const isCustomer = isAuthenticated && user?.role === "customer";

  useEffect(() => {
    let isCurrentRequest = true;

    const loadProduct = async () => {
      setIsLoading(true);
      setError("");
      setCartMessage("");
      setCartError("");
      setQuantity(1);

      try {
        const result = await productService.getProductBySlug(slug);

        if (isCurrentRequest) {
          setProduct(result);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setProduct(null);

          if (requestError.response?.status === 404) {
            setError("This product could not be found.");
          } else {
            setError(
              requestError.response?.data?.message ||
                "We couldn't load this product. Please try again.",
            );
          }
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadProduct();

    return () => {
      isCurrentRequest = false;
    };
  }, [slug, retryCount]);

  const handleAddToCart = async () => {
    const productId = product?._id || product?.id;

    if (!productId || !isCustomer || !product?.stockQuantity) {
      return;
    }

    setIsAdding(true);
    setCartMessage("");
    setCartError("");

    try {
      await addItem(productId, quantity);
      setCartMessage(
        `${quantity} ${quantity === 1 ? "item" : "items"} added to your cart.`,
      );
    } catch (requestError) {
      setCartError(
        requestError.response?.data?.message ||
          requestError.message ||
          "We couldn't add this product to your cart. Please try again.",
      );
    } finally {
      setIsAdding(false);
    }
  };

  if (isLoading) {
    return (
      <main className="product-details-page">
        <div className="product-details-status" role="status">
          Loading product...
        </div>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="product-details-page">
        <Link className="product-details-back" to="/products">
          <ArrowLeft size={17} aria-hidden="true" />
          Back to products
        </Link>

        <div className="product-details-error" role="alert">
          <AlertCircle size={28} aria-hidden="true" />
          <h1>Product unavailable</h1>
          <p>{error || "This product could not be found."}</p>

          {error !== "This product could not be found." && (
            <button
              className="button button-primary"
              type="button"
              onClick={() => {
                setRetryCount((currentCount) => currentCount + 1);
              }}
            >
              Try again
            </button>
          )}
        </div>
      </main>
    );
  }

  const hasStock = product.stockQuantity > 0;
  const productId = product._id || product.id;

  return (
    <main className="product-details-page">
      <Link className="product-details-back" to="/products">
        <ArrowLeft size={17} aria-hidden="true" />
        Back to products
      </Link>

      <section className="product-details-layout">
        <div className="product-details-gallery">
          {product.images?.length > 0 ? (
            product.images.map((image, index) => (
              <img
                className="product-details-image"
                key={`${image}-${index}`}
                src={image}
                alt={`${product.name} - image ${index + 1}`}
              />
            ))
          ) : (
            <div className="product-details-placeholder">
              <Package size={64} aria-hidden="true" />
              <span>No product image available</span>
            </div>
          )}
        </div>

        <div className="product-details-information">
          <span className="product-category">{product.category}</span>
          <h1>{product.name}</h1>

          <p className="product-details-price">
            {formatPrice(
              product.price?.amount,
              product.price?.currency,
            )}
          </p>

          <p
            className={
              hasStock
                ? "product-stock product-stock-available"
                : "product-stock product-stock-unavailable"
            }
          >
            {hasStock ? "In stock" : "Out of stock"}
          </p>

          <div className="product-details-description">
            <h2>Product description</h2>
            <p>{product.description}</p>
          </div>

          <dl className="product-details-meta">
            <div>
              <dt>SKU</dt>
              <dd>{product.sku}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{product.category}</dd>
            </div>
          </dl>

          <div className="product-purchase-panel">
            {isAuthLoading ? (
              <p role="status">Checking your account...</p>
            ) : !isAuthenticated ? (
              <div className="product-purchase-access">
                <p>Sign in with a customer account to add this product to your cart.</p>
                <Link className="button button-primary" to="/login">
                  Sign in to continue
                </Link>
              </div>
            ) : !isCustomer ? (
              <p className="product-purchase-note">
                Adding products to a cart is available to customer accounts.
              </p>
            ) : !hasStock ? (
              <p className="product-purchase-note">
                This product is currently out of stock.
              </p>
            ) : (
              <>
                <label className="product-quantity-label" htmlFor="product-quantity">
                  Quantity
                </label>

                <div className="product-purchase-controls">
                  <div className="product-quantity-control">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={quantity <= 1 || isAdding}
                      onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                    >
                      <Minus size={16} aria-hidden="true" />
                    </button>

                    <input
                      id="product-quantity"
                      type="number"
                      min="1"
                      max={product.stockQuantity}
                      value={quantity}
                      disabled={isAdding}
                      onChange={(event) => {
                        const nextQuantity = Number(event.target.value);

                        if (Number.isInteger(nextQuantity)) {
                          setQuantity(
                            Math.min(
                              product.stockQuantity,
                              Math.max(1, nextQuantity),
                            ),
                          );
                        }
                      }}
                    />

                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={quantity >= product.stockQuantity || isAdding}
                      onClick={() =>
                        setQuantity((current) =>
                          Math.min(product.stockQuantity, current + 1),
                        )
                      }
                    >
                      <Plus size={16} aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    className="button button-primary product-add-to-cart"
                    type="button"
                    disabled={!productId || isAdding || quantity > product.stockQuantity}
                    onClick={handleAddToCart}
                  >
                    <ShoppingBag size={18} aria-hidden="true" />
                    {isAdding ? "Adding..." : "Add to cart"}
                  </button>
                </div>

                <p className="product-stock-hint">
                  {product.stockQuantity} available
                </p>
              </>
            )}

            {cartMessage && (
              <p className="product-cart-success" role="status">
                <CheckCircle size={18} aria-hidden="true" />
                {cartMessage}{" "}
                <Link to="/cart">View cart</Link>
              </p>
            )}

            {cartError && (
              <p className="product-cart-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                {cartError}
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default ProductDetailsPage;
