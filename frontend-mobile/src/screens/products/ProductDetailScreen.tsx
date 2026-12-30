import React, { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { Flag, Heart, Star, Store } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { productService } from '../../services/productService';
import { cartService } from '../../services/cartService';
import { wishlistService } from '../../services/wishlistService';
import { reportService } from '../../services/aiService';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useAppDialog } from '../../components/AppDialogProvider';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

const { width } = Dimensions.get('window');

export const ProductDetailScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { productId } = route.params;
  const { colors, currency } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { wishlist, setCart, setWishlist } = useStore();

  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [submittingReview, setSubmittingReview] = useState(false);

  const query = useQuery({
    queryKey: ['product', productId],
    queryFn: () => productService.getProductById(productId),
  });

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const product = query.data;
  if (!product) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Product not found.</Text>
      </View>
    );
  }

  const wishIds = new Set((wishlist.items || []).map((i) => Number(i.productId ?? i.id)));
  const isWishlisted = wishIds.has(product.id);
  const gallery =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images.map((im) => resolveImageUrl(im.url)).filter(Boolean) as string[]
      : [resolveImageUrl(product)].filter(Boolean) as string[];
  const outOfStock = (product.stock ?? 0) <= 0;

  const handleAddToCart = async (goCheckout = false) => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    try {
      const updated = await cartService.addItem(product.id, 1);
      setCart(updated);
      if (goCheckout) {
        await cartService.selectAll(false);
        const addedItem = updated.items.find((i) => Number(i.productId) === Number(product.id));
        if (addedItem) {
          const finalCart = await cartService.toggleSelection(addedItem.id, true);
          setCart(finalCart);
        }
        navigation.navigate('Checkout');
      } else {
        showToast(`${product.name} added to your cart.`, 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to add item.', 'danger');
    }
  };

  const handleToggleWishlist = async () => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    try {
      const res = isWishlisted
        ? await wishlistService.removeItem(product.id)
        : await wishlistService.addItem(product.id);
      setWishlist(res);
      showToast(isWishlisted ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update wishlist.', 'danger');
    }
  };

  const handleAddReview = async () => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    if (!reviewText.trim()) return;
    setSubmittingReview(true);
    try {
      await productService.addReview(product.id, reviewRating, reviewText.trim());
      setReviewText('');
      query.refetch();
      showToast('Thank you! Your review has been posted.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit review.', 'danger');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {gallery.length > 0 ? (
            gallery.map((uri, idx) => (
              <Image key={idx} source={{ uri }} style={[styles.image, { backgroundColor: colors.surfaceAlt }]} contentFit="cover" />
            ))
          ) : (
            <View style={[styles.image, styles.center, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={{ color: colors.textSubtle }}>{product.category}</Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.body}>
          <View style={styles.topMeta}>
            <Text style={[styles.cat, { color: colors.primary }]}>
              {product.category} {product.brand ? `• ${product.brand}` : ''}
            </Text>
            <TouchableOpacity onPress={handleToggleWishlist}>
              <Heart
                size={22}
                color={isWishlisted ? colors.danger : colors.textSubtle}
                fill={isWishlisted ? colors.danger : 'transparent'}
              />
            </TouchableOpacity>
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{product.name}</Text>

          <View style={styles.ratingRow}>
            <Star size={14} color="#F59E0B" fill="#F59E0B" />
            <Text style={[styles.ratingText, { color: colors.text }]}>{Number(product.rating || 0).toFixed(1)}</Text>
            <Text style={{ color: colors.textSubtle, fontSize: 12 }}>({product.numOfReviews || 0} reviews)</Text>
            <Text style={{ color: outOfStock ? colors.danger : colors.success, fontSize: 12, fontWeight: '700', marginLeft: 'auto' }}>
              {outOfStock ? 'Out of Stock' : `In Stock (${product.stock})`}
            </Text>
          </View>

          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.text }]}>{formatCurrency(product.price, currency)}</Text>
            {(product.discountPercent || 0) > 0 && product.originalPrice ? (
              <>
                <Text style={[styles.orig, { color: colors.textSubtle }]}>
                  {formatCurrency(product.originalPrice, currency)}
                </Text>
                <Text style={[styles.disc, { color: colors.danger }]}>
                  {Math.round(product.discountPercent || 0)}% OFF
                </Text>
              </>
            ) : null}
          </View>

          {product.seller ? (
            <View style={{ marginTop: 6, gap: 8 }}>
              <Text style={{ color: colors.textSubtle, fontSize: 12 }}>Sold by {product.seller}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button
                  title="View Seller"
                  size="xs"
                  variant="outline"
                  leftIcon={<Store size={13} color={colors.primary} />}
                  onPress={() => {
                    if ((product as any).sellerId) {
                      navigation.navigate('SellerProfile', { sellerId: Number((product as any).sellerId) });
                    } else {
                      navigation.navigate('Search', { initialQuery: product.seller });
                    }
                  }}
                />
                {(product as any).sellerId ? (
                  <Button
                    title="Report Seller"
                    size="xs"
                    variant="destructiveSoft"
                    leftIcon={<Flag size={13} color={colors.danger} />}
                    onPress={() => {
                      const sellerId = Number((product as any).sellerId);
                      showConfirm({
                        title: 'Report Seller',
                        message: `Report "${product.seller}"? Choose a reason:`,
                        tone: 'danger',
                        actions: [
                          {
                            text: 'Unusual / Fake Product',
                            tone: 'danger',
                            onPress: () =>
                              reportService
                                .reportSeller(sellerId, 'FAKE_PRODUCT', `Product: ${product.name}`, 'HIGH')
                                .then(() => showToast('Report submitted to Admin.', 'success'))
                                .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                          },
                          {
                            text: 'Misleading Price / Info',
                            tone: 'warning',
                            onPress: () =>
                              reportService
                                .reportSeller(sellerId, 'MISLEADING_DISCOUNT', `Product: ${product.name}`, 'MEDIUM')
                                .then(() => showToast('Report submitted to Admin.', 'success'))
                                .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                          },
                        ],
                      });
                    }}
                  />
                ) : null}
                <Button
                  title="Report Product"
                  size="xs"
                  variant="outline"
                  leftIcon={<Flag size={13} color={colors.danger} />}
                  onPress={() => {
                    if (!isAuthenticated) {
                      navigation.navigate('Login');
                      return;
                    }
                    showConfirm({
                      title: 'Report Product',
                      message: `Report "${product.name}"? Choose a reason:`,
                      tone: 'danger',
                      actions: [
                        {
                          text: 'Counterfeit / Fake Product',
                          tone: 'danger',
                          onPress: () =>
                            reportService
                              .reportProduct(Number(product.id), 'FAKE_PRODUCT', `Product #${product.id}: Counterfeit or fake listing (${product.name}).`, 'HIGH')
                              .then(() => showToast('Product report submitted for review.', 'success'))
                              .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                        },
                        {
                          text: 'Misleading Description / Photos',
                          tone: 'warning',
                          onPress: () =>
                            reportService
                              .reportProduct(Number(product.id), 'MISLEADING_DESCRIPTION', `Product #${product.id}: Misleading details or photos (${product.name}).`, 'MEDIUM')
                              .then(() => showToast('Product report submitted for review.', 'success'))
                              .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                        },
                        {
                          text: 'Wrong Price / Unsafe Item',
                          tone: 'primary',
                          onPress: () =>
                            reportService
                              .reportProduct(Number(product.id), 'DAMAGED_OR_UNSAFE', `Product #${product.id}: Pricing or safety concern (${product.name}).`, 'HIGH')
                              .then(() => showToast('Product report submitted for review.', 'success'))
                              .catch((e: any) => showToast(e?.message || 'Could not submit report.', 'danger')),
                        },
                      ],
                    });
                  }}
                />
              </View>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionHead, { color: colors.text }]}>Description</Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 20 }}>
              {product.description || 'No description provided.'}
            </Text>
          </View>

          {product.specifications ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionHead, { color: colors.text }]}>Specifications</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 20 }}>
                {product.specifications}
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionHead, { color: colors.text }]}>Customer Reviews</Text>
            {(product.reviews || []).length === 0 ? (
              <Text style={{ color: colors.textSubtle, fontSize: 12 }}>No reviews yet.</Text>
            ) : (
              (product.reviews || []).map((rev) => (
                <View key={rev.id} style={[styles.reviewItem, { borderTopColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {rev.userName || 'Verified Buyer'} • {rev.rating}★
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{rev.comment}</Text>
                </View>
              ))
            )}

            <View style={{ marginTop: 12 }}>
              <View style={styles.starPick}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity key={n} onPress={() => setReviewRating(n)}>
                    <Star size={20} color="#F59E0B" fill={n <= reviewRating ? '#F59E0B' : 'transparent'} />
                  </TouchableOpacity>
                ))}
              </View>
              <Input value={reviewText} onChangeText={setReviewText} placeholder="Write a review..." />
              <Button title="Submit Review" onPress={handleAddReview} loading={submittingReview} size="sm" variant="secondary" />
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <Button
          title="Add to Cart"
          variant="outline"
          disabled={outOfStock}
          onPress={() => handleAddToCart(false)}
          style={{ flex: 1 }}
        />
        <Button
          title="Buy Now"
          disabled={outOfStock}
          onPress={() => handleAddToCart(true)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: 96 },
  image: { width, height: 300 },
  body: { padding: 16, gap: 10 },
  topMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cat: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  title: { fontSize: 20, fontWeight: '900' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ratingText: { fontSize: 13, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 22, fontWeight: '900' },
  orig: { fontSize: 14, textDecorationLine: 'line-through' },
  disc: { fontSize: 12, fontWeight: '800' },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, marginTop: 4 },
  sectionHead: { fontSize: 14, fontWeight: '800', marginBottom: 6 },
  reviewItem: { borderTopWidth: 1, paddingVertical: 8 },
  starPick: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
  },
});
