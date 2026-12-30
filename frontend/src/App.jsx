import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/ui/Toast';

// Layouts
import { StoreLayout } from './components/layout/StoreLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { AdminRoute } from './components/layout/AdminRoute';
import { SellerLayout } from './components/layout/SellerLayout';
import { SellerRoute } from './components/layout/SellerRoute';

// Storefront Pages
import { HomePage } from './features/home/HomePage';
import { ShopPage } from './features/shop/ShopPage';
import { ProductDetailPage } from './features/product/ProductDetailPage';
import { CartPage } from './features/cart/CartPage';
import { CheckoutPage } from './features/checkout/CheckoutPage';
import { OrderSuccessPage } from './features/orders/OrderSuccessPage';
import { OrdersPage } from './features/orders/OrdersPage';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { SignedOutPage } from './features/auth/SignedOutPage';
import { WelcomeAuthPage } from './features/auth/WelcomeAuthPage';
import { useAuth } from './context/AuthContext';
import { AddressesPage } from './features/addresses/AddressesPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { WishlistPage } from './features/wishlist/WishlistPage';

// Admin Pages
import { AdminDashboardPage } from './features/admin/AdminDashboardPage';
import { AdminProductsPage } from './features/admin/AdminProductsPage';
import { AdminProductLogsPage } from './features/admin/AdminProductLogsPage';
import { AdminCouponsPage } from './features/admin/AdminCouponsPage';
import { AdminUsersPage } from './features/admin/AdminUsersPage';
import { AdminCustomerProfilePage } from './features/admin/AdminCustomerProfilePage';
import { AdminSellersPage } from './features/admin/AdminSellersPage';
import { AdminSellerProfilePage } from './features/admin/AdminSellerProfilePage';
import { AdminReportsPage } from './features/admin/AdminReportsPage';

// Seller Pages
import { SellerDashboardPage } from './features/seller/SellerDashboardPage';
import { SellerAiAssistantPage } from './features/seller/SellerAiAssistantPage';
import { AdminAiAssistantPage } from './features/admin/AdminAiAssistantPage';
import { SellerProductsPage } from './features/seller/SellerProductsPage';
import { SellerDiscountsPage } from './features/seller/SellerDiscountsPage';
import { SellerInventoryPage } from './features/seller/SellerInventoryPage';
import { SellerOrdersPage } from './features/seller/SellerOrdersPage';
import { SellerStorePage } from './features/seller/SellerStorePage';

// System
import { NotFoundPage } from './features/system/NotFoundPage';
import { ReduxSessionReset } from './store/ReduxSessionReset';
import { store } from './store/store';

const RequireStoreAuth = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }
  return children;
};

export const App = () => {
  return (
    <Provider store={store}>
      <ReduxSessionReset />
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
                {/* Auth-first entry routes */}
                <Route path="/welcome" element={<WelcomeAuthPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/signed-out" element={<SignedOutPage />} />

                {/* Authenticated Storefront Routes */}
                <Route
                  element={
                    <RequireStoreAuth>
                      <StoreLayout />
                    </RequireStoreAuth>
                  }
                >
                  <Route path="/" element={<HomePage />} />
                  <Route path="/shop" element={<ShopPage />} />
                  <Route path="/product/:id" element={<ProductDetailPage />} />
                  <Route path="/seller-store/:sellerId" element={<SellerStorePage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/orders/success/:orderNo" element={<OrderSuccessPage />} />
                  <Route path="/orders" element={<OrdersPage />} />
                  <Route path="/addresses" element={<AddressesPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/wishlist" element={<WishlistPage />} />
                </Route>

                {/* Operations Admin Portal Routes */}
                <Route element={<AdminRoute />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                    <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                    <Route path="/admin/ai-assistant" element={<AdminAiAssistantPage />} />
                    <Route path="/admin/customers" element={<AdminUsersPage />} />
                    <Route path="/admin/customers/:id" element={<AdminCustomerProfilePage />} />
                    <Route path="/admin/users" element={<Navigate to="/admin/customers" replace />} />
                    <Route path="/admin/sellers" element={<AdminSellersPage />} />
                    <Route path="/admin/sellers/:id" element={<AdminSellerProfilePage />} />
                    <Route path="/admin/reports" element={<AdminReportsPage />} />
                    <Route path="/admin/products" element={<AdminProductsPage />} />
                    <Route path="/admin/product-logs" element={<AdminProductLogsPage />} />
                    <Route path="/admin/coupons" element={<AdminCouponsPage />} />
                  </Route>
                </Route>

                {/* Seller Merchant Portal Routes */}
                <Route element={<SellerRoute />}>
                  <Route element={<SellerLayout />}>
                    <Route path="/seller" element={<Navigate to="/seller/dashboard" replace />} />
                    <Route path="/seller/dashboard" element={<SellerDashboardPage />} />
                    <Route path="/seller/ai-assistant" element={<SellerAiAssistantPage />} />
                    <Route path="/seller/products" element={<SellerProductsPage />} />
                    <Route path="/seller/discounts" element={<SellerDiscountsPage />} />
                    <Route path="/seller/inventory" element={<SellerInventoryPage />} />
                    <Route path="/seller/orders" element={<SellerOrdersPage />} />
                  </Route>
                </Route>

                {/* Fallback 404 */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
              </BrowserRouter>
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </Provider>
  );
};

export default App;
