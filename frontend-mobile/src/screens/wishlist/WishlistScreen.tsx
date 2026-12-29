import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Copy, ShoppingBag, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { wishlistService } from '../../services/wishlistService';
import { cartService } from '../../services/cartService';
import { EmptyState } from '../../components/EmptyState';
import { Button } from '../../components/Button';
import { useAppDialog } from '../../components/AppDialogProvider';
import { formatCurrency, resolveImageUrl } from '../../utils/formatters';

export const WishlistScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, currency } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { wishlist, setWishlist, setCart, refreshWishlist } = useStore();

  useEffect(() => {
    if (isAuthenticated) {
      refreshWishlist();
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <EmptyState
        title="Sign In for Your Wishlist"
        description="Your saved wishlist syncs automatically between web and mobile."
        actionLabel="Sign In"
        onAction={() => navigation.navigate('Login')}
      />
    );
  }

  const items = wishlist.items || [];
  if (items.length === 0) {
    return (
      <EmptyState
        title="Your Wishlist is Empty"
        description="Save products from the catalog or ask the AI Assistant to save them for you."
        actionLabel="Explore Catalog"
        onAction={() => navigation.navigate('Home')}
      />
    );
  }

  const handleMove = async (productId: number) => {
    try {
      const res = await wishlistService.moveToCart(productId, 1);
      setWishlist(res.wishlist);
      setCart(res.cart);
      showToast('Moved from wishlist to cart.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to move item.', 'danger');
    }
  };

  const handleCopy = async (productId: number) => {
    try {
      const res = await wishlistService.copyToCart(productId, 1);
      setWishlist(res.wishlist);
      setCart(res.cart);
      showToast('Copied to cart and kept in wishlist.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to copy item.', 'danger');
    }
  };

  const handleBuy = async (productId: number) => {
    try {
      const res = await wishlistService.copyToCart(productId, 1);
      setWishlist(res.wishlist);
      await cartService.selectAll(false);
      const item = res.cart.items.find((i) => Number(i.productId) === Number(productId));
      if (item) {
        const updated = await cartService.toggleSelection(item.id, true);
        setCart(updated);
      }
      navigation.navigate('Checkout');
    } catch (err: any) {
      showToast(err?.message || 'Unable to proceed to checkout.', 'danger');
    }
  };

  const handleRemove = async (productId: number) => {
    try {
      const res = await wishlistService.removeItem(productId);
      setWishlist(res);
      showToast('Removed from wishlist.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Unable to remove item.', 'danger');
    }
  };

  const handleClearAll = () => {
    showConfirm({
      title: 'Clear Wishlist',
      message: `Remove all ${items.length} saved item${items.length === 1 ? '' : 's'} from your wishlist?`,
      tone: 'danger',
      confirmText: 'Clear All',
      onConfirm: async () => {
        try {
          const res = await wishlistService.clearWishlist();
          setWishlist(res);
          showToast('Wishlist cleared.', 'success');
        } catch (err: any) {
          showToast(err?.message || 'Unable to clear wishlist.', 'danger');
        }
      },
    });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
          Saved Wishlist ({items.length})
        </Text>
        <Button
          title="Clear All"
          size="xs"
          variant="destructiveSoft"
          leftIcon={<Trash2 size={12} color={colors.danger} />}
          onPress={handleClearAll}
        />
      </View>
      {items.map((product) => {
        const pid = Number(product.productId ?? product.id);
        const uri = resolveImageUrl(product);
        return (
          <View key={pid} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.topRow}>
              <Image source={uri ? { uri } : undefined} style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cat, { color: colors.primary }]}>{product.category}</Text>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
                  {product.name}
                </Text>
                <Text style={[styles.price, { color: colors.text }]}>{formatCurrency(product.price, currency)}</Text>
              </View>
              <TouchableOpacity onPress={() => handleRemove(pid)}>
                <Trash2 size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
            <View style={styles.actions}>
              <Button title="Move to Cart" onPress={() => handleMove(pid)} size="xs" variant="primary" leftIcon={<ShoppingBag size={12} color="#FFF" />} style={{ flex: 1 }} />
              <Button title="Copy" onPress={() => handleCopy(pid)} size="xs" variant="secondary" leftIcon={<Copy size={12} color={colors.text} />} />
              <Button title="Buy Now" onPress={() => handleBuy(pid)} size="xs" variant="outline" />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  topRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumb: { width: 72, height: 72, borderRadius: 10 },
  cat: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  name: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  price: { fontSize: 15, fontWeight: '900', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8 },
});
