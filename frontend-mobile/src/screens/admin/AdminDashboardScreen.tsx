import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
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
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  LogOut,
  Plus,
  ShieldBan,
  Sparkles,
  Tag,
  Trash2,
  X,
  XCircle,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { adminService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { formatCurrency } from '../../utils/formatters';

type AdminTab = 'overview' | 'users' | 'sellers' | 'products' | 'reports' | 'coupons';

export const AdminDashboardScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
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
  const [detailModal, setDetailModal] = useState<{ type: 'USER' | 'SELLER'; data: any } | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [sellerSearch, setSellerSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<'ALL' | 'SUBMITTED' | 'UNDER_REVIEW' | 'LEGITIMATE' | 'RESOLVED' | 'REJECTED'>('ALL');

  const analyticsQ = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => adminService.getAnalytics() });
  const usersQ = useQuery({ queryKey: ['admin', 'users'], queryFn: () => adminService.getUsers() });
  const sellersQ = useQuery({ queryKey: ['admin', 'sellers'], queryFn: () => adminService.getSellers() });
  const productsQ = useQuery({ queryKey: ['admin', 'products'], queryFn: () => adminService.getProducts() });
  const reportsQ = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => adminService.getReports() });
  const couponsQ = useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => adminService.getCoupons() });

  const stats = analyticsQ.data || {};
  const users: any[] = usersQ.data || [];
  const sellers: any[] = sellersQ.data || [];
  const adminProducts: any[] = productsQ.data || [];
  const reports: any[] = reportsQ.data || [];
  const coupons: any[] = couponsQ.data || [];

  const refreshAll = () => qc.invalidateQueries({ queryKey: ['admin'] });

  const moderateUser = (u: any, status: string) => {
    Alert.alert(`${status} User`, `Set ${u.fullName} (#${u.id}) to ${status}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: status,
        style: status === 'ACTIVE' ? 'default' : 'destructive',
        onPress: async () => {
          try {
            await adminService.updateUserStatus(u.id, status, `Admin mobile action: ${status}`);
            refreshAll();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to update user status.');
          }
        },
      },
    ]);
  };

  const moderateSeller = (s: any, status: string) => {
    Alert.alert(`${status} Seller`, `Set ${s.businessName} (#${s.id}) to ${status}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: status,
        style: status === 'ACTIVE' ? 'default' : 'destructive',
        onPress: async () => {
          try {
            await adminService.updateSellerStatus(s.id, status, `Admin mobile action: ${status}`);
            refreshAll();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to update seller status.');
          }
        },
      },
    ]);
  };

  const resolveReport = (r: any, status: string, accountAction = 'NONE', durationDays?: number) => {
    Alert.alert('Resolve Report', `Mark Report #${r.id} as ${status}${accountAction !== 'NONE' ? ` (${accountAction}${durationDays ? ` ${durationDays}d` : ''})` : ''}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        style: accountAction === 'NONE' ? 'default' : 'destructive',
        onPress: async () => {
          try {
            await adminService.resolveReport(r.id, status, accountAction, `Resolved via mobile admin as ${status}`, durationDays);
            refreshAll();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to resolve report.');
          }
        },
      },
    ]);
  };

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

  const tabs: { key: AdminTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'users', label: `Users (${users.length})` },
    { key: 'sellers', label: `Sellers (${sellers.length})` },
    { key: 'products', label: `Products (${adminProducts.length})` },
    { key: 'reports', label: `Reports (${reports.length})` },
    { key: 'coupons', label: `Coupons (${coupons.length})` },
  ];

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.fullName || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.id || '').includes(q)
    );
  });
  const filteredSellers = sellers.filter((s) => {
    const q = sellerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(s.businessName || '').toLowerCase().includes(q) ||
      String(s.businessEmail || '').toLowerCase().includes(q) ||
      String(s.id || '').includes(q)
    );
  });
  const filteredReports = reports.filter((r) =>
    reportFilter === 'ALL' ? true : String(r.status || '').toUpperCase() === reportFilter
  );
  const filteredProducts = adminProducts.filter((p) => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.name || '').toLowerCase().includes(q) ||
      String(p.category || '').toLowerCase().includes(q) ||
      String(p.seller || '').toLowerCase().includes(q)
    );
  });

  const isRefreshing = analyticsQ.isRefetching || usersQ.isRefetching || sellersQ.isRefetching || reportsQ.isRefetching;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { backgroundColor: '#0F172A', paddingTop: Math.max(insets.top, 10) + 6 }]}>
        <View style={styles.brandRow}>
          <Image source={require('../../../assets/icon.png')} style={styles.logo} contentFit="cover" />
          <View>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }}>EdKart Store Admin</Text>
            <Text style={{ color: '#FBBF24', fontSize: 10, fontWeight: '800' }}>PLATFORM OPERATIONS</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            onPress={() => navigation?.navigate?.('AiAssistant')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: 'rgba(251,191,36,0.18)',
              borderWidth: 1,
              borderColor: 'rgba(251,191,36,0.45)',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 10,
            }}
          >
            <Sparkles size={14} color="#FBBF24" />
            <Text style={{ color: '#FBBF24', fontSize: 11, fontWeight: '800' }}>AI</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              Alert.alert('Sign Out', 'Sign out of your admin account?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
              ])
            }
            style={{ padding: 6 }}
          >
            <LogOut size={18} color="#F87171" />
          </TouchableOpacity>
        </View>
      </View>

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
            <View style={styles.kpiGrid}>
              <AdminKpi label="Sales Revenue" value={formatCurrency(stats.salesRevenue ?? 0, currency)} colors={colors} />
              <AdminKpi label="Gross Profit" value={stats.grossProfit != null ? formatCurrency(stats.grossProfit, currency) : 'N/A'} colors={colors} accent={colors.success} />
              <AdminKpi label="Refunds" value={formatCurrency(stats.completedRefunds ?? 0, currency)} colors={colors} accent={colors.danger} />
              <AdminKpi label="Total Users" value={String(users.length)} colors={colors} />
              <AdminKpi label="Total Sellers" value={String(sellers.length)} colors={colors} />
              <AdminKpi label="Open Reports" value={String(reports.filter((r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW').length)} colors={colors} accent={colors.danger} />
            </View>
          )
        ) : null}

        {tab === 'users' ? (
          <>
            <TextInput
              style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              placeholder="Search users by name, email, or ID..."
              placeholderTextColor={colors.textSubtle}
              value={userSearch}
              onChangeText={setUserSearch}
            />
            {filteredUsers.map((u) => (
            <View key={u.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.between}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>{u.fullName} (#{u.id})</Text>
                  <Text style={{ color: colors.textSubtle, fontSize: 11 }}>{u.email} • {u.role}</Text>
                </View>
                <Text style={[styles.badge, { color: u.accountStatus === 'ACTIVE' ? colors.success : colors.danger, backgroundColor: colors.surfaceAlt }]}>{u.accountStatus}</Text>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                Orders: {u.ordersCount} • Returns/Cancels: {u.afterSalesCount} • Reports: {u.reportsAgainstCount}
              </Text>
              <View style={styles.actionRow}>
                <Button title="Details" size="xs" variant="secondary" leftIcon={<Eye size={12} color={colors.text} />} onPress={async () => setDetailModal({ type: 'USER', data: await adminService.getUserDetails(u.id) })} />
                {u.role !== 'ADMIN' && u.accountStatus !== 'SUSPENDED' ? <Button title="Suspend" size="xs" variant="warning" leftIcon={<Ban size={12} color={colors.warning} />} onPress={() => moderateUser(u, 'SUSPENDED')} /> : null}
                {u.role !== 'ADMIN' && u.accountStatus !== 'BLOCKED' ? <Button title="Block" size="xs" variant="destructiveSoft" leftIcon={<ShieldBan size={12} color={colors.danger} />} onPress={() => moderateUser(u, 'BLOCKED')} /> : null}
                {u.role !== 'ADMIN' && u.accountStatus !== 'ACTIVE' ? <Button title="Reactivate" size="xs" variant="successSoft" leftIcon={<CheckCircle2 size={12} color={colors.success} />} onPress={() => moderateUser(u, 'ACTIVE')} /> : null}
              </View>
            </View>
          ))}
          </>
        ) : null}

        {tab === 'sellers' ? (
          <>
            <TextInput
              style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              placeholder="Search sellers by name, email, or ID..."
              placeholderTextColor={colors.textSubtle}
              value={sellerSearch}
              onChangeText={setSellerSearch}
            />
            {filteredSellers.map((s) => (
            <View key={s.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.between}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>{s.businessName} (#{s.id})</Text>
                  <Text style={{ color: colors.textSubtle, fontSize: 11 }}>{s.businessEmail}</Text>
                </View>
                <Text style={[styles.badge, { color: s.moderationStatus === 'ACTIVE' ? colors.success : colors.danger, backgroundColor: colors.surfaceAlt }]}>{s.moderationStatus}</Text>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                Products: {s.productsCount} • Revenue: {formatCurrency(s.totalRevenue || 0, currency)} • Discounts: {s.discountsCount} • Reports: {s.reportsAgainstCount}
              </Text>
              <View style={styles.actionRow}>
                <Button title="Details" size="xs" variant="secondary" leftIcon={<Eye size={12} color={colors.text} />} onPress={async () => setDetailModal({ type: 'SELLER', data: await adminService.getSellerDetails(s.id) })} />
                {s.moderationStatus !== 'SUSPENDED' ? <Button title="Suspend" size="xs" variant="warning" leftIcon={<Ban size={12} color={colors.warning} />} onPress={() => moderateSeller(s, 'SUSPENDED')} /> : null}
                {s.moderationStatus !== 'BLOCKED' ? <Button title="Block" size="xs" variant="destructiveSoft" leftIcon={<ShieldBan size={12} color={colors.danger} />} onPress={() => moderateSeller(s, 'BLOCKED')} /> : null}
                {s.moderationStatus !== 'ACTIVE' ? <Button title="Reactivate" size="xs" variant="successSoft" leftIcon={<CheckCircle2 size={12} color={colors.success} />} onPress={() => moderateSeller(s, 'ACTIVE')} /> : null}
              </View>
            </View>
          ))}
          </>
        ) : null}

        {tab === 'products' ? (
          <>
            <TextInput
              style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              placeholder="Search products by name, category, or seller..."
              placeholderTextColor={colors.textSubtle}
              value={productSearch}
              onChangeText={setProductSearch}
            />
            {filteredProducts.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No matching products.</Text>
            ) : filteredProducts.map((p: any) => (
              <View key={p.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.between}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>{p.name}</Text>
                    <Text style={{ color: colors.textSubtle, fontSize: 11 }}>{p.category} • {p.seller || 'EdKart'}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      Alert.alert('Delete Product', `Remove "${p.name}" from platform catalog?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () =>
                            adminService
                              .deleteProduct(Number(p.id))
                              .then(refreshAll)
                              .catch((err: any) => Alert.alert('Delete Failed', err?.message || 'Unable to delete product.')),
                        },
                      ])
                    }
                    style={{ padding: 6 }}
                  >
                    <Trash2 size={17} color={colors.danger} />
                  </TouchableOpacity>
                </View>
                <Text style={{ color: Number(p.stock || 0) <= 10 ? colors.danger : colors.success, fontSize: 11, fontWeight: '700' }}>
                  {formatCurrency(p.price, currency)} • Stock: {p.stock}
                </Text>
              </View>
            ))}
          </>
        ) : null}

        {tab === 'reports' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
              {(['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'LEGITIMATE', 'RESOLVED', 'REJECTED'] as const).map((st) => {
                const active = reportFilter === st;
                return (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setReportFilter(st)}
                    style={[
                      styles.tabPill,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                      {st.replace('_', ' ')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {filteredReports.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No reports match this filter.</Text>
            ) : filteredReports.map((r) => (
            <View key={r.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.between}>
                <Text style={{ color: colors.text, fontWeight: '900', fontSize: 13, flex: 1 }}>
                  Report #{r.id} • {r.targetType === 'SELLER' ? r.reportedSellerName : r.reportedUserName}
                </Text>
                <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>{r.status}</Text>
              </View>
              <Text style={{ color: colors.textSubtle, fontSize: 11 }}>By {r.reporterName} ({r.reporterRole}) • {r.reasonCode}</Text>
              {r.description ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{r.description}</Text> : null}
              <View style={styles.actionRow}>
                <Button title="Warn" size="xs" variant="warning" leftIcon={<AlertTriangle size={12} color={colors.warning} />} onPress={() => resolveReport(r, 'LEGITIMATE', 'WARN')} />
                <Button title="Suspend 7d" size="xs" variant="warning" leftIcon={<Ban size={12} color={colors.warning} />} onPress={() => resolveReport(r, 'RESOLVED', 'SUSPENDED', 7)} />
                <Button title="Block" size="xs" variant="destructiveSoft" leftIcon={<ShieldBan size={12} color={colors.danger} />} onPress={() => resolveReport(r, 'RESOLVED', 'BLOCKED')} />
                <Button title="Dismiss" size="xs" variant="outline" leftIcon={<XCircle size={12} color={colors.textMuted} />} onPress={() => resolveReport(r, 'REJECTED', 'NONE')} />
              </View>
            </View>
          ))}
          </>
        ) : null}

        {tab === 'coupons' ? (
          <>
            <Button title="Create Platform Coupon" fullWidth leftIcon={<Plus size={16} color="#FFF" />} onPress={() => setShowCreateCoupon(true)} size="md" />
            {coupons.map((c: any) => (
              <View key={c.id || c.code} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.between}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Tag size={15} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 14 }}>{c.code}</Text>
                  </View>
                  <TouchableOpacity onPress={() => adminService.deleteCoupon(c.id).then(refreshAll)} style={{ padding: 4 }}>
                    <Trash2 size={17} color={colors.danger} />
                  </TouchableOpacity>
                </View>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                  {c.discountType === 'FIXED' ? `₹${c.discountValue} OFF` : `${c.discountValue}% OFF`}
                </Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>

      {/* Detail Modal */}
      <Modal visible={Boolean(detailModal)} animationType="slide" onRequestClose={() => setDetailModal(null)}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: Math.max(insets.top, 12) + 8,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900', flex: 1, paddingRight: 12 }} numberOfLines={1}>
              {detailModal?.type === 'USER' ? detailModal.data?.fullName : detailModal?.data?.profile?.businessName}
            </Text>
            <TouchableOpacity onPress={() => setDetailModal(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            {detailModal?.type === 'USER' ? (
              <>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>
                    {detailModal.data?.fullName || 'Customer'} #{detailModal.data?.id}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    {detailModal.data?.email || 'No email'}
                  </Text>
                  <Text style={{ color: colors.textSubtle, fontSize: 11 }}>
                    Role: {detailModal.data?.role || 'USER'} • Status: {detailModal.data?.accountStatus || 'ACTIVE'}
                  </Text>
                </View>
                <View style={styles.kpiGrid}>
                  <AdminKpi label="Orders" value={String(detailModal.data?.orders?.length || 0)} colors={colors} />
                  <AdminKpi label="Returns/Cancels" value={String(detailModal.data?.afterSalesCases?.length || 0)} colors={colors} />
                  <AdminKpi label="Reports" value={String(detailModal.data?.reportsAgainst?.length || 0)} colors={colors} />
                </View>
                {(detailModal.data?.orders || []).length === 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center', paddingVertical: 24 }]}>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>No orders recorded for this account yet.</Text>
                  </View>
                ) : (detailModal.data?.orders || []).slice(0, 10).map((o: any) => (
                  <View key={o.orderNo || o.orderNumber} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 12 }}>#{o.orderNumber || o.orderNo} • {o.orderStatus || o.status}</Text>
                    <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>{formatCurrency(o.totalAmount, currency)}</Text>
                  </View>
                ))}
              </>
            ) : detailModal?.type === 'SELLER' ? (
              <>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>
                    {detailModal.data?.profile?.businessName || 'Seller'} #{detailModal.data?.profile?.id}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    {detailModal.data?.profile?.businessEmail || 'No email'}
                  </Text>
                  <Text style={{ color: colors.textSubtle, fontSize: 11 }}>
                    Status: {detailModal.data?.profile?.accountStatus || 'ACTIVE'}
                  </Text>
                </View>
                <View style={styles.kpiGrid}>
                  <AdminKpi label="Products" value={String(detailModal.data?.products?.length || 0)} colors={colors} />
                  <AdminKpi label="Revenue" value={formatCurrency(detailModal.data?.analytics?.totalRevenue || 0, currency)} colors={colors} />
                  <AdminKpi label="Profit" value={detailModal.data?.analytics?.grossProfit != null ? formatCurrency(detailModal.data.analytics.grossProfit, currency) : 'N/A'} colors={colors} accent={colors.success} />
                </View>
                {(detailModal.data?.products || []).length === 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center', paddingVertical: 24 }]}>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>No products listed by this seller yet.</Text>
                  </View>
                ) : (detailModal.data?.products || []).slice(0, 10).map((p: any) => (
                  <View key={p.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{p.name}</Text>
                    <Text style={{ color: colors.textSubtle, fontSize: 11 }}>{formatCurrency(p.price, currency)} • Stock: {p.stock}</Text>
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>

      {/* Create Coupon Modal */}
      <Modal visible={showCreateCoupon} animationType="slide" onRequestClose={() => setShowCreateCoupon(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: Math.max(insets.top, 12) + 8,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>New Platform Coupon</Text>
            <TouchableOpacity onPress={() => setShowCreateCoupon(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} autoCapitalize="characters" placeholder="Coupon Code" placeholderTextColor={colors.textSubtle} value={code} onChangeText={setCode} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Description" placeholderTextColor={colors.textSubtle} value={desc} onChangeText={setDesc} />
            <View style={styles.actionRow}>
              <Button title="Percentage (%)" variant={dType === 'PERCENTAGE' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('PERCENTAGE')} />
              <Button title="Fixed (₹)" variant={dType === 'FIXED' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('FIXED')} />
            </View>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder="Discount Value" placeholderTextColor={colors.textSubtle} value={dVal} onChangeText={setDVal} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder="Min Order Amount" placeholderTextColor={colors.textSubtle} value={minOrder} onChangeText={setMinOrder} />
            <Button title="Create Coupon" onPress={handleCreateCoupon} loading={busy} size="lg" />
          </ScrollView>
        </View>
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
  kpi: { flexGrow: 1, flexBasis: '46%', minWidth: 138, padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  actionRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalBody: { padding: 16, gap: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
});
