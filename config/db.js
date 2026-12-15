import mongoose from "mongoose";

let connectionPromise;

export const connectDB = () => {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve();
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI)
      .then(() => {
        console.log("DB Connected");
      })
      .catch((err) => {
        connectionPromise = null;
        console.error("Database connection failed:", err.message);
        throw err;
      });
  }

  return connectionPromise;
};