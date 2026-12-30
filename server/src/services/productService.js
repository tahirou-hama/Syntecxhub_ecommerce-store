import Product from "../models/Product.js";
import Category from "../models/Category.js";

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createNotFoundError = () =>
  createHttpError("Product not found.", 404);

const createDuplicateProductError = () =>
  createHttpError(
    "A product with this slug or SKU already exists.",
    409,
  );

const isDuplicateProductError = (error) => {
  if (error.code !== 11000) {
    return false;
  }

  return (
    error.keyPattern?.slug === 1 ||
    error.keyPattern?.sku === 1 ||
    error.keyValue?.slug !== undefined ||
    error.keyValue?.sku !== undefined
  );
};

const getProductFields = (data) => {
  const fields = [
    "name",
    "slug",
    "description",
    "sku",
    "category",
    "price",
    "stockQuantity",
    "images",
  ];

  return Object.fromEntries(
    fields
      .filter((field) => data[field] !== undefined)
      .map((field) => [field, data[field]]),
  );
};

export const createProductService = ({
  ProductModel = Product,
  CategoryModel = Category,
} = {}) => {
  const resolveCategoryName = async (
    categoryName,
    { currentCategory, allowUnchangedInactive = false } = {},
  ) => {
    const nameKey = categoryName.trim().toLowerCase();
    const category = await CategoryModel.findOne({ nameKey });

    if (!category) {
      throw createHttpError(
        "Select an existing active category.",
        400,
      );
    }

    if (!category.isActive) {
      const isUnchangedCategory =
        allowUnchangedInactive &&
        currentCategory?.trim().toLowerCase() === nameKey;

      if (isUnchangedCategory) {
        return currentCategory;
      }

      throw createHttpError(
        "Select an existing active category.",
        400,
      );
    }

    return category.name;
  };

  const findProducts = async (query, includeArchived) => {
    const {
      page,
      limit,
      search,
      category,
      currency,
      minPrice,
      maxPrice,
      sortBy,
      sortOrder,
    } = query;

    const filter = {};

    if (!includeArchived) {
      filter.isActive = true;
    }

    if (search) {
      filter.$text = { $search: search };
    }

    if (category) {
      filter.category = category;
    }

    if (currency) {
      filter["price.currency"] = currency;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter["price.amount"] = {};

      if (minPrice !== undefined) {
        filter["price.amount"].$gte = minPrice;
      }

      if (maxPrice !== undefined) {
        filter["price.amount"].$lte = maxPrice;
      }
    }

    const direction = sortOrder === "asc" ? 1 : -1;
    const sortField = sortBy === "price" ? "price.amount" : sortBy;

    const sort = {
      [sortField]: direction,
      _id: direction,
    };

    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      ProductModel.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit),

      ProductModel.countDocuments(filter),
    ]);

    return {
      products,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  };

  const listProducts = async (query) =>
    findProducts(query, false);

  const getManagedProducts = async (query) =>
    findProducts(query, true);

  const getManagedProductById = async (productId) => {
    const product = await ProductModel.findById(productId);

    if (!product) {
      throw createNotFoundError();
    }

    return product;
  };
  const getProductBySlug = async (slug) => {
    const product = await ProductModel.findOne({
      slug,
      isActive: true,
    });

    if (!product) {
      throw createNotFoundError();
    }

    return product;
  };

  const createProduct = async (data, userId) => {
    const productData = getProductFields(data);

    productData.category = await resolveCategoryName(
      productData.category,
    );

    try {
      return await ProductModel.create({
        ...productData,
        createdBy: userId,
      });
    } catch (error) {
      if (isDuplicateProductError(error)) {
        throw createDuplicateProductError();
      }

      throw error;
    }
  };

  const updateProduct = async (productId, data, userId) => {
    const productData = getProductFields(data);

    if (productData.category !== undefined) {
      const existingProduct = await ProductModel.findById(productId);

      if (!existingProduct) {
        throw createNotFoundError();
      }

      productData.category = await resolveCategoryName(
        productData.category,
        {
          currentCategory: existingProduct.category,
          allowUnchangedInactive: true,
        },
      );
    }

    try {
      const product = await ProductModel.findByIdAndUpdate(
        productId,
        {
          $set: {
            ...productData,
            updatedBy: userId,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        },
      );

      if (!product) {
        throw createNotFoundError();
      }

      return product;
    } catch (error) {
      if (isDuplicateProductError(error)) {
        throw createDuplicateProductError();
      }

      throw error;
    }
  };

  const archiveProduct = async (productId, userId) => {
    const product = await ProductModel.findByIdAndUpdate(
      productId,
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

    if (!product) {
      throw createNotFoundError();
    }

    return product;
  };

  const restoreProduct = async (productId, userId) => {
    const product = await ProductModel.findByIdAndUpdate(
      productId,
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

    if (!product) {
      throw createNotFoundError();
    }

    return product;
  };

  return {
    listProducts,
    getManagedProducts,
    getManagedProductById,
    getProductBySlug,
    createProduct,
    updateProduct,
    archiveProduct,
    restoreProduct,
  };
};

const productService = createProductService();

export default productService;
