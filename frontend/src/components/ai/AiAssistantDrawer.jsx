import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  History,
  Plus,
  Move,
  RotateCcw,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { wishlistService } from '../../services/ecommerceServices';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatCurrency, getProductImageUrl } from '../../utils/formatters';
import { EdziaMascot } from './EdziaMascot';
import { emitLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import { Alert } from '../ui/Alert';
import { MarkdownMessage } from './MarkdownMessage';

export const AiAssistantDrawer = ({ isOpen, onClose }) => {
  const { isAuthenticated, user } = useAuth();
  const { addToCart, syncServerCart, refreshCart, validateAndApplyCouponAsync, cartError, clearCartError } = useCart();
  const navigate = useNavigate();
  const redirectTimerRef = useRef(null);
  const drawerRef = useRef(null);
  const dragOffsetRef = useRef(null);

  const [messages, setMessages] = useState([
    {
      id: 'welcome_1',
      role: 'assistant',
      content: `Hey ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I'm EDZIA, your intelligent shopping companion. Ask me for the best deals, compare products, manage your cart or wishlist, or track your orders.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [position, setPosition] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const messagesEndRef = useRef(null);

  const defaultSuggestions = [
    'Find laptops under ₹60,000',
    'Find the best discounted headphones',
    'Suggest a smartphone with a good camera',
    'Show items in my cart',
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
        content: `Hey ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I'm EDZIA, your intelligent shopping companion. Ask me for the best deals, compare products, manage your cart or wishlist, or track your orders.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [isAuthenticated, user?.id, user?.fullName]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      if (isAuthenticated) {
        wishlistService.syncFromServer().catch(() => {});
      }
    }
  }, [messages, isOpen, isAuthenticated]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isDragging) return undefined;

    const handleMove = (clientX, clientY) => {
      if (!dragOffsetRef.current || !drawerRef.current) return;
      const rect = drawerRef.current.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      const nextLeft = Math.min(Math.max(8, clientX - dragOffsetRef.current.dx), maxX);
      const nextTop = Math.min(Math.max(8, clientY - dragOffsetRef.current.dy), maxY);
      setPosition({ left: nextLeft, top: nextTop });
    };

    const onMouseMove = (e) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e) => {
      if (e.touches?.[0]) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onEnd = () => {
      setIsDragging(false);
      dragOffsetRef.current = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [isDragging]);

  const startDrag = (e) => {
    if (e.target.closest('button')) return;
    if (!drawerRef.current) return;
    const rect = drawerRef.current.getBoundingClientRect();
    const clientX = e.touches?.[0]?.clientX ?? e.clientX;
    const clientY = e.touches?.[0]?.clientY ?? e.clientY;
    dragOffsetRef.current = {
      dx: clientX - rect.left,
      dy: clientY - rect.top,
    };
    setIsDragging(true);
  };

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

      // Live-sync cart state across CartPage, CartDrawer, and open tabs whenever AI touches cart
      if (res.data?.cart && Array.isArray(res.data.cart.items)) {
        syncServerCart(res.data.cart);
        emitLiveSync([SYNC_TOPICS.CART]);
      } else if (
        res.tool_executed &&
        /(?:add_item_to_my_cart|update_my_cart_item|remove_my_cart_item|clear_my_cart|select_cart_items)/.test(res.tool_executed)
      ) {
        refreshCart();
        emitLiveSync([SYNC_TOPICS.CART]);
      }

      // Live-apply validated promo/coupon code immediately into CartContext
      if (res.data?.action === 'APPLY_COUPON' && res.data?.coupon_code && validateAndApplyCouponAsync) {
        const activeSubtotal = res.data.cart?.selectedSubtotal ?? res.data.cart?.subtotal;
        await validateAndApplyCouponAsync(res.data.coupon_code, activeSubtotal);
        emitLiveSync([SYNC_TOPICS.COUPONS, SYNC_TOPICS.CART]);
      }

      // Live-sync wishlist state across WishlistPage, Navbar badge, and open tabs whenever AI touches wishlist
      if (res.data?.wishlist && Array.isArray(res.data.wishlist.items)) {
        wishlistService.setServerItems(res.data.wishlist.items);
        emitLiveSync([SYNC_TOPICS.WISHLIST]);
      } else if (
        res.tool_executed &&
        /(?:wishlist|move_wishlist|copy_wishlist|checkout_wishlist)/.test(res.tool_executed)
      ) {
        wishlistService.syncFromServer().catch(() => {});
        emitLiveSync([SYNC_TOPICS.WISHLIST]);
      }

      // Live-sync orders, cancellations, and returns across OrdersPage, Seller, and Admin views
      if (
        res.data?.after_sales_cases ||
        (res.tool_executed && /(?:request_after_sales_case|get_my_orders|track_my_order|get_my_after_sales)/.test(res.tool_executed))
      ) {
        emitLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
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

      // Redirect to payment/checkout page with selected items when instructed by AI assistant
      if (res.data?.action === 'REDIRECT_CHECKOUT' && res.data?.redirect_url) {
        if (res.data?.coupon_code && validateAndApplyCouponAsync) {
          const checkoutSubtotal = res.data.selected_cart?.subtotal ?? res.data.cart?.subtotal;
          await validateAndApplyCouponAsync(res.data.coupon_code, checkoutSubtotal);
        }
        try {
          await refreshCart();
        } catch {
          // Local synced cart from AI response already populates CheckoutPage
        }
        if (redirectTimerRef.current) {
          clearTimeout(redirectTimerRef.current);
        }
        redirectTimerRef.current = setTimeout(() => {
          onClose?.();
          navigate(res.data.redirect_url);
        }, 700);
      }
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
        content: 'Conversation started! How can I assist you with EdKart products, discounts, or your shopping cart today?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setConversationId(null);
    setShowHistory(false);
  };

  const loadConversations = async () => {
    if (!isAuthenticated) return;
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
    if (next) {
      loadConversations();
    }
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
      if (loaded.length > 0) {
        setMessages(loaded);
      }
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
      if (conversationId === id) {
        handleClearChat();
      }
    } catch {
      // Ignore transient delete errors
    }
  };

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const activeSuggestions =
    lastAssistantMsg?.suggested_queries && lastAssistantMsg.suggested_queries.length > 0
      ? lastAssistantMsg.suggested_queries
      : defaultSuggestions;

  if (!isOpen) return null;

  return (
    <div
      ref={drawerRef}
      style={
        position
          ? { left: `${position.left}px`, top: `${position.top}px`, right: 'auto', bottom: 'auto' }
          : undefined
      }
      className={`fixed z-50 flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        position ? '' : 'bottom-0 right-0 sm:bottom-4 sm:right-4'
      } ${isDragging ? 'select-none' : 'transition-all duration-200 ease-in-out'} ${
        isExpanded
          ? 'w-full sm:w-[600px] h-[90vh] sm:rounded-3xl'
          : 'w-full sm:w-[420px] h-[600px] sm:rounded-2xl'
      }`}
    >
      {/* Movable Header / Drag Handle */}
      <div
        onMouseDown={startDrag}
        onTouchStart={startDrag}
        title="Drag to move chat window anywhere on the page"
        className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 sm:rounded-t-2xl cursor-move"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <EdziaMascot state={loading ? 'searching' : 'idle'} size={40} interactive />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">EDZIA</h3>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
                Online
              </span>
              <Move className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Your Shopping Companion · Click face to switch</p>
          </div>
        </div>

        <div className="flex items-center gap-1 text-slate-400">
          {position && (
            <button
              onClick={() => setPosition(null)}
              title="Reset window position"
              className="p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          {isAuthenticated && (
            <button
              onClick={toggleHistory}
              title="Conversation history"
              className={`p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors ${
                showHistory ? 'text-brand-600 bg-brand-50 dark:bg-brand-950/40 dark:text-brand-400' : ''
              }`}
            >
              <History className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={handleClearChat}
            title="New conversation"
            className="p-1.5 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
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

      {/* Conversation History Drawer */}
      {showHistory && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 max-h-56 overflow-y-auto p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            <span>Recent Conversations</span>
            <button onClick={() => setShowHistory(false)} className="hover:text-slate-700 dark:hover:text-slate-200">
              Close
            </button>
          </div>
          {loadingHistory ? (
            <p className="text-xs text-slate-500 px-1 py-2">Loading conversation history...</p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 px-1 py-2">No previous conversations found.</p>
          ) : (
            conversations.map((conv) => {
              const cid = conv.conversation_id || conv.id;
              return (
                <div
                  key={cid}
                  onClick={() => handleLoadConversation(cid)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-colors ${
                    conversationId === cid
                      ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-brand-400'
                  }`}
                >
                  <span className="truncate font-medium">{conv.title || 'Shopping session'}</span>
                  <button
                    onClick={(e) => handleDeleteConversation(e, cid)}
                    title="Delete conversation"
                    className="p-1 text-slate-400 hover:text-rose-500 flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length <= 1 && (
          <div className="flex flex-col items-center justify-center pt-1 pb-2">
            <EdziaMascot state={loading ? 'curious' : 'happy'} size={64} interactive />
            <p className="text-[11px] font-semibold bg-gradient-to-r from-sky-500 via-blue-500 to-violet-500 bg-clip-text text-transparent mt-2">
              EDZIA · Shopping Companion
            </p>
          </div>
        )}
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
              {msg.role === 'user' ? (
                <p className="whitespace-pre-line">{msg.content}</p>
              ) : (
                <MarkdownMessage content={msg.content} />
              )}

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
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-[11px] text-brand-600 dark:text-brand-400 font-bold">
                                {formatCurrency(prod.price)}
                              </p>
                              {prod.originalPrice && Number(prod.originalPrice) > Number(prod.price) && (
                                <span className="text-[10px] text-slate-400 line-through">
                                  {formatCurrency(prod.originalPrice)}
                                </span>
                              )}
                              {Number(prod.discountPercent) > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                                  {Math.round(prod.discountPercent)}% OFF
                                </span>
                              )}
                            </div>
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

              {/* Render Checkout / Payment Redirect Banner if Returned */}
              {msg.data?.action === 'REDIRECT_CHECKOUT' && msg.data?.redirect_url && (
                <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Redirecting to payment ({msg.data.selected_items?.length || 1} selected item{(msg.data.selected_items?.length || 1) === 1 ? '' : 's'})
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      if (msg.data?.coupon_code && validateAndApplyCouponAsync) {
                        const checkoutSubtotal = msg.data.selected_cart?.subtotal ?? msg.data.cart?.subtotal;
                        await validateAndApplyCouponAsync(msg.data.coupon_code, checkoutSubtotal);
                      }
                      onClose?.();
                      navigate(msg.data.redirect_url);
                    }}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors flex items-center gap-1"
                  >
                    Pay Now <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Render After-Sales (Cancellation / Return) Status Card if Returned */}
              {Array.isArray(msg.data?.after_sales_cases) && msg.data.after_sales_cases.length > 0 && (
                <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    Request submitted ({msg.data.after_sales_cases[0]?.caseType || 'AFTER_SALES'})
                  </span>
                  <Link
                    to="/orders"
                    onClick={onClose}
                    className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5"
                  >
                    View Orders <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}

              {/* Render Cart Items Summary if Returned */}
              {msg.data?.cart?.items && Array.isArray(msg.data.cart.items) && msg.data.cart.items.length > 0 && (
                <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 space-y-1.5">
                  <div className="flex justify-between items-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <span>
                      {msg.data?.action === 'REDIRECT_CHECKOUT'
                        ? `Selected Subtotal: ${formatCurrency(msg.data.selected_cart?.subtotal ?? msg.data.cart.subtotal)}`
                        : `Cart Total: ${formatCurrency(msg.data.cart.subtotal)}`}
                    </span>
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
          {activeSuggestions.map((s, idx) => (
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
