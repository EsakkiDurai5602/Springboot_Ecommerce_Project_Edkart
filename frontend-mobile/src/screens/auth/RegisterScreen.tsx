import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { authService } from '../../services/authService';
import { useStore } from '../../store/useCartStore';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAppDialog } from '../../components/AppDialogProvider';

export const RegisterScreen: React.FC<{ navigation: any }> = () => {
  const { colors } = useTheme();
  const { showAlert, showToast } = useAppDialog();
  const register = useAuthStore((s) => s.register);
  const refreshCart = useStore((s) => s.refreshCart);
  const refreshWishlist = useStore((s) => s.refreshWishlist);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToInput = (yOffset: number) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: yOffset, animated: true });
    }, 120);
  };

  const handleSendOtp = async () => {
    if (!email.trim()) {
      showToast('Enter your email address first.', 'warning');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await authService.sendSignupOtp(email.trim());
      setOtpSent(true);
      showToast(res?.message || 'Verification code sent to your email.', 'success');
    } catch (err: any) {
      showAlert({ title: 'OTP Error', message: err?.message || 'Could not send OTP.', tone: 'danger' });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleRegister = async () => {
    Keyboard.dismiss();
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      showToast('Fill full name, valid email, and password (6+ chars).', 'warning');
      return;
    }
    setLoading(true);
    try {
      await register({ fullName: fullName.trim(), email: email.trim(), password, otp: otp.trim() || undefined });
      await Promise.all([refreshCart(), refreshWishlist()]);
    } catch (err: any) {
      showAlert({ title: 'Registration Failed', message: err?.message || 'Could not create account.', tone: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const isKeyboardOpen = keyboardHeight > 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 24}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.container,
          {
            justifyContent: isKeyboardOpen ? 'flex-start' : 'center',
            paddingBottom: isKeyboardOpen ? keyboardHeight + 36 : 28,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <Image
            source={require('../../../assets/icon.png')}
            style={styles.logo}
            contentFit="cover"
          />
          <Text style={[styles.brand, { color: colors.primary }]}>EdKart</Text>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Create Account</Text>
        <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
          One account across EdKart Web, Android, and iOS.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Input
            label="Full Name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            onFocus={() => scrollToInput(20)}
          />
          <Input
            label="Email Address"
            value={email}
            onChangeText={setEmail}
            placeholder="name@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            onFocus={() => scrollToInput(90)}
          />
          <Button
            title={otpSent ? 'Resend Email OTP' : 'Send Email OTP'}
            onPress={handleSendOtp}
            variant="outline"
            loading={sendingOtp}
            size="sm"
            style={{ marginBottom: 12 }}
          />
          {otpSent ? (
            <Input
              label="Verification OTP"
              value={otp}
              onChangeText={setOtp}
              placeholder="6-digit code"
              keyboardType="number-pad"
              onFocus={() => scrollToInput(170)}
            />
          ) : null}
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 6 characters"
            secureTextEntry
            onFocus={() => scrollToInput(otpSent ? 240 : 180)}
          />
          <Button title="Create Account" onPress={handleRegister} loading={loading} size="lg" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  logo: { width: 38, height: 38, borderRadius: 11 },
  brand: { fontSize: 24, fontWeight: '900' },
  title: { fontSize: 24, fontWeight: '900' },
  subtitle: { fontSize: 13, marginTop: 6, marginBottom: 18 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1 },
});
