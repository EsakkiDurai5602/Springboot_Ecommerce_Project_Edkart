import * as schemas from '../schemas/toolSchemas.js';
import { logger } from '../utils/logger.js';

function isRoleAllowed(callerRole, allowedRoles) {
  if (!callerRole || !Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return true;
  }
  return allowedRoles.includes(callerRole);
}

function normalizeRole(role) {
  return String(role || '').toUpperCase().replace(/^ROLE_/, '');
}

function wrapTool(name, handler, getAuthContext, allowedRoles) {
  return async (args, extra) => {
    const started = Date.now();
    const authContext = (extra && extra.authInfo && extra.authInfo.user) || getAuthContext() || null;
    const callerRole = normalizeRole(authContext?.role);
    if (!isRoleAllowed(callerRole, allowedRoles)) {
      const deniedPayload = {
        status: 'FORBIDDEN',
        statusCode: 403,
        error: 'ForbiddenError',
        message: `Forbidden: role ${callerRole || 'ANONYMOUS'} cannot invoke ${name}.`,
      };
      logger.warn('MCP tool access denied by role scope', { tool: name, userId: authContext?.userId || null, role: callerRole || 'ANONYMOUS' });
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify(deniedPayload) }],
        structuredContent: deniedPayload,
      };
    }
    try {
      const payload = await handler(args || {}, authContext);
      logger.info('MCP tool executed', {
        tool: name,
        userId: authContext?.userId || null,
        role: authContext?.role || 'ANONYMOUS',
        durationMs: Date.now() - started,
        status: payload?.status || 'SUCCESS',
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        structuredContent: payload,
      };
    } catch (err) {
      const statusCode = err.statusCode || 500;
      logger.warn('MCP tool execution failed', {
        tool: name,
        userId: authContext?.userId || null,
        statusCode,
        error: err.message,
      });
      const errorPayload = {
        status: 'ERROR',
        statusCode,
        error: err.name || 'ToolError',
        message: err.message || 'Tool execution failed',
      };
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify(errorPayload) }],
        structuredContent: errorPayload,
      };
    }
  };
}

