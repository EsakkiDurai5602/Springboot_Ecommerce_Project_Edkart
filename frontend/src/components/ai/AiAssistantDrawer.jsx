import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Bot,
  Send,
  Trash2,
  X,
  ShoppingCart,
  Package,
  ExternalLink,
  RefreshCw,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Minimize2,
  Maximize2,
  User as UserIcon,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatCurrency, getProductImageUrl } from '../../utils/formatters';
import { Alert } from '../ui/Alert';

export const AiAssistantDrawer = ({ isOpen, onClose }) => {
  const { isAuthenticated, user } = useAuth();
  const { addToCart, cartError, clearCartError } = useCart();

  const [messages, setMessages] = useState([
    {
      id: 'welcome_1',
      role: 'assistant',
      content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am EdKart's AI Shopping Assistant. I can help you discover laptops and smartphones, manage your cart, and track your recent orders. What are you looking for today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const messagesEndRef = useRef(null);

  const defaultSuggestions = [
    'Find laptops under ₹60,000',
    'Show items in my cart',
    'Track my recent order',
    'Recommend top noise-cancelling headphones',
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    setConversationId(null);
    setInputText('');
    setMessages([
      {
        id: 'welcome_1',
        role: 'assistant',
        content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am EdKart's AI Shopping Assistant. I can help you discover laptops and smartphones, manage your cart, and track your recent orders. What are you looking for today?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [isAuthenticated, user?.id, user?.fullName]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (textToSend) => {
    const text = (textToSend || inputText).trim();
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
      if (!isAuthenticated) {
        // Unauthenticated demo response
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              id: 'ai_' + Date.now(),
              role: 'assistant',
              content: 'Please log in to your EdKart account to enable personalized cart actions, order tracking, and account-specific shopping assistance.',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          setLoading(false);
        }, 500);
        return;
      }

      const res = await aiService.chat(text, conversationId);
      if (res.conversation_id) {
        setConversationId(res.conversation_id);
      }

      const aiMsg = {
        id: 'ai_' + Date.now(),
        role: 'assistant',
        content: res.response,
        intent: res.intent,
        tool_executed: res.tool_executed,
        data: res.data,
        suggested_queries: res.suggested_queries || [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: 'Sorry, I encountered an issue connecting to the AI microservice. Please verify the AI service status or try again in a moment.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome_new',
        role: 'assistant',
        content: 'Conversation cleared! How can I assist you with EdKart products or your shopping cart today?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setConversationId(null);
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed bottom-0 right-0 z-50 transition-all duration-300 ease-in-out flex flex-col shadow-2xl border-l border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        isExpanded
          ? 'w-full sm:w-[600px] h-[90vh] sm:rounded-tl-3xl'
          : 'w-full sm:w-[420px] h-[600px] sm:rounded-tl-2xl'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 rounded-tl-2xl">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">EdKart AI Assistant</h3>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
                Online
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Powered by Local Ollama & RAG</p>
          </div>
        </div>

        <div className="flex items-center gap-1 text-slate-400">
          <button
            onClick={handleClearChat}
            title="Clear conversation"
            className="p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            title={isExpanded ? 'Collapse' : 'Expand'}
            className="p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors hidden sm:block"
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onClose}
            title="Close Assistant"
            className="p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed shadow-sm ${
                msg.role === 'user'
                  ? 'bg-brand-600 text-white rounded-br-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-xs'
              }`}
            >
              <p className="whitespace-pre-line">{msg.content}</p>

              {/* Render Product Cards if Returned by Tool */}
              {msg.data?.products && Array.isArray(msg.data.products) && msg.data.products.length > 0 && (
                <div className="mt-3 space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Recommended Products ({msg.data.products.length})
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {msg.data.products.map((prod) => (
                      <div
                        key={prod.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={getProductImageUrl(prod.imageUrl || prod.images?.[0]?.url, prod.category)}
                            alt={prod.name}
                            className="w-10 h-10 rounded-lg object-cover bg-slate-100 flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                              {prod.name}
                            </h4>
                            <p className="text-[11px] text-brand-600 dark:text-brand-400 font-bold">
                              {formatCurrency(prod.price)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <Link
                            to={`/product/${prod.id}`}
                            onClick={onClose}
                            className="p-1.5 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                            title="View Product"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            onClick={() => addToCart(prod, 1)}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors flex items-center gap-1"
                          >
                            <ShoppingCart className="w-3 h-3" />
                            Add
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Render Cart Items Summary if Returned */}
              {msg.data?.cart?.items && Array.isArray(msg.data.cart.items) && msg.data.cart.items.length > 0 && (
                <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 space-y-1.5">
                  <div className="flex justify-between items-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <span>Cart Total: {formatCurrency(msg.data.cart.subtotal)}</span>
                    <Link to="/cart" onClick={onClose} className="text-brand-600 hover:underline flex items-center gap-0.5">
                      View Cart <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
            <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 w-fit">
            <div className="w-2 h-2 rounded-full bg-brand-600 animate-pulse"></div>
            <div className="w-2 h-2 rounded-full bg-brand-600 animate-pulse delay-150"></div>
            <div className="w-2 h-2 rounded-full bg-brand-600 animate-pulse delay-300"></div>
            <span className="text-xs text-slate-500 ml-1">Analyzing catalog & executing tools...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompt Chips */}
      {cartError && (
        <div className="px-4 pt-2">
          <Alert variant="error" onClose={clearCartError}>
            {cartError}
          </Alert>
        </div>
      )}
      <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
          {defaultSuggestions.map((s, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(s)}
              disabled={loading}
              className="px-2.5 py-1 rounded-full whitespace-nowrap bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Input Box */}
      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about products, your cart, or track orders..."
            disabled={loading}
            className="flex-1 px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || loading}
            className="p-2 rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
