import express from "express";

import {
  applyFine,
  clearFine,
  getFineSetting,
  getIssues,
  getStudentIssues,
  issueMannualBook,
  returnBook,
  updateFineSettings,
} from "../controllers/bookController.js";

import {
  authenticateToken,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const bookRouter = express.Router();

// ======================================
// FINE SETTINGS
// ======================================

// Get fine settings
bookRouter.get("/fine-settings", authenticateToken, getFineSetting);

// Update fine settings (Admin only)
bookRouter.put(
  "/fine-settings",
  authenticateToken,
  authorizeRoles("admin"),
  updateFineSettings,
);

// ======================================
// BOOK ISSUE ROUTES
// ======================================

// Get all issued books (Admin only)
bookRouter.get(
  "/issues",
  authenticateToken,
  authorizeRoles("admin"),
  getIssues,
);

// Get issued books of logged-in student
bookRouter.get(
  "/issues/student",
  authenticateToken,
  authorizeRoles("user"),
  getStudentIssues,
);

// Issue manual books to student (Admin only)
bookRouter.post(
  "/issue-manual",
  authenticateToken,
  authorizeRoles("admin"),
  issueMannualBook,
);

// ======================================
// RETURN BOOK
// ======================================

bookRouter.put(
  "/issues/:id/return",
  authenticateToken,
  authorizeRoles("admin"),
  returnBook,
);

// ======================================
// FINE MANAGEMENT
// ======================================

// Apply fine (Admin only)
bookRouter.put(
  "/issues/:id/fine",
  authenticateToken,
  authorizeRoles("admin"),
  applyFine,
);

// Clear fine (Admin only)
bookRouter.put(
  "/issues/:id/clear-fine",
  authenticateToken,
  authorizeRoles("admin"),
  clearFine,
);

export default bookRouter;
