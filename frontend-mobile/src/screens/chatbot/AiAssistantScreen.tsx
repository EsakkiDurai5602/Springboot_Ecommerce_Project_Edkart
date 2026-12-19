import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Send, ShoppingCart, Sparkles } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { MarkdownText } from '../../components/MarkdownText';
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
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am EdKart's AI Shopping & MCP Assistant. Ask me to search products, manage your cart or wishlist, move/copy wishlist items, apply coupons, track orders, or checkout directly.`,
      suggestions: [
        'Find laptops under ₹60,000',
        'Show my wishlist',
        'Show items in my cart',
        'Best discounted headphones',
      ],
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
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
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
                    <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>EdKart AI • MCP</Text>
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
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 44, backgroundColor: colors.surface }}
          contentContainerStyle={{ paddingHorizontal: 12, alignItems: 'center', gap: 8 }}
        >
          {lastSuggestions.map((s, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => sendMessage(s)}
              style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
            >
              <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>{s}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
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
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 10 },
  msgWrap: { width: '100%' },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: 16, borderWidth: 1 },
  aiTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  prodCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, borderWidth: 1 },
  prodImg: { width: 40, height: 40, borderRadius: 6 },
  addBtn: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  sendBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
