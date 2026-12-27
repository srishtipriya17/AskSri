
import {
  createContext,
  useState,
  useEffect,
  useRef
} from "react";

import {
  getThreads,
  deleteThread,
  renameThread,
  sendMessage as sendMessageAPI,
} from "../api";

export const MyContext = createContext();

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

// Read saved user details safely
function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || null;
  } catch {
    return null;
  }
}

function createChat() {
  return {
    threadId: Date.now().toString(),
    title: "New Chat",
    messages: [],
  };
}

function MyContextProvider({ children }) {
  const [theme, setTheme] = useState("light");

  // Authentication states
  const [token, setToken] = useState(
    () => localStorage.getItem("token")
  );
  const [user, setUser] = useState(getStoredUser);

  const [chats, setChats] = useState([]);
  const [savedThreadIds, setSavedThreadIds] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [isLoadingChats, setIsLoadingChats] = useState(
  () => Boolean(localStorage.getItem("token"))
);

  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const abortControllerRef = useRef(null);

  // Register a new account
  const register = async (name, email, password) => {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Registration failed");
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    setToken(data.token);
    setUser(data.user);

    return data;
  };

  // Login an existing user
  const login = async (email, password) => {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Login failed");
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    setToken(data.token);
    setUser(data.user);

    return data;
  };

  // Logout the current user
  const logout = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setToken(null);
    setUser(null);

    setChats([]);
    setSavedThreadIds([]);
    setActiveThreadId(null);

    setIsSending(false);
    setError("");
  };

  // Load chats only after authentication
  useEffect(() => {
    const loadChats = async () => {
      if (!token) {
        setChats([]);
        setSavedThreadIds([]);
        setActiveThreadId(null);
        setIsLoadingChats(false);
        return;
      }

      setIsLoadingChats(true);

      try {
        const savedThreads = await getThreads();

        if (savedThreads.length > 0) {
          setChats(savedThreads);
          setSavedThreadIds(
            savedThreads.map((thread) => thread.threadId)
          );
          setActiveThreadId(savedThreads[0].threadId);
        } else {
          const firstChat = createChat();
          setChats([firstChat]);
          setActiveThreadId(firstChat.threadId);
        }
      } catch (error) {
        console.error("Error loading chats:", error);
        setChats([]);
        setSavedThreadIds([]);
        setActiveThreadId(null);
      } finally {
        setIsLoadingChats(false);
      }
    };

    loadChats();
  }, [token]);

  const activeChat = chats.find(
    (chat) => chat.threadId === activeThreadId
  );

  const messages = activeChat?.messages || [];

  // Create a new chat
  const newChat = () => {
    const chat = createChat();
    setChats((prevChats) => [chat, ...prevChats]);
    setActiveThreadId(chat.threadId);
    setError("");
  };

  // Select a chat
  const selectChat = (threadId) => {
    setActiveThreadId(threadId);
    setError("");
  };

  // Rename a chat
  const renameChat = async (threadId, newTitle) => {
    const trimmedTitle = newTitle.trim();

    if (!trimmedTitle) {
      throw new Error("Chat title cannot be empty");
    }

    const chat = chats.find(
      (item) => item.threadId === threadId
    );

    if (!chat) return;

    const existsInDatabase =
      savedThreadIds.includes(threadId) ||
      chat.messages?.length > 0;

    if (existsInDatabase) {
      await renameThread(threadId, trimmedTitle);
    }

    setChats((prevChats) =>
      prevChats.map((item) =>
        item.threadId === threadId
          ? { ...item, title: trimmedTitle }
          : item
      )
    );
  };

  // Delete a chat
  const deleteChat = async (threadId) => {
    const chatToDelete = chats.find(
      (chat) => chat.threadId === threadId
    );

    if (!chatToDelete) return;

    try {
      const existsInDatabase =
        savedThreadIds.includes(threadId) ||
        chatToDelete.messages?.length > 0;

      if (existsInDatabase) {
        await deleteThread(threadId);
      }

      const remainingChats = chats.filter(
        (chat) => chat.threadId !== threadId
      );

      setChats(remainingChats);

      setSavedThreadIds((prevIds) =>
        prevIds.filter((id) => id !== threadId)
      );

      if (activeThreadId === threadId) {
        if (remainingChats.length > 0) {
          setActiveThreadId(remainingChats[0].threadId);
        } else {
          const freshChat = createChat();
          setChats([freshChat]);
          setActiveThreadId(freshChat.threadId);
        }
      }
    } catch (error) {
      console.error("Error deleting chat:", error);
      throw error;
    }
  };

  // Update messages of the active chat
  const setMessages = (update) => {
    setChats((prevChats) =>
      prevChats.map((chat) => {
        if (chat.threadId !== activeThreadId) return chat;

        const newMessages =
          typeof update === "function"
            ? update(chat.messages)
            : update;

        const firstUserMessage = newMessages.find(
          (msg) => msg.role === "user"
        );

        const title =
          chat.title === "New Chat" && firstUserMessage
            ? firstUserMessage.content.slice(0, 30)
            : chat.title;

        return {
          ...chat,
          title,
          messages: newMessages,
        };
      })
    );
  };

  // Start a request
  const startRequest = () => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsSending(true);
    setError("");
    return controller;
  };

  // Finish a request
  const finishRequest = (controller) => {
    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
      setIsSending(false);
    }
  };

  // Send a message
  const sendChatMessage = async (text) => {
    const trimmedMessage = text.trim();
    const threadId = activeThreadId;

    if (!trimmedMessage || !threadId || abortControllerRef.current) {
      return;
    }

    const controller = startRequest();

    setChats((prevChats) =>
      prevChats.map((chat) => {
        if (chat.threadId !== threadId) return chat;

        const updatedMessages = [
          ...chat.messages,
          { role: "user", content: trimmedMessage },
        ];

        return {
          ...chat,
          title:
            chat.title === "New Chat"
              ? trimmedMessage.slice(0, 30)
              : chat.title,
          messages: updatedMessages,
        };
      })
    );

    try {
      const data = await sendMessageAPI(
        threadId,
        trimmedMessage,
        controller.signal
      );

      setChats((prevChats) =>
        prevChats.map((chat) =>
          chat.threadId === threadId
            ? {
                ...chat,
                messages: [
                  ...chat.messages,
                  { role: "assistant", content: data.reply },
                ],
              }
            : chat
        )
      );

      setSavedThreadIds((prevIds) =>
        prevIds.includes(threadId)
          ? prevIds
          : [...prevIds, threadId]
      );
    } catch (err) {
      if (err.name === "AbortError") {
        console.log("AI response stopped by user.");
      } else {
        console.error("Error sending message:", err);
        setError("Couldn't get a response. Please try again.");
      }
    } finally {
      finishRequest(controller);
    }
  };

  const startEditing = () => startRequest();

  const stopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const toggleTheme = () => {
    setTheme((prevTheme) =>
      prevTheme === "light" ? "dark" : "light"
    );
  };

  return (
    <MyContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,

        // Authentication
        user,
        token,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,

        // Chat functionality
        chats,
        activeThreadId,
        isLoadingChats,
        newChat,
        selectChat,
        renameChat,
        deleteChat,
        messages,
        setMessages,
        sendChatMessage,
        isSending,
        error,
        stopGenerating,
        startEditing,
        finishRequest,
      }}
    >
      {children}
    </MyContext.Provider>
  );
}

export default MyContextProvider;
