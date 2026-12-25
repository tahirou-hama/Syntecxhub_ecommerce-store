import bcrypt from "bcrypt";

import User from "../models/User.js";
import { USER_ROLES } from "../constants/roles.js";

const SALT_ROUNDS = 12;

export const createAuthService = ({
  UserModel = User,
  passwordHasher = bcrypt,
} = {}) => {
  const register = async ({ firstName, lastName, email, password }) => {
    const normalizedEmail = email.trim().toLowerCase();

    // Check for an existing account before hashing the password.
    const existingUser = await UserModel.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      const error = new Error("An account with this email already exists.");
      error.statusCode = 409;
      throw error;
    }

    const passwordHash = await passwordHasher.hash(password, SALT_ROUNDS);

    try {
      const user = await UserModel.create({
        firstName,
        lastName,
        email: normalizedEmail,
        passwordHash,
        role: USER_ROLES.CUSTOMER,
        isActive: true,
      });

      // Return only fields safe for the client.
      return {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      };
    } catch (error) {
      // Handle concurrent registrations with the same email.
      const isDuplicateEmail =
        error.code === 11000 &&
        (error.keyPattern?.email === 1 ||
          error.keyValue?.email === normalizedEmail);

      if (isDuplicateEmail) {
        const conflictError = new Error(
          "An account with this email already exists.",
        );
        conflictError.statusCode = 409;
        throw conflictError;
      }

      throw error;
    }
  };

  return { register };
};

const authService = createAuthService();

export default authService;
