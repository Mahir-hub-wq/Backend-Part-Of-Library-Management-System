import "dotenv/config";
import { setServers } from "node:dns/promises";

setServers(["1.1.1.1", "8.8.8.8"]);

import express from "express";
import cors from "cors";
import "dotenv/config";
import { connectDB } from "./config/db.js";
import authRouter from "./routes/authRoutes.js";
import studentRouter from "./routes/studentsRoutes.js";
import bookRouter from "./routes/bookRoutes.js";
import chatRoutes from "./routes/chat.js";

const PORT = 3000;

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// DB
connectDB();

// ROUTES
app.use("/api/auth", authRouter);
app.use("/api/students", studentRouter);
app.use("/api/books", bookRouter);
app.use("/api/chat", chatRoutes);

app.get("/", (req, res) => {
  res.send("API working");
});

app.listen(PORT, () => {
  console.log(`Server Started on http://localhost:${PORT}`);
});
