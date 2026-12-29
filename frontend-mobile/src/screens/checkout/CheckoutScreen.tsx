import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Tag, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { addressService, orderService } from '../../services/orderService';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { useAppDialog } from '../../components/AppDialogProvider';
import {
  RazorpayCheckoutModal,
  RazorpayCheckoutSession,
  RazorpayFailurePayload,
  RazorpaySuccessPayload,
} from '../../components/RazorpayCheckoutModal';
import { DeliveryAddress } from '../../types';
import { formatCurrency } from '../../utils/formatters';

export const CheckoutScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { showAlert, showToast } = useAppDialog();
  const user = useAuthStore((s) => s.user);
  const { cart, appliedCoupon, setAppliedCoupon, refreshCart } = useStore();

  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<DeliveryAddress | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'RAZORPAY'>('COD');
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [razorpaySession, setRazorpaySession] = useState<RazorpayCheckoutSession | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || '');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (appliedCoupon?.code) {
      setCouponInput(appliedCoupon.code);
    }
  }, [appliedCoupon?.code]);

  useEffect(() => {
    addressService
      .getAddresses()
      .then((list) => {
        setAddresses(list);
        if (list.length > 0) {
          setSelectedAddress(list.find((a) => a.default) || list[0]);
        }
      })
      .catch(() => {});

    orderService
      .getPaymentConfig()
      .then((cfg) => setRazorpayEnabled(Boolean(cfg?.enabled)))
      .catch(() => {});
  }, []);

  const selectedItems = (cart.items || []).filter((i) => i.selected !== false);
  if (selectedItems.length === 0) {
    return (
      <EmptyState
        title="No Items Selected"
        description="Select at least one product in your cart or wishlist before checking out."
        actionLabel="Go to Cart"
        onAction={() => navigation.goBack()}
      />
    );
  }

  const subtotal = selectedItems.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0);
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const shipping = subtotal > 1000 ? 0 : 99;
  const discount = appliedCoupon?.valid
    ? appliedCoupon.discountType === 'FIXED'
      ? Math.min(subtotal, Number(appliedCoupon.discountValue || 0))
      : Math.round(subtotal * (Number(appliedCoupon.discountValue || 0) / 100) * 100) / 100
    : 0;
  const total = Math.max(0, subtotal + tax + shipping - discount);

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
        setCouponFeedback({ type: 'error', text: res?.message || 'Invalid coupon code.' });
      }
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponFeedback({ type: 'error', text: err?.message || 'Unable to validate coupon.' });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const placeOrder = async () => {
    if (!selectedAddress) {
      showToast('Please add or select a shipping address.', 'warning');
      navigation.navigate('Addresses');
      return;
    }

    const payload = {
      email: user?.email,
      shippingAddress: selectedAddress,
      items: selectedItems.map((it) => ({
        productId: it.productId,
        name: it.name,
        price: it.price,
        quantity: it.quantity,
        imageUrl: it.imageUrl,
      })),
      couponCode: appliedCoupon?.code || null,
      subtotal,
      discount,
      shippingFee: shipping,
      totalAmount: total,
      paymentMethod: paymentMethod === 'COD' ? 'Cash on Delivery' : 'Razorpay Online',
    };

    setSubmitting(true);
    try {
      if (paymentMethod === 'RAZORPAY' && razorpayEnabled) {
        const rpOrder = await orderService.createRazorpayOrder(payload);
        if (!rpOrder?.keyId || !rpOrder?.razorpayOrderId) {
          throw new Error('Payment gateway did not return valid order details.');
        }
        setRazorpaySession({
          keyId: rpOrder.keyId,
          razorpayOrderId: rpOrder.razorpayOrderId,
          amountPaise: Number(rpOrder.amountPaise || Math.round(total * 100)),
          currency: rpOrder.currency || 'INR',
          name: selectedAddress.fullName || user?.fullName,
          email: user?.email,
          contact: selectedAddress.phone || '',
          description: `EdKart Order (${selectedItems.length} item${selectedItems.length === 1 ? '' : 's'})`,
          orderPayload: payload,
        });
        return;
      }

      const created = await orderService.createOrder(payload);
      setAppliedCoupon(null);
      await refreshCart();
      showAlert({
        title: 'Order Confirmed',
        message: `Order #${created.orderNo} has been placed successfully!`,
        tone: 'success',
        buttonText: 'View Orders',
        onPress: () => navigation.replace('Orders'),
      });
    } catch (err: any) {
      showAlert({
        title: 'Checkout Failed',
        message: err?.message || 'Unable to place order right now.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpaySuccess = async (rpRes: RazorpaySuccessPayload) => {
    const orderPayload = razorpaySession?.orderPayload;
    setRazorpaySession(null);
    setSubmitting(true);
    try {
      const created = await orderService.verifyRazorpayPayment({
        razorpayOrderId: rpRes.razorpay_order_id,
        razorpayPaymentId: rpRes.razorpay_payment_id,
        razorpaySignature: rpRes.razorpay_signature,
        orderRequest: orderPayload,
      });
      setAppliedCoupon(null);
      await refreshCart();
      showAlert({
        title: 'Payment Verified & Order Confirmed',
        message: `Order #${created.orderNo} placed successfully!`,
        tone: 'success',
        buttonText: 'View Orders',
        onPress: () => navigation.replace('Orders'),
      });
    } catch (err: any) {
      showAlert({
        title: 'Verification Pending',
        message: err?.message || 'Payment succeeded on gateway, but server verification failed. Please check Orders before retrying.',
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayFailure = async (errPayload: RazorpayFailurePayload) => {
    const orderId = razorpaySession?.razorpayOrderId;
    setRazorpaySession(null);
    if (orderId) {
      orderService
        .recordRazorpayFailure({
          razorpayOrderId: orderId,
          razorpayPaymentId: errPayload.razorpay_payment_id,
          errorCode: errPayload.code,
          errorDescription: errPayload.description,
        })
        .catch(() => {});
    }
    showAlert({
      title: 'Payment Failed',
      message: errPayload.description || 'Your payment was not completed. Your cart items are still saved.',
      tone: 'danger',
    });
  };

  return (
    <>
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.head, { color: colors.text }]}>Delivery Address</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Addresses')}>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Manage</Text>
          </TouchableOpacity>
        </View>
        {addresses.length === 0 ? (
          <Button title="Add Delivery Address" onPress={() => navigation.navigate('Addresses')} variant="outline" size="sm" />
        ) : (
          addresses.map((addr) => {
            const active = selectedAddress?.id === addr.id;
            return (
              <TouchableOpacity
                key={addr.id}
                onPress={() => setSelectedAddress(addr)}
                style={[
                  styles.addrOption,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primarySoft : colors.surfaceAlt,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                  {addr.label} • {addr.fullName}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                  {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
                </Text>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.head, { color: colors.text }]}>Payment Method</Text>
        <TouchableOpacity
          onPress={() => setPaymentMethod('COD')}
          style={[
            styles.addrOption,
            {
              borderColor: paymentMethod === 'COD' ? colors.primary : colors.border,
              backgroundColor: paymentMethod === 'COD' ? colors.primarySoft : colors.surfaceAlt,
            },
          ]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Cash on Delivery (COD)</Text>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Pay upon delivery</Text>
        </TouchableOpacity>

        {razorpayEnabled ? (
          <TouchableOpacity
            onPress={() => setPaymentMethod('RAZORPAY')}
            style={[
              styles.addrOption,
              {
                borderColor: paymentMethod === 'RAZORPAY' ? colors.primary : colors.border,
                backgroundColor: paymentMethod === 'RAZORPAY' ? colors.primarySoft : colors.surfaceAlt,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Razorpay Online (UPI / Card / Netbanking)</Text>
            <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Verified server-side payment</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.head, { color: colors.text }]}>Promo / Coupon Code</Text>
        <View style={styles.couponRow}>
          <View style={[styles.couponInputWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Tag size={15} color={colors.textSubtle} />
            <TextInput
              value={couponInput}
              onChangeText={setCouponInput}
              placeholder="EDKART10 or SUPER20"
              placeholderTextColor={colors.textSubtle}
              autoCapitalize="characters"
              returnKeyType="done"
              onSubmitEditing={handleApplyCoupon}
              style={[styles.couponTextInput, { color: colors.text }]}
            />
          </View>
          <Button title="Apply" onPress={handleApplyCoupon} loading={applyingCoupon} style={styles.applyBtn} />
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
            <TouchableOpacity
              onPress={() => {
                setAppliedCoupon(null);
                setCouponInput('');
                setCouponFeedback(null);
              }}
            >
              <X size={15} color={colors.success} />
            </TouchableOpacity>
          </View>
        ) : null}
        {couponFeedback ? (
          <Text style={{ color: couponFeedback.type === 'success' ? colors.success : colors.danger, fontSize: 12, fontWeight: '600' }}>
            {couponFeedback.text}
          </Text>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.head, { color: colors.text }]}>Order Summary ({selectedItems.length})</Text>
        {selectedItems.map((it) => (
          <View key={it.id} style={styles.line}>
            <Text style={{ color: colors.textMuted, flex: 1 }} numberOfLines={1}>
              {it.name} × {it.quantity}
            </Text>
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {formatCurrency(it.price * it.quantity, currency)}
            </Text>
          </View>
        ))}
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
        <View style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 4 }]}>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 15 }}>Total</Text>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 16 }}>{formatCurrency(total, currency)}</Text>
        </View>
      </View>

      <Button
        title={paymentMethod === 'COD' ? `Place Order • ${formatCurrency(total, currency)}` : `Pay Online • ${formatCurrency(total, currency)}`}
        onPress={placeOrder}
        loading={submitting}
        size="lg"
      />
    </ScrollView>
    <RazorpayCheckoutModal
      visible={Boolean(razorpaySession)}
      session={razorpaySession}
      onSuccess={handleRazorpaySuccess}
      onFailure={handleRazorpayFailure}
      onClose={() => setRazorpaySession(null)}
    />
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12, paddingBottom: 36 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 8 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { fontSize: 15, fontWeight: '800' },
  addrOption: { padding: 12, borderRadius: 12, borderWidth: 1 },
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
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
});
