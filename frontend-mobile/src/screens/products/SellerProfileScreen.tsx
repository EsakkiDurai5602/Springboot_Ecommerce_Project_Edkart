import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../theme/ThemeContext';
import { reportService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { useAppDialog } from '../../components/AppDialogProvider';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

export const SellerProfileScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { colors, currency } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const sellerId = Number(route.params?.sellerId);

  const query = useQuery({
    queryKey: ['seller-public', sellerId],
    queryFn: () => reportService.getPublicSellerStore(sellerId),
    enabled: sellerId > 0,
  });

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const seller = query.data?.seller;
  const products: any[] = query.data?.products || [];
  if (!seller) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textMuted }}>Seller store not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900' }}>{seller.businessName}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
          {seller.businessDescription || 'Verified merchant on EdKart.'}
        </Text>
        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
          {seller.verificationStatus} • {products.length} active products
        </Text>
        <Button
          title="Report Seller"
          variant="danger"
          size="sm"
          onPress={() =>
            showConfirm({
              title: 'Report Seller',
              message: `Report "${seller.businessName}"? Choose a reason:`,
              tone: 'danger',
              actions: [
                {
                  text: 'Unusual / Fake Products',
                  tone: 'danger',
                  onPress: () =>
                    reportService
                      .reportSeller(seller.id, 'FAKE_PRODUCT', `Reported from seller profile (${seller.businessName})`, 'HIGH')
                      .then(() => showToast('Report submitted to Admin for review.', 'success'))
                      .catch((e: any) => showToast(e?.message || 'Unable to submit report.', 'danger')),
                },
                {
                  text: 'Fraud / Poor Service',
                  tone: 'warning',
                  onPress: () =>
                    reportService
                      .reportSeller(seller.id, 'FRAUD', `Reported from seller profile (${seller.businessName})`, 'HIGH')
                      .then(() => showToast('Report submitted to Admin for review.', 'success'))
                      .catch((e: any) => showToast(e?.message || 'Unable to submit report.', 'danger')),
                },
              ],
            })
          }
        />
      </View>

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>Active Products</Text>
      <View style={styles.grid}>
        {products.map((p) => {
          const uri = resolveImageUrl(p);
          return (
            <TouchableOpacity
              key={p.id}
              onPress={() => navigation.navigate('ProductDetail', { productId: p.id })}
              style={[styles.prodCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              {uri ? <Image source={{ uri }} style={styles.prodImg} contentFit="cover" /> : <View style={[styles.prodImg, { backgroundColor: colors.surfaceAlt }]} />}
              <View style={{ padding: 8, gap: 2 }}>
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }} numberOfLines={2}>{p.name}</Text>
                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '900' }}>{formatCurrency(p.price, currency)}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  prodCard: { width: '48.2%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  prodImg: { width: '100%', height: 130 },
});
