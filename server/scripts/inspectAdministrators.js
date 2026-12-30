import User from "../src/models/User.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../src/infrastructure/database/connection.js";

let connected = false;

try {
  await connectDatabase();
  connected = true;

  const administrators = await User.find({
    role: "admin",
    isActive: true,
  })
    .select("_id role")
    .lean();

  console.log("\n========== ACTIVE ADMINISTRATOR ACCOUNTS ==========");
  console.log(`Found: ${administrators.length}`);

  console.table(
    administrators.map((user) => ({
      userId: user._id.toString(),
      role: user.role,
    })),
  );
} catch (error) {
  console.error("Administrator lookup failed:", error.message);
  process.exitCode = 1;
} finally {
  if (connected) {
    await disconnectDatabase();
  }
}
