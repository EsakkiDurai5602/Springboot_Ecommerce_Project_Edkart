import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { authService } from '../../services/authService';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';

export const ForgotPasswordScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const sendOtp = async () => {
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

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.container}>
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
          <Input label="6-Digit OTP" value={otp} onChangeText={setOtp} editable={step === 2} keyboardType="number-pad" />
        ) : null}
        {step === 3 ? (
          <Input label="New Password" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="New password" />
        ) : null}
        {step === 1 ? <Button title="Send OTP" onPress={sendOtp} loading={loading} /> : null}
        {step === 2 ? <Button title="Verify OTP" onPress={verifyOtp} loading={loading} /> : null}
        {step === 3 ? <Button title="Update Password" onPress={resetPwd} loading={loading} /> : null}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '900', marginBottom: 16 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1 },
});
