import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../theme/ThemeContext';
import { adminService } from '../../services/aiService';

export const AdminDashboardScreen: React.FC = () => {
  const { colors } = useTheme();
  const analytics = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => adminService.getAnalytics() });
  const coupons = useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => adminService.getCoupons() });
  const afterSales = useQuery({ queryKey: ['admin', 'afterSales'], queryFn: () => adminService.getAfterSales() });

  const stats = analytics.data || {};
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <Text style={[styles.title, { color: colors.text }]}>Admin Operations</Text>
      <View style={styles.grid}>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Total Orders</Text>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '900' }}>{stats.totalOrders ?? 0}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>Active Coupons</Text>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '900' }}>{(coupons.data || []).length}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSubtle, fontSize: 11 }}>After-Sales Cases</Text>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '900' }}>{(afterSales.data || []).length}</Text>
        </View>
      </View>

      <Text style={[styles.head, { color: colors.text }]}>Platform Coupons</Text>
      {(coupons.data || []).map((c: any) => (
        <View key={c.id || c.code} style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.primary, fontWeight: '800' }}>{c.code}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {c.discountType === 'FIXED' ? `₹${c.discountValue}` : `${c.discountValue}%`} off
          </Text>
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
  row: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 1 },
});
