import bcrypt from "bcrypt";
import mongoose from "mongoose";

import User from "../models/User.js";
import Session from "../models/Session.js";
import RefreshToken from "../models/RefreshToken.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  calculateSessionExpiration,
  generateCsrfToken,
  hashCsrfToken,
} from "../utils/tokens.js";

const SALT_ROUNDS = 12;
const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
const INVALID_REFRESH_MESSAGE = "Invalid or expired refresh token.";

const createUnauthorizedError = (message) => {
  const error = new Error(message);
  error.statusCode = 401;
  return error;
};

const createSafeUser = (user) => ({
  id: user._id.toString(),
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
});

const runInMongoTransaction = async (operation) => {
  const databaseSession = await mongoose.startSession();

  try {
    return await databaseSession.withTransaction(() =>
      operation(databaseSession),
    );
  } finally {
    await databaseSession.endSession();
  }
};

export const createAuthService = ({
  UserModel = User,
  SessionModel = Session,
  RefreshTokenModel = RefreshToken,
  passwordHasher = bcrypt,
  accessTokenGenerator = generateAccessToken,
  refreshTokenGenerator = generateRefreshToken,
  refreshTokenHasher = hashRefreshToken,
  sessionExpirationCalculator = calculateSessionExpiration,
  transactionRunner = runInMongoTransaction,
  csrfTokenGenerator = generateCsrfToken,
  csrfTokenHasher = hashCsrfToken,
  clock = () => new Date(),
} = {}) => {
  const register = async ({ firstName, lastName, email, password }) => {
    const normalizedEmail = email.trim().toLowerCase();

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

      return createSafeUser(user);
    } catch (error) {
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

  const login = async ({ email, password }) => {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await UserModel.findOne({
      email: normalizedEmail,
    }).select("+passwordHash");

    if (!user) {
      throw createUnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await passwordHasher.compare(
      password,
      user.passwordHash,
    );

    if (!passwordMatches || !user.isActive) {
      throw createUnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const now = clock();
    const expiresAt = sessionExpirationCalculator(now);
    const refreshToken = refreshTokenGenerator();
    const refreshTokenHash = refreshTokenHasher(refreshToken);
    const csrfToken = csrfTokenGenerator();
    const csrfTokenHash = csrfTokenHasher(csrfToken);

    const transactionResult = await transactionRunner(
      async (databaseSession) => {
        const [createdSession] = await SessionModel.create(
          [
            {
              user: user._id,
              refreshTokenHash,
              csrfTokenHash,
              expiresAt,
              lastUsedAt: now,
            },
          ],
          {
            session: databaseSession,
          },
        );

        await RefreshTokenModel.create(
          [
            {
              session: createdSession._id,
              tokenHash: refreshTokenHash,
              expiresAt,
            },
          ],
          {
            session: databaseSession,
          },
        );

        const accessToken = accessTokenGenerator({
          userId: user._id,
          sessionId: createdSession._id,
        });

        return { accessToken };
      },
    );

    return {
      user: createSafeUser(user),
      accessToken: transactionResult.accessToken,
      refreshToken,
      csrfToken,
      sessionExpiresAt: expiresAt,
    };
  };

  const refresh = async ({ refreshToken }) => {
    if (
      typeof refreshToken !== "string" ||
      refreshToken.trim().length === 0
    ) {
      throw createUnauthorizedError(INVALID_REFRESH_MESSAGE);
    }

    const now = clock();
    const presentedTokenHash = refreshTokenHasher(refreshToken);

    // Generate replacement credentials before the transaction.
    // They are returned only if the database rotation succeeds.
    const newRefreshToken = refreshTokenGenerator();
    const newRefreshTokenHash = refreshTokenHasher(newRefreshToken);
    const newCsrfToken = csrfTokenGenerator();
    const newCsrfTokenHash = csrfTokenHasher(newCsrfToken);

    // Track callback retries so a concurrent rotation is not mistaken
    // for a later replay of an already-consumed token.
    let transactionCallbackAttempts = 0;

    const transactionResult = await transactionRunner(
      async (databaseSession) => {
        transactionCallbackAttempts += 1;

        const tokenRecord = await RefreshTokenModel.findOne({
          tokenHash: presentedTokenHash,
        })
          .select("+tokenHash")
          .session(databaseSession);

        if (!tokenRecord) {
          return { status: "invalid" };
        }

        // A previously consumed token indicates possible token theft.
        // Revoke the session and return normally so the transaction commits.
        if (tokenRecord.consumedAt) {
          // A consumed token on a retried callback can be the result
          // of another concurrent refresh request winning the race.
          if (transactionCallbackAttempts > 1) {
            return { status: "invalid" };
          }

          await SessionModel.findOneAndUpdate(
            {
              _id: tokenRecord.session,
              revokedAt: null,
            },
            {
              $set: {
                revokedAt: now,
                revokeReason: "token_reuse",
              },
            },
            {
              returnDocument: "after",
              session: databaseSession,
            },
          );

          return { status: "reused" };
        }

        if (
          !tokenRecord.expiresAt ||
          tokenRecord.expiresAt <= now
        ) {
          return { status: "invalid" };
        }

        const currentSession = await SessionModel.findOne({
          _id: tokenRecord.session,
          revokedAt: null,
          expiresAt: { $gt: now },
        })
          .select("+refreshTokenHash +csrfTokenHash")
          .session(databaseSession);

        if (!currentSession) {
          return { status: "invalid" };
        }

        const account = await UserModel.findById(currentSession.user)
          .session(databaseSession);

        if (!account || !account.isActive) {
          await SessionModel.findOneAndUpdate(
            {
              _id: currentSession._id,
              revokedAt: null,
            },
            {
              $set: {
                revokedAt: now,
                revokeReason: "account_deactivated",
              },
            },
            {
              returnDocument: "after",
              session: databaseSession,
            },
          );

          return { status: "inactive" };
        }

        // Consume the presented token only if it is still unused.
        const consumedToken = await RefreshTokenModel.findOneAndUpdate(
          {
            _id: tokenRecord._id,
            consumedAt: null,
            expiresAt: { $gt: now },
          },
          {
            $set: {
              consumedAt: now,
            },
          },
          {
            returnDocument: "after",
            session: databaseSession,
          },
        );

        if (!consumedToken) {
          return { status: "invalid" };
        }

        // Compare-and-swap: the session must still contain the hash
        // belonging to the token presented by this request.
        const updatedSession = await SessionModel.findOneAndUpdate(
          {
            _id: currentSession._id,
            refreshTokenHash: presentedTokenHash,
            revokedAt: null,
            expiresAt: { $gt: now },
          },
          {
            $set: {
              refreshTokenHash: newRefreshTokenHash,
              csrfTokenHash: newCsrfTokenHash,
              lastUsedAt: now,
            },
          },
          {
            returnDocument: "after",
            session: databaseSession,
          },
        );

        if (!updatedSession) {
          throw createUnauthorizedError(INVALID_REFRESH_MESSAGE);
        }

        // Retain the original absolute session expiration.
        await RefreshTokenModel.create(
          [
            {
              session: updatedSession._id,
              tokenHash: newRefreshTokenHash,
              expiresAt: updatedSession.expiresAt,
            },
          ],
          {
            session: databaseSession,
          },
        );

        const accessToken = accessTokenGenerator({
          userId: account._id,
          sessionId: updatedSession._id,
        });

        return {
          status: "success",
          user: createSafeUser(account),
          accessToken,
          sessionExpiresAt: updatedSession.expiresAt,
        };
      },
    );

    if (transactionResult.status !== "success") {
      throw createUnauthorizedError(INVALID_REFRESH_MESSAGE);
    }

    return {
      user: transactionResult.user,
      accessToken: transactionResult.accessToken,
      refreshToken: newRefreshToken,
      csrfToken: newCsrfToken,
      sessionExpiresAt: transactionResult.sessionExpiresAt,
    };
  };

  const logout = async ({ userId, sessionId }) => {
    if (!userId || !sessionId) {
      throw createUnauthorizedError("Authentication required.");
    }

    await SessionModel.findOneAndUpdate(
      {
        _id: sessionId,
        user: userId,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: clock(),
          revokeReason: "logout",
        },
      },
      {
        returnDocument: "after",
      },
    );

    // Idempotent: logging out an already-revoked session is still successful.
    return { success: true };
  };

  return {
    register,
    login,
    refresh,
    logout,
  };
};

const authService = createAuthService();

export default authService;
