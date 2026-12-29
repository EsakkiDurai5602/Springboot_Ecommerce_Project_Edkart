import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, Heart, MapPin, Package, Shield, Sparkles, Store } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { Button } from '../../components/Button';
import { AccountStatusBanner } from '../../components/AccountStatusBanner';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';

export const ProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, isDark, toggleTheme, currency, setCurrency } = useTheme();
  const { user, isAuthenticated, logout } = useAuthStore();
  const resetSession = useStore((s) => s.resetSession);

  const handleLogout = async () => {
    await logout();
    await resetSession();
  };

  const MenuRow = ({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) => (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={styles.menuLeft}>
        {icon}
        <Text style={[styles.menuText, { color: colors.text }]}>{label}</Text>
      </View>
      <ChevronRight size={18} color={colors.textSubtle} />
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CoastalBackdrop variant="buyer" />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      {isAuthenticated ? <AccountStatusBanner /> : null}
      <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {isAuthenticated && user ? (
          <>
            <Text style={[styles.name, { color: colors.text }]}>{user.fullName}</Text>
            <Text style={{ color: colors.textSubtle, fontSize: 13 }}>{user.email}</Text>
            <Text style={[styles.roleBadge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>
              {user.role}
            </Text>
          </>
        ) : (
          <>
            <Text style={[styles.name, { color: colors.text }]}>Guest Shopper</Text>
            <Text style={{ color: colors.textSubtle, fontSize: 12, marginBottom: 10 }}>
              Sign in to sync your cart, wishlist, orders & AI conversations.
            </Text>
            <Button title="Sign In / Register" onPress={() => navigation.navigate('Login')} />
          </>
        )}
      </View>

      {/* Theme & Currency Settings (Day/Night Parity with Web) */}
      <View style={[styles.settingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.settingRow}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
            {isDark ? 'Night Theme (Dark Mode)' : 'Day Theme (Light Mode)'}
          </Text>
          <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ true: colors.primary }} />
        </View>
        <View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }]}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>Currency</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['INR', 'USD'] as const).map((code) => (
              <TouchableOpacity
                key={code}
                onPress={() => setCurrency(code)}
                style={[
                  styles.currChip,
                  {
                    backgroundColor: currency === code ? colors.primary : colors.surfaceAlt,
                  },
                ]}
              >
                <Text style={{ color: currency === code ? '#FFF' : colors.text, fontWeight: '700', fontSize: 12 }}>
                  {code}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <MenuRow icon={<Heart size={18} color={colors.danger} />} label="Saved Wishlist" onPress={() => navigation.navigate('Wishlist')} />
        <MenuRow icon={<Package size={18} color={colors.primary} />} label="My Orders" onPress={() => navigation.navigate('Orders')} />
        <MenuRow icon={<MapPin size={18} color={colors.success} />} label="Delivery Addresses" onPress={() => navigation.navigate('Addresses')} />
        <MenuRow icon={<Sparkles size={18} color={colors.accent} />} label="EDZIA Assistant" onPress={() => navigation.navigate('AiAssistant')} />
        {user?.role === 'SELLER' || user?.role === 'ADMIN' ? (
          <MenuRow icon={<Store size={18} color={colors.warning} />} label="Seller Dashboard" onPress={() => navigation.navigate('SellerDashboard')} />
        ) : null}
        {user?.role === 'ADMIN' ? (
          <MenuRow icon={<Shield size={18} color={colors.primary} />} label="Admin Dashboard" onPress={() => navigation.navigate('AdminDashboard')} />
        ) : null}
      </View>

      {isAuthenticated ? (
        <Button title="Sign Out" variant="danger" onPress={handleLogout} style={{ marginTop: 10 }} />
      ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12, paddingBottom: 32 },
  profileCard: { padding: 18, borderRadius: 18, borderWidth: 1, gap: 4 },
  name: { fontSize: 20, fontWeight: '900' },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
  },
  settingCard: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  currChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuText: { fontSize: 14, fontWeight: '700' },
});
