import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { runInMongoTransaction } from "../infrastructure/database/transaction.js";

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createNotFoundError = () =>
  createHttpError("Category not found.", 404);

const createDuplicateCategoryError = () =>
  createHttpError(
    "A category with this name or slug already exists.",
    409,
  );

const isDuplicateCategoryError = (error) =>
  error.code === 11000;

const createSlug = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const createCategoryService = ({
  CategoryModel = Category,
  ProductModel = Product,
  transactionRunner = runInMongoTransaction,
} = {}) => {
  const listCategories = async ({ includeInactive = false } = {}) => {
    const filter = includeInactive ? {} : { isActive: true };

    return CategoryModel.find(filter).sort({
      name: 1,
      _id: 1,
    });
  };

  const createCategory = async (data, userId) => {
    const name = data.name.trim();
    const slug = data.slug?.trim().toLowerCase() || createSlug(name);

    try {
      return await CategoryModel.create({
        name,
        nameKey: name.toLowerCase(),
        slug,
        description: data.description?.trim() || "",
        createdBy: userId,
      });
    } catch (error) {
      if (isDuplicateCategoryError(error)) {
        throw createDuplicateCategoryError();
      }

      throw error;
    }
  };

  const updateCategory = async (categoryId, data, userId) => {
    try {
      return await transactionRunner(async (session) => {
        const category = await CategoryModel.findById(categoryId)
          .session(session);

        if (!category) {
          throw createNotFoundError();
        }

        const updates = {};

        if (data.name !== undefined) {
          updates.name = data.name.trim();
          updates.nameKey = data.name.trim().toLowerCase();
        }

        if (data.slug !== undefined) {
          updates.slug = data.slug.trim().toLowerCase();
        } else if (
          data.name !== undefined &&
          data.name.trim() !== category.name
        ) {
          updates.slug = createSlug(data.name);
        }

        if (data.description !== undefined) {
          updates.description = data.description.trim();
        }

        updates.updatedBy = userId;

        const updatedCategory = await CategoryModel.findByIdAndUpdate(
          categoryId,
          { $set: updates },
          {
            session,
            returnDocument: "after",
            runValidators: true,
          },
        );

        if (!updatedCategory) {
          throw createNotFoundError();
        }

        if (
          data.name !== undefined &&
          data.name.trim() !== category.name
        ) {
          await ProductModel.updateMany(
            { category: category.name },
            {
              $set: {
                category: data.name.trim(),
                updatedBy: userId,
              },
            },
            { session },
          );
        }

        return updatedCategory;
      });
    } catch (error) {
      if (isDuplicateCategoryError(error)) {
        throw createDuplicateCategoryError();
      }

      throw error;
    }
  };

  const deactivateCategory = async (categoryId, userId) => {
    const category = await CategoryModel.findByIdAndUpdate(
      categoryId,
      {
        $set: {
          isActive: false,
          updatedBy: userId,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!category) {
      throw createNotFoundError();
    }

    return category;
  };

  const reactivateCategory = async (categoryId, userId) => {
    const category = await CategoryModel.findByIdAndUpdate(
      categoryId,
      {
        $set: {
          isActive: true,
          updatedBy: userId,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!category) {
      throw createNotFoundError();
    }

    return category;
  };

  return {
    listCategories,
    createCategory,
    updateCategory,
    deactivateCategory,
    reactivateCategory,
  };
};

const categoryService = createCategoryService();

export default categoryService;
