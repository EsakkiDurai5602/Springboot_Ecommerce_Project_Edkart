import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { authService } from '../../services/authService';
import { useStore } from '../../store/useCartStore';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';

export const RegisterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const register = useAuthStore((s) => s.register);
  const refreshCart = useStore((s) => s.refreshCart);
  const refreshWishlist = useStore((s) => s.refreshWishlist);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);

  const handleSendOtp = async () => {
    if (!email.trim()) {
      Alert.alert('Email required', 'Enter your email address first.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await authService.sendSignupOtp(email.trim());
      setOtpSent(true);
      Alert.alert('OTP Sent', res?.message || 'Check your email for the verification code.');
    } catch (err: any) {
      Alert.alert('OTP Error', err?.message || 'Could not send OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      Alert.alert('Validation', 'Fill full name, valid email, and password (6+ chars).');
      return;
    }
    setLoading(true);
    try {
      await register({ fullName: fullName.trim(), email: email.trim(), password, otp: otp.trim() || undefined });
      await Promise.all([refreshCart(), refreshWishlist()]);
      navigation.popToTop();
    } catch (err: any) {
      Alert.alert('Registration Failed', err?.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: colors.text }]}>Create Account</Text>
      <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
        One account across EdKart Web, Android, and iOS.
      </Text>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Input label="Full Name" value={fullName} onChangeText={setFullName} placeholder="Enter your full name" />
        <Input
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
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
          <Input label="Verification OTP" value={otp} onChangeText={setOtp} placeholder="6-digit code" keyboardType="number-pad" />
        ) : null}
        <Input label="Password" value={password} onChangeText={setPassword} placeholder="Minimum 6 characters" secureTextEntry />
        <Button title="Create Account" onPress={handleRegister} loading={loading} size="lg" />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '900' },
  subtitle: { fontSize: 13, marginTop: 6, marginBottom: 18 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1 },
});
