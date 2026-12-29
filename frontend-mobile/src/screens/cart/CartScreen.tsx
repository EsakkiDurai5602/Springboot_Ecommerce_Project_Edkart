import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { CheckSquare, Minus, Plus, Square, Tag, Trash2, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { cartService } from '../../services/cartService';
import { orderService } from '../../services/orderService';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { useAppDialog } from '../../components/AppDialogProvider';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

export const CartScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { showToast } = useAppDialog();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { cart, setCart, appliedCoupon, setAppliedCoupon } = useStore();
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || '');
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  useEffect(() => {
    if (appliedCoupon?.code) {
      setCouponInput(appliedCoupon.code);
    }
  }, [appliedCoupon?.code]);

  if (!isAuthenticated) {
    return (
      <EmptyState
        title="Sign In to View Your Cart"
        description="Your cart syncs live across EdKart Web, Android, and iOS."
        actionLabel="Sign In"
        onAction={() => navigation.navigate('Login')}
      />
    );
  }

  const items = cart.items || [];
  if (items.length === 0) {
    return (
      <EmptyState
        title="Your Cart is Empty"
        description="Explore products or ask the AI Assistant to find deals for you."
        actionLabel="Start Shopping"
        onAction={() => navigation.navigate('Home')}
      />
    );
  }

  const selectedItems = items.filter((i) => i.selected !== false);
  const allSelected = selectedItems.length === items.length;
  const subtotal = selectedItems.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0);
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const shipping = subtotal > 1000 || subtotal === 0 ? 0 : 99;
  const discount = appliedCoupon?.valid
    ? appliedCoupon.discountType === 'FIXED'
      ? Math.min(subtotal, Number(appliedCoupon.discountValue || 0))
      : Math.round(subtotal * (Number(appliedCoupon.discountValue || 0) / 100) * 100) / 100
    : 0;
  const total = Math.max(0, subtotal + tax + shipping - discount);

  const toggleAll = async () => {
    try {
      const updated = await cartService.selectAll(!allSelected);
      setCart(updated);
    } catch (err: any) {
      showToast(err?.message || 'Could not update selection.', 'danger');
    }
  };

  const toggleOne = async (id: number, selected: boolean) => {
    try {
      const updated = await cartService.toggleSelection(id, !selected);
      setCart(updated);
    } catch (err: any) {
      showToast(err?.message || 'Could not update selection.', 'danger');
    }
  };

  const updateQty = async (id: number, nextQty: number) => {
    try {
      const updated =
        nextQty <= 0 ? await cartService.removeItem(id) : await cartService.updateItem(id, nextQty);
      setCart(updated);
    } catch (err: any) {
      showToast(err?.message || 'Could not update quantity.', 'warning');
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    setCouponFeedback(null);
    if (!code) {
      setCouponFeedback({ type: 'error', text: 'Enter a promo code (e.g. EDKART10 or SUPER20).' });
      return;
    }
    setApplyingCoupon(true);
    try {
      const res = await orderService.validateCoupon(code, subtotal);
      if (res?.valid) {
        setAppliedCoupon({ ...res, code: res.code || code });
        setCouponFeedback({
          type: 'success',
          text:
            res.discountType === 'FIXED'
              ? `Coupon ${res.code || code} applied (₹${res.discountValue} off)!`
              : `Coupon ${res.code || code} applied (${res.discountValue}% off)!`,
        });
      } else {
        setAppliedCoupon(null);
        setCouponFeedback({ type: 'error', text: res?.message || 'Invalid coupon code. Try EDKART10 or SUPER20.' });
      }
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponFeedback({ type: 'error', text: err?.message || 'Unable to validate coupon.' });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponFeedback(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.selectBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={toggleAll} style={styles.rowCenter}>
          {allSelected ? (
            <CheckSquare size={20} color={colors.primary} />
          ) : (
            <Square size={20} color={colors.textSubtle} />
          )}
          <Text style={[styles.selectAllText, { color: colors.text }]}>
            {allSelected ? 'Deselect All' : 'Select All'} ({selectedItems.length}/{items.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {items.map((item) => {
          const uri = resolveImageUrl(item.imageUrl);
          return (
            <View key={item.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TouchableOpacity onPress={() => toggleOne(item.id, item.selected !== false)} style={styles.check}>
                {item.selected !== false ? (
                  <CheckSquare size={20} color={colors.primary} />
                ) : (
                  <Square size={20} color={colors.textSubtle} />
                )}
              </TouchableOpacity>

              <Image source={uri ? { uri } : undefined} style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]} contentFit="cover" />

              <View style={styles.flex}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={[styles.price, { color: colors.primary }]}>
                  {formatCurrency(item.price, currency)}
                </Text>
                <View style={styles.qtyRow}>
                  <TouchableOpacity
                    onPress={() => updateQty(item.id, item.quantity - 1)}
                    style={[styles.qtyBtn, { borderColor: colors.border }]}
                  >
                    <Minus size={14} color={colors.text} />
                  </TouchableOpacity>
                  <Text style={[styles.qtyVal, { color: colors.text }]}>{item.quantity}</Text>
                  <TouchableOpacity
                    onPress={() => updateQty(item.id, item.quantity + 1)}
                    style={[styles.qtyBtn, { borderColor: colors.border }]}
                  >
                    <Plus size={14} color={colors.text} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => updateQty(item.id, 0)} style={{ marginLeft: 'auto' }}>
                    <Trash2 size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}

        <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.couponRow}>
            <View style={[styles.couponInputWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Tag size={15} color={colors.textSubtle} />
              <TextInput
                value={couponInput}
                onChangeText={setCouponInput}
                placeholder="Coupon code (EDKART10 / SUPER20)"
                placeholderTextColor={colors.textSubtle}
                autoCapitalize="characters"
                returnKeyType="done"
                onSubmitEditing={handleApplyCoupon}
                style={[styles.couponTextInput, { color: colors.text }]}
              />
            </View>
            <Button
              title="Apply"
              onPress={handleApplyCoupon}
              loading={applyingCoupon}
              style={styles.applyBtn}
            />
          </View>

          {appliedCoupon?.valid ? (
            <View style={[styles.appliedPill, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
              <Text style={{ color: colors.success, fontSize: 12, fontWeight: '700', flex: 1 }}>
                {appliedCoupon.code} applied (
                {appliedCoupon.discountType === 'FIXED'
                  ? `₹${appliedCoupon.discountValue} off`
                  : `${appliedCoupon.discountValue}% off`}
                )
              </Text>
              <TouchableOpacity onPress={handleRemoveCoupon} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={15} color={colors.success} />
              </TouchableOpacity>
            </View>
          ) : null}

          {couponFeedback ? (
            <Text
              style={{
                color: couponFeedback.type === 'success' ? colors.success : colors.danger,
                fontSize: 12,
                fontWeight: '600',
              }}
            >
              {couponFeedback.text}
            </Text>
          ) : null}

          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>Selected Subtotal</Text>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{formatCurrency(subtotal, currency)}</Text>
          </View>
          {discount > 0 ? (
            <View style={styles.line}>
              <Text style={{ color: colors.success }}>Coupon ({appliedCoupon?.code})</Text>
              <Text style={{ color: colors.success, fontWeight: '700' }}>-{formatCurrency(discount, currency)}</Text>
            </View>
          ) : null}
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>GST (5%)</Text>
            <Text style={{ color: colors.text }}>{formatCurrency(tax, currency)}</Text>
          </View>
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>Shipping</Text>
            <Text style={{ color: shipping === 0 ? colors.success : colors.text }}>
              {shipping === 0 ? 'FREE' : formatCurrency(shipping, currency)}
            </Text>
          </View>
          <View style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 6 }]}>
            <Text style={{ color: colors.text, fontWeight: '900', fontSize: 15 }}>Total Payable</Text>
            <Text style={{ color: colors.text, fontWeight: '900', fontSize: 16 }}>{formatCurrency(total, currency)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <Button
          title={`Checkout Selected (${selectedItems.length})`}
          disabled={selectedItems.length === 0}
          onPress={() => navigation.navigate('Checkout')}
          size="lg"
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectBar: { paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1 },
  selectAllText: { fontSize: 13, fontWeight: '700' },
  scroll: { padding: 14, paddingBottom: 100, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, gap: 10 },
  check: { padding: 2 },
  thumb: { width: 68, height: 68, borderRadius: 10 },
  name: { fontSize: 13, fontWeight: '700' },
  price: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  qtyVal: { fontSize: 13, fontWeight: '800', minWidth: 18, textAlign: 'center' },
  summary: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 10 },
  couponRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  couponInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  couponTextInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  applyBtn: { height: 44, paddingHorizontal: 18 },
  appliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 12, borderTopWidth: 1 },
});
