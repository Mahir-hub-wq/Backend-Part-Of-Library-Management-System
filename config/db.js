import mongoose from "mongoose";

export const connectDB = async () => {
  try {
    await mongoose.connect(
      // "mongodb+srv://Mahir:Mahir123@cluster0.34mu5sf.mongodb.net/LibraryManagement"
      "mongodb://localhost:27017/LibraryManagement"
    );

    console.log("✅ DB Connected");
  } catch (err) {
    console.error("DATABASE CONNECTION ERROR HERE", err);
  }
};