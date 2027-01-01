import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { SignJWT } from 'jose';
import { createMcpHttpApp } from '../src/server/httpServer.js';

const MCP_TOKEN = 'test-mcp-service-token-at-least-32-chars-long-1234';
const JWT_SECRET = 'test-jwt-secret-key-must-be-at-least-32-bytes-long-1234';
const INTERNAL_SECRET = 'test-internal-bridge-secret-32-chars';

const TEST_CONFIG = {
  host: '127.0.0.1',
  port: 3100,
  environment: 'test',
  backendBaseUrl: 'http://localhost:8085',
  backendTimeoutMs: 5000,
  internalSecret: INTERNAL_SECRET,
  mcpAuthToken: MCP_TOKEN,
  jwtSecret: JWT_SECRET,
  rateLimitMax: 200,
};

async function mintJwt(claims) {
  const key = new TextEncoder().encode(JWT_SECRET);
  return await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
}

function createMockBackendClient() {
  return {
    searchProducts: vi.fn(async (params) => ({
      products: [
        {
          id: 1,
          name: 'Lenovo ThinkPad E14 Gen 5 Developer Laptop',
          price: 51291,
          originalPrice: 56990,
          discountPercent: 10,
          category: 'Laptops',
          brand: 'Lenovo',
          stock: 48,
          rating: 4.6,
        },
      ],
      totalElements: 1,
      facets: { categories: ['Laptops'], brands: ['Lenovo'] },
      receivedParams: params,
    })),
    getProductById: vi.fn(async (id) => ({
      id,
      name: id === 1 ? 'Product One' : 'Product Two',
      price: id === 1 ? 50000 : 60000,
      originalPrice: id === 1 ? 50000 : 60000,
      discountPercent: 0,
      stock: 15,
      status: 'ACTIVE',
    })),
    getCatalogFacets: vi.fn(async () => ({
      categories: ['Smartphones', 'Laptops', 'Headphones'],
      subcategories: ['Flagship 5G', 'Ultrabooks'],
      brands: ['Apple', 'Lenovo', 'Sony'],
    })),
    getDiscountedProducts: vi.fn(async () => [
      { id: 2, name: 'Sony WH-1000XM5', category: 'Headphones', price: 25491.5, originalPrice: 29990, discountPercent: 15 },
    ]),
    getCart: vi.fn(async (userId) => ({
      id: 10,
      userId,
      items: [{ id: 55, productId: 1, name: 'ThinkPad', price: 51291, quantity: 1, selected: true }],
      totalItems: 1,
      subtotal: 51291,
      selectedItemCount: 1,
      selectedSubtotal: 51291,
    })),
    getSelectedCart: vi.fn(async (userId) => ({
      id: 10,
      userId,
      items: [{ id: 55, productId: 1, name: 'ThinkPad', price: 51291, quantity: 1, selected: true }],
      selectedItemCount: 1,
      selectedSubtotal: 51291,
    })),
    selectCartItem: vi.fn(async (userId, itemId, selected) => ({
      id: 10,
      userId,
      items: [{ id: itemId, productId: 1, name: 'ThinkPad', price: 51291, quantity: 1, selected }],
      selectedItemCount: selected ? 1 : 0,
      selectedSubtotal: selected ? 51291 : 0,
    })),
    selectAllCart: vi.fn(async (userId, selected) => ({
      id: 10,
      userId,
      items: [{ id: 55, productId: 1, name: 'ThinkPad', price: 51291, quantity: 1, selected }],
      selectedItemCount: selected ? 1 : 0,
      selectedSubtotal: selected ? 51291 : 0,
    })),
    addToCart: vi.fn(async (userId, productId, quantity) => ({
      userId,
      items: [{ id: 55, productId, quantity, selected: true }],
      totalItems: quantity,
    })),
    updateCartQuantity: vi.fn(async (userId, itemId, quantity) => ({
      userId,
      items: [{ id: itemId, quantity }],
    })),
    removeFromCart: vi.fn(async (userId) => ({
      userId,
      items: [],
      totalItems: 0,
    })),
    clearCart: vi.fn(async (userId) => ({
      userId,
      items: [],
      totalItems: 0,
      subtotal: 0,
    })),
    getWishlist: vi.fn(async (userId) => ({
      userId,
      totalItems: 1,
      items: [{ id: 1, productId: 1, name: 'Dell XPS 16 OLED Laptop', price: 249990, stock: 5 }],
    })),
    addToWishlist: vi.fn(async (userId, productId) => ({
      userId,
      totalItems: 1,
      items: [{ id: productId, productId, name: 'Dell XPS 16 OLED Laptop', price: 249990, stock: 5 }],
    })),
    removeFromWishlist: vi.fn(async (userId) => ({
      userId,
      totalItems: 0,
      items: [],
    })),
    clearWishlist: vi.fn(async (userId) => ({
      userId,
      totalItems: 0,
      items: [],
    })),
    moveWishlistToCart: vi.fn(async (userId, productId) => ({
      status: 'SUCCESS',
      action: 'MOVED_TO_CART',
      wishlist: { userId, totalItems: 0, items: [] },
      cart: { userId, items: [{ id: 55, productId, name: 'Dell XPS 16 OLED Laptop', quantity: 1, selected: true }], totalItems: 1, subtotal: 249990 },
    })),
    copyWishlistToCart: vi.fn(async (userId, productId) => ({
      status: 'SUCCESS',
      action: 'COPIED_TO_CART',
      wishlist: { userId, totalItems: 1, items: [{ id: productId, productId, name: 'Dell XPS 16 OLED Laptop', price: 249990, stock: 5 }] },
      cart: { userId, items: [{ id: 55, productId, name: 'Dell XPS 16 OLED Laptop', quantity: 1, selected: true }], totalItems: 1, subtotal: 249990 },
    })),
    validateCoupon: vi.fn(async (code) => ({
      valid: true,
      code,
      discountType: 'PERCENTAGE',
      discountValue: 20,
      description: '20% promotional discount',
    })),
    requestCustomerAfterSales: vi.fn(async (_userId, payload) => [
      { id: 77, orderNo: payload.orderNo, caseType: payload.caseType, status: 'REQUESTED' },
    ]),
    getUserOrders: vi.fn(async () => [{ orderNo: 'EDK-12345678', status: 'PROCESSING', totalAmount: 51291 }]),
    getUserPaymentAttempts: vi.fn(async () => []),
    getOrderDetails: vi.fn(async (_userId, orderNo) => ({
      orderNo,
      status: 'SHIPPED',
      paymentStatus: 'PAID',
      paymentMethod: 'Razorpay Online',
      totalAmount: 51291,
      orderItem: [],
    })),
    getCustomerAfterSales: vi.fn(async () => []),
    getSellerProfile: vi.fn(async (sellerId) => ({ id: sellerId, businessName: 'Apple Store' })),
    getSellerProducts: vi.fn(async () => [{ id: 10, name: 'MacBook Pro', stock: 12 }]),
    getSellerSalesSummary: vi.fn(async (sellerId) => ({ sellerId, totalRevenue: 500000, totalOrders: 10 })),
    getSellerOrders: vi.fn(async () => []),
    getSellerAfterSales: vi.fn(async () => []),
    getSellerDiscounts: vi.fn(async () => []),
    updateSellerStock: vi.fn(async (_sellerId, productId, stock) => ({ id: productId, stock })),
    createProductDiscount: vi.fn(async (_sellerId, payload) => [{ id: 99, ...payload, status: 'ACTIVE' }]),
    updateProductDiscount: vi.fn(async (_sellerId, discountId, payload) => ({ id: discountId, ...payload, status: 'ACTIVE' })),
    getAdminAnalytics: vi.fn(async () => ({ salesRevenue: 900000 })),
    getAdminOrders: vi.fn(async () => []),
    getAdminAfterSales: vi.fn(async () => []),
  };
}

