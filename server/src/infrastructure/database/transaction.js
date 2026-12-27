import mongoose from "mongoose";

export const runInMongoTransaction = async (operation) => {
  const databaseSession = await mongoose.startSession();

  try {
    return await databaseSession.withTransaction(() =>
      operation(databaseSession),
    );
  } finally {
    await databaseSession.endSession();
  }
};