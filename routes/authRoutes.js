import express from "express";
import {
  completeProfule,
  getProfile,
  getUsers,
  loginUser,
  registerAdmin,
  registerUser,
  updateProfile,
  verifyOtp,
} from "../controllers/authController.js";

import {
  authenticateToken,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const authRouter = express.Router();

// Registration Routes
authRouter.post("/register", registerUser);
authRouter.post("/verify-otp", verifyOtp);
authRouter.post("/complete-profile", completeProfule);

// Login routes

authRouter.post("/login", loginUser);
authRouter.post("/register-admin", registerAdmin);

// protected Routes

authRouter.get("/me", authenticateToken, getProfile);
authRouter.put("/update-profile", authenticateToken, updateProfile);

authRouter.get("/users", authenticateToken, authorizeRoles("admin"), getUsers);

export default authRouter;
