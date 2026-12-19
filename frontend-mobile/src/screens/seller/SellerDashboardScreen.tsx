import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../theme/ThemeContext';
import { sellerService } from '../../services/aiService';
import { formatCurrency } from '../../utils/formatters';

export const SellerDashboardScreen: React.FC = () => {
  const { colors, currency } = useTheme();
  const analytics = useQuery({ queryKey: ['seller', 'analytics'], queryFn: () => sellerService.getAnalytics() });
  const products = useQuery({ queryKey: ['seller', 'products'], queryFn: () => sellerService.getProducts() });
  const lowStock = useQuery({ queryKey: ['seller', 'lowStock'], queryFn: () => sellerService.getLowStock() });

  const stats = analytics.data || {};
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <Text style={[styles.title, { color: colors.text }]}>Seller Dashboard</Text>
      <View style={styles.grid}>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Revenue</Text>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: '900' }}>
            {formatCurrency(stats.totalRevenue || stats.revenue || 0, currency)}
          </Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Products</Text>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: '900' }}>{(products.data || []).length}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Low Stock Alerts</Text>
          <Text style={{ color: colors.danger, fontSize: 17, fontWeight: '900' }}>{(lowStock.data || []).length}</Text>
        </View>
      </View>

      <Text style={[styles.head, { color: colors.text }]}>Store Products</Text>
      {(products.data || []).map((p: any) => (
        <View key={p.id} style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }} numberOfLines={1}>{p.name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Stock: {p.stock}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 10 },
  title: { fontSize: 22, fontWeight: '900' },
  head: { fontSize: 15, fontWeight: '800', marginTop: 8 },
  grid: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 1, gap: 8 },
});
