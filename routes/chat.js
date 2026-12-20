import express from "express";
import rateLimit from "express-rate-limit";
import { authenticateToken } from "../middleware/authMiddleware.js"; // CHANGE: your middleware file name
import { chat } from "../utils/chatService.js"; // or ../services/chatService.js if you made that folder

const router = express.Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15, // 15 messages per minute
});

router.post("/", authenticateToken, chatLimiter, async (req, res) => {
  try {
    // Accept only plain text user/assistant messages from the client
    const messages = (req.body.messages || [])
      .filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.length <= 1000
      )
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return res.status(400).json({ error: "Invalid messages" });
    }

    // req.user was loaded from the database by authenticateToken
    const user = {
      name: req.user.name,   // CHANGE if your field is fullName / username
      email: req.user.email,
      role: req.user.role,
    };

    const reply = await chat(messages, user);
    res.json({ reply });
  }catch (err) {
  console.error("Chat error:", err);
  res.status(500).json({
    reply:
      "DEBUG: " + (err?.message || "unknown error") +
      " | key set: " + Boolean(process.env.GEMINI_API_KEY) +
      " | vertex flag: " + (process.env.GOOGLE_GENAI_USE_VERTEXAI || "none"),
  });
}
});

export default router;