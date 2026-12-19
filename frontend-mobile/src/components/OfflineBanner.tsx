import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { WifiOff } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

export const OfflineBanner: React.FC = () => {
  const { colors } = useTheme();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
  }, []);

  if (!isOffline) return null;

  return (
    <View style={[styles.banner, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
      <WifiOff size={14} color={colors.warning} />
      <Text style={[styles.text, { color: colors.warning }]}>
        Offline mode — showing cached catalog. Payments & checkout require internet.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  text: { fontSize: 11, fontWeight: '700', flex: 1 },
});
