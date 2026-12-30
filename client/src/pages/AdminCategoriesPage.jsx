import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Folder,
  Pencil,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import categoryService from "../features/categories/categoryService";
import "./AdminCategoriesPage.css";

function AdminCategoriesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const canManageCategories =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  const isAdmin = user?.role === "admin";

  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage] = useState(() => location.state?.message || "");
  const [retryCount, setRetryCount] = useState(0);
  const [actionCategoryId, setActionCategoryId] = useState("");

  useEffect(() => {
    if (location.state?.message) {
      navigate(location.pathname, {
        replace: true,
        state: null,
      });
    }
  }, [location, navigate]);

  useEffect(() => {
    if (isAuthLoading || !canManageCategories) {
      return undefined;
    }

    let isCurrentRequest = true;

    const loadCategories = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await categoryService.getManagedCategories();

        if (isCurrentRequest) {
          setCategories(result);
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setCategories([]);
          setError(
            requestError.response?.data?.message ||
              "We couldn't load the categories. Please try again.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadCategories();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageCategories, retryCount]);

  const handleStatusToggle = async (category) => {
    const action = category.isActive ? "deactivate" : "reactivate";

    const confirmed = window.confirm(
      category.isActive
        ? `Deactivate "${category.name}"? It will no longer be available for new product selections.`
        : `Reactivate "${category.name}"? It will become available for new products again.`,
    );

    if (!confirmed) return;

    setActionCategoryId(category._id);
    setError("");

    try {
      if (category.isActive) {
        await categoryService.deactivateCategory(category._id);
      } else {
        await categoryService.reactivateCategory(category._id);
      }

      setRetryCount((count) => count + 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          `We couldn't ${action} this category. Please try again.`,
      );
    } finally {
      setActionCategoryId("");
    }
  };

  if (isAuthLoading) {
    return (
      <main className="admin-categories-page">
        <p className="admin-categories-message">Checking your account...</p>
      </main>
    );
  }

  if (!canManageCategories) {
    return (
      <main className="admin-categories-page">
        <section className="admin-categories-message">
          <AlertCircle size={30} />
          <h1>Staff access required</h1>
          <p>
            Sign in with an authorized staff or administrator account to
            manage categories.
          </p>
          <Link to="/login" className="button button-primary">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  const activeCount = categories.filter(
    (category) => category.isActive,
  ).length;

  const inactiveCount = categories.length - activeCount;

  return (
    <main className="admin-categories-page">
      <header className="admin-categories-heading">
        <div>
          <p className="eyebrow">Store administration</p>
          <h1>Category management</h1>
          <p>
            Organize the categories used to classify your store products.
          </p>
        </div>

        <Link
          to="/manage/categories/new"
          className="button button-primary"
        >
          <Plus size={19} />
          Add category
        </Link>
      </header>

      <section className="admin-categories-summary">
        <div>
          <strong>{categories.length}</strong>
          <span>Total categories</span>
        </div>
        <div>
          <strong>{activeCount}</strong>
          <span>Active</span>
        </div>
        <div>
          <strong>{inactiveCount}</strong>
          <span>Inactive</span>
        </div>
      </section>

      {successMessage && (
        <div className="admin-categories-success" role="status">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="admin-categories-error" role="alert">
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
        <div className="admin-categories-state" role="status">
          Loading categories...
        </div>
      ) : categories.length === 0 ? (
        <section className="admin-categories-empty">
          <Folder size={38} />
          <h2>No categories yet</h2>
          <p>Create your first category to organize your products.</p>
          <Link
            to="/manage/categories/new"
            className="button button-primary"
          >
            <Plus size={18} />
            Add category
          </Link>
        </section>
      ) : (
        <section className="admin-categories-list" aria-label="Categories">
          {categories.map((category) => (
            <article
              className="admin-category-card"
              key={category._id}
            >
              <div className="admin-category-information">
                <div className="admin-category-title-row">
                  <h2>{category.name}</h2>
                  <span
                    className={`admin-category-status ${
                      category.isActive ? "is-active" : "is-inactive"
                    }`}
                  >
                    {category.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <p className="admin-category-description">
                  {category.description || "No description provided."}
                </p>

                <div className="admin-category-details">
                  <span>Slug: {category.slug}</span>
                </div>

                <div className="admin-category-actions">
                  <Link
                    to={`/manage/categories/${encodeURIComponent(category._id)}/edit`}
                    className="button button-secondary"
                  >
                    <Pencil size={16} />
                    Edit category
                  </Link>

                  {isAdmin && (
                    <button
                      type="button"
                      className={
                        category.isActive
                          ? "button button-danger"
                          : "button button-secondary"
                      }
                      disabled={actionCategoryId !== ""}
                      onClick={() => handleStatusToggle(category)}
                    >
                      {actionCategoryId === category._id ? (
                        "Please wait..."
                      ) : (
                        <>
                          <RefreshCw size={16} />
                          {category.isActive ? "Deactivate" : "Reactivate"}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

export default AdminCategoriesPage;
