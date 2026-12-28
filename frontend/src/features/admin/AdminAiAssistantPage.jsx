import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  History,
  Plus,
  X,
  Flag,
  Users,
  Store,
  TrendingUp,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { MarkdownMessage } from '../../components/ai/MarkdownMessage';
import { Button } from '../../components/ui/Button';
import { EdziaMascot } from '../../components/ai/EdziaMascot';
import { EdziaFullBody } from '../../components/ai/EdziaFullBody';
import { emitLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const AdminAiAssistantPage = () => {
  const [messages, setMessages] = useState([
    {
      id: 'init_admin',
      role: 'assistant',
      content:
        "Welcome back! I'm EDZIA (Admin Mode). Ask me to check submitted reports, inspect users or sellers, summarize platform sales, or handle moderation safely.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const messagesEndRef = useRef(null);

  const suggestions = [
    { label: 'Show submitted reports', icon: Flag },
    { label: 'List all users', icon: Users },
    { label: 'List all sellers', icon: Store },
    { label: 'Show platform sales summary', icon: TrendingUp },
    { label: 'Show escalated reports', icon: Flag },
  ];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (customText) => {
    const text = (customText || inputText).trim();
    if (!text || loading) return;

    setMessages((prev) => [
      ...prev,
      {
        id: 'user_' + Date.now(),
        role: 'user',
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setInputText('');
    setLoading(true);

    try {
      const res = await aiService.chat(text, conversationId);
      if (res.conversation_id) setConversationId(res.conversation_id);

      if (res.tool_executed) {
        if (/report/.test(res.tool_executed)) emitLiveSync([SYNC_TOPICS.REPORTS]);
        if (/(?:user|seller|dashboard|analytics)/.test(res.tool_executed)) {
          emitLiveSync([SYNC_TOPICS.DASHBOARD]);
        }
        if (/order/.test(res.tool_executed)) emitLiveSync([SYNC_TOPICS.ORDERS]);
        if (/product/.test(res.tool_executed)) emitLiveSync([SYNC_TOPICS.PRODUCTS]);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: 'ai_' + Date.now(),
          role: 'assistant',
          content: res.response || 'No response received.',
          intent: res.intent,
          tool_executed: res.tool_executed,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: err?.message || 'Unable to reach the AI assistant service right now.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    setConversationId(null);
    setShowHistory(false);
    setMessages([
      {
        id: 'init_' + Date.now(),
        role: 'assistant',
        content: 'New admin session started. How can I help manage EdKart today?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const openHistory = async () => {
    setShowHistory(true);
    setLoadingHistory(true);
    try {
      const data = await aiService.getConversations();
      setConversations(Array.isArray(data) ? data : []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const loadConversation = async (id) => {
    try {
      const data = await aiService.getConversation(id);
      setConversationId(id);
      const msgs = (data?.messages || []).map((m, idx) => ({
        id: m.id || `h_${idx}`,
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content || '',
        timestamp: m.created_at
          ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '',
      }));
      if (msgs.length > 0) setMessages(msgs);
      setShowHistory(false);
    } catch {
      setShowHistory(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col h-[calc(100vh-8rem)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <EdziaMascot state={loading ? 'working' : 'idle'} size={42} interactive />
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white">EDZIA Admin Assistant</h1>
            <p className="text-xs text-slate-500">Manage reports, users, sellers &amp; platform analytics</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" leftIcon={<History className="w-3.5 h-3.5" />} onClick={openHistory}>
            History
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={handleNewChat}>
            New Chat
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
        {messages.length <= 1 && (
          <div className="flex flex-col items-center justify-center py-3">
            <EdziaFullBody state={loading ? 'working' : 'idle'} emotion={loading ? 'thinking' : 'confident'} scale={0.78} />
            <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 mt-1">EDZIA · Platform Intelligence</p>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
              }`}
            >
              {msg.role === 'assistant' ? (
                <MarkdownMessage content={msg.content} />
              ) : (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              )}
              {msg.timestamp && (
                <p className={`text-[10px] mt-1 ${msg.role === 'user' ? 'text-indigo-200' : 'text-slate-400'}`}>
                  {msg.timestamp}
                </p>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-3 text-xs text-slate-500">
              Thinking...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => {
          const Icon = s.icon;
          return (
            <Button
              key={s.label}
              size="xs"
              variant="outline"
              leftIcon={<Icon className="w-3 h-3" />}
              onClick={() => handleSend(s.label)}
              disabled={loading}
            >
              {s.label}
            </Button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2"
      >
        <input
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask about reports, users, sellers, or sales..."
          className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
        />
        <Button type="submit" size="sm" isLoading={loading} leftIcon={<Send className="w-3.5 h-3.5" />}>
          Send
        </Button>
      </form>

      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[75vh] overflow-y-auto p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm">Admin Chat History</h3>
              <button onClick={() => setShowHistory(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            {loadingHistory ? (
              <p className="text-xs text-slate-400">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <p className="text-xs text-slate-500">No previous conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => loadConversation(c.id)}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
                >
                  <p className="font-bold truncate">{c.title || 'Admin Session'}</p>
                  <p className="text-slate-400 text-[10px]">
                    {c.updated_at ? new Date(c.updated_at).toLocaleString() : ''}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
