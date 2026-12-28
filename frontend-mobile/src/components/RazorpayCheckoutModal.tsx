import React, { useMemo } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailurePayload {
  code?: string;
  description?: string;
  razorpay_payment_id?: string;
}

export interface RazorpayCheckoutSession {
  keyId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  name?: string;
  email?: string;
  contact?: string;
  description?: string;
  orderPayload: unknown;
}

interface Props {
  visible: boolean;
  session: RazorpayCheckoutSession | null;
  onSuccess: (payload: RazorpaySuccessPayload) => void;
  onFailure: (payload: RazorpayFailurePayload) => void;
  onClose: () => void;
}

export const RazorpayCheckoutModal: React.FC<Props> = ({
  visible,
  session,
  onSuccess,
  onFailure,
  onClose,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const html = useMemo(() => {
    if (!session) return '';
    const optionsJson = JSON.stringify({
      key: session.keyId,
      amount: session.amountPaise,
      currency: session.currency || 'INR',
      name: 'EdKart',
      description: session.description || 'EdKart Order Payment',
      order_id: session.razorpayOrderId,
      prefill: {
        name: session.name || '',
        email: session.email || '',
        contact: session.contact || '',
      },
      theme: {
        color: colors.primary,
      },
    });

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>EdKart Secure Payment</title>
  <style>
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F8FAFC;
      color: #0F172A;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      text-align: center;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: #FFFFFF;
      border-radius: 16px;
      padding: 24px;
      max-width: 340px;
      width: 100%;
      box-shadow: 0 8px 30px rgba(15, 23, 42, 0.08);
    }
    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid #E2E8F0;
      border-top-color: ${colors.primary};
      border-radius: 50%;
      animation: spin 0.9s linear infinite;
      margin: 0 auto 14px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    button {
      margin-top: 14px;
      background: ${colors.primary};
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 12px 18px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h3 style="margin:0 0 6px;font-size:16px;">Opening Razorpay Checkout</h3>
    <p style="margin:0;font-size:13px;color:#64748B;">Please wait while we connect securely to the payment gateway…</p>
    <button id="retryBtn" style="display:none;" onclick="openCheckout()">Open Payment Window</button>
  </div>
  <script>
    function post(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    function openCheckout() {
      if (typeof Razorpay === 'undefined') {
        post({ type: 'error', message: 'Unable to load Razorpay Checkout script. Check your internet connection.' });
        return;
      }
      var opts = ${optionsJson};
      opts.handler = function (response) {
        post({
          type: 'success',
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature
        });
      };
      opts.modal = {
        ondismiss: function () {
          post({ type: 'dismissed' });
        }
      };
      var rzp = new Razorpay(opts);
      rzp.on('payment.failed', function (resp) {
        var err = (resp && resp.error) || {};
        post({
          type: 'failed',
          code: err.code || 'PAYMENT_FAILED',
          description: err.description || 'Payment failed or was declined.',
          razorpay_payment_id: (err.metadata && err.metadata.payment_id) || undefined
        });
      });
      rzp.open();
      setTimeout(function () {
        var btn = document.getElementById('retryBtn');
        if (btn) btn.style.display = 'inline-block';
      }, 2500);
    }

    window.addEventListener('load', openCheckout);
  </script>
</body>
</html>`;
  }, [session, colors.primary]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'success') {
        onSuccess({
          razorpay_order_id: msg.razorpay_order_id,
          razorpay_payment_id: msg.razorpay_payment_id,
          razorpay_signature: msg.razorpay_signature,
        });
      } else if (msg.type === 'failed') {
        onFailure({
          code: msg.code,
          description: msg.description,
          razorpay_payment_id: msg.razorpay_payment_id,
        });
      } else if (msg.type === 'error') {
        onFailure({
          code: 'GATEWAY_LOAD_ERROR',
          description: msg.message || 'Unable to load payment gateway.',
        });
      } else if (msg.type === 'dismissed') {
        onClose();
      }
    } catch {
      onClose();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.safe, { backgroundColor: colors.surface }]}>
        <View style={[styles.header, { borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 12) + 8 }]}>
          <Text style={[styles.title, { color: colors.text }]}>Secure Payment • Razorpay</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close payment window">
            <X size={22} color={colors.text} />
          </TouchableOpacity>
        </View>
        {session ? (
          <WebView
            originWhitelist={['*']}
            source={{ html, baseUrl: 'https://edkart-shop.duckdns.org' }}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            mixedContentMode="compatibility"
            javaScriptCanOpenWindowsAutomatically
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={(req) => {
              const url = req?.url || '';
              if (!url || url === 'about:blank') return true;
              if (url.startsWith('http://') || url.startsWith('https://')) {
                return true;
              }
              // Handle UPI / Bank App deep links (upi://, intent://, phonepe://, paytmmp://, tez://, gpay://)
              Linking.openURL(url).catch(() => {
                onFailure({
                  code: 'UPI_APP_UNAVAILABLE',
                  description: 'No supported UPI/banking app was found on this device. Please try Card, Netbanking, or COD.',
                });
              });
              return false;
            }}
            onMessage={handleMessage}
            onError={(e) => {
              const desc = e?.nativeEvent?.description || 'Unable to load bank payment page. Please retry or try another payment method.';
              if (!desc.toLowerCase().includes('err_unknown_url_scheme')) {
                onFailure({ code: 'WEBVIEW_ERROR', description: desc });
              }
            }}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 13 }}>Loading Razorpay…</Text>
              </View>
            )}
          />
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 15, fontWeight: '800' },
  closeBtn: { padding: 4 },
  loading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
});
