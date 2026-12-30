import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Package,
  Plus,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import productService from "../features/products/productService";
import {
  formatPrice,
  formatPriceInput,
  getPriceInputStep,
  parsePriceInput,
} from "../utils/formatPrice";
import "./AdminProductsPage.css";

const PAGE_SIZE = 10;

const getInitialFilters = (params) => {
  const currency = params.get("currency") || "";
  const minPrice = params.get("minPrice");
  const maxPrice = params.get("maxPrice");

  return {
    search: params.get("search") || "",
    category: params.get("category") || "",
    currency,
    minPrice:
      minPrice === null
        ? ""
        : formatPriceInput(Number(minPrice), currency),
    maxPrice:
      maxPrice === null
        ? ""
        : formatPriceInput(Number(maxPrice), currency),
    sortBy: params.get("sortBy") || "createdAt",
    sortOrder: params.get("sortOrder") || "desc",
  };
};

function AdminProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <AdminProductsContent
      key={searchParams.toString()}
      searchParams={searchParams}
      setSearchParams={setSearchParams}
    />
  );
}

function AdminProductsContent({ searchParams, setSearchParams }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const queryString = searchParams.toString();
  const [filters, setFilters] = useState(() =>
    getInitialFilters(searchParams),
  );
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage] = useState(() => location.state?.message || "");
  const [retryCount, setRetryCount] = useState(0);
  const [actionProductId, setActionProductId] = useState("");

  const canManageProducts =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (location.state?.message) {
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: null,
      });
    }
  }, [location, navigate]);

  useEffect(() => {
    if (isAuthLoading || !canManageProducts) return undefined;

    let isCurrentRequest = true;

    const loadProducts = async () => {
      setIsLoading(true);
      setError("");

      try {
        const params = Object.fromEntries(
          new URLSearchParams(queryString),
        );

        const result = await productService.getManagedProducts({
          ...params,
          limit: PAGE_SIZE,
        });

        if (isCurrentRequest) {
          setProducts(result.products);
          setPagination(result.pagination);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setProducts([]);
          setPagination(null);
          setError(
            requestError.response?.data?.message ||
              "We couldn't load the products. Please try again.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadProducts();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageProducts, queryString, retryCount]);

  const updateFilter = (event) => {
    const { name, value } = event.target;

    setFilters((currentFilters) => ({
      ...currentFilters,
      [name]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");

    const usesPriceOptions =
      filters.minPrice !== "" ||
      filters.maxPrice !== "" ||
      filters.sortBy === "price";

    if (usesPriceOptions && !filters.currency) {
      setError("Choose a currency before using price filters or sorting.");
      return;
    }

    let minPrice;
    let maxPrice;

    try {
      minPrice = parsePriceInput(filters.minPrice, filters.currency);
      maxPrice = parsePriceInput(filters.maxPrice, filters.currency);
    } catch (priceError) {
      setError(priceError.message);
      return;
    }

    if (
      minPrice !== null &&
      maxPrice !== null &&
      minPrice > maxPrice
    ) {
      setError("The minimum price cannot exceed the maximum price.");
      return;
    }

    const nextParams = {};

    Object.entries(filters).forEach(([key, value]) => {
      if (key !== "minPrice" && key !== "maxPrice" && value !== "") {
        nextParams[key] = value;
      }
    });

    if (minPrice !== null) {
      nextParams.minPrice = String(minPrice);
    }

    if (maxPrice !== null) {
      nextParams.maxPrice = String(maxPrice);
    }

    nextParams.page = "1";
    setSearchParams(nextParams);
  };

  const changePage = (nextPage) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("page", String(nextPage));
    setSearchParams(nextParams);
  };

  const handleArchiveToggle = async (product) => {
    const action = product.isActive ? "archive" : "restore";

    const confirmed = window.confirm(
      product.isActive
        ? `Archive "${product.name}"? It will no longer appear in the public shop.`
        : `Restore "${product.name}"? It will become visible in the public shop again.`,
    );

    if (!confirmed) return;

    setActionProductId(product._id);
    setError("");

    try {
      if (product.isActive) {
        await productService.archiveProduct(product._id);
      } else {
        await productService.restoreProduct(product._id);
      }

      setRetryCount((count) => count + 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          `We couldn't ${action} this product. Please try again.`,
      );
    } finally {
      setActionProductId("");
    }
  };

  if (isAuthLoading) {
    return (
      <main className="admin-products-page">
        <p className="admin-products-message">Checking your account...</p>
      </main>
    );
  }

  if (!canManageProducts) {
    return (
      <main className="admin-products-page">
        <section className="admin-products-message">
          <AlertCircle size={30} />
          <h1>Staff access required</h1>
          <p>
            Sign in with an authorized staff or administrator account to
            manage products.
          </p>
          <Link to="/login" className="button button-primary">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  const currentPage = pagination?.page || 1;
  const totalPages = pagination?.pages || 1;

  return (
    <main className="admin-products-page">
      <header className="admin-products-heading">
        <div>
          <p className="eyebrow">Store administration</p>
          <h1>Product management</h1>
          <p>
            Create, update, and manage the products available in your store.
          </p>
        </div>

        <Link
          to="/manage/products/new"
          className="button button-primary admin-products-create"
        >
          <Plus size={19} />
          Add product
        </Link>
      </header>

      <form className="admin-products-filters" onSubmit={handleSubmit}>
        <div className="admin-products-filter-grid">
          <div>
            <label htmlFor="admin-product-search">Search products</label>
            <input
              id="admin-product-search"
              name="search"
              type="search"
              maxLength={120}
              placeholder="Product name, SKU, or description"
              value={filters.search}
              onChange={updateFilter}
            />
          </div>

          <div>
            <label htmlFor="admin-product-category">Category</label>
            <input
              id="admin-product-category"
              name="category"
              type="text"
              maxLength={80}
              placeholder="Exact category"
              value={filters.category}
              onChange={updateFilter}
            />
          </div>

          <div>
            <label htmlFor="admin-product-currency">Currency</label>
            <select
              id="admin-product-currency"
              name="currency"
              value={filters.currency}
              onChange={updateFilter}
            >
              <option value="">All currencies</option>
              {["XOF", "USD", "EUR", "INR", "KWD"].map((currency) => (
                <option value={currency} key={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="admin-product-min-price">Minimum price</label>
            <input
              id="admin-product-min-price"
              name="minPrice"
              type="number"
              min="0"
              step={getPriceInputStep(filters.currency)}
              placeholder="Minimum"
              value={filters.minPrice}
              onChange={updateFilter}
            />
          </div>

          <div>
            <label htmlFor="admin-product-max-price">Maximum price</label>
            <input
              id="admin-product-max-price"
              name="maxPrice"
              type="number"
              min="0"
              step={getPriceInputStep(filters.currency)}
              placeholder="Maximum"
              value={filters.maxPrice}
              onChange={updateFilter}
            />
          </div>

          <div>
            <label htmlFor="admin-product-sort">Sort by</label>
            <select
              id="admin-product-sort"
              name="sortBy"
              value={filters.sortBy}
              onChange={updateFilter}
            >
              <option value="createdAt">Date created</option>
              <option value="name">Product name</option>
              <option value="price">Price</option>
            </select>
          </div>

          <div>
            <label htmlFor="admin-product-order">Sort order</label>
            <select
              id="admin-product-order"
              name="sortOrder"
              value={filters.sortOrder}
              onChange={updateFilter}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>

        <div className="admin-products-filter-actions">
          <button type="submit" className="button button-primary">
            Apply filters
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setSearchParams({})}
          >
            Clear filters
          </button>
        </div>
      </form>

      <div className="admin-products-summary">
        <p>
          {pagination?.total ?? 0}{" "}
          {(pagination?.total ?? 0) === 1 ? "product" : "products"} found
        </p>
        <p>Active and archived products</p>
      </div>

      {successMessage && (
        <div className="admin-products-success" role="status">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="admin-products-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="admin-products-state" role="status">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <section className="admin-products-empty">
          <Package size={36} />
          <h2>No products found</h2>
          <p>
            Try changing your search or filters, or add your first product.
          </p>
          <Link
            to="/manage/products/new"
            className="button button-primary"
          >
            <Plus size={18} />
            Add product
          </Link>
        </section>
      ) : (
        <>
          <section className="admin-products-list" aria-label="Products">
            {products.map((product) => (
              <article className="admin-product-card" key={product._id}>
                <div className="admin-product-image">
                  {product.images?.[0] ? (
                    <img src={product.images[0]} alt={product.name} />
                  ) : (
                    <Package size={34} aria-hidden="true" />
                  )}
                </div>

                <div className="admin-product-information">
                  <div className="admin-product-title-row">
                    <h2>{product.name}</h2>
                    <span
                      className={`admin-product-status ${
                        product.isActive ? "is-active" : "is-archived"
                      }`}
                    >
                      {product.isActive ? "Active" : "Archived"}
                    </span>
                  </div>

                  <p className="admin-product-category">
                    {product.category}
                  </p>

                  <div className="admin-product-details">
                    <span>SKU: {product.sku}</span>
                    <span>
                      {formatPrice(
                        product.price?.amount,
                        product.price?.currency,
                      )}
                    </span>
                    <span>
                      Stock: {product.stockQuantity ?? "Unavailable"}
                    </span>
                  </div>

                  <div className="admin-product-actions">
                    <Link
                      to={`/manage/products/${encodeURIComponent(product._id)}/edit`}
                      className="button button-secondary"
                    >
                      Edit product
                    </Link>

                    {isAdmin && (
                      <button
                        type="button"
                        className={
                          product.isActive
                            ? "button button-danger"
                            : "button button-secondary"
                        }
                        disabled={actionProductId !== ""}
                        onClick={() => handleArchiveToggle(product)}
                      >
                        {actionProductId === product._id
                          ? "Please wait..."
                          : product.isActive
                            ? "Archive"
                            : "Restore"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </section>

          {totalPages > 1 && (
            <nav
              className="admin-products-pagination"
              aria-label="Product pages"
            >
              <button
                type="button"
                className="button button-secondary"
                disabled={currentPage <= 1 || isLoading}
                onClick={() => changePage(currentPage - 1)}
              >
                <ChevronLeft size={18} />
                Previous
              </button>

              <span>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                className="button button-secondary"
                disabled={currentPage >= totalPages || isLoading}
                onClick={() => changePage(currentPage + 1)}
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

export default AdminProductsPage;
