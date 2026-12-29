import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useAppDialog } from '../../components/AppDialogProvider';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';

export const LoginScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const { showAlert, showToast } = useAppDialog();
  const login = useAuthStore((s) => s.login);
  const refreshCart = useStore((s) => s.refreshCart);
  const refreshWishlist = useStore((s) => s.refreshWishlist);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  const scrollToInput = (yOffset: number) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: yOffset, animated: true });
    }, 120);
  };

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (!email.trim() || !password) {
      showToast('Please enter your email and password.', 'warning');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      await Promise.all([refreshCart(), refreshWishlist()]);
    } catch (err: any) {
      showAlert({
        title: 'Sign In Failed',
        message: err?.message || 'Unable to sign in. Please check your credentials.',
        tone: 'danger',
      });
    } finally {
      setLoading(false);
    }
  };

  const isKeyboardOpen = keyboardHeight > 0;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 24}
    >
      <CoastalBackdrop variant="buyer" />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.container,
          {
            justifyContent: isKeyboardOpen ? 'flex-start' : 'center',
            paddingBottom: isKeyboardOpen ? keyboardHeight + 32 : 28,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image
              source={require('../../../assets/icon.png')}
              style={styles.logo}
              contentFit="cover"
            />
            <Text style={[styles.brand, { color: colors.primary }]}>EdKart</Text>
          </View>
          <ThemeToggle />
        </View>

        <Text style={[styles.title, { color: colors.text }]}>Welcome Back</Text>
        <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
          Sign in to sync your cart, wishlist, orders, and AI assistant across web & mobile.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Input
            label="Email Address"
            value={email}
            onChangeText={setEmail}
            placeholder="name@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
            onFocus={() => scrollToInput(80)}
          />
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            secureTextEntry
            returnKeyType="done"
            onFocus={() => scrollToInput(140)}
            onSubmitEditing={handleLogin}
          />
          <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} style={styles.forgot}>
            <Text style={[styles.link, { color: colors.primary }]}>Forgot Password?</Text>
          </TouchableOpacity>
          <Button title="Sign In" onPress={handleLogin} loading={loading} size="lg" />
        </View>

        <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.footer}>
          <Text style={{ color: colors.textSubtle, fontSize: 13 }}>
            New to EdKart?{' '}
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Create Account</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 38, height: 38, borderRadius: 11 },
  brand: { fontSize: 24, fontWeight: '900' },
  title: { fontSize: 26, fontWeight: '900' },
  subtitle: { fontSize: 13, marginTop: 6, marginBottom: 18, lineHeight: 19 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1 },
  forgot: { alignSelf: 'flex-end', marginBottom: 14 },
  link: { fontSize: 12, fontWeight: '700' },
  footer: { alignItems: 'center', marginTop: 20 },
});
