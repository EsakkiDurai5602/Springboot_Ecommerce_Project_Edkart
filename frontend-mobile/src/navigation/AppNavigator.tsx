import React from 'react';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, Home, Package, ShoppingCart } from 'lucide-react-native';
import { EdziaMascot } from '../components/EdziaMascot';
import { useTheme } from '../theme/ThemeContext';
import { useAuthStore } from '../store/useAuthStore';
import { useStore } from '../store/useCartStore';

import { HomeScreen } from '../screens/home/HomeScreen';
import { CategoriesScreen } from '../screens/categories/CategoriesScreen';
import { SearchScreen } from '../screens/search/SearchScreen';
import { CartScreen } from '../screens/cart/CartScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { ProductDetailScreen } from '../screens/products/ProductDetailScreen';
import { SellerProfileScreen } from '../screens/products/SellerProfileScreen';
import { WishlistScreen } from '../screens/wishlist/WishlistScreen';
import { CheckoutScreen } from '../screens/checkout/CheckoutScreen';
import { OrdersScreen } from '../screens/orders/OrdersScreen';
import { AddressesScreen } from '../screens/addresses/AddressesScreen';
import { AiAssistantScreen } from '../screens/chatbot/AiAssistantScreen';
import { NotificationsScreen } from '../screens/notifications/NotificationsScreen';
import { SellerDashboardScreen } from '../screens/seller/SellerDashboardScreen';
import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const MainTabs = () => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const cartCount = useStore((s) => s.cart.totalItems || (s.cart.items || []).reduce((sum, i) => sum + i.quantity, 0));
  const wishlistCount = useStore((s) => s.wishlist.totalItems || (s.wishlist.items || []).length);
  const bottomInset = Math.max(insets.bottom, 6);

  return (
    <Tab.Navigator
      detachInactiveScreens
      screenOptions={{
        lazy: true,
        freezeOnBlur: true,
        animation: 'none',
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          height: 58 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Wishlist"
        component={WishlistScreen}
        options={{
          title: 'Wishlist',
          tabBarBadge: wishlistCount > 0 ? wishlistCount : undefined,
          tabBarIcon: ({ color, size }) => <Heart color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Cart"
        component={CartScreen}
        options={{
          title: 'Cart',
          tabBarBadge: cartCount > 0 ? cartCount : undefined,
          tabBarIcon: ({ color, size }) => <ShoppingCart color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{
          title: 'Orders',
          tabBarIcon: ({ color, size }) => <Package color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="EDZIA"
        component={AiAssistantScreen}
        options={{
          title: 'EDZIA',
          tabBarIcon: ({ focused }) => (
            <EdziaMascot state={focused ? 'happy' : 'idle'} size={focused ? 26 : 24} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

export const AppNavigator: React.FC = () => {
  const { isDark, colors } = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => (s.user?.role || 'USER').toUpperCase());

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          primary: colors.primary,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          primary: colors.primary,
        },
      };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        {!isAuthenticated ? (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Sign In' }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Create Account' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: 'Forgot Password' }} />
          </>
        ) : role === 'SELLER' ? (
          <>
            <Stack.Screen name="SellerDashboard" component={SellerDashboardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: 'Product Details' }} />
            <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={{ title: 'Seller Store' }} />
            <Stack.Screen name="Wishlist" component={WishlistScreen} options={{ title: 'Saved Wishlist' }} />
            <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Checkout' }} />
            <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'My Orders' }} />
            <Stack.Screen name="Addresses" component={AddressesScreen} options={{ title: 'Delivery Addresses' }} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ title: 'All Categories' }} />
            <Stack.Screen name="Search" component={SearchScreen} options={{ title: 'Search Products' }} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'My Account' }} />
            <Stack.Screen name="AiAssistant" component={AiAssistantScreen} options={{ title: 'EDZIA · Seller' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
          </>
        ) : role === 'ADMIN' ? (
          <>
            <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="SellerDashboard" component={SellerDashboardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: 'Product Details' }} />
            <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={{ title: 'Seller Store' }} />
            <Stack.Screen name="Wishlist" component={WishlistScreen} options={{ title: 'Saved Wishlist' }} />
            <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Checkout' }} />
            <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'My Orders' }} />
            <Stack.Screen name="Addresses" component={AddressesScreen} options={{ title: 'Delivery Addresses' }} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ title: 'All Categories' }} />
            <Stack.Screen name="Search" component={SearchScreen} options={{ title: 'Search Products' }} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'My Account' }} />
            <Stack.Screen name="AiAssistant" component={AiAssistantScreen} options={{ title: 'EDZIA · Admin' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: 'Product Details' }} />
            <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={{ title: 'Seller Store' }} />
            <Stack.Screen name="Wishlist" component={WishlistScreen} options={{ title: 'Saved Wishlist' }} />
            <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Checkout' }} />
            <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'My Orders' }} />
            <Stack.Screen name="Addresses" component={AddressesScreen} options={{ title: 'Delivery Addresses' }} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ title: 'All Categories' }} />
            <Stack.Screen name="Search" component={SearchScreen} options={{ title: 'Search Products' }} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'My Account' }} />
            <Stack.Screen name="AiAssistant" component={AiAssistantScreen} options={{ title: 'EDZIA' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
            <Stack.Screen name="SellerDashboard" component={SellerDashboardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} options={{ headerShown: false }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
