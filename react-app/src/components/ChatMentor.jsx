
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./ChatMentor.css";

function ChatMentor() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [chatSessions, setChatSessions] = useState([]);

  // Current session ID
  const [sessionId, setSessionId] = useState(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem("novaUser") || "null"
      );

      return user?.userId
        ? localStorage.getItem(
            `novaai_mentor_session_${user.userId}`
          )
        : null;
    } catch {
      return null;
    }
  });

  // Load all previous chat sessions
  async function loadSessions() {
    try {
      const user = JSON.parse(
        localStorage.getItem("novaUser") || "null"
      );

      if (!user?.userId) return;

      const response = await fetch(
        `http://localhost:5000/api/chat/sessions?userId=${encodeURIComponent(user.userId)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load sessions.");
      }

      setChatSessions(data.sessions || []);

    } catch (error) {
      console.error("Sessions loading error:", error.message);
    }
  }

  // Load sessions when component opens
  useEffect(() => {
    loadSessions();
  }, []);

  // Load messages whenever selected session changes
  useEffect(() => {
    async function loadChatHistory() {
      if (!sessionId) {
        setMessages([]);
        return;
      }

      try {
        const user = JSON.parse(
          localStorage.getItem("novaUser") || "null"
        );

        if (!user?.userId) return;

        const response = await fetch(
          `http://localhost:5000/api/chat/history?userId=${encodeURIComponent(user.userId)}&sessionId=${encodeURIComponent(sessionId)}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load chat history.");
        }

        setMessages(
          (data.messages || []).map((item) => ({
            role: item.role,
            text: item.text,
          }))
        );

      } catch (error) {
        console.error("Chat history loading error:", error.message);
      }
    }

    loadChatHistory();
  }, [sessionId]);

  // Start a new chat
  function startNewChat() {
    setSessionId(null);
    setMessages([]);
    setInput("");

    const user = JSON.parse(
      localStorage.getItem("novaUser") || "null"
    );

    if (user?.userId) {
      localStorage.removeItem(
        `novaai_mentor_session_${user.userId}`
      );
    }
  }

  // Open an existing chat
  function openChat(id) {
    setMessages([]);
    setInput("");
    setSessionId(id);

    const user = JSON.parse(
      localStorage.getItem("novaUser") || "null"
    );

    if (user?.userId) {
      localStorage.setItem(
        `novaai_mentor_session_${user.userId}`,
        id
      );
    }
  }

  // Send message to Gemini and save it in MySQL
  async function sendMessage(event) {
    event.preventDefault();

    const message = input.trim();

    if (!message || loading) return;

    const user = JSON.parse(
      localStorage.getItem("novaUser") || "null"
    );

    if (!user?.userId) {
      alert("Please login first.");
      return;
    }

    const previousMessages = messages;

    const updatedMessages = [
      ...previousMessages,
      { role: "user", text: message },
    ];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch(
        "http://localhost:5000/api/chat",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message,
            userId: user.userId,
            sessionId,
            history: previousMessages.map((item) => ({
              role:
                item.role === "assistant" ? "model" : "user",
              text: item.text,
            })),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Something went wrong.");
      }

      // Save current session ID
      setSessionId(data.sessionId);

      localStorage.setItem(
        `novaai_mentor_session_${user.userId}`,
        data.sessionId
      );

      // Add AI response
      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: data.reply },
      ]);

      // Refresh previous chat list
      loadSessions();

    } catch (error) {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text:
            error.message ||
            "Couldn't connect to NovaAI. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Enter to send message
  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage(event);
    }
  }

  return (
    <section className="mentor-chat">

      {/* Previous Chat Sessions */}
      <div className="mentor-session-toolbar">

        <button
          type="button"
          onClick={startNewChat}
        >
          + New Chat
        </button>

        <div className="mentor-session-list">
          {chatSessions.map((chat) => (
            <button
              type="button"
              key={chat.session_id}
              className={
                String(sessionId) === String(chat.session_id)
                  ? "active-session"
                  : ""
              }
              onClick={() => openChat(chat.session_id)}
            >
              {chat.session_title || "New Chat"}
            </button>
          ))}
        </div>

      </div>

      {/* Chat Header */}
      <div className="mentor-chat-header">

        <div className="mentor-avatar">✳</div>

        <div>
          <h2>NovaAI Mentor</h2>
          <p>Your personal AI learning companion</p>
        </div>

        <span className="mentor-status">AI</span>

      </div>

      {/* Messages */}
      <div className="mentor-messages">

        {messages.length === 0 && (
          <div className="mentor-welcome">

            <div className="mentor-welcome-icon">✦</div>

            <h3>What would you like to learn?</h3>

            <p>
              Ask me about Java, DSA, AI/ML, projects or interviews.
            </p>

            <div className="mentor-suggestions">

              {[
                "Explain OOP in Java",
                "Help me practise DSA",
                "Give me an AI project idea",
              ].map((suggestion) => (
                <button
                  type="button"
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                >
                  {suggestion} ↗
                </button>
              ))}

            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            className={`mentor-message ${
              message.role === "user"
                ? "user-message"
                : "ai-message"
            }`}
            key={`${index}-${message.role}`}
          >

            <div className="message-label">
              {message.role === "user" ? "You" : "✳ NovaAI"}
            </div>

            <div className="message-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.text}
              </ReactMarkdown>
            </div>

          </div>
        ))}

        {loading && (
          <div className="mentor-message ai-message">

            <div className="message-label">✳ NovaAI</div>

            <div
              className="typing-indicator"
              aria-label="NovaAI is thinking"
            >
              <span />
              <span />
              <span />
            </div>

          </div>
        )}

      </div>

      {/* Message Input */}
      <form
        className="mentor-input-form"
        onSubmit={sendMessage}
      >

        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask your AI Mentor anything..."
          aria-label="Message your AI Mentor"
          disabled={loading}
          rows={1}
        />

        <button
          type="submit"
          disabled={loading || !input.trim()}
        >
          {loading ? "..." : "↑"}
        </button>

      </form>

      <p className="mentor-disclaimer">
        Enter to send · Shift + Enter for a new line
        <br />
        AI can make mistakes. Verify important information.
      </p>

    </section>
  );
}

export default ChatMentor;
