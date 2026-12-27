
import { useContext } from "react";
import { MyContext } from "../context/MyContext";
import "./Sidebar.css";

function Sidebar({
  chats = [],
  activeThreadId,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onRenameChat,
  user,
  onLogout,
  isLoadingChats,
}) {
  const { theme, toggleTheme } = useContext(MyContext);

  // Delete chat
  const handleDelete = async (event, threadId) => {
    event.stopPropagation();

    const confirmDelete = window.confirm(
      "Are you sure you want to delete this chat?"
    );

    if (!confirmDelete) return;

    try {
      await onDeleteChat(threadId);
    } catch (error) {
      alert("Unable to delete chat. Please try again.");
    }
  };

  // Rename chat
  const handleRename = async (event, chat) => {
    event.stopPropagation();

    const newTitle = window.prompt(
      "Enter new chat name:",
      chat.title
    );

    if (newTitle === null) return;

    const trimmedTitle = newTitle.trim();

    if (!trimmedTitle) {
      alert("Chat name cannot be empty.");
      return;
    }

    if (trimmedTitle === chat.title) return;

    try {
      await onRenameChat(chat.threadId, trimmedTitle);
    } catch (error) {
      alert("Unable to rename chat. Please try again.");
    }
  };

  return (
    <div className={`sidebar ${theme}`}>
      {/* Sidebar Header */}
      <div className="sidebar-header">
        <h2 className="sidebar-logo">AskSri</h2>
        <span className="logo-icon">✦</span>
      </div>

      {/* New Chat */}
      <button className="new-chat-btn" onClick={onNewChat}>
        <span>+</span>
        New Chat
      </button>

      {/* Chat History */}
      <div className="chat-history">
        <h4 className="history-heading">Recent Chats</h4>

        {isLoadingChats ? (
          <p className="empty-history">Loading chats...</p>
        ) : chats.length === 0 ? (
          <p className="empty-history">No conversations yet</p>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.threadId}
              className={`chat-item ${
                activeThreadId === chat.threadId ? "active" : ""
              }`}
              onClick={() => onSelectChat(chat.threadId)}
            >
              <span className="chat-icon">◷</span>

              <span className="chat-title">{chat.title}</span>

              {/* Rename Button */}
              <button
                className="rename-chat-btn"
                title="Rename chat"
                onClick={(event) => handleRename(event, chat)}
              >
                ✎
              </button>

              {/* Delete Button */}
              <button
                className="delete-chat-btn"
                title="Delete chat"
                onClick={(event) =>
                  handleDelete(event, chat.threadId)
                }
              >
                🗑
              </button>
            </div>
          ))
        )}
      </div>

      {/* Theme Toggle */}
      <button className="theme-toggle-btn" onClick={toggleTheme}>
        {theme === "light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
      </button>

      {/* User Profile and Logout */}
      <div className="sidebar-footer">
        <div className="user-avatar">
          {user?.name?.charAt(0).toUpperCase() || "U"}
        </div>

        <div className="user-info">
          <h4>{user?.name || "AskSri User"}</h4>
          <p>{user?.email || "Personal Account"}</p>
        </div>

        <button
          className="logout-btn"
          onClick={onLogout}
          title="Logout"
        >
          ↪
        </button>
      </div>
    </div>
  );
}

export default Sidebar;
