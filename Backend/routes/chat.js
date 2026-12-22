
import express from "express";
import { v4 as uuidv4 } from "uuid";

import Thread from "../models/thread.js";
import getGroqResponse from "../utils/groq.js";

const router = express.Router();

// Test route - Create a new thread
router.post("/test", async (req, res) => {
  try {
    const thread = new Thread({
      threadId: uuidv4(),
      title: "Testing New Thread"
    });

    const response = await thread.save();

    res.status(201).json(response);

  } catch (err) {
    console.log(err);
    res.status(500).json({
      error: "Failed to save in DB"
    });
  }
});

// Get all threads
router.get("/thread", async (req, res) => {
  try {
    const threads = await Thread.find({})
      .sort({ updatedAt: -1 });

    res.json(threads);

  } catch (err) {
    console.log(err);
    res.status(500).json({
      error: "Failed to fetch threads"
    });
  }
});

// Get a particular thread
router.get("/thread/:threadId", async (req, res) => {
  const { threadId } = req.params;

  try {
    const thread = await Thread.findOne({ threadId });

    if (!thread) {
      return res.status(404).json({
        error: "Thread not found"
      });
    }

    res.json(thread.messages);

  } catch (err) {
    console.log(err);
    res.status(500).json({
      error: "Failed to fetch chat"
    });
  }
});

// Regenerate the latest AI response

// Regenerate the latest AI response
router.post("/thread/:threadId/regenerate", async (req, res) => {
  const { threadId } = req.params;

  // Create controller for cancellation
  const controller = new AbortController();

  // Detect frontend disconnection
  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Regenerate request disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    const thread = await Thread.findOne({ threadId });

    if (!thread) {
      return res.status(404).json({
        error: "Chat not found",
      });
    }

    // Find the latest user message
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

    // Generate a new response using Groq
    const assistantReply = await getGroqResponse(
      lastUserMessage.content,
      controller.signal
    );

    if (controller.signal.aborted) return;

    // Replace the previous assistant response
    const lastMessage = thread.messages[thread.messages.length - 1];

    if (lastMessage.role === "assistant") {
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
      res.json({
        reply: assistantReply,
      });
    }
  } catch (error) {
    if (
      error.name === "AbortError" ||
      controller.signal.aborted
    ) {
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

    // Generate a new response using Groq
    const newReply = await getGroqResponse(
      lastUserMessage.content
    );

    // Get the last message
    const lastMessage =
      thread.messages[thread.messages.length - 1];

    // Replace the previous AI response
    if (lastMessage && lastMessage.role === "assistant") {
      lastMessage.content = newReply;
    } else {
      thread.messages.push({
        role: "assistant",
        content: newReply
      });
    }

    // Update timestamp
    thread.updatedAt = new Date();

    // Save updated conversation
    await thread.save();

    res.json({
      reply: newReply
    });

  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Failed to regenerate response"
    });
  }
});





// Edit a previous user message and regenerate AI response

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
      error: "Invalid message details"
    });
  }

  // Create controller for this request
  const controller = new AbortController();

  // Detect frontend disconnection
  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Edit request disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    const thread = await Thread.findOne({ threadId });

    if (!thread) {
      return res.status(404).json({
        error: "Thread not found"
      });
    }

    // Validate message index
    if (
      messageIndex < 0 ||
      messageIndex >= thread.messages.length
    ) {
      return res.status(400).json({
        error: "Invalid message index"
      });
    }

    // Only user messages can be edited
    if (thread.messages[messageIndex].role !== "user") {
      return res.status(400).json({
        error: "Only user messages can be edited"
      });
    }

    // Keep messages before the edited message
    const previousMessages = thread.messages.slice(
      0,
      messageIndex
    );

    // Replace the edited message
    thread.messages = [
      ...previousMessages,
      {
        role: "user",
        content: message.trim()
      }
    ];

    // Save edited user message first
    await thread.save();

    if (controller.signal.aborted) {
      return;
    }

    // Generate AI response with cancellation support
    const assistantReply = await getGroqResponse(
      message.trim(),
      controller.signal
    );

    if (controller.signal.aborted) {
      return;
    }

    // Add new AI response
    thread.messages.push({
      role: "assistant",
      content: assistantReply
    });

    thread.updatedAt = new Date();

    await thread.save();

    if (!res.destroyed) {
      res.json({
        reply: assistantReply,
        messages: thread.messages
      });
    }

  } catch (err) {
    if (
      err.name === "AbortError" ||
      controller.signal.aborted
    ) {
      console.log("Edit generation cancelled.");
      return;
    }

    console.log(err);

    if (!res.destroyed) {
      res.status(500).json({
        error: "Failed to edit message"
      });
    }
  }
});


// Delete a thread
router.delete("/thread/:threadId", async (req, res) => {
  const { threadId } = req.params;

  try {
    const deletedThread = await Thread.findOneAndDelete({
      threadId
    });

    if (!deletedThread) {
      return res.status(404).json({
        error: "Thread not found"
      });
    }

    res.status(200).json({
      success: "Thread deleted successfully"
    });

  } catch (err) {
    console.log(err);
    res.status(500).json({
      error: "Failed to delete thread"
    });
  }
});

// Send message and get AI response

// Send message and get AI response
router.post("/chat", async (req, res) => {
  const { threadId, message } = req.body;

  if (!threadId || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      error: "Missing or invalid required fields"
    });
  }

  // Create controller for this request
  const controller = new AbortController();

  // Detect when frontend disconnects
  res.on("close", () => {
    if (!res.writableEnded) {
      console.log("Frontend disconnected. Stopping Groq...");
      controller.abort();
    }
  });

  try {
    let thread = await Thread.findOne({ threadId });

    if (!thread) {
      thread = new Thread({
        threadId,
        title: message,
        messages: [
          {
            role: "user",
            content: message
          }
        ]
      });
    } else {
      thread.messages.push({
        role: "user",
        content: message
      });
    }

    // Save user message before generating AI response
    await thread.save();

    // Stop if frontend already disconnected
    if (controller.signal.aborted) {
      return;
    }

    // Get response from Groq with cancellation signal
    const assistantReply = await getGroqResponse(
      message,
      controller.signal
    );

    // Don't save AI response if request was cancelled
    if (controller.signal.aborted) {
      return;
    }

    thread.messages.push({
      role: "assistant",
      content: assistantReply
    });

    thread.updatedAt = new Date();

    await thread.save();

    if (!res.destroyed) {
      res.json({
        reply: assistantReply
      });
    }

  } catch (err) {
    if (
      err.name === "AbortError" ||
      controller.signal.aborted
    ) {
      console.log("Groq generation cancelled.");
      return;
    }

    console.log(err);

    if (!res.destroyed) {
      res.status(500).json({
        error: "Something went wrong"
      });
    }
  }
});

export default router;
