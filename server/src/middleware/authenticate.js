import Session from "../models/Session.js";
import User from "../models/User.js";
import { verifyAccessToken } from "../utils/tokens.js";

export const createAuthenticateMiddleware = ({
  SessionModel = Session,
  UserModel = User,
  tokenVerifier = verifyAccessToken,
  clock = () => new Date(),
} = {}) => {
  return async (req, res, next) => {
    const accessToken = req.cookies?.accessToken;

    if (!accessToken) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    let payload;

    // Token errors are authentication failures, not server errors.
    try {
      payload = tokenVerifier(accessToken);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired access token.",
      });
    }

    if (
      !payload ||
      typeof payload.sub !== "string" ||
      typeof payload.sessionId !== "string"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired access token.",
      });
    }

    try {
      const session = await SessionModel.findOne({
        _id: payload.sessionId,
        user: payload.sub,
        revokedAt: null,
        expiresAt: { $gt: clock() },
      });

      if (!session) {
        return res.status(401).json({
          success: false,
          message: "Session is invalid or expired.",
        });
      }

      const user = await UserModel.findById(session.user);

      if (!user || !user.isActive) {
        if (user && !user.isActive) {
          await SessionModel.findOneAndUpdate(
            {
              _id: session._id,
              user: session.user,
              revokedAt: null,
            },
            {
              $set: {
                revokedAt: clock(),
                revokeReason: "account_deactivated",
              },
            },
            {
              returnDocument: "after",
            },
          );
        }

        return res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
      }

      // Role is always read from the database, never trusted from the JWT.
      req.auth = {
        userId: user._id.toString(),
        sessionId: session._id.toString(),
        role: user.role,
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

const authenticate = createAuthenticateMiddleware();

export default authenticate;
