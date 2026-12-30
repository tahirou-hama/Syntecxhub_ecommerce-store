import Product from "../src/models/Product.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../src/infrastructure/database/connection.js";

let connected = false;

try {
  await connectDatabase();
  connected = true;

  const categories = await Product.aggregate([
    {
      $group: {
        _id: "$category",
        productCount: { $sum: 1 },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  const totalProducts = await Product.countDocuments();

  console.log("\n========== EXISTING PRODUCT CATEGORIES ==========");
  console.table(
    categories.map((category) => ({
      category: category._id,
      productCount: category.productCount,
    })),
  );

  console.log(`Total products: ${totalProducts}`);
  console.log(`Distinct categories: ${categories.length}`);
} catch (error) {
  console.error("Category inventory failed:", error.message);
  process.exitCode = 1;
} finally {
  if (connected) {
    await disconnectDatabase();
  }
}
