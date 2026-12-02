const express = require("express");
const { generateVeyraReply } = require("../services/veyraService");

const router = express.Router();

router.post("/chat", async (req, res) => {
  const { message, history = [], search = false } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ message: "Enter a message for VEYRA AI." });
  }
  if (message.length > 12000) {
    return res.status(400).json({ message: "Messages must be 12,000 characters or less." });
  }
  if (!Array.isArray(history)) {
    return res.status(400).json({ message: "Invalid chat history." });
  }

  try {
    const result = await generateVeyraReply({
      message: message.trim(),
      history,
      search: Boolean(search),
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error("VEYRA AI request failed:", error.message);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "VEYRA could not complete the request.",
    });
  }
});

module.exports = router;
