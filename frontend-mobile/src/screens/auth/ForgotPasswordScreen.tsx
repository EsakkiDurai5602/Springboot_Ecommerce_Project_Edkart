import React, { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../../theme/ThemeContext';
import { authService } from '../../services/authService';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';

export const ForgotPasswordScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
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

  const sendOtp = async () => {
    Keyboard.dismiss();
    setLoading(true);
    try {
      await authService.sendForgotPasswordOtp(email.trim());
      setStep(2);
      Alert.alert('OTP Sent', 'Check your email for the 6-digit OTP.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    Keyboard.dismiss();
    setLoading(true);
    try {
      await authService.verifyForgotPasswordOtp(email.trim(), otp.trim());
      setStep(3);
    } catch (err: any) {
      Alert.alert('Invalid OTP', err?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const resetPwd = async () => {
    Keyboard.dismiss();
    setLoading(true);
    try {
      await authService.resetPassword(email.trim(), otp.trim(), newPassword);
      Alert.alert('Success', 'Password updated. Please sign in.');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Reset Failed', err?.message || 'Could not reset password.');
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
        <Text style={[styles.title, { color: colors.text }]}>Reset Password</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Input
            label="Account Email"
            value={email}
            onChangeText={setEmail}
            editable={step === 1}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="name@example.com"
          />
          {step >= 2 ? (
            <Input
              label="6-Digit OTP"
              value={otp}
              onChangeText={setOtp}
              editable={step === 2}
              keyboardType="number-pad"
            />
          ) : null}
          {step === 3 ? (
            <Input
              label="New Password"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="New password"
            />
          ) : null}
          {step === 1 ? <Button title="Send OTP" onPress={sendOtp} loading={loading} /> : null}
          {step === 2 ? <Button title="Verify OTP" onPress={verifyOtp} loading={loading} /> : null}
          {step === 3 ? <Button title="Update Password" onPress={resetPwd} loading={loading} /> : null}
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
  title: { fontSize: 24, fontWeight: '900', marginBottom: 16 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1 },
});