export function registerAllTools(server, handlers, getAuthContext = () => null, options = {}) {
  const hideDisallowedTools = options.hideDisallowedTools !== false;
  const specs = [
    // Product Tools (public read-only catalog access for all roles)
    ['search_products', 'Search and filter EdKart product catalog with keyword, category, brand, price, rating, discount, stock, and sort.', schemas.searchProductsSchema, ['USER', 'SELLER', 'ADMIN']],
    ['get_product_details', 'Retrieve full details, pricing, active discounts, specifications, stock, and reviews for a single product.', schemas.getProductDetailsSchema, ['USER', 'SELLER', 'ADMIN']],
    ['get_product_categories', 'List all active product categories, subcategories, and brands available in EdKart.', schemas.getProductCategoriesSchema, ['USER', 'SELLER', 'ADMIN']],
    ['get_product_availability', 'Check real-time stock availability and authoritative price for a product.', schemas.getProductAvailabilitySchema, ['USER', 'SELLER', 'ADMIN']],
    ['compare_products', 'Retrieve and compare 2 to 4 products side by side from live catalog data.', schemas.compareProductsSchema, ['USER', 'SELLER', 'ADMIN']],
    ['get_discounted_products', 'List currently active discounted products sorted by highest discount.', schemas.getDiscountedProductsSchema, ['USER', 'SELLER', 'ADMIN']],

    // Cart Tools (customer-scoped)
    ['get_cart', 'Retrieve the authenticated customer shopping cart including selected status and totals.', schemas.getCartSchema, ['USER']],
    ['get_selected_cart_items', 'Retrieve only the selected items ready for checkout in the authenticated customer cart.', schemas.getSelectedCartItemsSchema, ['USER']],
    ['select_cart_items', 'Select or deselect specific items (or all items) in the authenticated customer cart for selective checkout.', schemas.selectCartItemsSchema, ['USER']],
    ['add_to_cart', 'Add a product with specified quantity to the authenticated customer cart.', schemas.addToCartSchema, ['USER']],
    ['update_cart_quantity', 'Update quantity of an item in the authenticated customer cart.', schemas.updateCartQuantitySchema, ['USER']],
    ['remove_from_cart', 'Remove an item from the authenticated customer cart (requires confirmed=true).', schemas.removeFromCartSchema, ['USER']],
    ['clear_cart', 'Remove all items from the authenticated customer cart (requires confirmed=true).', schemas.clearCartSchema, ['USER']],
    ['validate_coupon', 'Validate a promo/coupon code against backend coupon rules and return discount details.', schemas.validateCouponSchema, ['USER']],

    // Wishlist & Composite Tools (customer-scoped)
    ['get_wishlist', 'Retrieve all products saved in the authenticated customer wishlist.', schemas.getWishlistSchema, ['USER']],
    ['add_to_wishlist', 'Save a product to the authenticated customer wishlist.', schemas.addToWishlistSchema, ['USER']],
    ['remove_from_wishlist', 'Remove a product from the authenticated customer wishlist (requires confirmed=true).', schemas.removeFromWishlistSchema, ['USER']],
    ['clear_wishlist', 'Remove all products from the authenticated customer wishlist (requires confirmed=true).', schemas.clearWishlistSchema, ['USER']],
    ['move_wishlist_to_cart', 'Move specific or all products from wishlist into the shopping cart (removes them from wishlist).', schemas.moveWishlistToCartSchema, ['USER']],
    ['copy_wishlist_to_cart', 'Copy specific or all products from wishlist into the shopping cart while keeping them in wishlist.', schemas.copyWishlistToCartSchema, ['USER']],
    ['copy_cart_to_wishlist', 'Atomically copy one or all items from cart into wishlist (verifies cart non-empty).', schemas.copyCartToWishlistSchema, ['USER']],
    ['move_cart_to_wishlist', 'Atomically move one or all items from cart into wishlist and remove them from cart.', schemas.moveCartToWishlistSchema, ['USER']],
    ['move_wishlist_items_to_cart', 'Atomically move one or all wishlist items to cart after verifying live stock.', schemas.moveWishlistItemsToCartSchema, ['USER']],
    ['remove_wishlist_items', 'Atomically remove one, multiple, or all items from the authenticated customer wishlist (requires confirmed=true).', schemas.removeWishlistItemsSchema, ['USER']],
    ['reorder_from_past_order', 'Re-add available items from an owned past order into cart and report stock/price changes.', schemas.reorderFromPastOrderSchema, ['USER']],
    ['checkout_wishlist_items', 'Add/move specified wishlist products into cart, exclusively select them, and return checkout redirect state for /checkout.', schemas.checkoutWishlistItemsSchema, ['USER']],

    // Order Tools (customer-scoped)
    ['get_user_orders', 'Retrieve order history and payment attempts for the authenticated customer.', schemas.getUserOrdersSchema, ['USER']],
    ['get_order_details', 'Retrieve full details of a specific order owned by the authenticated customer.', schemas.getOrderDetailsSchema, ['USER']],
    ['track_order', 'Track fulfillment and payment status of a specific customer order.', schemas.trackOrderSchema, ['USER']],
    ['get_customer_after_sales', 'Retrieve cancellation, return, and refund cases for the authenticated customer.', schemas.getCustomerAfterSalesSchema, ['USER']],
    ['request_order_after_sales', 'Submit an order item cancellation (PROCESSING) or return (DELIVERED within 7 days) request for specific or all order items (requires confirmed=true).', schemas.requestOrderAfterSalesSchema, ['USER']],

    // Seller Tools (seller-scoped)
    ['get_seller_profile', 'Retrieve verified merchant profile for the authenticated seller.', schemas.getSellerProfileSchema, ['SELLER']],
    ['get_seller_products', 'List catalog products owned by the authenticated seller.', schemas.getSellerProductsSchema, ['SELLER']],
    ['get_seller_sales_summary', 'Retrieve verified sales revenue, units sold, profit, and stock analytics for the authenticated seller.', schemas.getSellerSalesSummarySchema, ['SELLER']],
    ['get_seller_orders', 'Retrieve customer orders containing products owned by the authenticated seller.', schemas.getSellerOrdersSchema, ['SELLER']],
    ['get_seller_after_sales', 'Retrieve return and cancellation cases for the authenticated seller.', schemas.getSellerAfterSalesSchema, ['SELLER']],
    ['get_seller_discounts', 'List active, scheduled, expired, and disabled product discounts owned by the authenticated seller.', schemas.getSellerDiscountsSchema, ['SELLER']],
    ['update_seller_stock', 'Update inventory stock level for a seller-owned product (requires confirmed=true).', schemas.updateSellerStockSchema, ['SELLER']],
    ['batch_update_seller_stock', 'Update inventory stock levels (exact value or increase/decrease delta) for multiple seller-owned products in one call (requires confirmed=true).', schemas.batchUpdateSellerStockSchema, ['SELLER']],
    ['create_seller_product', 'Create one or more products owned by the authenticated seller (requires confirmed=true).', schemas.createSellerProductSchema, ['SELLER']],
    ['delete_seller_product', 'Delete or safely archive one or more seller-owned products (requires confirmed=true).', schemas.deleteSellerProductSchema, ['SELLER']],
    ['update_seller_order_status', 'Update delivery status (SHIPPED or DELIVERED) for seller-owned items in an order (requires confirmed=true).', schemas.updateSellerOrderStatusSchema, ['SELLER']],
    ['decide_seller_after_sales', 'Approve or reject a customer cancellation or return request for seller-owned products (requires confirmed=true).', schemas.decideSellerAfterSalesSchema, ['SELLER']],
    ['receive_seller_return', 'Mark an approved return case as received by the seller (requires confirmed=true).', schemas.receiveSellerReturnSchema, ['SELLER']],
    ['create_product_discount', 'Create percentage or fixed-amount seller discount on one or more owned products (requires confirmed=true).', schemas.createProductDiscountSchema, ['SELLER']],
    ['update_product_discount', 'Update an existing seller-owned product discount (requires confirmed=true).', schemas.updateProductDiscountSchema, ['SELLER']],
    ['deactivate_product_discount', 'Deactivate an existing seller-owned product discount (requires confirmed=true).', schemas.deactivateProductDiscountSchema, ['SELLER']],

    // Admin Tools (admin-scoped)
    ['get_admin_analytics', 'Retrieve platform-wide analytics (Admin role only).', schemas.getAdminAnalyticsSchema, ['ADMIN']],
    ['get_admin_orders', 'Retrieve recent platform orders (Admin role only).', schemas.getAdminOrdersSchema, ['ADMIN']],
    ['get_admin_after_sales', 'Retrieve all after-sales cases (Admin role only).', schemas.getAdminAfterSalesSchema, ['ADMIN']],
    ['list_admin_users', 'List all users with order, return/cancel, report counts, and account status (Admin only).', schemas.listAdminUsersSchema, ['ADMIN']],
    ['get_admin_user_details', 'Retrieve full user profile, orders, cancellations, returns, refunds, and reports (Admin only).', schemas.getAdminUserDetailsSchema, ['ADMIN']],
    ['update_admin_user_status', 'Update user status ACTIVE/SUSPENDED/BLOCKED/REMOVED with audit log (Admin only, confirmed=true).', schemas.updateAdminUserStatusSchema, ['ADMIN']],
    ['list_admin_sellers', 'List all sellers with products, revenue, profit, discounts, refunds, reports, and status (Admin only).', schemas.listAdminSellersSchema, ['ADMIN']],
    ['get_admin_seller_details', 'Retrieve full seller profile, products, analytics, orders, discounts, refunds, and reports (Admin only).', schemas.getAdminSellerDetailsSchema, ['ADMIN']],
    ['update_admin_seller_status', 'Update seller status ACTIVE/SUSPENDED/BLOCKED/REMOVED with audit log (Admin only, confirmed=true).', schemas.updateAdminSellerStatusSchema, ['ADMIN']],
    ['list_admin_reports', 'List all two-way user/seller reports with optional status filter (Admin only).', schemas.listAdminReportsSchema, ['ADMIN']],
    ['resolve_admin_report', 'Resolve a report as LEGITIMATE/NOT_LEGITIMATE/RESOLVED/REJECTED/ESCALATED and optionally moderate account (Admin only, confirmed=true).', schemas.resolveAdminReportSchema, ['ADMIN']],

    // Two-way Reporting Tools
    ['report_seller', 'Allow authenticated customer to report a seller with reason and description.', schemas.reportSellerSchema, ['USER']],
    ['report_customer', 'Allow authenticated seller to report a customer with reason and description.', schemas.reportCustomerSchema, ['SELLER']],
  ];

  const callerRole = normalizeRole(getAuthContext()?.role);
  for (const [name, description, schema, allowedRoles] of specs) {
    if (hideDisallowedTools && !isRoleAllowed(callerRole, allowedRoles)) {
      continue;
    }
    server.tool(name, description, schema, wrapTool(name, handlers[name], getAuthContext, allowedRoles));
  }
}
