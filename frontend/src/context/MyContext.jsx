
import {
  createContext,
  useState,
  useEffect,
  useRef
} from "react";

import {
  getThreads,
  deleteThread,
  sendMessage as sendMessageAPI,
} from "../api";

// Create Context
export const MyContext = createContext();

// Create a new chat object
function createChat() {
  return {
    threadId: Date.now().toString(),
    title: "New Chat",
    messages: [],
  };
}

function MyContextProvider({ children }) {
  const [theme, setTheme] = useState("light");
  const [chats, setChats] = useState([]);
  const [savedThreadIds, setSavedThreadIds] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [isLoadingChats, setIsLoadingChats] = useState(true);

  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  // Store the active request controller
  const abortControllerRef = useRef(null);

  // Load chats from backend
  useEffect(() => {
    const loadChats = async () => {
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

        const firstChat = createChat();
        setChats([firstChat]);
        setActiveThreadId(firstChat.threadId);
      } finally {
        setIsLoadingChats(false);
      }
    };

    loadChats();
  }, []);

  // Get active chat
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

  // Select an existing chat
  const selectChat = (threadId) => {
    setActiveThreadId(threadId);
    setError("");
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

  // Start a request and create its controller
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

  // Send a message to AI
  const sendChatMessage = async (text) => {
    const trimmedMessage = text.trim();
    const threadId = activeThreadId;

    if (!trimmedMessage || !threadId || abortControllerRef.current) {
      return;
    }

    const controller = startRequest();

    // Add user message immediately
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

  // Start editing with a shared request controller
  const startEditing = () => {
    return startRequest();
  };

  // Stop the ongoing AI request
  const stopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // Toggle theme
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
        chats,
        activeThreadId,
        isLoadingChats,
        newChat,
        selectChat,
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
