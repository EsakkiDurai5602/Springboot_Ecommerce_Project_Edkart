import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useStore } from '../../store/useCartStore';
import { EmptyState } from '../../components/EmptyState';

export const NotificationsScreen: React.FC = () => {
  const { colors } = useTheme();
  const { notifications, markAllRead } = useStore();

  useEffect(() => {
    markAllRead();
  }, []);

  if (notifications.length === 0) {
    return (
      <EmptyState
        title="No Notifications"
        description="Real-time updates for your cart, wishlist, and orders will appear here."
      />
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      {notifications.map((n) => (
        <View key={n.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.topic, { color: colors.primary }]}>{n.topic}</Text>
          <Text style={[styles.title, { color: colors.text }]}>{n.title}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{n.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 10 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 3 },
  topic: { fontSize: 10, fontWeight: '800' },
  title: { fontSize: 14, fontWeight: '700' },
});
