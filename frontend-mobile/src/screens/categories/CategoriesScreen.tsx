import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { productService } from '../../services/productService';

const CategoryRow = React.memo(
  ({
    category,
    cardBg,
    borderColor,
    textColor,
    iconColor,
    onPress,
  }: {
    category: string;
    cardBg: string;
    borderColor: string;
    textColor: string;
    iconColor: string;
    onPress: (cat: string) => void;
  }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(category)}
      style={[styles.row, { backgroundColor: cardBg, borderColor }]}
    >
      <Text style={[styles.catName, { color: textColor }]}>{category}</Text>
      <ChevronRight size={18} color={iconColor} />
    </TouchableOpacity>
  )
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
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      data={categories}
      keyExtractor={(item) => item}
      initialNumToRender={12}
      removeClippedSubviews
      ListHeaderComponent={
        <Text style={[styles.title, { color: colors.text }]}>Browse Categories</Text>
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
      renderItem={({ item }) => (
        <CategoryRow
          category={item}
          cardBg={colors.card}
          borderColor={colors.border}
          textColor={colors.text}
          iconColor={colors.textSubtle}
          onPress={handleSelect}
        />
      )}
    />
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  title: { fontSize: 22, fontWeight: '900', marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  catName: { fontSize: 15, fontWeight: '700' },
  retryBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
});
