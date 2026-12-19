import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { productService } from '../../services/productService';

export const CategoriesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors } = useTheme();
  const { data } = useQuery({
    queryKey: ['facets'],
    queryFn: () => productService.getFacets(),
  });
  const categories = data?.categories || [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Browse Categories</Text>
      {categories.map((cat) => (
        <TouchableOpacity
          key={cat}
          onPress={() => navigation.navigate('Search', { initialCategory: cat })}
          style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text style={[styles.catName, { color: colors.text }]}>{cat}</Text>
          <ChevronRight size={18} color={colors.textSubtle} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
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
});
