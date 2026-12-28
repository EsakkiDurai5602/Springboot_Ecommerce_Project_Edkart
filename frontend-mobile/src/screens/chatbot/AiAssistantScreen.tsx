import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { History, Plus, Send, ShoppingCart, Sparkles, Trash2, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { MarkdownText } from '../../components/MarkdownText';
import { EdziaMascot } from '../../components/EdziaMascot';
import { EdziaFullBody } from '../../components/EdziaFullBody';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { aiService } from '../../services/aiService';
import { cartService } from '../../services/cartService';
import { orderService } from '../../services/orderService';
import { Product } from '../../types';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  products?: Product[];
  action?: string;
  redirectUrl?: string;
  couponCode?: string;
  suggestions?: string[];
}

export const AiAssistantScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { isAuthenticated, user } = useAuthStore();
  const { setCart, setWishlist, setAppliedCoupon } = useStore();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [conversations, setConversations] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const roleUpper = String(user?.role || 'USER').toUpperCase();
  const initialGreeting =
    roleUpper === 'ADMIN'
      ? `Welcome ${user?.fullName ? user.fullName.split(' ')[0] : 'Admin'}! I'm EDZIA (Admin Mode). Ask me to list submitted reports, inspect users or sellers, check platform sales, or moderate accounts.`
      : roleUpper === 'SELLER'
      ? `Welcome ${user?.fullName ? user.fullName.split(' ')[0] : 'Seller'}! I'm EDZIA (Seller Mode). Ask me about your products, inventory, orders, returns, discounts, or sales summary.`
      : `Hey ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I'm EDZIA, your intelligent shopping companion. Ask me for deals, compare products, manage your cart or wishlist, apply coupons, or track orders.`;
  const initialSuggestions =
    roleUpper === 'ADMIN'
      ? [
          'Show submitted reports',
          'List all sellers',
          'List all users',
          'Show platform sales summary',
        ]
      : roleUpper === 'SELLER'
      ? [
          'Show my revenue and sales summary',
          'Which of my products have low stock?',
          'Show orders received for my products',
          'Show my active discounts',
        ]
      : [
          'Find laptops under ₹60,000',
          'Show my wishlist',
          'Show items in my cart',
          'Best discounted headphones',
        ];
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: initialGreeting,
      suggestions: initialSuggestions,
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', content: text }]);
    setInput('');
    setSending(true);

    try {
      const res = await aiService.chat(text, conversationId);
      if (res.conversation_id) setConversationId(res.conversation_id);

      // Live-sync cart & wishlist from AI/MCP response
      if (res.data?.cart && Array.isArray(res.data.cart.items)) {
        setCart(res.data.cart);
      }
      if (res.data?.wishlist && Array.isArray(res.data.wishlist.items)) {
        setWishlist(res.data.wishlist);
      }

      if (res.data?.action === 'APPLY_COUPON' && res.data?.coupon_code) {
        const sub = res.data.cart?.selectedSubtotal ?? res.data.cart?.subtotal ?? 0;
        const couponRes = await orderService.validateCoupon(res.data.coupon_code, sub).catch(() => null);
        if (couponRes?.valid) setAppliedCoupon(couponRes);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.response,
          products: res.data?.products,
          action: res.data?.action,
          redirectUrl: res.data?.redirect_url,
          couponCode: res.data?.coupon_code,
          suggestions: res.suggested_queries,
        },
      ]);

      // Direct checkout redirect from Cart OR Wishlist via MCP!
      if (res.data?.action === 'REDIRECT_CHECKOUT' && res.data?.redirect_url === '/checkout') {
        if (res.data.coupon_code) {
          const sub = res.data.selected_cart?.subtotal ?? res.data.cart?.subtotal ?? 0;
          const couponRes = await orderService.validateCoupon(res.data.coupon_code, sub).catch(() => null);
          if (couponRes?.valid) setAppliedCoupon(couponRes);
        }
        setTimeout(() => {
          navigation.navigate('Checkout');
        }, 650);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: err?.message || 'Unable to reach AI service right now. Core shopping remains available.',
        },
      ]);
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const quickAdd = async (product: Product) => {
    try {
      const updated = await cartService.addItem(product.id, 1);
      setCart(updated);
      Alert.alert('Added', `${product.name} added to cart.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not add item.');
    }
  };

  const createWelcomeMessage = (): ChatMsg => ({
    id: `welcome_${Date.now()}`,
    role: 'assistant',
    content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am EdKart's AI Assistant. Ask me to search products, manage your cart or wishlist, move/copy wishlist items, apply coupons, track orders, or checkout directly.`,
    suggestions: [
      'Find laptops under ₹60,000',
      'Show my wishlist',
      'Show items in my cart',
      'Best discounted headphones',
    ],
  });

  const handleNewChat = () => {
    setConversationId(null);
    setMessages([createWelcomeMessage()]);
    setShowHistory(false);
  };

  const loadConversations = async () => {
    if (!isAuthenticated) {
      setConversations([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const list = await aiService.getConversations();
      setConversations(Array.isArray(list) ? list : []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const openHistory = () => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    setShowHistory(true);
    loadConversations();
  };

  const handleLoadConversation = async (id: string) => {
    try {
      const detail = await aiService.getConversation(id);
      const rawMsgs = Array.isArray(detail?.messages) ? detail.messages : [];
      const loaded: ChatMsg[] = rawMsgs.map((m: any, idx: number) => ({
        id: String(m.id || `${id}_${idx}`),
        role: m.role === 'user' ? 'user' : 'assistant',
        content: String(m.content || ''),
        products: m.data?.products,
        action: m.data?.action,
        redirectUrl: m.data?.redirect_url,
        couponCode: m.data?.coupon_code,
      }));
      setMessages(loaded.length > 0 ? loaded : [createWelcomeMessage()]);
      setConversationId(id);
      setShowHistory(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 120);
    } catch (err: any) {
      Alert.alert('History Error', err?.message || 'Unable to load that conversation.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await aiService.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => String(c.conversation_id || c.id) !== String(id)));
      if (conversationId === id) {
        handleNewChat();
      }
    } catch (err: any) {
      Alert.alert('Delete Failed', err?.message || 'Could not delete conversation.');
    }
  };

  const lastSuggestions = [...messages].reverse().find((m) => m.suggestions?.length)?.suggestions || [];

  return (
    <KeyboardAvoidingView
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingBottom: Platform.OS === 'android' ? keyboardHeight : 0,
      }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
    >
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.topBarLeft}>
          <EdziaMascot state={sending ? 'searching' : 'idle'} size={34} interactive />
          <View>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '900' }}>EDZIA</Text>
            <Text style={{ color: colors.textSubtle, fontSize: 10, fontWeight: '600' }}>
              {sending ? 'Working on it...' : 'Tap face to switch'}
            </Text>
          </View>
        </View>
        <View style={styles.topBarActions}>
          <TouchableOpacity
            onPress={openHistory}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            accessibilityLabel="Chat history"
          >
            <History size={15} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>History</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleNewChat}
            style={[styles.iconBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
            accessibilityLabel="New chat"
          >
            <Plus size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>New</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length <= 1 ? (
          <View style={{ alignItems: 'center', paddingVertical: 8 }}>
            <EdziaFullBody
              state={sending ? 'searching' : 'idle'}
              emotion={sending ? 'curious' : roleUpper === 'ADMIN' ? 'confident' : 'happy'}
              scale={0.86}
            />
          </View>
        ) : null}
        {messages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <View key={m.id} style={[styles.msgWrap, { alignItems: isUser ? 'flex-end' : 'flex-start' }]}>
              <View
                style={[
                  styles.bubble,
                  {
                    backgroundColor: isUser ? colors.primary : colors.card,
                    borderColor: isUser ? colors.primary : colors.border,
                  },
                ]}
              >
                {!isUser ? (
                  <View style={styles.aiTag}>
                    <Sparkles size={12} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>EDZIA</Text>
                  </View>
                ) : null}
                {isUser ? (
                  <Text style={{ color: '#FFFFFF', fontSize: 13, lineHeight: 19 }}>
                    {m.content}
                  </Text>
                ) : (
                  <MarkdownText content={m.content} color={colors.text} fontSize={13} lineHeight={19} />
                )}

                {Array.isArray(m.products) && m.products.length > 0 ? (
                  <View style={{ marginTop: 8, gap: 6 }}>
                    {m.products.slice(0, 4).map((prod) => {
                      const uri = resolveImageUrl(prod);
                      return (
                        <TouchableOpacity
                          key={prod.id}
                          onPress={() => navigation.navigate('ProductDetail', { productId: prod.id })}
                          style={[styles.prodCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                        >
                          <Image source={uri ? { uri } : undefined} style={styles.prodImg} contentFit="cover" />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                              {prod.name}
                            </Text>
                            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
                              {formatCurrency(prod.price, currency)}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => quickAdd(prod)}
                            style={[styles.addBtn, { backgroundColor: colors.primary }]}
                          >
                            <ShoppingCart size={13} color="#FFF" />
                          </TouchableOpacity>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
        {sending ? <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 8 }} /> : null}
      </ScrollView>

      {lastSuggestions.length > 0 ? (
        <View style={[styles.chipBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScrollContent}
          >
            {lastSuggestions.map((s, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => sendMessage(s)}
                style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                  {s}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: keyboardHeight > 0 ? 10 : Math.max(10, insets.bottom),
          },
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask about products, cart, wishlist, or orders..."
          placeholderTextColor={colors.textSubtle}
          style={[styles.input, { backgroundColor: colors.surfaceAlt, color: colors.text, borderColor: colors.border }]}
          onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120)}
          onSubmitEditing={() => sendMessage()}
        />
        <TouchableOpacity
          onPress={() => sendMessage()}
          disabled={sending || !input.trim()}
          style={[styles.sendBtn, { backgroundColor: colors.primary, opacity: sending || !input.trim() ? 0.5 : 1 }]}
        >
          <Send size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <Modal visible={showHistory} animationType="slide" onRequestClose={() => setShowHistory(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View
            style={[
              styles.historyHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: Math.max(insets.top, 12) + 8,
              },
            ]}
          >
            <View style={styles.topBarLeft}>
              <History size={18} color={colors.primary} />
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Chat History</Text>
            </View>
            <TouchableOpacity onPress={() => setShowHistory(false)} style={{ padding: 4 }}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {loadingHistory ? (
            <View style={styles.historyCenter}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 13 }}>Loading conversations…</Text>
            </View>
          ) : conversations.length === 0 ? (
            <View style={styles.historyCenter}>
              <Sparkles size={32} color={colors.textSubtle} />
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 10 }}>
                No Saved Conversations
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4, textAlign: 'center', paddingHorizontal: 28 }}>
                Start chatting with EDZIA and your conversations will automatically appear here across web and mobile.
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.historyList}>
              {conversations.map((conv) => {
                const cid = String(conv.conversation_id || conv.id);
                const isActive = cid === conversationId;
                const title = conv.title || conv.last_message || conv.preview || 'Shopping Conversation';
                const dateRaw = conv.updated_at || conv.created_at;
                const dateLabel = dateRaw
                  ? new Date(dateRaw).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';
                return (
                  <TouchableOpacity
                    key={cid}
                    onPress={() => handleLoadConversation(cid)}
                    style={[
                      styles.historyItem,
                      {
                        backgroundColor: isActive ? colors.primarySoft : colors.card,
                        borderColor: isActive ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={2}>
                        {title}
                      </Text>
                      {dateLabel ? (
                        <Text style={{ color: colors.textSubtle, fontSize: 11, marginTop: 3 }}>{dateLabel}</Text>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteConversation(cid)}
                      style={styles.deleteBtn}
                      accessibilityLabel="Delete conversation"
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topBarActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  historyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  historyList: { padding: 14, gap: 10 },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  deleteBtn: { padding: 6 },
  scroll: { padding: 14, gap: 10 },
  msgWrap: { width: '100%' },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: 16, borderWidth: 1 },
  aiTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  prodCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, borderWidth: 1 },
  prodImg: { width: 40, height: 40, borderRadius: 6 },
  addBtn: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  chipBar: { height: 50, flexShrink: 0, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  chipScrollContent: { paddingHorizontal: 12, alignItems: 'center', gap: 8, paddingVertical: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, flexShrink: 0 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  sendBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
