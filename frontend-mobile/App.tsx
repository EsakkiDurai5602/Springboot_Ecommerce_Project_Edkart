import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { AppDialogProvider } from './src/components/AppDialogProvider';
import { useAuthStore } from './src/store/useAuthStore';
import { useStore } from './src/store/useCartStore';
import { syncService } from './src/services/syncService';
import { AppNavigator } from './src/navigation/AppNavigator';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      gcTime: 300_000,
      refetchOnWindowFocus: false,
    },
  },
});

const Bootstrapper: React.FC = () => {
  const { colors } = useTheme();
  const { bootstrap, isLoading, isAuthenticated } = useAuthStore();
  const { refreshCart, refreshWishlist, hydrateOfflineCart, addNotification } = useStore();

  useEffect(() => {
    hydrateOfflineCart();
    bootstrap();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    refreshCart();
    refreshWishlist();

    const unsub = syncService.subscribe((event) => {
      if (event.topic === 'CART') {
        refreshCart();
      } else if (event.topic === 'WISHLIST') {
        refreshWishlist();
      } else if (event.topic === 'ORDERS') {
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        addNotification({
          topic: 'ORDERS',
          title: 'Order Update',
          body: `Order activity synchronized (${event.action}).`,
          timestamp: event.timestamp,
        });
      } else if (event.topic === 'PRODUCTS' || event.topic === 'DISCOUNTS') {
        queryClient.invalidateQueries({ queryKey: ['catalog'] });
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (event.topic === 'COUPONS') {
        queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
      } else if (event.topic === 'ADDRESSES') {
        queryClient.invalidateQueries({ queryKey: ['addresses'] });
      }
    });

    let lastActiveRefresh = 0;
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const now = Date.now();
        if (now - lastActiveRefresh < 5_000) return;
        lastActiveRefresh = now;
        refreshCart();
        refreshWishlist();
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['catalog'] });
      }
    });

    return () => {
      unsub();
      appStateSub.remove();
    };
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={colors.statusBar} />
      <AppNavigator />
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AppDialogProvider>
            <Bootstrapper />
          </AppDialogProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
