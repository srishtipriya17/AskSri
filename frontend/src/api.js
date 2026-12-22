
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

// Get all chats
export async function getThreads() {
  const response = await fetch(`${API_BASE_URL}/thread`);

  if (!response.ok) {
    throw new Error("Failed to load chats");
  }

  return response.json();
}

// Get messages of a particular chat
export async function getThreadMessages(threadId) {
  const response = await fetch(
    `${API_BASE_URL}/thread/${threadId}`
  );

  if (!response.ok) {
    throw new Error("Failed to load chat messages");
  }

  return response.json();
}

// Send a message and get AI response
export async function sendMessage(threadId, message, signal) {
  const response = await fetch(`${API_BASE_URL}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ threadId, message }),
    signal,
  });

  if (!response.ok) {
    throw new Error("Failed to send message");
  }

  return response.json();
}

// Delete a chat
export async function deleteThread(threadId) {
  const response = await fetch(
    `${API_BASE_URL}/thread/${threadId}`,
    { method: "DELETE" }
  );

  if (!response.ok) {
    throw new Error("Failed to delete chat");
  }

  return response.json();
}

// Regenerate the latest AI response

// Regenerate the latest AI response
export async function regenerateResponse(threadId, signal) {
  const response = await fetch(
    `${API_BASE_URL}/thread/${threadId}/regenerate`,
    {
      method: "POST",
      signal,
    }
  );

  if (!response.ok) {
    throw new Error("Failed to regenerate response");
  }

  return response.json();
}

// Edit a previous user message
export async function editMessage(
  threadId,
  messageIndex,
  message,
  signal
) {
  const response = await fetch(
    `${API_BASE_URL}/thread/${threadId}/edit`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messageIndex, message }),
      signal,
    }
  );

  if (!response.ok) {
    throw new Error("Failed to edit message");
  }

  return response.json();
}
