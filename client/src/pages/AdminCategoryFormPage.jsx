import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Save } from "lucide-react";
import { useAuth } from "../context/useAuth";
import categoryService from "../features/categories/categoryService";
import "./AdminCategoryFormPage.css";

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
};

const createSlug = (value) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function AdminCategoryFormPage() {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  const canManageCategories =
    isAuthenticated && ["staff", "admin"].includes(user?.role);

  const isEditing = Boolean(categoryId);

  const [form, setForm] = useState(INITIAL_FORM);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [categoryLoadFailed, setCategoryLoadFailed] = useState(false);
  const [slugWasEdited, setSlugWasEdited] = useState(false);

  useEffect(() => {
    if (isAuthLoading || !canManageCategories || !isEditing) {
      return undefined;
    }

    let isCurrentRequest = true;

    const loadCategory = async () => {
      setIsLoading(true);
      setError("");
      setCategoryLoadFailed(false);

      try {
        const categories = await categoryService.getManagedCategories();
        const category = categories.find(
          (item) => item._id === categoryId,
        );

        if (!category) {
          throw new Error("Category not found.");
        }

        if (!isCurrentRequest) return;

        setForm({
          name: category.name ?? "",
          slug: category.slug ?? "",
          description: category.description ?? "",
        });

        setSlugWasEdited(true);
      } catch (requestError) {
        if (isCurrentRequest) {
          setCategoryLoadFailed(true);
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              "We could not retrieve this category. Please try again.",
          );
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    loadCategory();

    return () => {
      isCurrentRequest = false;
    };
  }, [isAuthLoading, canManageCategories, isEditing, categoryId]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => {
      const next = { ...current, [name]: value };

      if (name === "name" && !slugWasEdited) {
        next.slug = createSlug(value);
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

    if (name.length < 2 || name.length > 80) {
      return "Category name must contain between 2 and 80 characters.";
    }

    if (
      slug.length < 1 ||
      slug.length > 100 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      return "Enter a valid slug using lowercase letters, numbers, and single hyphens.";
    }

    if (description.length > 500) {
      return "Description cannot exceed 500 characters.";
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

    const categoryData = {
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      description: form.description.trim(),
    };

    setIsSubmitting(true);

    try {
      if (isEditing) {
        await categoryService.updateCategory(categoryId, categoryData);
      } else {
        await categoryService.createCategory(categoryData);
      }

      navigate("/manage/categories", {
        replace: true,
        state: {
          message: isEditing
            ? "Category updated successfully."
            : "Category created successfully.",
        },
      });
    } catch (requestError) {
      const status = requestError.response?.status;
      const serverMessage = requestError.response?.data?.message;

      if (status === 409) {
        setError(
          serverMessage ||
            "A category with this name or slug already exists. Please use different values.",
        );
      } else {
        setError(
          serverMessage ||
            `We could not ${isEditing ? "update" : "create"} this category. Please try again.`,
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <main className="admin-category-form-page">
        <p className="admin-category-form-message">
          Checking your account...
        </p>
      </main>
    );
  }

  if (!canManageCategories) {
    return (
      <main className="admin-category-form-page">
        <section className="admin-category-form-message">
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
      <main className="admin-category-form-page">
        <p className="admin-category-form-message" role="status">
          Loading category...
        </p>
      </main>
    );
  }

  if (isEditing && categoryLoadFailed) {
    return (
      <main className="admin-category-form-page">
        <section className="admin-category-form-message">
          <AlertCircle size={30} />
          <h1>Unable to load category</h1>
          <p role="alert">{error}</p>
          <Link
            to="/manage/categories"
            className="button button-primary"
          >
            Back to categories
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-category-form-page">
      <header className="admin-category-form-heading">
        <Link
          to="/manage/categories"
          className="admin-category-back-link"
        >
          <ArrowLeft size={18} />
          Back to categories
        </Link>

        <p className="eyebrow">Store administration</p>
        <h1>{isEditing ? "Edit category" : "Create category"}</h1>
        <p>
          {isEditing
            ? "Update the category information below."
            : "Add a category to organize your store products."}
        </p>
      </header>

      {error && (
        <div className="admin-category-form-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      <form className="admin-category-form" onSubmit={handleSubmit}>
        <section className="admin-category-form-section">
          <div className="admin-category-form-field">
            <label htmlFor="category-name">Category name</label>
            <input
              id="category-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              minLength={2}
              maxLength={80}
              required
            />
          </div>

          <div className="admin-category-form-field">
            <label htmlFor="category-slug">URL slug</label>
            <input
              id="category-slug"
              name="slug"
              value={form.slug}
              onChange={handleChange}
              maxLength={100}
              required
            />
            <span className="field-hint">
              Used in category URLs. Automatically suggested from the
              category name until you edit it.
            </span>
          </div>

          <div className="admin-category-form-field">
            <label htmlFor="category-description">Description</label>
            <textarea
              id="category-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              maxLength={500}
              rows={5}
            />
            <span className="field-hint">
              Optional. Maximum 500 characters.
            </span>
          </div>
        </section>

        <div className="admin-category-form-actions">
          <Link
            to="/manage/categories"
            className="button button-secondary"
          >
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
                : "Create category"}
          </button>
        </div>
      </form>
    </main>
  );
}

export default AdminCategoryFormPage;
