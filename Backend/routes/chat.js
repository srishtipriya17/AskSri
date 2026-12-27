
import express from "express";
import { v4 as uuidv4 } from "uuid";

import Thread from "../models/thread.js";
import getGroqResponse from "../utils/groq.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Protect all chat routes
router.use(authMiddleware);

// Test route - Create a new thread
router.post("/test", async (req, res) => {
  try {
    const thread = new Thread({
      threadId: uuidv4(),
      title: "Testing New Thread",
      userId: req.userId,
    });

    const response = await thread.save();
    res.status(201).json(response);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to save in DB" });
  }
});

// Get all chats belonging to logged-in user
router.get("/thread", async (req, res) => {
  try {
    const threads = await Thread.find({
      userId: req.userId,
    }).sort({ updatedAt: -1 });

    res.json(threads);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to fetch threads" });
  }
});

// Get messages of a particular chat
router.get("/thread/:threadId", async (req, res) => {
  const { threadId } = req.params;

  try {
    const thread = await Thread.findOne({
      threadId,
      userId: req.userId,
    });

    if (!thread) {
      return res.status(404).json({ error: "Thread not found" });
    }

    res.json(thread.messages);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to fetch chat" });
  }
});

// Rename a chat
router.put("/thread/:threadId/rename", async (req, res) => {
  const { threadId } = req.params;
  const { title } = req.body;

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({
      error: "Chat title cannot be empty",
    });
  }

  try {
    const updatedThread = await Thread.findOneAndUpdate(
      {
        threadId,
        userId: req.userId,
      },
      {
        $set: {
          title: title.trim(),
          updatedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!updatedThread) {
      return res.status(404).json({
        error: "Thread not found",
      });
    }

    res.json({
      success: true,
      thread: updatedThread,
    });
  } catch (error) {
    console.log("Rename chat error:", error);
    res.status(500).json({
      error: "Failed to rename chat",
    });
  }
});

// Regenerate the latest AI response
router.post("/thread/:threadId/regenerate", async (req, res) => {
  const { threadId } = req.params;
  const controller = new AbortController();

  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Regenerate request disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    const thread = await Thread.findOne({
      threadId,
      userId: req.userId,
    });

    if (!thread) {
      return res.status(404).json({ error: "Chat not found" });
    }

    let lastUserIndex = -1;

    for (let i = thread.messages.length - 1; i >= 0; i--) {
      if (thread.messages[i].role === "user") {
        lastUserIndex = i;
        break;
      }
    }

    if (lastUserIndex === -1) {
      return res.status(400).json({
        error: "No user message found",
      });
    }

    const lastUserMessage = thread.messages[lastUserIndex];

    const assistantReply = await getGroqResponse(
      lastUserMessage.content,
      controller.signal
    );

    if (controller.signal.aborted) return;

    const lastMessage = thread.messages[thread.messages.length - 1];

    if (lastMessage?.role === "assistant") {
      lastMessage.content = assistantReply;
    } else {
      thread.messages.push({
        role: "assistant",
        content: assistantReply,
      });
    }

    thread.updatedAt = new Date();
    await thread.save();

    if (!res.destroyed) {
      res.json({ reply: assistantReply });
    }
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted) {
      console.log("Regenerate generation cancelled.");
      return;
    }

    console.log("Regenerate route error:", error);

    if (!res.destroyed) {
      res.status(500).json({
        error: "Something went wrong while regenerating",
      });
    }
  }
});

// Edit a previous user message and regenerate AI response
router.put("/thread/:threadId/edit", async (req, res) => {
  const { threadId } = req.params;
  const { messageIndex, message } = req.body;

  if (
    !Number.isInteger(messageIndex) ||
    typeof message !== "string" ||
    !message.trim()
  ) {
    return res.status(400).json({
      error: "Invalid message details",
    });
  }

  const controller = new AbortController();

  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Edit request disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    const thread = await Thread.findOne({
      threadId,
      userId: req.userId,
    });

    if (!thread) {
      return res.status(404).json({
        error: "Thread not found",
      });
    }

    if (
      messageIndex < 0 ||
      messageIndex >= thread.messages.length
    ) {
      return res.status(400).json({
        error: "Invalid message index",
      });
    }

    if (thread.messages[messageIndex].role !== "user") {
      return res.status(400).json({
        error: "Only user messages can be edited",
      });
    }

    const previousMessages = thread.messages.slice(0, messageIndex);

    thread.messages = [
      ...previousMessages,
      {
        role: "user",
        content: message.trim(),
      },
    ];

    await thread.save();

    if (controller.signal.aborted) return;

    const assistantReply = await getGroqResponse(
      message.trim(),
      controller.signal
    );

    if (controller.signal.aborted) return;

    thread.messages.push({
      role: "assistant",
      content: assistantReply,
    });

    thread.updatedAt = new Date();
    await thread.save();

    if (!res.destroyed) {
      res.json({
        reply: assistantReply,
        messages: thread.messages,
      });
    }
  } catch (err) {
    if (err.name === "AbortError" || controller.signal.aborted) {
      console.log("Edit generation cancelled.");
      return;
    }

    console.log("Edit route error:", err);

    if (!res.destroyed) {
      res.status(500).json({
        error: "Failed to edit message",
      });
    }
  }
});

// Delete a chat belonging to logged-in user
router.delete("/thread/:threadId", async (req, res) => {
  const { threadId } = req.params;

  try {
    const deletedThread = await Thread.findOneAndDelete({
      threadId,
      userId: req.userId,
    });

    if (!deletedThread) {
      return res.status(404).json({
        error: "Thread not found",
      });
    }

    res.status(200).json({
      success: "Thread deleted successfully",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({
      error: "Failed to delete thread",
    });
  }
});

// Send message and get AI response
router.post("/chat", async (req, res) => {
  const { threadId, message } = req.body;

  if (!threadId || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      error: "Missing or invalid required fields",
    });
  }

  const controller = new AbortController();

  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Frontend disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    let thread = await Thread.findOne({
      threadId,
      userId: req.userId,
    });

    if (!thread) {
      // Don't allow a user to take over another user's thread ID.
      const existingThread = await Thread.exists({ threadId });

      if (existingThread) {
        return res.status(404).json({
          error: "Thread not found",
        });
      }

      thread = new Thread({
        threadId,
        title: message.trim(),
        userId: req.userId,
        messages: [
          {
            role: "user",
            content: message.trim(),
          },
        ],
      });
    } else {
      thread.messages.push({
        role: "user",
        content: message.trim(),
      });
    }

    await thread.save();

    if (controller.signal.aborted) return;

    const assistantReply = await getGroqResponse(
      message.trim(),
      controller.signal
    );

    if (controller.signal.aborted) return;

    thread.messages.push({
      role: "assistant",
      content: assistantReply,
    });

    thread.updatedAt = new Date();
    await thread.save();

    if (!res.destroyed) {
      res.json({ reply: assistantReply });
    }
  } catch (err) {
    if (err.name === "AbortError" || controller.signal.aborted) {
      console.log("Groq generation cancelled.");
      return;
    }

    console.log("Chat route error:", err);

    if (!res.destroyed) {
      res.status(500).json({
        error: "Something went wrong",
      });
    }
  }
});

export default router;
