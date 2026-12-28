import bcrypt from "bcrypt";
import User from "../src/models/User.js";
import { USER_ROLES } from "../src/constants/roles.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../src/infrastructure/database/connection.js";

const SALT_ROUNDS = 12;

const bootstrapAdmin = async () => {
  if (process.env.CONFIRM_ADMIN_BOOTSTRAP !== "true") {
    throw new Error("Explicit administrator bootstrap confirmation is required.");
  }

  const firstName = process.env.BOOTSTRAP_ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.BOOTSTRAP_ADMIN_LAST_NAME?.trim();
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!firstName || firstName.length < 2 || firstName.length > 50) {
    throw new Error("First name must contain between 2 and 50 characters.");
  }

  if (!lastName || lastName.length < 2 || lastName.length > 50) {
    throw new Error("Last name must contain between 2 and 50 characters.");
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid administrator email address is required.");
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error("Password must contain at least 8 characters and no more than 72 UTF-8 bytes.");
  }

  await connectDatabase();
  connected = true;

  const existingAdmin = await User.findOne({
    role: USER_ROLES.ADMIN,
  }).select("_id").lean();

  if (existingAdmin) {
    throw new Error("An administrator already exists. Bootstrap refused.");
  }

  const existingUser = await User.findOne({ email })
    .select("_id")
    .lean();

  if (existingUser) {
    throw new Error("This email already belongs to an account. No account was changed.");
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  await User.create({
    firstName,
    lastName,
    email,
    passwordHash,
    role: USER_ROLES.ADMIN,
    isActive: true,
  });

  console.log("Initial administrator created successfully.");
  console.log(`Administrator email: ${email}`);
};

let connected = false;

try {
  await bootstrapAdmin();
} catch (error) {
  console.error("Administrator bootstrap failed:", error.message);
  process.exitCode = 1;
} finally {
  if (connected) {
    await disconnectDatabase();
  }
}
