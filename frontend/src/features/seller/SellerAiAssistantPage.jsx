import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  Trash2,
  TrendingUp,
  AlertTriangle,
  Package,
  Layers,
  ArrowRight,
  RefreshCw,
  ShoppingBag,
  History,
  Plus,
  X,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/formatters';
import { MarkdownMessage } from '../../components/ai/MarkdownMessage';
import { emitLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import { EdziaMascot } from '../../components/ai/EdziaMascot';
import { EdziaFullBody } from '../../components/ai/EdziaFullBody';

export const SellerAiAssistantPage = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([
    {
      id: 'init_seller',
      role: 'assistant',
      content: `Welcome back! I'm EDZIA (Seller Mode). I have direct access to your store inventory, sales summaries, discounts, and order records. What would you like to check today?`,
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

  const sellerSuggestions = [
    'Show my revenue and sales summary',
    'Which of my products have low stock?',
    'Show my active discounts',
    'Show orders received for my products',
    'Show my active catalog products',
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (customText) => {
    const text = (customText || inputText).trim();
    if (!text || loading) return;

    const userMsg = {
      id: 'user_' + Date.now(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setLoading(true);

    try {
      const res = await aiService.chat(text, conversationId);
      if (res.conversation_id) setConversationId(res.conversation_id);

      if (res.tool_executed && /seller_tools\./.test(res.tool_executed)) {
        if (/(?:stock|product|discount)/.test(res.tool_executed)) {
          emitLiveSync([SYNC_TOPICS.PRODUCTS, SYNC_TOPICS.DISCOUNTS]);
        } else if (/(?:order|after_sales|return)/.test(res.tool_executed)) {
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        }
      }

      const aiMsg = {
        id: 'ai_' + Date.now(),
        role: 'assistant',
        content: res.response,
        intent: res.intent,
        tool_executed: res.tool_executed,
        data: res.data,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: 'Unable to reach the AI microservice. Please ensure the AI service is active.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    setMessages([
      {
        id: 'cleared_' + Date.now(),
        role: 'assistant',
        content: 'New session started. What seller operations would you like to manage?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setConversationId(null);
    setShowHistory(false);
  };

  const loadConversations = async () => {
    setLoadingHistory(true);
    try {
      const list = await aiService.getConversations();
      setConversations(Array.isArray(list) ? list : list?.conversations || []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const toggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) loadConversations();
  };

  const handleLoadConversation = async (id) => {
    try {
      const detail = await aiService.getConversation(id);
      const loaded = (detail?.messages || []).map((m, idx) => ({
        id: m.id || `${id}_${idx}`,
        role: m.role,
        content: m.content,
        data: m.data,
        tool_executed: m.tool_executed,
        timestamp: m.created_at
          ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '',
      }));
      if (loaded.length > 0) setMessages(loaded);
      setConversationId(id);
      setShowHistory(false);
    } catch {
      // Keep current chat visible if loading fails
    }
  };

  const handleDeleteConversation = async (e, id) => {
    e.stopPropagation();
    try {
      await aiService.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => (c.conversation_id || c.id) !== id));
      if (conversationId === id) handleNewChat();
    } catch {
      // Ignore transient delete error
    }
  };

  return (
    <div className="h-[calc(100vh-10rem)] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden relative">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <EdziaMascot state={loading ? 'working' : 'idle'} size={42} interactive />
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              Merchant AI Operations Advisor
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                Store Scoped
              </span>
            </h2>
            <p className="text-xs text-slate-500">Manage products, inventory, discounts, orders, returns &amp; sales records</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleHistory}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              showHistory
                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="View Chat History"
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            onClick={handleNewChat}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
            title="New Chat"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Saved Chat History Panel */}
      {showHistory && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 max-h-64 overflow-y-auto p-4 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Saved Seller Chat History</span>
            <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="w-4 h-4" />
            </button>
          </div>
          {loadingHistory ? (
            <p className="text-xs text-slate-500 py-3">Loading saved conversations…</p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No saved conversations yet. Send a message to start saving history.</p>
          ) : (
            conversations.map((conv) => {
              const cid = conv.conversation_id || conv.id;
              const isActive = cid === conversationId;
              return (
                <div
                  key={cid}
                  onClick={() => handleLoadConversation(cid)}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    isActive
                      ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {conv.title || conv.last_message || conv.preview || 'Seller Conversation'}
                    </p>
                    {(conv.updated_at || conv.created_at) && (
                      <p className="text-[10px] text-slate-400">
                        {new Date(conv.updated_at || conv.created_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={(e) => handleDeleteConversation(e, cid)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length <= 1 && (
          <div className="flex flex-col items-center justify-center py-2">
            <EdziaFullBody state={loading ? 'working' : 'idle'} emotion={loading ? 'thinking' : 'happy'} scale={0.78} />
            <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 mt-1">EDZIA · Business Copilot</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-br-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-xs'
              }`}
            >
              {m.role === 'user' ? (
                <p className="whitespace-pre-line">{m.content}</p>
              ) : (
                <MarkdownMessage content={m.content} />
              )}

              {/* Analytics Card */}
              {m.data?.analytics && (
                <div className="mt-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-bold text-xs text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4" /> Verified Financial Breakdown
                    </span>
                    <span className="text-[11px] text-slate-400 font-semibold">{m.data.analytics.period}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-400 font-semibold">Total Revenue</p>
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {formatCurrency(m.data.analytics.totalRevenue)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-400 font-semibold">Orders Received</p>
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {m.data.analytics.totalOrders}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-400 font-semibold">Units Sold</p>
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {m.data.analytics.totalUnitsSold}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-400 font-semibold">Low Stock Items</p>
                      <p className="text-sm font-black text-amber-500">
                        {m.data.analytics.lowStockItemsCount}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Low Stock Alerts */}
              {m.data?.low_stock_items && m.data.low_stock_items.length > 0 && (
                <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Low Stock Warning ({m.data.low_stock_items.length} products need replenishment)</span>
                  </div>
                  <div className="divide-y divide-amber-200/50 dark:divide-amber-800/40">
                    {m.data.low_stock_items.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span>
                        <span className="font-bold text-rose-600 dark:text-rose-400">{item.stock} units left</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <span className="text-[10px] text-slate-400 mt-1 px-1">{m.timestamp}</span>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 w-fit">
            <div className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse"></div>
            <div className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse delay-150"></div>
            <div className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse delay-300"></div>
            <span className="text-xs text-slate-500 ml-1">Executing authorized seller tools...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Chips */}
      <div className="px-6 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
        <div className="flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
          {sellerSuggestions.map((s, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(s)}
              disabled={loading}
              className="px-3 py-1.5 rounded-full whitespace-nowrap bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Form Input */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-3"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about your inventory, sales revenue, or order fulfillment..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || loading}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
