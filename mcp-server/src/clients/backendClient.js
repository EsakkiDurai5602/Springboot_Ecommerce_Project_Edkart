import { logger } from '../utils/logger.js';

export class BackendApiError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'BackendApiError';
    this.statusCode = statusCode;
  }
}

export class BackendClient {
  constructor(config) {
    this.baseUrl = config.backendBaseUrl;
    this.internalSecret = config.internalSecret;
    this.timeoutMs = config.backendTimeoutMs || 8000;
  }

  async request(method, path, { internal = true, params = null, body = null } = {}) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [key, val] of Object.entries(params)) {
        if (val !== undefined && val !== null && val !== '') {
          url.searchParams.set(key, String(val));
        }
      }
    }

    const headers = { Accept: 'application/json' };
    if (body !== null && body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (internal) {
      if (!this.internalSecret) {
        throw new BackendApiError('MCP internal bridge secret is not configured.', 500);
      }
      headers['X-Internal-Token'] = this.internalSecret;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const resp = await fetch(url.toString(), {
        method,
        headers,
        body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const text = await resp.text();
      let parsed = null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }

      if (!resp.ok) {
        const msg =
          (parsed && typeof parsed === 'object' && (parsed.message || parsed.error || parsed.detail)) ||
          `Main backend returned HTTP ${resp.status}`;
        throw new BackendApiError(String(msg), resp.status);
      }

      return parsed ?? {};
    } catch (err) {
      if (err instanceof BackendApiError) throw err;
      if (err.name === 'AbortError') {
        logger.warn('Backend API request timed out', { method, path, timeoutMs: this.timeoutMs });
        throw new BackendApiError('Main backend request timed out.', 504);
      }
      logger.error('Backend API communication error', { method, path, error: err.message });
      throw new BackendApiError('EdKart main backend is temporarily unreachable.', 503);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- Public Catalogue Endpoints ----
  searchProducts(params = {}) {
    return this.request('GET', '/api/products/catalog', { internal: false, params });
  }

  getProductById(productId) {
    return this.request('GET', `/api/products/${productId}`, { internal: false });
  }

  getCatalogFacets() {
    return this.request('GET', '/api/products/facets', { internal: false });
  }

  getDiscountedProducts() {
    return this.request('GET', '/api/products/discounted', { internal: false });
  }

  // ---- Customer Internal Bridge Endpoints ----
  getCart(userId) {
    return this.request('GET', `/api/internal/users/${userId}/cart`);
  }

  getSelectedCart(userId) {
    return this.request('GET', `/api/internal/users/${userId}/cart/selected`);
  }

  selectCartItem(userId, itemId, selected = true) {
    return this.request('PATCH', `/api/internal/users/${userId}/cart/items/${itemId}/select`, {
      body: { selected: Boolean(selected) },
    });
  }

  selectAllCart(userId, selected = true) {
    return this.request('PATCH', `/api/internal/users/${userId}/cart/select-all`, {
      body: { selected: Boolean(selected) },
    });
  }

  addToCart(userId, productId, quantity) {
    return this.request('POST', `/api/internal/users/${userId}/cart/items`, {
      body: { productId, quantity },
    });
  }

  updateCartQuantity(userId, itemId, quantity) {
    return this.request('PUT', `/api/internal/users/${userId}/cart/items/${itemId}`, {
      body: { quantity },
    });
  }

  removeFromCart(userId, itemId) {
    return this.request('DELETE', `/api/internal/users/${userId}/cart/items/${itemId}`);
  }

  clearCart(userId) {
    return this.request('DELETE', `/api/internal/users/${userId}/cart`);
  }

  // ---- Customer Wishlist Bridge Endpoints ----
  getWishlist(userId) {
    return this.request('GET', `/api/internal/users/${userId}/wishlist`);
  }

  addToWishlist(userId, productId) {
    return this.request('POST', `/api/internal/users/${userId}/wishlist/items`, {
      body: { productId },
    });
  }

  removeFromWishlist(userId, productId) {
    return this.request('DELETE', `/api/internal/users/${userId}/wishlist/items/${productId}`);
  }

  clearWishlist(userId) {
    return this.request('DELETE', `/api/internal/users/${userId}/wishlist`);
  }

  moveWishlistToCart(userId, productId, quantity = 1) {
    return this.request('POST', `/api/internal/users/${userId}/wishlist/items/${productId}/move-to-cart`, {
      body: { quantity },
    });
  }

  copyWishlistToCart(userId, productId, quantity = 1) {
    return this.request('POST', `/api/internal/users/${userId}/wishlist/items/${productId}/copy-to-cart`, {
      body: { quantity },
    });
  }

  copyCartToWishlist(userId, productId = null, all = false, productIds = null) {
    return this.request('POST', `/api/internal/users/${userId}/cart/copy-to-wishlist`, {
      body: { productId, all, productIds },
    });
  }

  moveCartToWishlist(userId, productId = null, all = false, productIds = null) {
    return this.request('POST', `/api/internal/users/${userId}/cart/move-to-wishlist`, {
      body: { productId, all, productIds },
    });
  }

  moveWishlistItemsToCart(userId, productId = null, all = false, quantity = 1, productIds = null) {
    return this.request('POST', `/api/internal/users/${userId}/wishlist/move-to-cart-composite`, {
      body: { productId, all, quantity, productIds },
    });
  }

  removeWishlistItems(userId, productIds = null, all = false) {
    return this.request('POST', `/api/internal/users/${userId}/wishlist/remove-composite`, {
      body: { productIds, all },
    });
  }

  reorderFromPastOrder(userId, orderNo) {
    return this.request('POST', `/api/internal/users/${userId}/orders/${encodeURIComponent(orderNo)}/reorder`);
  }

  validateCoupon(code, subtotal = 0) {
    return this.request('POST', '/api/coupons/validate', {
      internal: false,
      body: { code, subtotal },
    });
  }

  getUserOrders(userId) {
    return this.request('GET', `/api/internal/users/${userId}/orders`);
  }

  getUserPaymentAttempts(userId) {
    return this.request('GET', `/api/internal/users/${userId}/payment-attempts`);
  }

  getOrderDetails(userId, orderNo) {
    return this.request('GET', `/api/internal/users/${userId}/orders/${encodeURIComponent(orderNo)}`);
  }

  getCustomerAfterSales(userId) {
    return this.request('GET', `/api/internal/users/${userId}/after-sales`);
  }

  requestCustomerAfterSales(userId, payload) {
    return this.request('POST', `/api/internal/users/${userId}/after-sales`, {
      body: payload,
    });
  }

  // ---- Seller Internal Bridge Endpoints ----
  getSellerProfile(sellerId) {
    return this.request('GET', `/api/internal/sellers/${sellerId}/profile`);
  }

  getSellerProducts(sellerId) {
    return this.request('GET', `/api/internal/sellers/${sellerId}/products`);
  }

  getSellerOrders(sellerId) {
    return this.request('GET', `/api/internal/sellers/${sellerId}/orders`);
  }

  getSellerSalesSummary(sellerId, period = 'ALL_TIME') {
    return this.request('GET', `/api/internal/sellers/${sellerId}/analytics`, {
      params: { period },
    });
  }

  getSellerAfterSales(sellerId) {
    return this.request('GET', `/api/internal/sellers/${sellerId}/after-sales`);
  }

  updateSellerStock(sellerId, productId, stock) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/inventory/${productId}`, {
      body: { stock },
    });
  }

  createSellerProduct(sellerId, payload) {
    return this.request('POST', `/api/internal/sellers/${sellerId}/products`, {
      body: payload,
    });
  }

  updateSellerProduct(sellerId, productId, payload) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/products/${productId}`, {
      body: payload,
    });
  }

  deleteSellerProduct(sellerId, productId) {
    return this.request('DELETE', `/api/internal/sellers/${sellerId}/products/${productId}`);
  }

  updateSellerOrderStatus(sellerId, orderNo, status) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/orders/${encodeURIComponent(orderNo)}/status`, {
      body: { status },
    });
  }

  confirmSellerCodCollection(sellerId, orderNo) {
    return this.request('POST', `/api/internal/sellers/${sellerId}/orders/${encodeURIComponent(orderNo)}/collect-cod`);
  }

  decideSellerAfterSales(sellerId, caseId, payload) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/after-sales/${caseId}/decision`, {
      body: payload,
    });
  }

  receiveSellerReturn(sellerId, caseId, payload) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/after-sales/${caseId}/received`, {
      body: payload,
    });
  }

  deactivateProductDiscount(sellerId, discountId) {
    return this.request('DELETE', `/api/internal/sellers/${sellerId}/discounts/${discountId}`);
  }

  getSellerDiscounts(sellerId, status = null) {
    return this.request('GET', `/api/internal/sellers/${sellerId}/discounts`, {
      params: status ? { status } : null,
    });
  }

  createProductDiscount(sellerId, payload) {
    return this.request('POST', `/api/internal/sellers/${sellerId}/discounts`, {
      body: payload,
    });
  }

  updateProductDiscount(sellerId, discountId, payload) {
    return this.request('PUT', `/api/internal/sellers/${sellerId}/discounts/${discountId}`, {
      body: payload,
    });
  }

  // ---- Admin Internal Bridge Endpoints ----
  getAdminAnalytics() {
    return this.request('GET', '/api/internal/admins/analytics');
  }

  getAdminOrders() {
    return this.request('GET', '/api/internal/admins/orders');
  }

  getAdminAfterSales() {
    return this.request('GET', '/api/internal/admins/after-sales');
  }

  getAdminUsersSummary(q = null, status = null) {
    const params = {};
    if (q) params.q = q;
    if (status) params.status = status;
    return this.request('GET', '/api/internal/admins/users-summary', { params });
  }

  getAdminUserDetails(userId) {
    return this.request('GET', `/api/internal/admins/users/${userId}/details`);
  }

  updateAdminUserStatus(adminUserId, userId, status, reason = '') {
    return this.request('PUT', `/api/internal/admins/users/${userId}/status`, {
      body: { adminUserId, status, reason },
    });
  }

  getAdminSellersSummary(q = null, status = null) {
    const params = {};
    if (q) params.q = q;
    if (status) params.status = status;
    return this.request('GET', '/api/internal/admins/sellers-summary', { params });
  }

  getAdminSellerDetails(sellerId) {
    return this.request('GET', `/api/internal/admins/sellers/${sellerId}/details`);
  }

  updateAdminSellerStatus(adminUserId, sellerId, status, reason = '') {
    return this.request('PUT', `/api/internal/admins/sellers/${sellerId}/status`, {
      body: { adminUserId, status, reason },
    });
  }

  getAdminReports(status = null) {
    return this.request('GET', '/api/internal/admins/reports', {
      params: status ? { status } : null,
    });
  }

  resolveAdminReport(adminUserId, reportId, payload) {
    return this.request('PUT', `/api/internal/admins/reports/${reportId}/resolve`, {
      body: { adminUserId, ...payload },
    });
  }

  userReportSeller(userId, payload) {
    return this.request('POST', `/api/internal/users/${userId}/reports/seller`, {
      body: payload,
    });
  }

  sellerReportUser(sellerId, payload) {
    return this.request('POST', `/api/internal/sellers/${sellerId}/reports/user`, {
      body: payload,
    });
  }
}
