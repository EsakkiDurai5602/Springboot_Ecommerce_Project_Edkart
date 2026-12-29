import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useStore } from '../../store/useCartStore';
import { productService } from '../../services/productService';
import { cartService } from '../../services/cartService';
import { wishlistService } from '../../services/wishlistService';
import { ProductCard } from '../../components/ProductCard';
import { useAppDialog } from '../../components/AppDialogProvider';
import { Product } from '../../types';

const SORTS: { key: 'featured' | 'price_asc' | 'price_desc' | 'rating' | 'highest_discount' | 'newest'; label: string }[] = [
  { key: 'featured', label: 'Featured' },
  { key: 'price_asc', label: 'Price: Low' },
  { key: 'price_desc', label: 'Price: High' },
  { key: 'rating', label: 'Top Rated' },
  { key: 'highest_discount', label: 'Best Deals' },
  { key: 'newest', label: 'Newest' },
];

export const SearchScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { colors } = useTheme();
  const { showToast } = useAppDialog();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { wishlist, setCart, setWishlist } = useStore();

  const [keyword, setKeyword] = useState<string>(route?.params?.initialQuery || '');
  const [debounced, setDebounced] = useState<string>(route?.params?.initialQuery || '');
  const [category, setCategory] = useState<string>(route?.params?.initialCategory || 'All');
  const [sortBy, setSortBy] = useState<typeof SORTS[number]['key']>('featured');
  const [inStock, setInStock] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);

  useEffect(() => {
    if (route?.params?.initialCategory) {
      setCategory(route.params.initialCategory);
    }
  }, [route?.params?.initialCategory]);

  useEffect(() => {
    if (route?.params?.initialQuery) {
      const q = String(route.params.initialQuery).trim();
      setKeyword(q);
      setDebounced(q);
    }
  }, [route?.params?.initialQuery]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 300);
    return () => clearTimeout(t);
  }, [keyword]);

  const facetsQuery = useQuery({ queryKey: ['facets'], queryFn: () => productService.getFacets() });
  const searchQuery = useQuery({
    queryKey: ['catalog', 'search', debounced, category, sortBy, inStock, discountedOnly],
    queryFn: () =>
      productService.getCatalog({
        keyword: debounced || undefined,
        category: category !== 'All' ? category : undefined,
        sortBy,
        inStock: inStock || undefined,
        discountedOnly: discountedOnly || undefined,
        size: 40,
      }),
  });

  const wishIds = new Set((wishlist.items || []).map((i) => Number(i.productId ?? i.id)));
  const products = searchQuery.data?.products || [];
  const categories = ['All', ...(facetsQuery.data?.categories || [])];

  const clearFilters = () => {
    setKeyword('');
    setDebounced('');
    setCategory('All');
    setSortBy('featured');
    setInStock(false);
    setDiscountedOnly(false);
  };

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

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.searchHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={[styles.inputBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Search size={16} color={colors.textSubtle} />
          <TextInput
            value={keyword}
            onChangeText={setKeyword}
            placeholder="Search products, brands, specs..."
            placeholderTextColor={colors.textSubtle}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
        <TouchableOpacity onPress={clearFilters} style={styles.clearBtn}>
          <SlidersHorizontal size={14} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Clear</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 11, fontWeight: '700' }}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <TouchableOpacity
            onPress={() => setInStock((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: inStock ? colors.success : colors.card,
                borderColor: inStock ? colors.success : colors.border,
              },
            ]}
          >
            <Text style={{ color: inStock ? '#FFF' : colors.text, fontSize: 11, fontWeight: '700' }}>In Stock Only</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setDiscountedOnly((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: discountedOnly ? colors.danger : colors.card,
                borderColor: discountedOnly ? colors.danger : colors.border,
              },
            ]}
          >
            <Text style={{ color: discountedOnly ? '#FFF' : colors.text, fontSize: 11, fontWeight: '700' }}>On Sale</Text>
          </TouchableOpacity>
          {SORTS.map((s) => {
            const active = sortBy === s.key;
            return (
              <TouchableOpacity
                key={s.key}
                onPress={() => setSortBy(s.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={{ color: colors.textSubtle, fontSize: 12, marginBottom: 10 }}>
          {products.length} product{products.length === 1 ? '' : 's'} found
        </Text>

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
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  input: { flex: 1, paddingVertical: 8, fontSize: 13 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  content: { padding: 14, paddingBottom: 32 },
  chipRow: { gap: 8, paddingBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
