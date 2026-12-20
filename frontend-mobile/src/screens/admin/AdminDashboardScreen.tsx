import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Tag, Trash2, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { adminService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { formatCurrency } from '../../utils/formatters';

type AdminTab = 'overview' | 'orders' | 'coupons' | 'cases';

export const AdminDashboardScreen: React.FC = () => {
  const { colors, currency } = useTheme();
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);
  const qc = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [showCreateCoupon, setShowCreateCoupon] = useState(false);
  const [code, setCode] = useState('');
  const [desc, setDesc] = useState('');
  const [dType, setDType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [dVal, setDVal] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [busy, setBusy] = useState(false);

  const analyticsQ = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => adminService.getAnalytics() });
  const ordersQ = useQuery({ queryKey: ['admin', 'orders'], queryFn: () => adminService.getOrders() });
  const couponsQ = useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => adminService.getCoupons() });
  const casesQ = useQuery({ queryKey: ['admin', 'afterSales'], queryFn: () => adminService.getAfterSales() });

  const stats = analyticsQ.data || {};
  const orders: any[] = ordersQ.data || [];
  const coupons: any[] = couponsQ.data || [];
  const cases: any[] = casesQ.data || [];
  const sellers: any[] = Array.isArray(stats.sellers) ? stats.sellers : [];

  const refreshAll = () => qc.invalidateQueries({ queryKey: ['admin'] });

  const handleCreateCoupon = async () => {
    const cleanCode = code.trim().toUpperCase();
    const val = Number(dVal);
    if (!cleanCode || !val || val <= 0) {
      Alert.alert('Missing Details', 'Enter a coupon code and valid discount value.');
      return;
    }
    setBusy(true);
    try {
      await adminService.createCoupon({
        code: cleanCode,
        description: desc.trim() || `${cleanCode} promo coupon`,
        discountType: dType,
        discountValue: val,
        minOrderAmount: Number(minOrder) || 0,
        active: true,
      });
      setShowCreateCoupon(false);
      setCode(''); setDesc(''); setDVal('10'); setMinOrder('0');
      refreshAll();
      Alert.alert('Created', `Coupon ${cleanCode} is now active.`);
    } catch (err: any) {
      Alert.alert('Create Failed', err?.message || 'Unable to create coupon.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteCoupon = (c: any) => {
    Alert.alert('Delete Coupon', `Delete platform coupon ${c.code}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await adminService.deleteCoupon(c.id);
            refreshAll();
          } catch (err: any) {
            Alert.alert('Delete Failed', err?.message || 'Could not delete coupon.');
          }
        },
      },
    ]);
  };

  const tabs: { key: AdminTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'orders', label: `Orders (${orders.length})` },
    { key: 'coupons', label: `Coupons (${coupons.length})` },
    { key: 'cases', label: `Cases (${cases.length})` },
  ];

  const isRefreshing = analyticsQ.isRefetching || ordersQ.isRefetching || couponsQ.isRefetching;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Admin Branded Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: '#0F172A',
            paddingTop: Math.max(insets.top, 10) + 6,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <Image source={require('../../../assets/icon.png')} style={styles.logo} contentFit="cover" />
          <View>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }}>EdKart Store Admin</Text>
            <Text style={{ color: '#FBBF24', fontSize: 10, fontWeight: '800' }}>PLATFORM OPERATIONS</Text>
          </View>
        </View>
        <TouchableOpacity
          onPress={() =>
            Alert.alert('Sign Out', 'Sign out of your admin account?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
            ])
          }
          style={{ padding: 6 }}
          accessibilityLabel="Sign out"
        >
          <LogOut size={18} color="#F87171" />
        </TouchableOpacity>
      </View>

      {/* Admin Sub-Navigation */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}
        contentContainerStyle={styles.tabContent}
      >
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? '#F59E0B' : colors.surfaceAlt,
                  borderColor: active ? '#F59E0B' : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#0F172A' : colors.text, fontSize: 12, fontWeight: '800' }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshAll} tintColor={colors.primary} />}
      >
        {tab === 'overview' ? (
          analyticsQ.isLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
          ) : (
            <>
              <View style={styles.kpiGrid}>
                <AdminKpi label="Sales Revenue" value={formatCurrency(stats.salesRevenue ?? 0, currency)} colors={colors} />
                <AdminKpi label="Gross Profit" value={stats.grossProfit != null ? formatCurrency(stats.grossProfit, currency) : 'N/A'} colors={colors} accent={colors.success} />
                <AdminKpi label="Refunds" value={formatCurrency(stats.completedRefunds ?? 0, currency)} colors={colors} accent={colors.danger} />
                <AdminKpi label="Total Orders" value={String(stats.totalOrders ?? 0)} colors={colors} />
                <AdminKpi label="Total Products" value={String(stats.totalProducts ?? 0)} colors={colors} />
                <AdminKpi label="Total Stock" value={String(stats.totalStock ?? 0)} colors={colors} />
              </View>

              {sellers.length > 0 ? (
                <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>Seller Stores ({sellers.length})</Text>
                  {sellers.map((s: any, idx: number) => (
                    <View key={idx} style={[styles.listLine, idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{s.businessName || s.name || `Seller #${idx + 1}`}</Text>
                        <Text style={{ color: colors.textSubtle, fontSize: 11 }}>{s.totalProducts ?? 0} products</Text>
                      </View>
                      <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>
                        {formatCurrency(s.revenue ?? s.salesRevenue ?? 0, currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )
        ) : null}

        {tab === 'orders' ? (
          orders.length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No platform orders found.</Text>
          ) : (
            orders.slice(0, 50).map((ord: any) => {
              const items: any[] = ord.items || [];
              const totalUnits = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
              return (
                <View key={ord.orderNo} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.between}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>#{ord.orderNo}</Text>
                      <Text style={{ color: colors.textSubtle, fontSize: 11 }}>
                        {items.length} {items.length === 1 ? 'product' : 'products'} ({totalUnits} units) • {ord.paymentMethod || 'N/A'} ({ord.paymentStatus || 'PENDING'})
                      </Text>
                    </View>
                    <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>{ord.status}</Text>
                  </View>
                  {items.map((it, idx) => (
                    <Text key={idx} style={{ color: colors.textMuted, fontSize: 12 }}>
                      • {it.name} × {it.quantity}
                    </Text>
                  ))}
                  <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>
                    {formatCurrency(ord.totalAmount, currency)}
                  </Text>
                </View>
              );
            })
          )
        ) : null}

        {tab === 'coupons' ? (
          <>
            <Button title="+ Create Platform Coupon" onPress={() => setShowCreateCoupon(true)} size="md" />
            {coupons.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No platform coupons configured.</Text>
            ) : (
              coupons.map((c: any) => (
                <View key={c.id || c.code} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.between}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Tag size={15} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 14 }}>{c.code}</Text>
                    </View>
                    <TouchableOpacity onPress={() => confirmDeleteCoupon(c)} style={{ padding: 4 }}>
                      <Trash2 size={17} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                    {c.discountType === 'FIXED' ? `₹${c.discountValue} OFF` : `${c.discountValue}% OFF`}
                    {c.minOrderAmount ? ` • Min ₹${c.minOrderAmount}` : ''}
                  </Text>
                  {c.description ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{c.description}</Text> : null}
                </View>
              ))
            )}
          </>
        ) : null}

        {tab === 'cases' ? (
          cases.length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No after-sales cases.</Text>
          ) : (
            cases.map((c: any) => (
              <View key={c.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.between}>
                  <Text style={{ color: colors.text, fontWeight: '900', fontSize: 13 }}>
                    Case #{c.id} • {c.caseType}
                  </Text>
                  <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>{c.status}</Text>
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  Order: #{c.orderNo} • Reason: {c.reasonCode}
                </Text>
                {c.refundAmount ? (
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>
                    Refund: {formatCurrency(c.refundAmount, currency)}
                  </Text>
                ) : null}
              </View>
            ))
          )
        ) : null}
      </ScrollView>

      {/* Create Coupon Modal */}
      <Modal visible={showCreateCoupon} animationType="slide" onRequestClose={() => setShowCreateCoupon(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={[styles.modalHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>New Platform Coupon</Text>
            <TouchableOpacity onPress={() => setShowCreateCoupon(false)}><X size={22} color={colors.text} /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} autoCapitalize="characters" placeholder="Coupon Code (e.g. FESTIVE15)" placeholderTextColor={colors.textSubtle} value={code} onChangeText={setCode} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Description" placeholderTextColor={colors.textSubtle} value={desc} onChangeText={setDesc} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Percentage (%)" variant={dType === 'PERCENTAGE' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('PERCENTAGE')} />
              <Button title="Fixed (₹)" variant={dType === 'FIXED' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('FIXED')} />
            </View>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder="Discount Value" placeholderTextColor={colors.textSubtle} value={dVal} onChangeText={setDVal} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder="Minimum Order Amount (INR)" placeholderTextColor={colors.textSubtle} value={minOrder} onChangeText={setMinOrder} />
            <Button title="Create Coupon" onPress={handleCreateCoupon} loading={busy} size="lg" />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const AdminKpi = ({ label, value, colors, accent }: { label: string; value: string; colors: any; accent?: string }) => (
  <View style={[styles.kpi, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <Text style={{ color: colors.textSubtle, fontSize: 11, fontWeight: '600' }}>{label}</Text>
    <Text style={{ color: accent || colors.text, fontSize: 16, fontWeight: '900' }} numberOfLines={1}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10 },
  tabBar: { maxHeight: 50, flexShrink: 0, borderBottomWidth: 1 },
  tabContent: { paddingHorizontal: 12, alignItems: 'center', gap: 8, paddingVertical: 8 },
  tabPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, flexShrink: 0 },
  scroll: { padding: 14, gap: 10, paddingBottom: 32 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpi: { width: '48.5%', padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  sectionCard: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 8 },
  listLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, gap: 8 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 6 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalBody: { padding: 16, gap: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
});
