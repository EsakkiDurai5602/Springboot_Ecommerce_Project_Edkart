import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { productService } from '../../services/productService';
import { CoastalBackdrop } from '../../components/CoastalBackdrop';

const ACCENT_PALETTE = [
  { fg: '#2563EB', bg: 'rgba(37,99,235,0.11)' },
  { fg: '#0EA5A8', bg: 'rgba(14,165,168,0.13)' },
  { fg: '#0D9488', bg: 'rgba(13,148,136,0.12)' },
  { fg: '#0284C7', bg: 'rgba(2,132,199,0.12)' },
  { fg: '#D97706', bg: 'rgba(217,119,6,0.13)' },
  { fg: '#E11D48', bg: 'rgba(225,29,72,0.11)' },
];

const CategoryTile = React.memo(
  ({
    category,
    index,
    cardBg,
    borderColor,
    textColor,
    onPress,
  }: {
    category: string;
    index: number;
    cardBg: string;
    borderColor: string;
    textColor: string;
    onPress: (cat: string) => void;
  }) => {
    const accent = ACCENT_PALETTE[index % ACCENT_PALETTE.length];
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onPress(category)}
        style={[
          styles.tile,
          {
            backgroundColor: cardBg,
            borderColor,
          },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: accent.bg }]}>
          <LayoutGrid size={18} color={accent.fg} />
        </View>
        <View style={styles.tileFooter}>
          <Text style={[styles.catName, { color: textColor }]} numberOfLines={2}>
            {category}
          </Text>
          <ChevronRight size={15} color={accent.fg} />
        </View>
      </TouchableOpacity>
    );
  }
);

export const CategoriesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['facets'],
    queryFn: () => productService.getFacets(),
    staleTime: 120_000,
  });
  const categories = useMemo(() => data?.categories || [], [data?.categories]);

  const handleSelect = React.useCallback(
    (cat: string) => {
      navigation.navigate('Search', { initialCategory: cat });
    },
    [navigation]
  );

  if (isLoading && categories.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CoastalBackdrop variant="buyer" />
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
      data={categories}
      numColumns={2}
      columnWrapperStyle={styles.columnWrap}
      keyExtractor={(item) => item}
      initialNumToRender={12}
      removeClippedSubviews
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Explore Categories</Text>
          <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
            {categories.length} departments synced live
          </Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            {isError ? 'Unable to load categories.' : 'No categories available right now.'}
          </Text>
          {isError ? (
            <TouchableOpacity onPress={() => refetch()} style={[styles.retryBtn, { borderColor: colors.primary }]}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Retry</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      }
      renderItem={({ item, index }) => (
        <CategoryTile
          category={item}
          index={index}
          cardBg={colors.card}
          borderColor={colors.border}
          textColor={colors.text}
          onPress={handleSelect}
        />
      )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  content: { padding: 14, gap: 10, paddingBottom: 28 },
  columnWrap: { justifyContent: 'space-between', gap: 10 },
  header: { marginBottom: 6 },
  title: { fontSize: 22, fontWeight: '900' },
  subtitle: { fontSize: 12, marginTop: 2 },
  tile: {
    flex: 1,
    minHeight: 104,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 12,
    shadowColor: '#0B1220',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  catName: { fontSize: 13, fontWeight: '800', flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  retryBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
});
