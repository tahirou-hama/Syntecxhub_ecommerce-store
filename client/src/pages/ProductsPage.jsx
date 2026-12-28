import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowRight, Package, Search } from "lucide-react";
import productService from "../features/products/productService";
import { formatPrice } from "../utils/formatPrice";

const PAGE_SIZE = 12;

const getInitialFilters = (params) => ({
  search: params.get("search") || "",
  category: params.get("category") || "",
  currency: params.get("currency") || "",
  minPrice: params.get("minPrice") || "",
  maxPrice: params.get("maxPrice") || "",
  sortBy: params.get("sortBy") || "createdAt",
  sortOrder: params.get("sortOrder") || "desc",
});

function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <ProductsContent
      key={searchParams.toString()}
      searchParams={searchParams}
      setSearchParams={setSearchParams}
    />
  );
}

function ProductsContent({ searchParams, setSearchParams }) {
  const queryString = searchParams.toString();
  const [filters, setFilters] = useState(() =>
    getInitialFilters(searchParams),
  );
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isCurrentRequest = true;

    const loadProducts = async () => {
      setIsLoading(true);
      setError("");

      try {
        const params = Object.fromEntries(
          new URLSearchParams(queryString),
        );

        const result = await productService.getProducts({
          ...params,
          limit: PAGE_SIZE,
        });

        if (isCurrentRequest) {
          setProducts(result.products);
          setPagination(result.pagination);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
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
  }, [queryString, retryCount]);

  const updateFilter = (event) => {
    const { name, value } = event.target;

    setFilters((currentFilters) => ({
      ...currentFilters,
      [name]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const usesPriceOptions =
      filters.minPrice !== "" ||
      filters.maxPrice !== "" ||
      filters.sortBy === "price";

    if (usesPriceOptions && !filters.currency) {
      setError("Choose a currency before using price filters or sorting.");
      return;
    }

    if (
      filters.minPrice !== "" &&
      filters.maxPrice !== "" &&
      Number(filters.minPrice) > Number(filters.maxPrice)
    ) {
      setError("The minimum price cannot exceed the maximum price.");
      return;
    }

    const nextParams = {};

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== "") {
        nextParams[key] = value;
      }
    });

    nextParams.page = "1";
    setSearchParams(nextParams);
  };

  const changePage = (nextPage) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("page", String(nextPage));
    setSearchParams(nextParams);
  };

  const currentPage = pagination?.page || 1;
  const totalPages = pagination?.pages || 1;

  return (
    <main className="products-page">
      <section className="products-heading">
        <span className="eyebrow">THE COLLECTION</span>
        <h1>Explore our products.</h1>
        <p>
          Discover our collection and find something that fits your needs.
        </p>
      </section>

      <section className="products-layout">
        <aside className="product-filters">
          <div className="filter-heading">
            <h2>Find products</h2>
          </div>

          <form onSubmit={handleSubmit}>
            <label htmlFor="product-search">Search</label>
            <div className="search-input-wrapper">
              <Search size={17} aria-hidden="true" />
              <input
                id="product-search"
                name="search"
                type="search"
                placeholder="Search products..."
                value={filters.search}
                onChange={updateFilter}
                maxLength={120}
              />
            </div>

            <label htmlFor="product-category">Category</label>
            <input
              id="product-category"
              name="category"
              type="text"
              placeholder="e.g. Electronics"
              value={filters.category}
              onChange={updateFilter}
              maxLength={80}
            />

            <label htmlFor="product-currency">Currency</label>
            <select
              id="product-currency"
              name="currency"
              value={filters.currency}
              onChange={updateFilter}
            >
              <option value="">All currencies</option>
              <option value="XOF">XOF</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="INR">INR</option>
              <option value="KWD">KWD</option>
            </select>

            <div className="price-filter-fields">
              <div>
                <label htmlFor="minimum-price">Minimum price</label>
                <input
                  id="minimum-price"
                  name="minPrice"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Min"
                  value={filters.minPrice}
                  onChange={updateFilter}
                  disabled={!filters.currency}
                />
              </div>

              <div>
                <label htmlFor="maximum-price">Maximum price</label>
                <input
                  id="maximum-price"
                  name="maxPrice"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Max"
                  value={filters.maxPrice}
                  onChange={updateFilter}
                  disabled={!filters.currency}
                />
              </div>
            </div>

            <p className="filter-hint">
              Select a currency to enable price filters and price sorting.
            </p>

            <label htmlFor="product-sort">Sort products</label>
            <select
              id="product-sort"
              name="sortBy"
              value={filters.sortBy}
              onChange={updateFilter}
            >
              <option value="createdAt">Newest first</option>
              <option value="name">Product name</option>
              <option value="price" disabled={!filters.currency}>
                Price
              </option>
            </select>

            <label htmlFor="sort-order">Sort direction</label>
            <select
              id="sort-order"
              name="sortOrder"
              value={filters.sortOrder}
              onChange={updateFilter}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>

            <button className="button button-primary filter-submit" type="submit">
              Apply filters
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        </aside>

        <div className="products-results">
          <div className="products-results-heading">
            <div>
              <h2>Our products</h2>
              {pagination && (
                <p>
                  {pagination.total}{" "}
                  {pagination.total === 1 ? "product" : "products"} found
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="products-error" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setRetryCount((currentCount) => currentCount + 1);
                }}
              >
                Try again
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="products-status" role="status">
              Loading products...
            </div>
          ) : products.length === 0 && !error ? (
            <div className="products-empty">
              <Package size={36} aria-hidden="true" />
              <h3>No products found</h3>
              <p>Try changing your search or filters.</p>
            </div>
          ) : (
            <>
              <div className="product-grid">
                {products.map((product) => (
                  <article className="product-card" key={product._id}>
                    <Link
                      className="product-card-image"
                      to={`/products/${product.slug}`}
                      aria-label={`View ${product.name}`}
                    >
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          loading="lazy"
                        />
                      ) : (
                        <div className="product-image-placeholder">
                          <Package size={42} aria-hidden="true" />
                        </div>
                      )}
                    </Link>

                    <div className="product-card-content">
                      <span className="product-category">
                        {product.category}
                      </span>
                      <h3>
                        <Link to={`/products/${product.slug}`}>
                          {product.name}
                        </Link>
                      </h3>
                      <p className="product-card-price">
                        {formatPrice(
                          product.price?.amount,
                          product.price?.currency,
                        )}
                      </p>
                      <p
                        className={
                          product.stockQuantity > 0
                            ? "product-stock product-stock-available"
                            : "product-stock product-stock-unavailable"
                        }
                      >
                        {product.stockQuantity > 0
                          ? "In stock"
                          : "Out of stock"}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              {pagination && totalPages > 1 && (
                <nav className="products-pagination" aria-label="Product pages">
                  <button
                    type="button"
                    onClick={() => changePage(currentPage - 1)}
                    disabled={currentPage <= 1}
                  >
                    Previous
                  </button>

                  <span>
                    Page {currentPage} of {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => changePage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}

export default ProductsPage;
