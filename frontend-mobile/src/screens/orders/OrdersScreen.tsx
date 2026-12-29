import React, { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { orderService } from '../../services/orderService';
import { reportService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { useAppDialog } from '../../components/AppDialogProvider';
import { OrderItem } from '../../types';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

function getStatusColors(status: string, colors: any) {
  const s = (status || '').toUpperCase();
  if (s === 'DELIVERED' || s === 'PAID') {
    return { bg: colors.successSoft, text: colors.success };
  }
  if (s === 'CANCELLED' || s === 'RETURNED' || s === 'FAILED') {
    return { bg: '#FEE2E2', text: colors.danger };
  }
  if (s === 'SHIPPED' || s === 'CANCEL_REQUESTED' || s === 'RETURN_REQUESTED') {
    return { bg: colors.primarySoft, text: colors.primary };
  }
  return { bg: '#FEF3C7', text: '#B45309' };
}

function formatStatusLabel(status: string): string {
  const s = (status || 'PROCESSING').toUpperCase();
  if (s === 'PROCESSING') return 'Processing';
  if (s === 'SHIPPED') return 'Shipped';
  if (s === 'DELIVERED') return 'Delivered';
  if (s === 'CANCELLED') return 'Cancelled';
  if (s === 'RETURNED') return 'Returned';
  if (s === 'CANCEL_REQUESTED') return 'Cancel Requested';
  if (s === 'RETURN_REQUESTED') return 'Return Requested';
  return s;
}

export const OrdersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['orders', 'my'],
    queryFn: () => orderService.getMyOrders(),
    enabled: isAuthenticated,
    staleTime: 15_000,
  });

  if (!isAuthenticated) {
    return (
      <EmptyState
        title="Sign In to View Orders"
        description="Track deliveries, cancellations, and returns across all devices."
        actionLabel="Sign In"
        onAction={() => navigation.navigate('Login')}
      />
    );
  }

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 8 }}>Loading your orders…</Text>
      </View>
    );
  }

  const orders = query.data || [];
  if (orders.length === 0) {
    return (
      <EmptyState
        title="No Orders Yet"
        description="Your placed orders will appear here and sync automatically with the web."
        actionLabel="Start Shopping"
        onAction={() => navigation.navigate('Home')}
      />
    );
  }

  const submitAfterSales = (
    orderNo: string,
    items: OrderItem[],
    caseType: 'CANCELLATION' | 'RETURN',
    label: string
  ) => {
    const reqItems = (items || [])
      .filter((it) => it.id > 0)
      .map((it) => ({ orderItemId: it.id, quantity: it.quantity || 1 }));

    if (reqItems.length === 0) {
      showToast('No eligible items were found for this request.', 'warning');
      return;
    }

    showConfirm({
      title: caseType === 'RETURN' ? 'Start Return Request' : 'Request Cancellation',
      message: `Submit ${caseType.toLowerCase()} request for ${label}?`,
      tone: 'warning',
      confirmText: caseType === 'RETURN' ? 'Submit Return' : 'Yes, Cancel',
      cancelText: 'Keep Order',
      onConfirm: async () => {
        const key = `${orderNo}-${caseType}-${reqItems[0].orderItemId}`;
        setBusyKey(key);
        try {
          await orderService.requestAfterSales({
            orderNo,
            caseType,
            reasonCode: 'CUSTOMER_REQUEST',
            items: reqItems,
          });
          await query.refetch();
          showToast(
            caseType === 'RETURN'
              ? 'Return request sent to the seller.'
              : 'Cancellation request sent to the seller.',
            'success'
          );
        } catch (err: any) {
          showToast(err?.message || 'Unable to submit request right now.', 'danger');
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => {
            query.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      {orders.map((order) => {
        const items = order.items || [];
        const productCount = items.length;
        const totalUnits = items.reduce((sum, it) => sum + Number(it.quantity || 1), 0);
        const cancellableItems = items.filter(
          (it) => String(it.fulfillmentStatus || it.status || '').toUpperCase() === 'PROCESSING'
        );
        const statusStyle = getStatusColors(order.status, colors);
        const dateText = order.createdAt
          ? new Date(order.createdAt).toLocaleDateString([], {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })
          : '';

        return (
          <View
            key={order.orderNo}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            {/* Order Header */}
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.orderNo, { color: colors.text }]}>#{order.orderNo}</Text>
                <Text style={{ color: colors.textSubtle, fontSize: 11, marginTop: 2 }}>
                  {dateText ? `${dateText} • ` : ''}
                  {productCount} {productCount === 1 ? 'product' : 'products'} ({totalUnits}{' '}
                  {totalUnits === 1 ? 'unit' : 'units'})
                </Text>
              </View>
              <Text style={[styles.badge, { color: statusStyle.text, backgroundColor: statusStyle.bg }]}>
                {formatStatusLabel(order.status)}
              </Text>
            </View>

            {/* Payment & Total */}
            <View style={[styles.metaBar, { borderColor: colors.border }]}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                Payment: {order.paymentMethod || 'N/A'} ({order.paymentStatus || 'PENDING'})
              </Text>
              <Text style={{ color: colors.text, fontWeight: '900', fontSize: 15 }}>
                {formatCurrency(order.totalAmount, currency)}
              </Text>
            </View>

            {/* Ordered Products List */}
            {items.length > 0 ? (
              <View style={styles.itemsWrap}>
                {items.map((item, idx) => {
                  const itemStatus = String(item.fulfillmentStatus || item.status || 'PROCESSING').toUpperCase();
                  const itemBadge = getStatusColors(itemStatus, colors);
                  const uri = resolveImageUrl(item as any);
                  const canCancel = itemStatus === 'PROCESSING';
                  const canReturn = itemStatus === 'DELIVERED';
                  const itemKey = `${order.orderNo}-${canReturn ? 'RETURN' : 'CANCELLATION'}-${item.id}`;

                  return (
                    <View
                      key={`${item.id || idx}`}
                      style={[
                        styles.itemRow,
                        idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null,
                      ]}
                    >
                      <TouchableOpacity
                        disabled={!item.productId}
                        onPress={() =>
                          item.productId && navigation.navigate('ProductDetail', { productId: item.productId })
                        }
                        style={styles.itemMain}
                      >
                        {uri ? (
                          <Image source={{ uri }} style={styles.itemImg} contentFit="cover" />
                        ) : (
                          <View style={[styles.itemImg, { backgroundColor: colors.surfaceAlt }]} />
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={{ color: colors.textSubtle, fontSize: 11, marginTop: 2 }}>
                            Qty: {item.quantity} × {formatCurrency(item.price, currency)}
                          </Text>
                          <View style={styles.itemFooter}>
                            <Text style={[styles.smallBadge, { color: itemBadge.text, backgroundColor: itemBadge.bg }]}>
                              {formatStatusLabel(itemStatus)}
                            </Text>
                            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>
                              {formatCurrency(item.price * item.quantity, currency)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {canCancel ? (
                        <Button
                          title="Cancel Item"
                          variant="outline"
                          size="sm"
                          loading={busyKey === itemKey}
                          style={styles.itemActionBtn}
                          onPress={() =>
                            submitAfterSales(order.orderNo, [item], 'CANCELLATION', `${item.name} (#${order.orderNo})`)
                          }
                        />
                      ) : null}

                      {canReturn ? (
                        <Button
                          title="Start Return"
                          variant="outline"
                          size="sm"
                          loading={busyKey === itemKey}
                          style={styles.itemActionBtn}
                          onPress={() =>
                            submitAfterSales(order.orderNo, [item], 'RETURN', `${item.name} (#${order.orderNo})`)
                          }
                        />
                      ) : null}

                      {(item as any).sellerId ? (
                        <Button
                          title="Report Seller"
                          variant="secondary"
                          size="sm"
                          style={styles.itemActionBtn}
                          onPress={() => {
                            const sellerId = Number((item as any).sellerId);
                            showConfirm({
                              title: 'Report Seller',
                              message: `Report seller for "${item.name}"? Choose a reason:`,
                              tone: 'danger',
                              actions: [
                                {
                                  text: 'Unusual / Fake Product',
                                  tone: 'danger',
                                  onPress: () =>
                                    reportService
                                      .reportSeller(sellerId, 'FAKE_PRODUCT', `Order #${order.orderNo}: Unusual or fake product (${item.name}).`, 'HIGH')
                                      .then(() => showToast('Report submitted to Admin.', 'success'))
                                      .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                                },
                                {
                                  text: 'Not Delivered Properly',
                                  tone: 'warning',
                                  onPress: () =>
                                    reportService
                                      .reportSeller(sellerId, 'NON_DELIVERY', `Order #${order.orderNo}: Delivery issue with ${item.name}.`, 'HIGH')
                                      .then(() => showToast('Report submitted to Admin.', 'success'))
                                      .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                                },
                              ],
                            });
                          }}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Order-level Cancel All button when multiple processing items exist */}
            {cancellableItems.length > 1 ? (
              <Button
                title={`Cancel All ${cancellableItems.length} Processing Items`}
                variant="danger"
                size="sm"
                loading={busyKey === `${order.orderNo}-CANCELLATION-${cancellableItems[0].id}`}
                onPress={() =>
                  submitAfterSales(
                    order.orderNo,
                    cancellableItems,
                    'CANCELLATION',
                    `all ${cancellableItems.length} processing items in #${order.orderNo}`
                  )
                }
              />
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  orderNo: { fontSize: 14, fontWeight: '900' },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemsWrap: { gap: 8 },
  itemRow: { paddingTop: 8, gap: 8 },
  itemMain: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  itemImg: { width: 56, height: 56, borderRadius: 10 },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
  },
  smallBadge: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  itemActionBtn: { alignSelf: 'flex-start' },
});
