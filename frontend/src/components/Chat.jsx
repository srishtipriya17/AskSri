
import { useState, useContext } from "react";
import "./Chat.css";
import { MyContext } from "../context/MyContext";

function Chat() {
  const [message, setMessage] = useState("");

  // Get shared chat functions and states from Context
  const {
    sendChatMessage,
    stopGenerating,
    isSending,
    error,
  } = useContext(MyContext);

  // Handle sending a message
  const handleSend = () => {
    const trimmedMessage = message.trim();

    if (!trimmedMessage || isSending) {
      return;
    }

    // Clear input and send message
    setMessage("");
    sendChatMessage(trimmedMessage);
  };

  return (
    <div className="chat-input-container">

      {/* Show error if message sending fails */}
      {error && <p className="chat-error">{error}</p>}

      <div className="input-box">

        {/* Message input */}
        <input
          type="text"
          placeholder="Message AskSri..."
          className="chat-input"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              handleSend();
            }
          }}
          disabled={isSending}
        />

        <span className="voice-icon" title="Voice input">
          🎙️
        </span>

        {/* Show Stop button while AI is generating */}
        {isSending ? (

          <button
            className="stop-btn"
            title="Stop generating"
            onClick={stopGenerating}
          >
            ■
          </button>

        ) : (

          /* Send button */
          <button
            className="send-btn"
            title="Send message"
            onClick={handleSend}
            disabled={message.trim() === ""}
          >
            ↑
          </button>

        )}

      </div>
    </div>
  );
}

export default Chat;
