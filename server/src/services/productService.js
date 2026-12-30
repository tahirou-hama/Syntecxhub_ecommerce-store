import Product from "../models/Product.js";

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
} = {}) => {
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
