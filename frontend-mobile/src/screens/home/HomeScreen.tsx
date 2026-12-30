import React, { useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { Bell, Grid3X3, Search, Sparkles, User } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { productService } from '../../services/productService';
import { cartService } from '../../services/cartService';
import { wishlistService } from '../../services/wishlistService';
import { getCachedCategories, getCachedProducts } from '../../database/offlineDb';
import { ProductCard } from '../../components/ProductCard';
import { ThemeToggle } from '../../components/ThemeToggle';
import { OfflineBanner } from '../../components/OfflineBanner';
import { EdziaMascot } from '../../components/EdziaMascot';
import { useAppDialog } from '../../components/AppDialogProvider';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';
import { Product } from '../../types';

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, isDark } = useTheme();
  const { showToast } = useAppDialog();
  const insets = useSafeAreaInsets();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const { wishlist, setCart, setWishlist, notifications } = useStore();
  const [offlineProducts, setOfflineProducts] = useState<Product[]>([]);
  const [offlineCats, setOfflineCats] = useState<string[]>([]);

  const catalogQuery = useQuery({
    queryKey: ['catalog', 'home'],
    queryFn: () => productService.getCatalog({ page: 0, size: 20, sortBy: 'featured' }),
  });

  const discountedQuery = useQuery({
    queryKey: ['products', 'discounted'],
    queryFn: () => productService.getDiscounted(),
  });

  const facetsQuery = useQuery({
    queryKey: ['facets'],
    queryFn: () => productService.getFacets(),
  });

  useEffect(() => {
    getCachedProducts().then(setOfflineProducts).catch(() => {});
    getCachedCategories().then(setOfflineCats).catch(() => {});
  }, []);

  const products = catalogQuery.data?.products ?? offlineProducts;
  const discounted = discountedQuery.data ?? [];
  const categories = facetsQuery.data?.categories ?? offlineCats;
  const wishIds = new Set((wishlist.items || []).map((i) => Number(i.productId ?? i.id)));
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const handleAddToCart = async (product: Product) => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    try {
      const updated = await cartService.addItem(product.id, 1);
      setCart(updated);
      showToast(`${product.name} added to cart.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to add item.', 'danger');
    }
  };

  const handleToggleWishlist = async (product: Product) => {
    if (!isAuthenticated) {
      navigation.navigate('Login');
      return;
    }
    try {
      const added = !wishIds.has(product.id);
      const res = added
        ? await wishlistService.addItem(product.id)
        : await wishlistService.removeItem(product.id);
      setWishlist(res);
      showToast(added ? 'Saved to wishlist.' : 'Removed from wishlist.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update wishlist.', 'danger');
    }
  };

  const onRefresh = () => {
    catalogQuery.refetch();
    discountedQuery.refetch();
    facetsQuery.refetch();
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <CoastalBackdrop variant="buyer" />
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingTop: Math.max(insets.top, 12) + 6,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <Image
            source={require('../../../assets/icon.png')}
            style={styles.logo}
            contentFit="cover"
          />
          <View>
            <Text style={[styles.brand, { color: colors.primary }]}>EdKart</Text>
            <Text style={[styles.greet, { color: colors.textSubtle }]}>
              {user?.fullName ? `Hello, ${user.fullName.split(' ')[0]}` : 'Smart Marketplace'}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <ThemeToggle />
          <TouchableOpacity
            onPress={() => navigation.navigate('Categories')}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            accessibilityLabel="Browse all categories"
          >
            <Grid3X3 size={18} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Notifications')}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            accessibilityLabel="Notifications"
          >
            <Bell size={18} color={colors.text} />
            {unreadNotifs > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                <Text style={styles.badgeText}>{unreadNotifs}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Profile')}
            style={[styles.iconBtn, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}
            accessibilityLabel="My account and settings"
          >
            <User size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <OfflineBanner />
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={catalogQuery.isRefetching} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        contentContainerStyle={styles.content}
      >
        {/* Amazon-Inspired Search + AI Trigger */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('Search')}
            style={[styles.searchBar, { flex: 1, marginBottom: 0, backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Search size={18} color={colors.textSubtle} />
            <Text style={{ color: colors.textSubtle, fontSize: 13 }} numberOfLines={1}>
              Search smartphones, laptops, deals...
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('EDZIA')}
            accessibilityLabel="Ask EDZIA AI"
            style={{
              height: 44,
              paddingHorizontal: 12,
              borderRadius: 14,
              backgroundColor: colors.primary,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Sparkles size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>AI</Text>
          </TouchableOpacity>
        </View>

        {/* Hero Banner */}
        <View
          style={[
            styles.hero,
            isDark
              ? { backgroundColor: '#0A1330', borderWidth: 1, borderColor: 'rgba(56,189,248,0.28)' }
              : { backgroundColor: '#E5F4FA', borderWidth: 1, borderColor: '#CBE4ED' },
          ]}
        >
          <View
            style={[
              styles.heroGlowCyan,
              !isDark && { backgroundColor: 'rgba(110, 231, 183, 0.32)' },
            ]}
          />
          <View
            style={[
              styles.heroGlowViolet,
              !isDark && { backgroundColor: 'rgba(253, 224, 171, 0.42)' },
            ]}
          />
          <View style={styles.flex}>
            <View
              style={[
                styles.heroPill,
                !isDark && { backgroundColor: 'rgba(255,255,255,0.82)', borderColor: '#BBDCE6' },
              ]}
            >
              <Text style={[styles.heroPillText, !isDark && { color: '#0F766E' }]}>
                VERIFIED STORES • LIVE SYNC
              </Text>
            </View>
            <Text style={[styles.heroTitle, !isDark && { color: '#0E2438' }]}>Next-Gen Shopping</Text>
            <Text style={[styles.heroSub, !isDark && { color: '#3E566B' }]}>
              Smartphones, laptops, audio, fashion & more — synced live across Web, Android, and iOS.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                onPress={() => navigation.navigate('Search')}
                style={[styles.heroBtn, { backgroundColor: '#2563EB' }]}
              >
                <Search size={14} color="#FFFFFF" />
                <Text style={[styles.heroBtnText, { color: '#FFFFFF' }]}>Browse Deals</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('AiAssistant')}
                style={[
                  styles.heroBtn,
                  !isDark && { borderWidth: 1, borderColor: '#CBE4ED' },
                ]}
              >
                <Sparkles size={14} color={isDark ? '#7C3AED' : '#0EA5A8'} />
                <Text style={[styles.heroBtnText, { color: isDark ? '#4C1D95' : '#0E2438' }]}>Ask EDZIA</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Categories */}
        {categories.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Categories</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {categories.slice(0, 14).map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => navigation.navigate('Search', { initialCategory: cat })}
                  style={[styles.chip, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Active Discounts */}
        {discounted.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Special Offers & Discounts</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {discounted.slice(0, 10).map((item) => (
                <ProductCard
                  key={`disc-${item.id}`}
                  product={item}
                  compact
                  isWishlisted={wishIds.has(item.id)}
                  onPress={() => navigation.navigate('ProductDetail', { productId: item.id })}
                  onAddToCart={() => handleAddToCart(item)}
                  onToggleWishlist={() => handleToggleWishlist(item)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Featured Catalog */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Featured Products</Text>
          <View style={styles.grid}>
            {products.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                isWishlisted={wishIds.has(item.id)}
                onPress={() => navigation.navigate('ProductDetail', { productId: item.id })}
                onAddToCart={() => handleAddToCart(item)}
                onToggleWishlist={() => handleToggleWishlist(item)}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Floating EDZIA Trigger */}
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => navigation.navigate('AiAssistant')}
        style={[styles.fab, { backgroundColor: '#050B18', borderWidth: 1, borderColor: 'rgba(56,189,248,0.45)' }]}
        accessibilityLabel="Open EDZIA"
      >
        <EdziaMascot state="idle" size={40} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10 },
  brand: { fontSize: 20, fontWeight: '900' },
  greet: { fontSize: 11, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 88 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  hero: { borderRadius: 20, padding: 18, marginBottom: 18 },
  heroTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  heroSub: { color: '#E0E7FF', fontSize: 12, marginTop: 4, lineHeight: 17 },
  heroBtn: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  heroBtnText: { color: '#2563EB', fontSize: 12, fontWeight: '800' },
  heroGlowCyan: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(34,211,238,0.22)',
  },
  heroGlowViolet: {
    position: 'absolute',
    bottom: -40,
    left: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(139,92,246,0.26)',
  },
  heroPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: 'rgba(56,189,248,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
    marginBottom: 8,
  },
  heroPillText: {
    color: '#7DD3FC',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  section: { marginBottom: 18 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
