import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Heart, ShoppingCart, Star } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { Product } from '../types';
import { formatCurrency, resolveImageUrl } from '../utils/formatters';

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  onAddToCart?: () => void;
  onToggleWishlist?: () => void;
  isWishlisted?: boolean;
  compact?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onPress,
  onAddToCart,
  onToggleWishlist,
  isWishlisted = false,
  compact = false,
}) => {
  const { colors, currency } = useTheme();
  const imgUrl = resolveImageUrl(product);
  const discount = Number(product.discountPercent || 0);
  const outOfStock = (product.stock ?? 0) <= 0;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          width: compact ? 172 : '48%',
          shadowColor: '#0B1220',
          shadowOpacity: 0.08,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
        },
      ]}
    >
      <View style={[styles.imageWrap, { backgroundColor: colors.surfaceAlt }]}>
        {imgUrl ? (
          <Image source={{ uri: imgUrl }} style={styles.image} contentFit="cover" transition={200} />
        ) : (
          <Text style={[styles.noImage, { color: colors.textSubtle }]}>{product.category}</Text>
        )}
        {discount > 0 ? (
          <View style={[styles.discountBadge, { backgroundColor: colors.danger }]}>
            <Text style={styles.discountText}>{Math.round(discount)}% OFF</Text>
          </View>
        ) : null}
        {onToggleWishlist ? (
          <TouchableOpacity
            onPress={onToggleWishlist}
            style={[styles.wishBtn, { backgroundColor: colors.surface }]}
            accessibilityLabel="Toggle Wishlist"
          >
            <Heart
              size={16}
              color={isWishlisted ? colors.danger : colors.textSubtle}
              fill={isWishlisted ? colors.danger : 'transparent'}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={[styles.cat, { color: colors.primary }]} numberOfLines={1}>
          {product.category}
        </Text>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
          {product.name}
        </Text>

        <View style={styles.ratingRow}>
          <Star size={12} color="#F59E0B" fill="#F59E0B" />
          <Text style={[styles.ratingText, { color: colors.textMuted }]}>
            {Number(product.rating || 0).toFixed(1)}
          </Text>
          {outOfStock ? (
            <Text style={[styles.stockTag, { color: colors.danger }]}>Out of stock</Text>
          ) : null}
        </View>

        <View style={styles.priceRow}>
          <View>
            <Text style={[styles.price, { color: colors.text }]}>
              {formatCurrency(product.price, currency)}
            </Text>
            {discount > 0 && product.originalPrice ? (
              <Text style={[styles.origPrice, { color: colors.textSubtle }]}>
                {formatCurrency(product.originalPrice, currency)}
              </Text>
            ) : null}
          </View>
          {onAddToCart && !outOfStock ? (
            <TouchableOpacity
              onPress={onAddToCart}
              style={[styles.cartBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Add to cart"
            >
              <ShoppingCart size={14} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  imageWrap: {
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  noImage: { fontSize: 11, fontWeight: '600' },
  discountBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  wishBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 10, gap: 4 },
  cat: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  name: { fontSize: 13, fontWeight: '700', minHeight: 34 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontSize: 11, fontWeight: '600' },
  stockTag: { fontSize: 10, fontWeight: '700', marginLeft: 6 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  price: { fontSize: 14, fontWeight: '800' },
  origPrice: { fontSize: 11, textDecorationLine: 'line-through' },
  cartBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