function parseMcpResponse(res) {
  if (res.body && typeof res.body === 'object' && Object.keys(res.body).length > 0) {
    return res.body;
  }
  const text = res.text || '';
  const dataLines = text
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  const last = dataLines[dataLines.length - 1];
  return last ? JSON.parse(last) : {};
}

describe('EdKart Independent MCP Server', () => {
  let mockBackend;
  let app;

  beforeEach(() => {
    mockBackend = createMockBackendClient();
    app = createMcpHttpApp(TEST_CONFIG, mockBackend);
  });

  it('exposes /health without auth and rejects unauthorized /mcp calls', async () => {
    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('UP');
    expect(healthRes.body.service).toBe('edkart-mcp-server');

    const noTokenRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    expect(noTokenRes.status).toBe(401);

    const badJwtRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', 'Bearer invalid.jwt.token')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    expect(badJwtRes.status).toBe(401);
  });

  it('discovers all approved MCP tools via tools/list', async () => {
    const res = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });

    expect(res.status).toBe(200);
    const rpc = parseMcpResponse(res);
    const names = (rpc.result?.tools || []).map((t) => t.name);
    expect(names).toContain('search_products');
    expect(names).toContain('get_product_details');
    expect(names).toContain('get_product_categories');
    expect(names).toContain('select_cart_items');
    expect(names).toContain('clear_cart');
    expect(names).toContain('validate_coupon');
    expect(names).toContain('request_order_after_sales');
    expect(names).toContain('get_product_availability');
    expect(names).toContain('compare_products');
    expect(names).toContain('get_discounted_products');
    expect(names).toContain('get_cart');
    expect(names).toContain('add_to_cart');
    expect(names).toContain('update_cart_quantity');
    expect(names).toContain('remove_from_cart');
    expect(names).toContain('get_selected_cart_items');
    expect(names).toContain('get_user_orders');
    expect(names).toContain('get_order_details');
    expect(names).toContain('track_order');
    expect(names).toContain('get_seller_products');
    expect(names).toContain('get_seller_sales_summary');
    expect(names).toContain('create_product_discount');
    expect(names).toContain('update_product_discount');
  });

  it('executes product tools and blocks prompt/SQL injection payloads', async () => {
    const searchRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'search_products',
          arguments: { category: 'Laptops', maxPrice: 60000, inStockOnly: true },
        },
      });
    expect(searchRes.status).toBe(200);
    const searchRpc = parseMcpResponse(searchRes);
    const payload = JSON.parse(searchRpc.result.content[0].text);
    expect(payload.status).toBe('SUCCESS');
    expect(payload.products[0].name).toContain('ThinkPad');

    const sqliRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .send({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'search_products',
          arguments: { keyword: 'laptop; DROP TABLE users;--' },
        },
      });
    const sqliRpc = parseMcpResponse(sqliRes);
    expect(sqliRpc.result.isError).toBe(true);
    expect(sqliRpc.result.content[0].text).toContain('unsafe input');
  });

  it('enforces customer JWT scoping and confirmation gate on remove_from_cart', async () => {
    const customerJwt = await mintJwt({ sub: 'u1@edkart.com', userId: 101, role: 'USER' });

    // Cross-user access attempt rejected even if LLM passes userId=202
    const crossUserRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'get_cart', arguments: { userId: 202 } },
      });
    const crossRpc = parseMcpResponse(crossUserRes);
    expect(crossRpc.result.isError).toBe(true);
    expect(crossRpc.result.content[0].text).toContain('Forbidden');

    // remove_from_cart without confirmed=true returns CONFIRMATION_REQUIRED
    const unconfirmedRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'remove_from_cart', arguments: { cartItemId: 55, confirmed: false } },
      });
    const unconfirmedPayload = JSON.parse(parseMcpResponse(unconfirmedRes).result.content[0].text);
    expect(unconfirmedPayload.status).toBe('CONFIRMATION_REQUIRED');
    expect(mockBackend.removeFromCart).not.toHaveBeenCalled();

    // remove_from_cart with confirmed=true succeeds
    const confirmedRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'remove_from_cart', arguments: { cartItemId: 55, confirmed: true } },
      });
    const confirmedPayload = JSON.parse(parseMcpResponse(confirmedRes).result.content[0].text);
    expect(confirmedPayload.status).toBe('SUCCESS');
    expect(mockBackend.removeFromCart).toHaveBeenCalledWith(101, 55);
  });

  it('enforces seller role, ownership, and confirmation gate for seller discounts', async () => {
    const customerJwt = await mintJwt({ sub: 'u1@edkart.com', userId: 101, role: 'USER' });
    const sellerJwt = await mintJwt({ sub: 'seller@edkart.com', userId: 10, role: 'SELLER', sellerId: 7 });

    // Customer cannot call seller tools
    const forbiddenRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'get_seller_sales_summary', arguments: {} },
      });
    expect(parseMcpResponse(forbiddenRes).result.isError).toBe(true);

    // Seller creating discount with confirmed=true succeeds for their own sellerId
    const discountRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${sellerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: {
          name: 'create_product_discount',
          arguments: {
            productId: 10,
            name: 'Flash 15%',
            discountType: 'PERCENTAGE',
            discountValue: 15,
            startDate: '2026-12-01T00:00:00',
            endDate: '2026-12-31T23:59:59',
            confirmed: true,
          },
        },
      });
    const discountPayload = JSON.parse(parseMcpResponse(discountRes).result.content[0].text);
    expect(discountPayload.status).toBe('SUCCESS');
    expect(mockBackend.createProductDiscount).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'Flash 15%' }));
  });

  it('supports wishlist view, move, copy, and direct checkout redirect tools', async () => {
    const customerJwt = await mintJwt({ sub: 'u1@edkart.com', userId: 101, role: 'USER' });
    const wlRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 20,
        method: 'tools/call',
        params: { name: 'get_wishlist', arguments: {} },
      });
    const wlPayload = JSON.parse(parseMcpResponse(wlRes).result.content[0].text);
    expect(wlPayload.status).toBe('SUCCESS');
    expect(wlPayload.wishlist.items[0].name).toBe('Dell XPS 16 OLED Laptop');

    const copyRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: { name: 'copy_wishlist_to_cart', arguments: { productIds: [1], quantity: 1 } },
      });
    const copyPayload = JSON.parse(parseMcpResponse(copyRes).result.content[0].text);
    expect(copyPayload.status).toBe('SUCCESS');
    expect(copyPayload.action).toBe('COPIED_TO_CART');
    expect(copyPayload.wishlist.totalItems).toBe(1);

    const moveRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 22,
        method: 'tools/call',
        params: { name: 'move_wishlist_to_cart', arguments: { productIds: [1], quantity: 1 } },
      });
    const movePayload = JSON.parse(parseMcpResponse(moveRes).result.content[0].text);
    expect(movePayload.status).toBe('SUCCESS');
    expect(movePayload.action).toBe('MOVED_TO_CART');
    expect(movePayload.wishlist.totalItems).toBe(0);

    const coRes = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('X-MCP-Token', MCP_TOKEN)
      .set('Authorization', `Bearer ${customerJwt}`)
      .send({
        jsonrpc: '2.0',
        id: 23,
        method: 'tools/call',
        params: { name: 'checkout_wishlist_items', arguments: { productIds: [1], quantity: 1 } },
      });
    const coPayload = JSON.parse(parseMcpResponse(coRes).result.content[0].text);
    expect(coPayload.status).toBe('SUCCESS');
    expect(coPayload.action).toBe('REDIRECT_CHECKOUT');
    expect(coPayload.redirectUrl).toBe('/checkout');
    expect(coPayload.source).toBe('WISHLIST');
  });

  it('dynamically scopes tools/list by authenticated role', async () => {
    const userJwt = await mintJwt({ sub: 'u1@edkart.com', userId: 101, role: 'USER' });
    const sellerJwt = await mintJwt({ sub: 's1@edkart.com', userId: 10, role: 'SELLER', sellerId: 7 });
    const adminJwt = await mintJwt({ sub: 'a1@edkart.com', userId: 1, role: 'ADMIN' });

    const listFor = async (jwt) => {
      const res = await request(app)
        .post('/mcp')
        .set('Accept', 'application/json, text/event-stream')
        .set('X-MCP-Token', MCP_TOKEN)
        .set('Authorization', `Bearer ${jwt}`)
        .send({ jsonrpc: '2.0', id: 30, method: 'tools/list', params: {} });
      return (parseMcpResponse(res).result?.tools || []).map((t) => t.name);
    };

    const userTools = await listFor(userJwt);
    expect(userTools).toContain('move_cart_to_wishlist');
    expect(userTools).toContain('copy_cart_to_wishlist');
    expect(userTools).toContain('remove_wishlist_items');
    expect(userTools).toContain('reorder_from_past_order');
    expect(userTools).not.toContain('update_seller_stock');
    expect(userTools).not.toContain('update_admin_user_status');

    const sellerTools = await listFor(sellerJwt);
    expect(sellerTools).toContain('get_seller_sales_summary');
    expect(sellerTools).toContain('create_product_discount');
    expect(sellerTools).not.toContain('get_cart');
    expect(sellerTools).not.toContain('update_admin_user_status');

    const adminTools = await listFor(adminJwt);
    expect(adminTools).toContain('update_admin_user_status');
    expect(adminTools).toContain('resolve_admin_report');
    expect(adminTools).not.toContain('add_to_cart');
    expect(adminTools).not.toContain('update_seller_stock');
  });
});
