import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Save } from "lucide-react";
import { useAuth } from "../context/useAuth";
import productService from "../features/products/productService";
import categoryService from "../features/categories/categoryService";
import {
  formatPriceInput,
  getPriceInputStep,
  parsePriceInput,
} from "../utils/formatPrice";
import "./AdminProductFormPage.css";

const CURRENCIES = ["XOF", "USD", "EUR", "INR", "KWD"];

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  sku: "",
  category: "",
  priceAmount: "",
  currency: "XOF",
  stockQuantity: "",
  images: "",
};

const createSlug = (value) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function AdminProductFormPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const canManageProducts =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  const isEditing = Boolean(productId);

  const [form, setForm] = useState(INITIAL_FORM);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [productLoadFailed, setProductLoadFailed] = useState(false);
  const [slugWasEdited, setSlugWasEdited] = useState(false);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [originalCategory, setOriginalCategory] = useState("");

  useEffect(() => {
    if (isAuthLoading || !canManageProducts) {
      return undefined;
    }

    let isCurrentRequest = true;

    const loadCategories = async () => {
      setCategoriesLoading(true);
      setCategoriesError("");

      try {
        const result = await categoryService.getCategories();

        if (isCurrentRequest) {
          setCategories(result);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setCategoriesError(
            requestError.response?.data?.message ||
              "We could not retrieve active categories. Please try again.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setCategoriesLoading(false);
        }
      }
    };

    loadCategories();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageProducts]);

  useEffect(() => {
    if (isAuthLoading || !canManageProducts || !isEditing) {
      return undefined;
    }

    let isCurrentRequest = true;

    const loadProduct = async () => {
      setIsLoading(true);
      setError("");
      setProductLoadFailed(false);

      try {
        const product = await productService.getManagedProductById(productId);

        if (!isCurrentRequest) return;

        setForm({
          name: product.name ?? "",
          slug: product.slug ?? "",
          description: product.description ?? "",
          sku: product.sku ?? "",
          category: product.category ?? "",
          priceAmount: formatPriceInput(
            product.price?.amount,
            product.price?.currency,
          ),
          currency: product.price?.currency ?? "XOF",
          stockQuantity: String(product.stockQuantity ?? ""),
          images: (product.images ?? []).join("\n"),
        });

        setOriginalCategory(product.category ?? "");
        setSlugWasEdited(true);
      } catch (requestError) {
        if (isCurrentRequest) {
          setProductLoadFailed(true);
          setError(
            requestError.response?.data?.message ||
              "We could not retrieve this product. Please try again.",
          );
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
  }, [isAuthLoading, canManageProducts, isEditing, productId]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => {
      const next = { ...current, [name]: value };

      if (name === "name" && !slugWasEdited) {
        next.slug = createSlug(value);
      }

      if (name === "currency") {
        next.priceAmount = "";
      }

      return next;
    });

    if (name === "slug") {
      setSlugWasEdited(true);
    }

    setError("");
  };

  const validateForm = () => {
    const name = form.name.trim();
    const slug = form.slug.trim().toLowerCase();
    const description = form.description.trim();
    const sku = form.sku.trim().toUpperCase();
    const category = form.category.trim();

    if (name.length < 2 || name.length > 120) {
      return "Product name must contain between 2 and 120 characters.";
    }

    if (
      slug.length < 1 ||
      slug.length > 150 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      return "Enter a valid slug using lowercase letters, numbers, and single hyphens.";
    }

    if (slug === "manage") {
      return "The product slug 'manage' is reserved.";
    }

    if (description.length < 10 || description.length > 5000) {
      return "Description must contain between 10 and 5000 characters.";
    }

    if (
      sku.length < 2 ||
      sku.length > 64 ||
      !/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(sku)
    ) {
      return "SKU must contain 2–64 uppercase letters or numbers, with optional single hyphens or underscores.";
    }

    if (categoriesLoading) {
      return "Please wait while categories are loading.";
    }

    if (categoriesError) {
      return "Categories could not be loaded. Please retry before saving.";
    }

    const isActiveCategory = categories.some(
      (item) => item.name === category,
    );
    const isUnchangedExistingCategory =
      isEditing && category === originalCategory;

    if (
      category.length < 2 ||
      category.length > 80 ||
      (!isActiveCategory && !isUnchangedExistingCategory)
    ) {
      return "Select an active category from the list.";
    }

    let priceAmount;

    try {
      priceAmount = parsePriceInput(form.priceAmount, form.currency);
    } catch (priceError) {
      return priceError.message;
    }

    if (priceAmount === null) {
      return "Enter a product price.";
    }

    if (
      form.stockQuantity.trim() === "" ||
      !/^\d+$/.test(form.stockQuantity.trim()) ||
      !Number.isSafeInteger(Number(form.stockQuantity))
    ) {
      return "Stock quantity must be a non-negative whole number.";
    }

    const images = form.images
      .split(/\r?\n/)
      .map((url) => url.trim())
      .filter(Boolean);

    if (images.length > 10) {
      return "A product cannot have more than 10 images.";
    }

    for (const url of images) {
      try {
        const parsedUrl = new URL(url);

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          return "Product image URLs must use HTTP or HTTPS.";
        }
      } catch {
        return "One or more image URLs are invalid.";
      }
    }

    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    let priceAmount;

    try {
      priceAmount = parsePriceInput(form.priceAmount, form.currency);
    } catch (priceError) {
      setError(priceError.message);
      return;
    }

    const productData = {
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      description: form.description.trim(),
      sku: form.sku.trim().toUpperCase(),
      category: form.category.trim(),
      price: {
        amount: priceAmount,
        currency: form.currency,
      },
      stockQuantity: Number(form.stockQuantity),
      images: form.images
        .split(/\r?\n/)
        .map((url) => url.trim())
        .filter(Boolean),
    };

    setIsSubmitting(true);

    try {
      if (isEditing) {
        await productService.updateProduct(productId, productData);
      } else {
        await productService.createProduct(productData);
      }

      navigate("/manage/products", {
        replace: true,
        state: {
          message: isEditing
            ? "Product updated successfully."
            : "Product created successfully.",
        },
      });
    } catch (requestError) {
      const status = requestError.response?.status;
      const serverMessage = requestError.response?.data?.message;

      if (status === 409) {
        setError(
          serverMessage ||
            "A product with this slug or SKU already exists. Please use a different value.",
        );
      } else {
        setError(
          serverMessage ||
            `We could not ${isEditing ? "update" : "create"} this product. Please try again.`,
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <main className="admin-product-form-page">
        <p className="admin-product-form-message">Checking your account...</p>
      </main>
    );
  }

  if (!canManageProducts) {
    return (
      <main className="admin-product-form-page">
        <section className="admin-product-form-message">
          <AlertCircle size={30} />
          <h1>Staff access required</h1>
          <p>Sign in with an authorized staff or administrator account.</p>
          <Link to="/login" className="button button-primary">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="admin-product-form-page">
        <p className="admin-product-form-message" role="status">
          Loading product...
        </p>
      </main>
    );
  }

  if (isEditing && productLoadFailed) {
    return (
      <main className="admin-product-form-page">
        <section className="admin-product-form-message">
          <AlertCircle size={30} />
          <h1>Unable to load product</h1>
          <p role="alert">{error}</p>
          <Link to="/manage/products" className="button button-primary">
            Back to products
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-product-form-page">
      <header className="admin-product-form-heading">
        <Link to="/manage/products" className="admin-product-back-link">
          <ArrowLeft size={18} />
          Back to products
        </Link>

        <p className="eyebrow">Store administration</p>
        <h1>{isEditing ? "Edit product" : "Create product"}</h1>
        <p>
          {isEditing
            ? "Update the product information below."
            : "Add a new product to your store catalog."}
        </p>
      </header>

      {error && (
        <div className="admin-product-form-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      <form className="admin-product-form" onSubmit={handleSubmit}>
        <section className="admin-product-form-section">
          <h2>Basic information</h2>

          <div className="admin-product-form-field">
            <label htmlFor="product-name">Product name</label>
            <input
              id="product-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              minLength={2}
              maxLength={120}
              required
            />
          </div>

          <div className="admin-product-form-field">
            <label htmlFor="product-slug">URL slug</label>
            <input
              id="product-slug"
              name="slug"
              value={form.slug}
              onChange={handleChange}
              maxLength={150}
              required
            />
            <span className="field-hint">
              Used in the public product URL. Automatically suggested from
              the product name until you edit it.
            </span>
          </div>

          <div className="admin-product-form-field">
            <label htmlFor="product-description">Description</label>
            <textarea
              id="product-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              minLength={10}
              maxLength={5000}
              rows={6}
              required
            />
          </div>
        </section>

        <section className="admin-product-form-section">
          <h2>Product details</h2>

          <div className="admin-product-form-grid">
            <div className="admin-product-form-field">
              <label htmlFor="product-sku">SKU</label>
              <input
                id="product-sku"
                name="sku"
                value={form.sku}
                onChange={handleChange}
                minLength={2}
                maxLength={64}
                required
              />
            </div>

            <div className="admin-product-form-field">
              <label htmlFor="product-category">Category</label>
              <select
                id="product-category"
                name="category"
                value={form.category}
                onChange={handleChange}
                disabled={categoriesLoading || Boolean(categoriesError)}
                required
              >
                <option value="">Select a category</option>

                {isEditing &&
                  originalCategory &&
                  !categories.some(
                    (item) => item.name === originalCategory,
                  ) && (
                    <option value={originalCategory}>
                      {originalCategory} (inactive — current product)
                    </option>
                  )}

                {categories.map((category) => (
                  <option key={category._id} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>

              {categoriesLoading && (
                <span className="field-hint">Loading categories...</span>
              )}

              {categoriesError && (
                <span className="field-hint" role="alert">
                  {categoriesError}{" "}
                  <Link to="/manage/categories">Manage categories</Link>
                </span>
              )}

              {!categoriesLoading &&
                !categoriesError &&
                categories.length === 0 && (
                  <span className="field-hint">
                    No active categories are available.{" "}
                    <Link to="/manage/categories">Manage categories</Link>
                  </span>
                )}
            </div>
          </div>
        </section>

        <section className="admin-product-form-section">
          <h2>Price and inventory</h2>

          <div className="admin-product-form-grid">
            <div className="admin-product-form-field">
              <label htmlFor="product-price">Price</label>
              <input
                id="product-price"
                name="priceAmount"
                type="number"
                min="0"
                step={getPriceInputStep(form.currency)}
                value={form.priceAmount}
                onChange={handleChange}
                required
              />
              <span className="field-hint">
                Enter the price in {form.currency} major units.
              </span>
            </div>

            <div className="admin-product-form-field">
              <label htmlFor="product-currency">Currency</label>
              <select
                id="product-currency"
                name="currency"
                value={form.currency}
                onChange={handleChange}
                required
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-product-form-field">
              <label htmlFor="product-stock">Stock quantity</label>
              <input
                id="product-stock"
                name="stockQuantity"
                type="number"
                min="0"
                step="1"
                value={form.stockQuantity}
                onChange={handleChange}
                required
              />
            </div>
          </div>
        </section>

        <section className="admin-product-form-section">
          <h2>Product images</h2>

          <div className="admin-product-form-field">
            <label htmlFor="product-images">Image URLs</label>
            <textarea
              id="product-images"
              name="images"
              value={form.images}
              onChange={handleChange}
              rows={5}
              placeholder={"https://example.com/image-1.jpg\nhttps://example.com/image-2.jpg"}
            />
            <span className="field-hint">
              Enter one HTTP or HTTPS image URL per line. Maximum 10 images.
            </span>
          </div>
        </section>

        <div className="admin-product-form-actions">
          <Link to="/manage/products" className="button button-secondary">
            Cancel
          </Link>

          <button
            type="submit"
            className="button button-primary"
            disabled={isSubmitting}
          >
            <Save size={18} />
            {isSubmitting
              ? "Saving..."
              : isEditing
                ? "Save changes"
                : "Create product"}
          </button>
        </div>
      </form>
    </main>
  );
}

export default AdminProductFormPage;