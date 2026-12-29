import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldCheck, Sparkles, RefreshCw } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Button } from '../../components/Button';
import { ThemeToggle } from '../../components/ThemeToggle';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';

export const WelcomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CoastalBackdrop variant="buyer" />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.container, { paddingTop: Math.max(insets.top, 20) + 12 }]}
      >
      <View style={styles.topRow}>
        <Text style={[styles.brandText, { color: colors.primary }]}>EdKart</Text>
        <ThemeToggle />
      </View>

      <View style={styles.heroSection}>
        <Image
          source={require('../../../assets/icon.png')}
          style={styles.logo}
          contentFit="cover"
        />
        <Text style={[styles.title, { color: colors.text }]}>
          Shop Smarter Across Every Device
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
          Sign in or create your EdKart account to unlock your synced cart, wishlist, real-time order tracking, and AI shopping assistant.
        </Text>
      </View>

      <View style={[styles.featureCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <RefreshCw size={18} color={colors.primary} />
          </View>
          <View style={styles.featureCopy}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>Live Web & Mobile Sync</Text>
            <Text style={[styles.featureDesc, { color: colors.textSubtle }]}>
              Your cart, wishlist, and orders update automatically across devices.
            </Text>
          </View>
        </View>

        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Sparkles size={18} color={colors.primary} />
          </View>
          <View style={styles.featureCopy}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>EDZIA Shopping Companion</Text>
            <Text style={[styles.featureDesc, { color: colors.textSubtle }]}>
              Discover deals, move wishlist items, apply coupons, and checkout faster.
            </Text>
          </View>
        </View>

        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.successSoft }]}>
            <ShieldCheck size={18} color={colors.success} />
          </View>
          <View style={styles.featureCopy}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>Secure Payments & Accounts</Text>
            <Text style={[styles.featureDesc, { color: colors.textSubtle }]}>
              Protected with OTP verification and server-verified checkout totals.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.ctaGroup}>
        <Button
          title="Sign In"
          onPress={() => navigation.navigate('Login')}
          size="lg"
          variant="primary"
          fullWidth
        />
        <Button
          title="Create Account"
          onPress={() => navigation.navigate('Register')}
          size="lg"
          variant="outline"
          fullWidth
        />
      </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'space-between',
    gap: 20,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 20,
  },
  brandText: {
    fontSize: 22,
    fontWeight: '900',
  },
  heroSection: {
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: 88,
    height: 88,
    borderRadius: 22,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  featureCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCopy: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  featureDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  ctaGroup: {
    gap: 10,
    paddingBottom: 16,
  },
});
