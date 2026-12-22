
import {
  useContext,
  useEffect,
  useRef,
  useState
} from "react";

import ReactMarkdown from "react-markdown";

import {
  Prism as SyntaxHighlighter
} from "react-syntax-highlighter";

import {
  vscDarkPlus
} from "react-syntax-highlighter/dist/esm/styles/prism";

import { MyContext } from "../context/MyContext";

import {
  regenerateResponse,
  editMessage
} from "../api";

import "./ChatWindow.css";

// Code block component with syntax highlighting
function CodeBlock({ className, children, ...props }) {
  const match = /language-(\w+)/.exec(className || "");

  const code = String(children).replace(/\n$/, "");

  // Copy code
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      alert("Code copied!");
    } catch (error) {
      console.error("Failed to copy code:", error);
      alert("Unable to copy code.");
    }
  };

  if (!match) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  return (
    <div className="code-block-container">
      <div className="code-block-header">
        <span>{match[1]}</span>

        <button
          onClick={handleCopy}
          className="copy-code-btn"
        >
          Copy Code
        </button>
      </div>

      <SyntaxHighlighter
        language={match[1]}
        style={vscDarkPlus}
        PreTag="div"
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}

function ChatWindow() {

  // Get values and functions from Context
  const {
    messages,
    newChat,
    sendChatMessage,
    isSending,
    activeThreadId,
    setMessages,
    startEditing,
    finishRequest,
    stopGenerating,
  } = useContext(MyContext);

  const messagesListRef = useRef(null);

  // Regenerate loading state
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Edit message states
  const [editingIndex, setEditingIndex] = useState(null);
  const [editedText, setEditedText] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  // Copy message state
  const [copiedMessageIndex, setCopiedMessageIndex] = useState(null);

  // Automatically scroll to latest message
  useEffect(() => {
    const chatContainer = messagesListRef.current;

    if (chatContainer) {
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }
  }, [messages, isRegenerating]);

  // Handle suggestion card clicks
  const handleSuggestionClick = (prompt) => {
    if (isSending || isRegenerating || isEditing) return;

    sendChatMessage(prompt);
  };

  // Regenerate the latest AI response
  const handleRegenerate = async () => {
    if (!activeThreadId || isSending || isRegenerating) return;

    const controller = startEditing();
    setIsRegenerating(true);

    try {
      const data = await regenerateResponse(
        activeThreadId,
        controller.signal
      );

      setMessages((prevMessages) => {
        const updatedMessages = [...prevMessages];

        if (
          updatedMessages.length > 0 &&
          updatedMessages[updatedMessages.length - 1].role === "assistant"
        ) {
          updatedMessages[updatedMessages.length - 1] = {
            role: "assistant",
            content: data.reply,
          };
        } else {
          updatedMessages.push({
            role: "assistant",
            content: data.reply,
          });
        }

        return updatedMessages;
      });

    } catch (error) {
      if (error.name === "AbortError") {
        console.log("Regenerate stopped by user.");
      } else {
        console.error("Regenerate error:", error);
        alert("Couldn't regenerate response. Please try again.");
      }
    } finally {
      finishRequest(controller);
      setIsRegenerating(false);
    }
  };

  // Open the edit box for a user message
  const handleEditClick = (index, content) => {
    setEditingIndex(index);
    setEditedText(content);
  };

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditedText("");
  };

  // Copy complete message
  const handleCopyMessage = async (content, index) => {
    try {
      await navigator.clipboard.writeText(content);

      setCopiedMessageIndex(index);

      // Reset copied status after 1.5 seconds
      setTimeout(() => {
        setCopiedMessageIndex(null);
      }, 1500);

    } catch (error) {
      console.error("Failed to copy message:", error);
      alert("Unable to copy message.");
    }
  };

  // Save edited message and generate a new AI response
  const handleSaveEdit = async () => {
    const trimmedMessage = editedText.trim();

    if (!trimmedMessage || !activeThreadId || isSending) {
      return;
    }

    // Start shared generating state
    const controller = startEditing();

    setIsEditing(true);

    try {
      const data = await editMessage(
        activeThreadId,
        editingIndex,
        trimmedMessage,
        controller.signal
      );

      // Update conversation with backend response
      setMessages(data.messages);

      setEditingIndex(null);
      setEditedText("");

    } catch (error) {
      if (error.name === "AbortError") {
        console.log("Edit response stopped by user.");
      } else {
        console.error("Edit message error:", error);
        alert("Couldn't edit message. Please try again.");
      }
    } finally {
      finishRequest(controller);
      setIsEditing(false);
    }
  };

  return (
    <div className="chat-window">

      {/* Chat header */}
      <div className="chat-header">
        <h3>AskSri</h3>

        <button
          className="header-new-chat-btn"
          onClick={newChat}
          disabled={isSending || isRegenerating || isEditing}
        >
          + New Chat
        </button>
      </div>

      <div className="chat-body">

        {messages.length === 0 ? (

          // Welcome screen
          <div className="welcome-section">

            <div className="welcome-icon">✦</div>

            <h1>What can I help you with?</h1>

            <p>
              Ask anything. Let's figure it out together.
            </p>

            <div className="suggestion-grid">

              <button
                className="suggestion-card"
                onClick={() =>
                  handleSuggestionClick(
                    "Help me write code. Ask me what programming language or problem I want to work on, then guide me step by step."
                  )
                }
                disabled={isSending || isRegenerating || isEditing}
              >
                <span>⌘</span>
                <h4>Write code</h4>
                <p>Build and debug your projects</p>
              </button>

              <button
                className="suggestion-card"
                onClick={() =>
                  handleSuggestionClick(
                    "Help me improve my writing. Ask me to share the text and tell you the tone I want."
                  )
                }
                disabled={isSending || isRegenerating || isEditing}
              >
                <span>✎</span>
                <h4>Improve writing</h4>
                <p>Write and refine your ideas</p>
              </button>

              <button
                className="suggestion-card"
                onClick={() =>
                  handleSuggestionClick(
                    "Teach me a topic step by step in simple language, using examples and checking my understanding."
                  )
                }
                disabled={isSending || isRegenerating || isEditing}
              >
                <span>◈</span>
                <h4>Learn something</h4>
                <p>Understand new concepts</p>
              </button>

              <button
                className="suggestion-card"
                onClick={() =>
                  handleSuggestionClick(
                    "Help me brainstorm ideas. Ask me what topic or goal I want to explore."
                  )
                }
                disabled={isSending || isRegenerating || isEditing}
              >
                <span>⌕</span>
                <h4>Explore ideas</h4>
                <p>Brainstorm and discover</p>
              </button>

            </div>
          </div>

        ) : (

          // Chat messages
          <div
            className="messages-list"
            ref={messagesListRef}
          >

            {messages.map((msg, index) => (

              <div
                key={index}
                className={`message ${msg.role}`}
              >

                {/* Show editor when editing a user message */}
                {msg.role === "user" && editingIndex === index ? (

                  <div className="edit-message-container">

                    <textarea
                      className="edit-message-input"
                      value={editedText}
                      onChange={(e) => setEditedText(e.target.value)}
                      disabled={isEditing}
                      rows={3}
                    />

                    <div className="edit-message-actions">

                      <button
                        className="save-edit-btn"
                        onClick={handleSaveEdit}
                        disabled={!editedText.trim() || isEditing}
                      >
                        {isEditing
                          ? "Saving..."
                          : "Save & Regenerate"}
                      </button>

                      <button
                        className="cancel-edit-btn"
                        onClick={handleCancelEdit}
                        disabled={isEditing}
                      >
                        Cancel
                      </button>

                    </div>

                  </div>

                ) : (

                  // Render message content
                  msg.role === "assistant" ? (

                    <ReactMarkdown
                      components={{
                        code: CodeBlock
                      }}
                    >
                      {msg.content}
                    </ReactMarkdown>

                  ) : (
                    msg.content
                  )

                )}

                {/* Copy button below every message */}
                {editingIndex !== index && (
                  <button
                    className="copy-message-btn"
                    onClick={() => handleCopyMessage(msg.content, index)}
                  >
                    {copiedMessageIndex === index
                      ? "✓ Copied"
                      : "⧉ Copy"}
                  </button>
                )}

                {/* Edit button below user messages */}
                {msg.role === "user" && editingIndex !== index && (

                  <button
                    className="edit-message-btn"
                    onClick={() => handleEditClick(index, msg.content)}
                    disabled={
                      isSending ||
                      isRegenerating ||
                      isEditing ||
                      editingIndex !== null
                    }
                  >
                    ✎ Edit
                  </button>

                )}

                {/* Regenerate button below latest AI response */}
                {msg.role === "assistant" &&
                  index === messages.length - 1 && (

                    <button
                      className="regenerate-btn"
                      onClick={handleRegenerate}
                      disabled={isSending || isRegenerating || isEditing}
                    >
                      {isRegenerating
                        ? "Regenerating..."
                        : "↻ Regenerate"}
                    </button>

                  )}

              </div>

            ))}

            {/* AI typing indicator */}
            {(isSending || isRegenerating || isEditing) && (

              <div className="message assistant typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>

            )}

          </div>

        )}

      </div>

    </div>
  );
}

export default ChatWindow;
