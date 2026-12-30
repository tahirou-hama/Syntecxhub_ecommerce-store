import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../src/infrastructure/database/connection.js";

let connected = false;

try {
  await connectDatabase();
  connected = true;

  const categories = await Category.find({})
    .select("name nameKey slug isActive createdBy")
    .sort({ name: 1 })
    .lean();

  const products = await Product.find({})
    .select("name category")
    .sort({ name: 1 })
    .lean();

  console.log("\n========== CATEGORY RECORDS ==========");

  console.table(
    categories.map((category) => ({
      name: category.name,
      nameKey: category.nameKey,
      slug: category.slug,
      isActive: category.isActive,
      hasCreator: Boolean(category.createdBy),
    })),
  );

  console.log("\n========== EXISTING PRODUCTS ==========");

  console.table(
    products.map((product) => ({
      product: product.name,
      category: product.category,
    })),
  );

  console.log("\n========== VERIFICATION SUMMARY ==========");
  console.log(`Category records: ${categories.length}`);
  console.log(`Products: ${products.length}`);

  const expectedCategories = ["Cosmetics", "Electronics"];

  const missingCategories = expectedCategories.filter(
    (name) => !categories.some((category) => category.name === name),
  );

  console.log(
    `Expected categories present: ${missingCategories.length === 0}`,
  );
  console.log(
    `All categories have creators: ${categories.every((category) => category.createdBy)}`,
  );
} catch (error) {
  console.error("Category verification failed:", error.message);
  process.exitCode = 1;
} finally {
  if (connected) {
    await disconnectDatabase();
  }
}
