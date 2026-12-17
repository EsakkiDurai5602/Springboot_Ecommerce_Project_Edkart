import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { orderService, addressService, paymentService } from '../../services/ecommerceServices';
import { formatCurrency } from '../../utils/formatters';
import { emitLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import { PAYMENT_METHODS } from '../../utils/constants';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Alert } from '../../components/ui/Alert';
import {
  ShieldCheck,
  CreditCard,
  Banknote,
  CheckCircle2,
  Lock,
  MapPin,
  Plus,
  Pencil,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export const CheckoutPage = () => {
  const {
    cartItems,
    selectedItems,
    subtotal,
    tax,
    discountAmount,
    shippingFee,
    totalAmount,
    removePurchasedItems,
    appliedCoupon,
    validateAndApplyCouponAsync,
    removeCoupon,
  } = useCart();
  const checkoutItems = selectedItems && selectedItems.length > 0 ? selectedItems : cartItems;
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [couponCode, setCouponCode] = useState('');
  const [couponFeedback, setCouponFeedback] = useState(null);

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);

  const [shippingData, setShippingData] = useState({
    label: 'Home',
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    street: user?.street || '',
    landmark: '',
    city: user?.city || '',
    state: user?.state || '',
    pincode: user?.pincode || '',
  });

  const [razorpayConfig, setRazorpayConfig] = useState({
    enabled: false,
    testMode: true,
    keyId: null,
    maxOrderAmountInr: 500000,
    upiMaxAmountInr: 100000,
  });
  const [selectedPayment, setSelectedPayment] = useState('razorpay');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [error, setError] = useState(null);

  const applyAddress = (addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id);
    setShippingData((prev) => ({
      ...prev,
      label: addr.label || 'Home',
      fullName: addr.fullName || prev.fullName,
      phone: addr.phone || prev.phone,
      street: addr.street || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
    }));
  };

  useEffect(() => {
    paymentService.getConfig().then((cfg) => {
      setRazorpayConfig(cfg || { enabled: false, testMode: true, keyId: null });
      if (cfg && !cfg.enabled) {
        setSelectedPayment('cod');
      }
    }).catch(() => {});

    if (isAuthenticated) {
      addressService.getAddresses().then((list) => {
        setSavedAddresses(list);
        if (list.length > 0) {
          const def = list.find((a) => a.default) || list[0];
          applyAddress(def);
          setShowAddressForm(false);
        } else {
          setShowAddressForm(true);
        }
      }).catch(() => {
        setShowAddressForm(true);
      });
    } else {
      setSavedAddresses([]);
      setSelectedAddressId(null);
      setEditingAddressId(null);
      setShippingData({
        label: 'Home',
        fullName: '',
        email: '',
        phone: '',
        street: '',
        landmark: '',
        city: '',
        state: '',
        pincode: '',
      });
      setShowAddressForm(true);
    }
  }, [isAuthenticated, user?.id]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">Sign In Required to Buy</h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Please sign in or create an account before selecting a delivery address and placing an order.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/login"
            state={{
              from: location,
              authNotice: 'Please sign in or create an account to complete your purchase.',
            }}
          >
            <Button variant="primary" size="lg">
              Sign In
            </Button>
          </Link>
          <Link to="/register">
            <Button variant="secondary" size="lg">
              Create Account (Sign Up)
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (checkoutItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">No Items Selected for Checkout</h2>
        <p className="text-xs text-slate-500">Select one or more items in your cart or add products before proceeding to checkout.</p>
        <Link to="/cart">
          <Button variant="primary" size="md">
            Return to Cart
          </Button>
        </Link>
      </div>
    );
  }

  const handleSaveAddress = async () => {
    setError(null);
    if (!shippingData.fullName || !shippingData.street || !shippingData.city || !shippingData.state || !shippingData.pincode || !shippingData.phone) {
      setError('Please fill in all required address fields before saving.');
      return;
    }

    if (!isAuthenticated) {
      setShowAddressForm(false);
      return;
    }

    setSavingAddress(true);
    try {
      let saved;
      if (editingAddressId) {
        saved = await addressService.updateAddress(editingAddressId, {
          ...shippingData,
          default: true,
        });
      } else {
        saved = await addressService.addAddress({
          ...shippingData,
          default: savedAddresses.length === 0,
        });
      }
      const list = await addressService.getAddresses();
      setSavedAddresses(list);
      applyAddress(saved);
      setShowAddressForm(false);
      setEditingAddressId(null);
    } catch (err) {
      setError(err.message || 'Failed to save delivery address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const buildOrderPayload = (methodName) => ({
    email: shippingData.email || user?.email,
    shippingAddress: shippingData,
    items: checkoutItems.map((item) => ({
      productId: item.productId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      imageUrl: item.imageUrl,
    })),
    couponCode: appliedCoupon?.code || null,
    subtotal,
    discount: discountAmount,
    shippingFee,
    totalAmount,
    paymentMethod: methodName,
  });

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError(null);

    if (!isAuthenticated) {
      setError('Please sign in first to complete checkout.');
      return;
    }

    if (!shippingData.fullName || !shippingData.street || !shippingData.city || !shippingData.pincode) {
      setError('Please select or complete your shipping address before placing the order.');
      setShowAddressForm(true);
      return;
    }

    if (selectedPayment === 'razorpay') {
      if (!razorpayConfig.enabled) {
        setError('Razorpay Test credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not yet added to .env. Select Cash on Delivery or add your keys.');
        return;
      }

      const maxOnlineLimit = razorpayConfig.maxOrderAmountInr || 500000;
      if (totalAmount > maxOnlineLimit) {
        setError(
          `Order total ${formatCurrency(totalAmount)} exceeds Razorpay's single-transaction online limit (${formatCurrency(maxOnlineLimit)}). Please split your order, adjust cart quantities, or switch to Cash on Delivery.`
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const scriptLoaded = await loadRazorpayScript();
        if (!scriptLoaded) {
          throw new Error('Could not load Razorpay Checkout SDK. Check your internet connection.');
        }

        const orderPayload = buildOrderPayload('Razorpay Online');
        const rzpData = await paymentService.createRazorpayOrder(orderPayload);

        const options = {
          key: rzpData.keyId,
          amount: rzpData.amountPaise,
          currency: rzpData.currency || 'INR',
          name: 'EdKart Storefront',
          description: `Order for ${checkoutItems.length} selected item(s)`,
          order_id: rzpData.razorpayOrderId,
          prefill: {
            name: shippingData.fullName,
            email: shippingData.email || user?.email || '',
            contact: shippingData.phone || '',
          },
          theme: {
            color: '#4F46E5',
          },
          modal: {
            ondismiss: () => {
              setIsSubmitting(false);
            },
          },
          handler: async (response) => {
            try {
              const verified = await paymentService.verifyRazorpayPayment({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                orderRequest: orderPayload,
              });
              removePurchasedItems(checkoutItems.map((it) => it.productId));
              emitLiveSync([SYNC_TOPICS.CART, SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
              navigate(`/orders/success/${verified.orderNo || 'CONFIRMED'}`);
            } catch (verifyErr) {
              setError(verifyErr.message || 'Razorpay signature verification failed.');
              setIsSubmitting(false);
            }
          },
        };

        const razorpayInstance = new window.Razorpay(options);
        razorpayInstance.on('payment.failed', async (resp) => {
          const failure = resp?.error || {};
          const reason = failure.description || 'The payment could not be completed.';
          try {
            await paymentService.recordRazorpayFailure({
              razorpayOrderId: rzpData.razorpayOrderId,
              razorpayPaymentId: failure.metadata?.payment_id,
              errorCode: failure.code,
              errorDescription: reason,
            });
            setError(`${reason} No order was placed, and your cart is unchanged. Please try again or choose Cash on Delivery.`);
          } catch (recordErr) {
            setError(`${reason} The failed payment could not be saved to your history: ${recordErr.message || 'please try again later'}. Your cart is unchanged.`);
          }
          setIsSubmitting(false);
        });
        razorpayInstance.open();
      } catch (err) {
        setError(err.message || 'Unable to start Razorpay Checkout.');
        setIsSubmitting(false);
      }
      return;
    }

    // Cash on Delivery flow
    setIsSubmitting(true);
    try {
      const orderPayload = buildOrderPayload(
        PAYMENT_METHODS.find((p) => p.id === selectedPayment)?.name || 'Cash on Delivery (COD)'
      );
      const res = await orderService.createOrder(orderPayload);
      removePurchasedItems(checkoutItems.map((it) => it.productId));
      emitLiveSync([SYNC_TOPICS.CART, SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
      navigate(`/orders/success/${res.orderNo || res.order?.orderNumber || 'CONFIRMED'}`);
    } catch (err) {
      setError(err.message || 'Failed to place order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Secure Express Checkout
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Select or edit your delivery address and complete verified payment
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold self-start">
          <ShieldCheck className="w-4 h-4" />
          <span>256-Bit Encrypted Checkout</span>
        </div>
      </div>

      {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Addresses + Payment */}
        <div className="lg:col-span-8 space-y-8">
          {/* 1. Saved Delivery Addresses */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-fintech">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                  1
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Delivery Address</h3>
                  <p className="text-[11px] text-slate-400">Choose a saved address, edit, or add a new one</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingAddressId(null);
                  setShippingData({
                    label: 'Home',
                    fullName: user?.fullName || '',
                    email: user?.email || '',
                    phone: user?.phone || '',
                    street: '',
                    landmark: '',
                    city: '',
                    state: '',
                    pincode: '',
                  });
                  setShowAddressForm(!showAddressForm);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddressForm ? 'Hide Form' : 'Add Address'}</span>
              </button>
            </div>

            {savedAddresses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {savedAddresses.map((addr) => {
                  const active = selectedAddressId === addr.id;
                  return (
                    <div
                      key={addr.id}
                      onClick={() => applyAddress(addr)}
                      className={`p-4 rounded-2xl border-2 cursor-pointer transition-all space-y-1.5 ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 dark:border-indigo-400'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          <MapPin className="w-3 h-3 text-indigo-500" />
                          {addr.label}
                        </span>
                        <div className="flex items-center gap-2">
                          {addr.default && (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Default</span>
                          )}
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setEditingAddressId(addr.id);
                              applyAddress(addr);
                              setShowAddressForm(true);
                            }}
                            className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                            title="Edit this address"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="font-bold text-xs text-slate-900 dark:text-white">{addr.fullName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono">{addr.phone}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {showAddressForm && (
              <div className="pt-2 space-y-4 border-t border-slate-100 dark:border-slate-800 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    {editingAddressId ? 'Edit Selected Address' : 'New Delivery Address'}
                  </span>
                  <div className="flex gap-1.5">
                    {['Home', 'Work', 'Other'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setShippingData({ ...shippingData, label: tag })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          shippingData.label === tag
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Full Name"
                    required
                    value={shippingData.fullName}
                    onChange={(e) => setShippingData({ ...shippingData, fullName: e.target.value })}
                  />
                  <Input
                    label="Mobile Phone Number"
                    type="tel"
                    required
                    value={shippingData.phone}
                    onChange={(e) => setShippingData({ ...shippingData, phone: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Street Address / Building / Flat"
                    required
                    value={shippingData.street}
                    onChange={(e) => setShippingData({ ...shippingData, street: e.target.value })}
                  />
                  <Input
                    label="Landmark (Optional)"
                    value={shippingData.landmark}
                    onChange={(e) => setShippingData({ ...shippingData, landmark: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="City"
                    required
                    value={shippingData.city}
                    onChange={(e) => setShippingData({ ...shippingData, city: e.target.value })}
                  />
                  <Input
                    label="State"
                    required
                    value={shippingData.state}
                    onChange={(e) => setShippingData({ ...shippingData, state: e.target.value })}
                  />
                  <Input
                    label="Pincode"
                    required
                    value={shippingData.pincode}
                    onChange={(e) => setShippingData({ ...shippingData, pincode: e.target.value })}
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    isLoading={savingAddress}
                    onClick={handleSaveAddress}
                    leftIcon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                  >
                    {editingAddressId ? 'Update Address' : 'Save & Use This Address'}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* 2. Payment Method */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-fintech">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                  2
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Payment Options</h3>
                  <p className="text-[11px] text-slate-400">Razorpay HMAC-verified gateway &amp; doorstep COD</p>
                </div>
              </div>

              {razorpayConfig.enabled && razorpayConfig.testMode && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                  <Sparkles className="w-3 h-3" />
                  Razorpay Test Mode
                </span>
              )}
            </div>

            {!razorpayConfig.enabled && (
              <Alert variant="warning">
                Razorpay Online Payment is waiting for your Test API keys in <code>.env</code> (<code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code>). Cash on Delivery works right away!
              </Alert>
            )}

            {razorpayConfig.enabled && totalAmount > (razorpayConfig.maxOrderAmountInr || 500000) && (
              <Alert variant="warning" title="Amount exceeds single Razorpay transaction limit">
                <div className="space-y-2 text-xs">
                  <p>
                    Your order total ({formatCurrency(totalAmount)}) exceeds the single-order Razorpay limit of{' '}
                    <strong>{formatCurrency(razorpayConfig.maxOrderAmountInr || 500000)}</strong>.
                    Split your order into smaller purchases or pay via Cash on Delivery.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedPayment('cod')}
                    >
                      Switch to Cash on Delivery
                    </Button>
                    <Link to="/cart">
                      <Button type="button" size="sm" variant="secondary">
                        Adjust Cart Quantities
                      </Button>
                    </Link>
                  </div>
                </div>
              </Alert>
            )}

            {razorpayConfig.enabled &&
              totalAmount > (razorpayConfig.upiMaxAmountInr || 100000) &&
              totalAmount <= (razorpayConfig.maxOrderAmountInr || 500000) && (
                <Alert variant="info">
                  Orders above {formatCurrency(razorpayConfig.upiMaxAmountInr || 100000)} exceed UPI daily transaction caps. Inside Razorpay, choose <strong>Card</strong> or <strong>NetBanking</strong>.
                </Alert>
              )}

            <div className="space-y-3">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = selectedPayment === method.id;
                const isRzp = method.id === 'razorpay';
                return (
                  <label
                    key={method.id}
                    className={`p-4 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 dark:border-indigo-400'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={isSelected}
                        onChange={() => setSelectedPayment(method.id)}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                          {method.name}
                          {isRzp && razorpayConfig.enabled && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                              READY
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-400 block mt-0.5">{method.description}</span>
                      </div>
                    </div>

                    {isRzp ? (
                      <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    ) : (
                      <Banknote className="w-5 h-5 text-emerald-500" />
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Order Review & Place Order */}
        <div className="lg:col-span-4 space-y-6">
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 sticky top-24 shadow-fintech">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Order Summary</h3>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto pr-1 space-y-2 text-xs">
              {checkoutItems.map((item) => (
                <div key={item.productId} className="pt-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <img src={item.imageUrl} alt={item.name} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{item.name}</p>
                      <p className="text-[10px] text-slate-400">Qty: {item.quantity}</p>
                    </div>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white font-mono flex-shrink-0">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Discount</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>GST (5%)</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(tax)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Shipping</span>
                <span>{shippingFee === 0 ? <strong className="text-emerald-500">FREE</strong> : formatCurrency(shippingFee)}</span>
              </div>
              <div className="flex justify-between text-base font-black text-slate-900 dark:text-white pt-3 border-t border-slate-100 dark:border-slate-800">
                <span>Total Amount</span>
                <span className="text-indigo-600 dark:text-indigo-400">{formatCurrency(totalAmount)}</span>
              </div>
            </div>

            {/* In-Checkout Promo Code */}
            <div className="pt-2 space-y-2">
              {appliedCoupon ? (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    {appliedCoupon.code} ({appliedCoupon.discountPercent}% OFF)
                  </span>
                  <button
                    type="button"
                    aria-label="Remove coupon"
                    onClick={() => {
                      removeCoupon();
                      setCouponFeedback(null);
                    }}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Promo code (try EDKART10)"
                    aria-label="Checkout promo code"
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      if (!couponCode.trim()) return;
                      const res = await validateAndApplyCouponAsync(couponCode);
                      setCouponFeedback(res);
                      if (res.success) setCouponCode('');
                    }}
                  >
                    Apply
                  </Button>
                </div>
              )}
              {couponFeedback && (
                <p className={`text-[11px] font-semibold ${couponFeedback.success ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {couponFeedback.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isSubmitting}
              leftIcon={<Lock className="w-4 h-4" />}
            >
              {selectedPayment === 'razorpay'
                ? `Pay Securely (${formatCurrency(totalAmount)})`
                : `Place Order (${formatCurrency(totalAmount)})`}
            </Button>

            <div className="text-center text-[10px] text-slate-400 space-y-1">
              <p>Prices and inventory are verified server-side at checkout.</p>
              <p>By placing your order, you agree to EdKart's Terms &amp; Conditions.</p>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
