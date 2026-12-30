import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import User from "../src/models/User.js";
import { USER_ROLES } from "../src/constants/roles.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../src/infrastructure/database/connection.js";

const confirmed = process.env.CONFIRM_CATEGORY_MIGRATION === "true";

const createSlug = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

let connected = false;

try {
  await connectDatabase();
  connected = true;

  const existingProductCategories = await Product.aggregate([
    {
      $group: {
        _id: { $trim: { input: "$category" } },
        productCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const administrators = await User.find({
    role: USER_ROLES.ADMIN,
    isActive: true,
  })
    .select("_id")
    .lean();

  if (administrators.length !== 1) {
    throw new Error(
      `Expected exactly one active administrator; found ${administrators.length}.`,
    );
  }

  const administratorId = administrators[0]._id;

  const migrationPlan = [];

  for (const item of existingProductCategories) {
    const name = item._id;

    if (!name || name.length < 2 || name.length > 80) {
      throw new Error(
        `Invalid existing product category name: ${JSON.stringify(name)}.`,
      );
    }

    const nameKey = name.toLowerCase();
    const slug = createSlug(name);

    if (!slug || slug.length > 100) {
      throw new Error(`Could not generate a valid slug for "${name}".`);
    }

    const existingByName = await Category.findOne({ nameKey }).lean();

    const existingBySlug = await Category.findOne({ slug }).lean();

    if (existingBySlug && !existingByName) {
      throw new Error(
        `Slug "${slug}" is already assigned to a different category.`,
      );
    }

    if (existingByName) {
      migrationPlan.push({
        name,
        productCount: item.productCount,
        action: "Already exists - skip",
      });
    } else {
      migrationPlan.push({
        name,
        productCount: item.productCount,
        action: "Create category",
      });
    }
  }

  console.log("\n========== CATEGORY MIGRATION PLAN ==========");
  console.table(migrationPlan);

  const categoriesToCreate = migrationPlan.filter(
    (item) => item.action === "Create category",
  );

  console.log(`Existing product categories: ${migrationPlan.length}`);
  console.log(`Categories to create: ${categoriesToCreate.length}`);

  if (!confirmed) {
    console.log(
      "\nDRY RUN: No database records were created or modified.",
    );
    console.log(
      'To apply this migration, explicitly set CONFIRM_CATEGORY_MIGRATION="true".',
    );
  } else {
    for (const item of categoriesToCreate) {
      const name = item.name;

      await Category.create({
        name,
        nameKey: name.toLowerCase(),
        slug: createSlug(name),
        createdBy: administratorId,
        isActive: true,
      });

      console.log(`Created category: ${name}`);
    }

    console.log("\nCategory migration completed.");
  }
} catch (error) {
  console.error("\nCategory migration failed:", error.message);
  process.exitCode = 1;
} finally {
  if (connected) {
    await disconnectDatabase();
  }
}
