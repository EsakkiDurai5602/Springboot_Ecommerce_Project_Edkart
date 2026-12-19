import React from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { orderService } from '../../services/orderService';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { formatCurrency } from '../../utils/formatters';

export const OrdersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const query = useQuery({
    queryKey: ['orders', 'my'],
    queryFn: () => orderService.getMyOrders(),
    enabled: isAuthenticated,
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

  const orders = query.data || [];
  if (!query.isLoading && orders.length === 0) {
    return (
      <EmptyState
        title="No Orders Yet"
        description="Your placed orders will appear here and sync automatically with the web."
        actionLabel="Start Shopping"
        onAction={() => navigation.navigate('Home')}
      />
    );
  }

  const requestCancel = (orderNo: string, items: any[]) => {
    const reqItems = (items || [])
      .filter((it) => it.id)
      .map((it) => ({ orderItemId: it.id, quantity: it.quantity || 1 }));
    if (reqItems.length === 0) return;

    Alert.alert('Cancel Order', `Submit cancellation request for #${orderNo}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await orderService.requestAfterSales({
              orderNo,
              caseType: 'CANCELLATION',
              reasonCode: 'CUSTOMER_REQUEST',
              items: reqItems,
            });
            query.refetch();
            Alert.alert('Submitted', 'Cancellation request submitted.');
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to submit cancellation.');
          }
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { query.refetch(); }} tintColor={colors.primary} />}
    >
      {orders.map((order) => (
        <View key={order.orderNo} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={[styles.orderNo, { color: colors.text }]}>#{order.orderNo}</Text>
            <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>
              {order.status}
            </Text>
          </View>
          <Text style={{ color: colors.textSubtle, fontSize: 12 }}>
            Payment: {order.paymentMethod || 'N/A'} ({order.paymentStatus || 'PENDING'})
          </Text>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 15 }}>
            {formatCurrency(order.totalAmount, currency)}
          </Text>
          {order.status === 'PROCESSING' ? (
            <Button
              title="Request Cancellation"
              variant="danger"
              size="sm"
              onPress={() => requestCancel(order.orderNo, order.items || [])}
            />
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 14, fontWeight: '900' },
  badge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
});
