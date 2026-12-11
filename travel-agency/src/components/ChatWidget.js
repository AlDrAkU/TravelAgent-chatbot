import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CHAT_API_URL, CHAT_TITLE, MAX_MESSAGE_LENGTH } from '../config/chat';
import './ChatWidget.css';

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm Dan, your Travel Chill assistant. Tell me where you'd like to go, your budget, or how long you can travel, and I'll help you plan.",
};

const makeId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const createInitialMessages = () => [{ ...INITIAL_MESSAGE }];

const ChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(createInitialMessages);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [serverConfig, setServerConfig] = useState({
    state: 'loading',
    configured: true,
    providerLabel: '',
    model: '',
    title: CHAT_TITLE,
  });

  const panelId = useId();
  const messagesId = useId();
  const inputId = useId();
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const toggleRef = useRef(null);

  useEffect(() => {
    if (import.meta.env.MODE === 'test') {
      setServerConfig((current) => ({ ...current, state: 'ready' }));
      return undefined;
    }

    let cancelled = false;

    fetch(`${CHAT_API_URL}/config`, {
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));

        if (!response.ok || typeof data.configured !== 'boolean') {
          throw new Error(data.error || 'Chat config unavailable.');
        }

        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setServerConfig({
            state: 'ready',
            configured: Boolean(data.configured),
            providerLabel: data.providerLabel || '',
            model: data.model || '',
            title: data.title || CHAT_TITLE,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServerConfig((current) => ({
            ...current,
            state: 'unavailable',
            configured: false,
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    const list = listRef.current;

    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, isSending, isOpen]);

  const close = useCallback(() => {
    setIsOpen(false);
    toggleRef.current?.focus();
  }, []);

  const resetConversation = useCallback(() => {
    setMessages(createInitialMessages());
    setDraft('');
    setError('');
  }, []);

  const sendMessage = useCallback(
    async (event) => {
      event?.preventDefault();

      const content = draft.trim().slice(0, MAX_MESSAGE_LENGTH);

      if (!content || isSending || !serverConfig.configured) {
        return;
      }

      const userMessage = { id: makeId(), role: 'user', content };
      const nextMessages = [...messages, userMessage];

      setMessages(nextMessages);
      setDraft('');
      setError('');
      setIsSending(true);

      try {
        const response = await fetch(CHAT_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            messages: nextMessages.map(({ role, content: messageContent }) => ({
              role,
              content: messageContent,
            })),
          }),
          signal: AbortSignal.timeout(65000),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const message = [data.error, data.hint].filter(Boolean).join(' ');
          throw new Error(message || 'The assistant could not answer right now.');
        }

        const reply = typeof data.reply === 'string' ? data.reply.trim() : '';

        if (!reply) {
          throw new Error('The assistant returned an empty answer.');
        }

        setMessages((current) => [
          ...current,
          { id: makeId(), role: 'assistant', content: reply },
        ]);
      } catch (requestError) {
        const message =
          requestError?.name === 'TimeoutError' || requestError?.name === 'AbortError'
            ? 'The assistant took too long to respond. Please try again.'
            : requestError?.message || 'Something went wrong. Please try again.';

        setError(message);
      } finally {
        setIsSending(false);
      }
    },
    [draft, isSending, messages, serverConfig.configured]
  );

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const handlePanelKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  const statusText = (() => {
    if (serverConfig.state === 'loading') {
      return 'Connecting…';
    }

    if (serverConfig.state === 'unavailable') {
      return 'Backend unavailable';
    }

    if (!serverConfig.configured) {
      return 'Not configured';
    }

    return [serverConfig.providerLabel, serverConfig.model]
      .filter((value) => value && value !== 'auto')
      .join(' · ');
  })();

  const isDisabled = isSending || !serverConfig.configured;

  return (
    <div className="chat-widget">
      {isOpen && (
        <section
          id={panelId}
          className="chat-panel"
          aria-label={`${serverConfig.title} chat`}
          onKeyDown={handlePanelKeyDown}
        >
          <header className="chat-header">
            <div className="chat-header-copy">
              <strong>{serverConfig.title}</strong>
              <span className="chat-status">
                <span
                  className={`chat-status-dot ${
                    serverConfig.configured ? 'is-online' : 'is-offline'
                  }`}
                  aria-hidden="true"
                />
                {statusText || 'Travel help'}
              </span>
            </div>
            <div className="chat-header-actions">
              <button
                type="button"
                className="chat-icon-button"
                onClick={resetConversation}
                aria-label="Start a new conversation"
                title="New conversation"
              >
                ↺
              </button>
              <button
                type="button"
                className="chat-icon-button"
                onClick={close}
                aria-label="Close chat"
                title="Close"
              >
                ×
              </button>
            </div>
          </header>

          {!serverConfig.configured && serverConfig.state !== 'loading' && (
            <div className="chat-notice" role="status">
              {serverConfig.state === 'unavailable' ? (
                <>
                  The chat backend is not reachable. Start it with{' '}
                  <code>npm start</code> (development) or <code>npm run serve</code>{' '}
                  (production).
                </>
              ) : (
                <>
                  Chat is not configured yet. Add <code>CHAT_PROVIDER</code> and{' '}
                  <code>CHAT_BASE_URL</code> to <code>.env</code>, then restart the
                  server.
                </>
              )}
            </div>
          )}

          <div
            id={messagesId}
            className="chat-messages"
            ref={listRef}
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={`chat-message chat-message-${message.role}`}
              >
                <p>{message.content}</p>
              </div>
            ))}

            {isSending && (
              <div className="chat-message chat-message-assistant">
                <span className="chat-typing" aria-label="Assistant is typing">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            )}
          </div>

          {error && (
            <div className="chat-error" role="alert">
              {error}
            </div>
          )}

          <form className="chat-composer" onSubmit={sendMessage}>
            <label className="chat-visually-hidden" htmlFor={inputId}>
              Message
            </label>
            <textarea
              id={inputId}
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about destinations, budgets, or itineraries…"
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={isDisabled}
            />
            <button
              type="submit"
              className="chat-send-button"
              disabled={isDisabled || !draft.trim()}
            >
              {isSending ? '…' : 'Send'}
            </button>
          </form>

          <p className="chat-footnote">
            AI can make mistakes. Verify prices and booking details.
          </p>
        </section>
      )}

      <button
        type="button"
        ref={toggleRef}
        className={`chat-toggle ${isOpen ? 'is-open' : ''}`}
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={isOpen ? 'Close travel chat' : 'Open travel chat'}
      >
        <span className="chat-toggle-icon" aria-hidden="true">
          {isOpen ? '×' : '💬'}
        </span>
        <span className="chat-toggle-label">{isOpen ? 'Close' : 'Ask Dan'}</span>
      </button>
    </div>
  );
};

export default ChatWidget;
