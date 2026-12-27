
import "./App.css";

import { useContext } from "react";
import { MyContext } from "./context/MyContext";

import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";
import Chat from "./components/Chat";
import Auth from "./components/Auth";

function App() {
  const {
    theme,
    chats,
    activeThreadId,
    newChat,
    selectChat,
    deleteChat,
    renameChat,
    isAuthenticated,
    logout,
    user,
    isLoadingChats,
  } = useContext(MyContext);

  // Show Login/Register if user is not authenticated
  if (!isAuthenticated) {
    return <Auth />;
  }

  return (
    <div className={`app ${theme}`}>
      <Sidebar
        chats={chats}
        activeThreadId={activeThreadId}
        onNewChat={newChat}
        onSelectChat={selectChat}
        onDeleteChat={deleteChat}
        onRenameChat={renameChat}
        user={user}
        onLogout={logout}
        isLoadingChats={isLoadingChats}
      />

      <div className="main-container">
        <ChatWindow />
        <Chat />
      </div>
    </div>
  );
}

export default App;
