import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { CheckCircle2, Flag, LogOut, Pencil, Plus, Sparkles, Tag, Trash2, Truck, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { sellerService, reportService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { AccountStatusBanner } from '../../components/AccountStatusBanner';
import { useAppDialog } from '../../components/AppDialogProvider';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

type SellerTab = 'overview' | 'products' | 'orders' | 'discounts' | 'returns';

export const SellerDashboardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);
  const qc = useQueryClient();
  const [tab, setTab] = useState<SellerTab>('overview');
  const [period, setPeriod] = useState<'ALL_TIME' | 'LAST_30_DAYS' | 'LAST_7_DAYS'>('ALL_TIME');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add/Edit Product modal state
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('Electronics');
  const [pBrand, setPBrand] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pStock, setPStock] = useState('');
  const [pImg1, setPImg1] = useState('');
  const [pImg2, setPImg2] = useState('');

  // Add Discount modal state
  const [showAddDiscount, setShowAddDiscount] = useState(false);
  const [dName, setDName] = useState('');
  const [dType, setDType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [dValue, setDValue] = useState('10');
  const [dDays, setDDays] = useState('30');

  const analyticsQ = useQuery({
    queryKey: ['seller', 'analytics', period],
    queryFn: () => sellerService.getAnalytics(period),
  });
  const productsQ = useQuery({ queryKey: ['seller', 'products'], queryFn: () => sellerService.getProducts() });
  const ordersQ = useQuery({ queryKey: ['seller', 'orders'], queryFn: () => sellerService.getOrders() });
  const discountsQ = useQuery({ queryKey: ['seller', 'discounts'], queryFn: () => sellerService.getDiscounts() });
  const afterSalesQ = useQuery({ queryKey: ['seller', 'afterSales'], queryFn: () => sellerService.getAfterSales() });

  const stats = analyticsQ.data || {};
  const products: any[] = productsQ.data || [];
  const orders: any[] = ordersQ.data || [];
  const discounts: any[] = discountsQ.data || [];
  const cases: any[] = afterSalesQ.data || [];

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['seller'] });
  };

  const adjustStock = async (product: any, nextStock: number) => {
    if (nextStock < 0) return;
    setBusyId(`stk-${product.id}`);
    try {
      await sellerService.updateStock(product.id, nextStock);
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Unable to update stock.', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDeleteProduct = (product: any) => {
    showConfirm({
      title: 'Delete Product',
      message: `Remove "${product.name}" from your store?`,
      tone: 'danger',
      confirmText: 'Delete',
      onConfirm: async () => {
        setBusyId(`del-${product.id}`);
        try {
          await sellerService.deleteProduct(product.id);
          refreshAll();
          showToast('Product removed from your store.', 'success');
        } catch (err: any) {
          showToast(err?.message || 'Could not delete product.', 'danger');
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const openEditProduct = (p: any) => {
    setEditingProductId(Number(p.id));
    setPName(String(p.name || ''));
    setPCategory(String(p.category || 'Electronics'));
    setPBrand(String(p.brand || ''));
    setPDesc(String(p.description || ''));
    setPPrice(String(p.price ?? ''));
    setPStock(String(p.stock ?? ''));
    const imgs = Array.isArray(p.images) ? p.images : [];
    setPImg1(String(typeof imgs[0] === 'string' ? imgs[0] : imgs[0]?.url || ''));
    setPImg2(String(typeof imgs[1] === 'string' ? imgs[1] : imgs[1]?.url || ''));
    setShowAddProduct(true);
  };

  const handleCreateProduct = async () => {
    if (!pName.trim() || !pCategory.trim() || !pDesc.trim() || !pPrice || !pStock) {
      showToast('Enter name, category, description, price, and stock.', 'warning');
      return;
    }
    if (!editingProductId && (!pImg1.trim() || !pImg2.trim())) {
      showToast('Enter 2 image URLs for new products.', 'warning');
      return;
    }
    setBusyId('create-prod');
    try {
      const payload: any = {
        name: pName.trim(),
        category: pCategory.trim(),
        brand: pBrand.trim() || undefined,
        description: pDesc.trim(),
        price: Number(pPrice),
        stock: Number(pStock),
      };
      const urls = [pImg1.trim(), pImg2.trim()].filter(Boolean).map((url) => ({ url }));
      if (urls.length > 0) payload.images = urls;
      if (editingProductId) {
        await sellerService.updateProduct(editingProductId, payload);
      } else {
        await sellerService.createProduct(payload);
      }
      setShowAddProduct(false);
      setEditingProductId(null);
      setPName(''); setPBrand(''); setPDesc(''); setPPrice(''); setPStock(''); setPImg1(''); setPImg2('');
      refreshAll();
      showToast(editingProductId ? 'Product updated successfully.' : 'Product added to your store.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to save product.', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatus = async (orderNo: string, nextStatus: 'SHIPPED' | 'DELIVERED') => {
    setBusyId(`ord-${orderNo}-${nextStatus}`);
    try {
      await sellerService.updateOrderStatus(orderNo, nextStatus);
      refreshAll();
      showToast(`Order #${orderNo} marked as ${nextStatus}.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update order status.', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateDiscount = async () => {
    const val = Number(dValue);
    const days = Math.max(1, Math.min(365, Number(dDays) || 30));
    if (!dName.trim() || !val || products.length === 0) {
      showToast('Enter a promotion name and valid discount value.', 'warning');
      return;
    }
    const start = new Date();
    const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    setBusyId('create-disc');
    try {
      await sellerService.createDiscount({
        productIds: products.map((p) => Number(p.id)),
        name: dName.trim(),
        discountType: dType,
        discountValue: val,
        startDate: start.toISOString().slice(0, 19),
        endDate: end.toISOString().slice(0, 19),
        active: true,
      });
      setShowAddDiscount(false);
      setDName('');
      refreshAll();
      showToast('Discount applied across your store products.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to create discount.', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleAfterSalesDecision = (caseId: number, decision: 'APPROVE' | 'REJECT') => {
    const approved = decision === 'APPROVE';
    showConfirm({
      title: `${approved ? 'Approve' : 'Reject'} Request`,
      message: `Confirm ${decision.toLowerCase()}ing after-sales case #${caseId}?`,
      tone: approved ? 'success' : 'danger',
      confirmText: approved ? 'Approve' : 'Reject',
      onConfirm: async () => {
        setBusyId(`case-${caseId}`);
        try {
          await sellerService.decideAfterSales(caseId, approved, `Seller ${decision.toLowerCase()}d via mobile app`);
          refreshAll();
          showToast(
            `Case #${caseId} ${approved ? 'approved' : 'rejected'}.${approved ? ' Stock updated automatically.' : ''}`,
            'success'
          );
        } catch (err: any) {
          showToast(err?.message || 'Unable to update case.', 'danger');
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const handleReceiveReturn = (caseId: number) => {
    showConfirm({
      title: 'Mark Return Received',
      message: 'Is the returned product in good condition to restock into inventory?',
      tone: 'primary',
      actions: [
        {
          text: 'Good Condition (Restock)',
          tone: 'success',
          onPress: async () => {
            setBusyId(`recv-${caseId}`);
            try {
              await sellerService.receiveReturn(caseId, true, 'Returned in good condition — restocked');
              refreshAll();
              showToast('Return received and stock increased.', 'success');
            } catch (err: any) {
              showToast(err?.message || 'Unable to mark return received.', 'danger');
            } finally {
              setBusyId(null);
            }
          },
        },
        {
          text: 'Damaged (No Restock)',
          tone: 'danger',
          onPress: async () => {
            setBusyId(`recv-${caseId}`);
            try {
              await sellerService.receiveReturn(caseId, false, 'Marked damaged — not restocked');
              refreshAll();
              showToast('Return marked damaged (stock unchanged).', 'warning');
            } catch (err: any) {
              showToast(err?.message || 'Unable to mark return received.', 'danger');
            } finally {
              setBusyId(null);
            }
          },
        },
      ],
    });
  };

  const handleReportCustomer = (ord: any) => {
    const customerId = ord.userId ?? ord.user?.id ?? ord.customerId;
    if (!customerId) {
      showToast('Customer ID is not available for this order.', 'warning');
      return;
    }
    showConfirm({
      title: 'Report Customer',
      message: `Choose a reason to report the customer for order #${ord.orderNo}:`,
      tone: 'danger',
      actions: [
        {
          text: 'Damaged Return',
          tone: 'warning',
          onPress: () =>
            reportService
              .reportUser(Number(customerId), 'DAMAGED_RETURN', `Order #${ord.orderNo}: Customer returned damaged product.`, 'HIGH')
              .then(() => showToast('Report submitted to Admin for review.', 'success'))
              .catch((e: any) => showToast(e?.message || 'Failed to submit report.', 'danger')),
        },
        {
          text: 'Threatening / Abuse',
          tone: 'danger',
          onPress: () =>
            reportService
              .reportUser(Number(customerId), 'THREATENING_BEHAVIOR', `Order #${ord.orderNo}: Abusive or threatening behavior.`, 'CRITICAL')
              .then(() => showToast('Report submitted to Admin for review.', 'success'))
              .catch((e: any) => showToast(e?.message || 'Failed to submit report.', 'danger')),
        },
        {
          text: 'Incorrect Payment',
          tone: 'primary',
          onPress: () =>
            reportService
              .reportUser(Number(customerId), 'INCORRECT_PAYMENT', `Order #${ord.orderNo}: Payment discrepancy or fraud suspicion.`, 'HIGH')
              .then(() => showToast('Report submitted to Admin for review.', 'success'))
              .catch((e: any) => showToast(e?.message || 'Failed to submit report.', 'danger')),
        },
      ],
    });
  };

  const tabs: { key: SellerTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'products', label: `Products (${products.length})` },
    { key: 'orders', label: `Orders (${orders.length})` },
    { key: 'discounts', label: `Discounts (${discounts.length})` },
    { key: 'returns', label: `Returns (${cases.length})` },
  ];

  const isRefreshing = analyticsQ.isRefetching || productsQ.isRefetching || ordersQ.isRefetching;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CoastalBackdrop variant="seller" />
      {/* Seller Branded Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingTop: Math.max(insets.top, 10) + 6,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <Image source={require('../../../assets/icon.png')} style={styles.logo} contentFit="cover" />
          <View>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>
              {stats.businessName || 'Seller Portal'}
            </Text>
            <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>MERCHANT CONSOLE</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            onPress={() => navigation.navigate('AiAssistant')}
            style={[styles.aiBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Sparkles size={14} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>AI</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              showConfirm({
                title: 'Sign Out',
                message: 'Sign out of your seller account?',
                tone: 'danger',
                confirmText: 'Sign Out',
                onConfirm: () => logout(),
              })
            }
            style={{ padding: 6 }}
            accessibilityLabel="Sign out"
          >
            <LogOut size={18} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Portal Sub-Navigation */}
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
                  backgroundColor: active ? colors.primary : colors.surfaceAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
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
        <AccountStatusBanner />
        {tab === 'overview' ? (
          <>
            <View style={styles.periodRow}>
              {(['ALL_TIME', 'LAST_30_DAYS', 'LAST_7_DAYS'] as const).map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setPeriod(p)}
                  style={[
                    styles.periodBtn,
                    {
                      backgroundColor: period === p ? colors.primarySoft : colors.card,
                      borderColor: period === p ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: period === p ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                    {p === 'ALL_TIME' ? 'All Time' : p === 'LAST_30_DAYS' ? '30 Days' : '7 Days'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.kpiGrid}>
              <KpiCard label="Revenue" value={formatCurrency(stats.totalRevenue ?? 0, currency)} colors={colors} />
              <KpiCard label="Gross Profit" value={stats.grossProfit != null ? formatCurrency(stats.grossProfit, currency) : 'N/A'} colors={colors} accent={colors.success} />
              <KpiCard label="Total Orders" value={String(stats.totalOrders ?? 0)} colors={colors} />
              <KpiCard label="Units Sold" value={String(stats.totalUnitsSold ?? 0)} colors={colors} />
              <KpiCard label="Products" value={String(stats.totalProducts ?? products.length)} colors={colors} />
              <KpiCard label="Low Stock" value={String(stats.lowStockItemsCount ?? 0)} colors={colors} accent={colors.danger} />
            </View>

            {Array.isArray(stats.topProducts) && stats.topProducts.length > 0 ? (
              <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Top Selling Products</Text>
                {stats.topProducts.slice(0, 5).map((tp: any, idx: number) => (
                  <View key={idx} style={[styles.listLine, idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null]}>
                    <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }} numberOfLines={1}>{tp.name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>{tp.unitsSold ?? 0} sold</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {tab === 'products' ? (
          <>
            <Button title="+ Add New Product" onPress={() => setShowAddProduct(true)} size="md" />
            {productsQ.isLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
            ) : products.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No products listed yet.</Text>
            ) : (
              products.map((p: any) => {
                const uri = resolveImageUrl(p);
                const low = Number(p.stock || 0) <= 10;
                return (
                  <View key={p.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.prodRow}>
                      {uri ? <Image source={{ uri }} style={styles.prodImg} contentFit="cover" /> : <View style={[styles.prodImg, { backgroundColor: colors.surfaceAlt }]} />}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>{p.name}</Text>
                        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13, marginTop: 2 }}>
                          {formatCurrency(p.price, currency)}
                        </Text>
                        <Text style={{ color: low ? colors.danger : colors.success, fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                          Stock: {p.stock} {p.stock === 0 ? '• OUT OF STOCK' : low ? '• LOW' : ''}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <TouchableOpacity onPress={() => openEditProduct(p)} style={{ padding: 6 }} accessibilityLabel="Edit product">
                          <Pencil size={17} color={colors.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => confirmDeleteProduct(p)} style={{ padding: 6 }} accessibilityLabel="Delete product">
                          <Trash2 size={18} color={colors.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={styles.actionRow}>
                      <Button title="-1" size="sm" variant="outline" loading={busyId === `stk-${p.id}`} onPress={() => adjustStock(p, Math.max(0, Number(p.stock || 0) - 1))} />
                      <Button title="+1" size="sm" variant="outline" loading={busyId === `stk-${p.id}`} onPress={() => adjustStock(p, Number(p.stock || 0) + 1)} />
                      <Button title="+10" size="sm" variant="secondary" loading={busyId === `stk-${p.id}`} onPress={() => adjustStock(p, Number(p.stock || 0) + 10)} />
                    </View>
                  </View>
                );
              })
            )}
          </>
        ) : null}

        {tab === 'orders' ? (
          orders.length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No customer orders yet.</Text>
          ) : (
            orders.map((ord: any) => {
              const items: any[] = ord.items || [];
              const totalUnits = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
              const hasProcessing = items.some((it) => it.fulfillmentStatus === 'PROCESSING');
              const hasShipped = items.some((it) => it.fulfillmentStatus === 'SHIPPED');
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
                      • {it.name} × {it.quantity} — {it.fulfillmentStatus}
                    </Text>
                  ))}
                  <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>
                    Total: {formatCurrency(ord.totalAmount, currency)}
                  </Text>
                  <View style={styles.actionRow}>
                    {hasProcessing ? (
                      <Button title="Mark Shipped" size="xs" variant="primary" leftIcon={<Truck size={12} color="#FFF" />} loading={busyId === `ord-${ord.orderNo}-SHIPPED`} onPress={() => handleOrderStatus(ord.orderNo, 'SHIPPED')} />
                    ) : null}
                    {hasShipped ? (
                      <Button title="Mark Delivered" size="xs" variant="successSoft" leftIcon={<CheckCircle2 size={12} color={colors.success} />} loading={busyId === `ord-${ord.orderNo}-DELIVERED`} onPress={() => handleOrderStatus(ord.orderNo, 'DELIVERED')} />
                    ) : null}
                    <Button title="Report Customer" size="xs" variant="destructiveSoft" leftIcon={<Flag size={12} color={colors.danger} />} onPress={() => handleReportCustomer(ord)} />
                  </View>
                </View>
              );
            })
          )
        ) : null}

        {tab === 'discounts' ? (
          <>
            <Button title="+ Create Store Discount" onPress={() => setShowAddDiscount(true)} size="md" />
            {discounts.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No discounts created yet.</Text>
            ) : (
              discounts.map((d: any) => (
                <View key={d.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.between}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Tag size={15} color={colors.primary} />
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>{d.name}</Text>
                    </View>
                    <Text style={[styles.badge, { color: d.active ? colors.success : colors.textSubtle, backgroundColor: colors.surfaceAlt }]}>
                      {d.status || (d.active ? 'ACTIVE' : 'DISABLED')}
                    </Text>
                  </View>
                  <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>
                    {d.discountType === 'FIXED' ? `₹${d.discountValue} OFF` : `${d.discountValue}% OFF`} • {d.productName || `Product #${d.productId}`}
                  </Text>
                  {d.active ? (
                    <Button
                      title="Deactivate"
                      variant="danger"
                      size="sm"
                      onPress={async () => {
                        await sellerService.deactivateDiscount(d.id);
                        refreshAll();
                      }}
                    />
                  ) : null}
                </View>
              ))
            )}
          </>
        ) : null}

        {tab === 'returns' ? (
          cases.length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>No cancellation or return cases.</Text>
          ) : (
            cases.map((c: any) => {
              const pending = String(c.status || '').includes('REQUESTED') || String(c.status || '').includes('PENDING');
              const approvedReturn = c.caseType === 'RETURN' && String(c.status || '').toUpperCase() === 'APPROVED';
              return (
                <View key={c.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.between}>
                    <Text style={{ color: colors.text, fontWeight: '900', fontSize: 13 }}>
                      Case #{c.id} • {c.caseType}
                    </Text>
                    <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>{c.status}</Text>
                  </View>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>Order: #{c.orderNo} • Reason: {c.reasonCode}</Text>
                  {pending ? (
                    <View style={styles.actionRow}>
                      <Button title="Approve" size="sm" loading={busyId === `case-${c.id}`} onPress={() => handleAfterSalesDecision(c.id, 'APPROVE')} />
                      <Button title="Reject" size="sm" variant="danger" loading={busyId === `case-${c.id}`} onPress={() => handleAfterSalesDecision(c.id, 'REJECT')} />
                    </View>
                  ) : null}
                  {approvedReturn ? (
                    <Button
                      title="Mark Return Received"
                      size="sm"
                      variant="secondary"
                      loading={busyId === `recv-${c.id}`}
                      onPress={() => handleReceiveReturn(c.id)}
                    />
                  ) : null}
                </View>
              );
            })
          )
        ) : null}
      </ScrollView>

      {/* Add Product Modal */}
      <Modal visible={showAddProduct} animationType="slide" onRequestClose={() => setShowAddProduct(false)}>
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
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>
              {editingProductId ? 'Edit Store Product' : 'Add Store Product'}
            </Text>
            <TouchableOpacity onPress={() => { setShowAddProduct(false); setEditingProductId(null); }} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Product Name *" placeholderTextColor={colors.textSubtle} value={pName} onChangeText={setPName} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Category *" placeholderTextColor={colors.textSubtle} value={pCategory} onChangeText={setPCategory} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Brand (optional)" placeholderTextColor={colors.textSubtle} value={pBrand} onChangeText={setPBrand} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border, height: 80 }]} multiline placeholder="Description *" placeholderTextColor={colors.textSubtle} value={pDesc} onChangeText={setPDesc} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder="Price (INR) *" placeholderTextColor={colors.textSubtle} value={pPrice} onChangeText={setPPrice} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="number-pad" placeholder="Stock Quantity *" placeholderTextColor={colors.textSubtle} value={pStock} onChangeText={setPStock} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} autoCapitalize="none" placeholder="Image URL 1 (https://...) *" placeholderTextColor={colors.textSubtle} value={pImg1} onChangeText={setPImg1} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} autoCapitalize="none" placeholder="Image URL 2 (https://...) *" placeholderTextColor={colors.textSubtle} value={pImg2} onChangeText={setPImg2} />
            <Button title="Publish Product" onPress={handleCreateProduct} loading={busyId === 'create-prod'} size="lg" />
          </ScrollView>
        </View>
      </Modal>

      {/* Add Discount Modal */}
      <Modal visible={showAddDiscount} animationType="slide" onRequestClose={() => setShowAddDiscount(false)}>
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
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>Create Store-Wide Discount</Text>
            <TouchableOpacity onPress={() => setShowAddDiscount(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} placeholder="Promotion Name (e.g. Festive Sale)" placeholderTextColor={colors.textSubtle} value={dName} onChangeText={setDName} />
            <View style={styles.actionRow}>
              <Button title="Percentage (%)" variant={dType === 'PERCENTAGE' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('PERCENTAGE')} />
              <Button title="Fixed (₹)" variant={dType === 'FIXED' ? 'primary' : 'outline'} size="sm" onPress={() => setDType('FIXED')} />
            </View>
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="numeric" placeholder={dType === 'PERCENTAGE' ? 'Discount % (1-90)' : 'Discount Amount (INR)'} placeholderTextColor={colors.textSubtle} value={dValue} onChangeText={setDValue} />
            <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]} keyboardType="number-pad" placeholder="Duration (days)" placeholderTextColor={colors.textSubtle} value={dDays} onChangeText={setDDays} />
            <Button title={`Apply to All ${products.length} Products`} onPress={handleCreateDiscount} loading={busyId === 'create-disc'} size="lg" />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const KpiCard = ({ label, value, colors, accent }: { label: string; value: string; colors: any; accent?: string }) => (
  <View style={[styles.kpi, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <Text style={{ color: colors.textSubtle, fontSize: 11, fontWeight: '600' }}>{label}</Text>
    <Text style={{ color: accent || colors.text, fontSize: 16, fontWeight: '900' }} numberOfLines={1}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10 },
  aiBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  tabBar: { maxHeight: 50, flexShrink: 0, borderBottomWidth: 1 },
  tabContent: { paddingHorizontal: 12, alignItems: 'center', gap: 8, paddingVertical: 8 },
  tabPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, flexShrink: 0 },
  scroll: { padding: 14, gap: 10, paddingBottom: 32 },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpi: { width: '48.5%', padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  sectionCard: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  listLine: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, gap: 8 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 8 },
  prodRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  prodImg: { width: 52, height: 52, borderRadius: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalBody: { padding: 16, gap: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
});
