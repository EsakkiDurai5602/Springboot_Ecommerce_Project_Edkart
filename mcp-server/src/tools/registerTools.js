import * as schemas from '../schemas/toolSchemas.js';
import { logger } from '../utils/logger.js';

function wrapTool(name, handler, getAuthContext) {
  return async (args, extra) => {
    const started = Date.now();
    const authContext = (extra && extra.authInfo && extra.authInfo.user) || getAuthContext() || null;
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

export function registerAllTools(server, handlers, getAuthContext = () => null) {
  const specs = [
    // Product Tools
    ['search_products', 'Search and filter EdKart product catalog with keyword, category, brand, price, rating, discount, stock, and sort.', schemas.searchProductsSchema],
    ['get_product_details', 'Retrieve full details, pricing, active discounts, specifications, stock, and reviews for a single product.', schemas.getProductDetailsSchema],
    ['get_product_categories', 'List all active product categories, subcategories, and brands available in EdKart.', schemas.getProductCategoriesSchema],
    ['get_product_availability', 'Check real-time stock availability and authoritative price for a product.', schemas.getProductAvailabilitySchema],
    ['compare_products', 'Retrieve and compare 2 to 4 products side by side from live catalog data.', schemas.compareProductsSchema],
    ['get_discounted_products', 'List currently active discounted products sorted by highest discount.', schemas.getDiscountedProductsSchema],

    // Cart Tools
    ['get_cart', 'Retrieve the authenticated customer shopping cart including selected status and totals.', schemas.getCartSchema],
    ['get_selected_cart_items', 'Retrieve only the selected items ready for checkout in the authenticated customer cart.', schemas.getSelectedCartItemsSchema],
    ['select_cart_items', 'Select or deselect specific items (or all items) in the authenticated customer cart for selective checkout.', schemas.selectCartItemsSchema],
    ['add_to_cart', 'Add a product with specified quantity to the authenticated customer cart.', schemas.addToCartSchema],
    ['update_cart_quantity', 'Update quantity of an item in the authenticated customer cart.', schemas.updateCartQuantitySchema],
    ['remove_from_cart', 'Remove an item from the authenticated customer cart (requires confirmed=true).', schemas.removeFromCartSchema],
    ['clear_cart', 'Remove all items from the authenticated customer cart (requires confirmed=true).', schemas.clearCartSchema],
    ['validate_coupon', 'Validate a promo/coupon code against backend coupon rules and return discount details.', schemas.validateCouponSchema],

    // Wishlist Tools
    ['get_wishlist', 'Retrieve all products saved in the authenticated customer wishlist.', schemas.getWishlistSchema],
    ['add_to_wishlist', 'Save a product to the authenticated customer wishlist.', schemas.addToWishlistSchema],
    ['remove_from_wishlist', 'Remove a product from the authenticated customer wishlist (requires confirmed=true).', schemas.removeFromWishlistSchema],
    ['clear_wishlist', 'Remove all products from the authenticated customer wishlist (requires confirmed=true).', schemas.clearWishlistSchema],
    ['move_wishlist_to_cart', 'Move specific or all products from wishlist into the shopping cart (removes them from wishlist).', schemas.moveWishlistToCartSchema],
    ['copy_wishlist_to_cart', 'Copy specific or all products from wishlist into the shopping cart while keeping them in wishlist.', schemas.copyWishlistToCartSchema],
    ['checkout_wishlist_items', 'Add/move specified wishlist products into cart, exclusively select them, and return checkout redirect state for /checkout.', schemas.checkoutWishlistItemsSchema],

    // Order Tools
    ['get_user_orders', 'Retrieve order history and payment attempts for the authenticated customer.', schemas.getUserOrdersSchema],
    ['get_order_details', 'Retrieve full details of a specific order owned by the authenticated customer.', schemas.getOrderDetailsSchema],
    ['track_order', 'Track fulfillment and payment status of a specific customer order.', schemas.trackOrderSchema],
    ['get_customer_after_sales', 'Retrieve cancellation, return, and refund cases for the authenticated customer.', schemas.getCustomerAfterSalesSchema],
    ['request_order_after_sales', 'Submit an order item cancellation (PROCESSING) or return (DELIVERED within 7 days) request for specific or all order items (requires confirmed=true).', schemas.requestOrderAfterSalesSchema],

    // Seller Tools
    ['get_seller_profile', 'Retrieve verified merchant profile for the authenticated seller.', schemas.getSellerProfileSchema],
    ['get_seller_products', 'List catalog products owned by the authenticated seller.', schemas.getSellerProductsSchema],
    ['get_seller_sales_summary', 'Retrieve verified sales revenue, units sold, profit, and stock analytics for the authenticated seller.', schemas.getSellerSalesSummarySchema],
    ['get_seller_orders', 'Retrieve customer orders containing products owned by the authenticated seller.', schemas.getSellerOrdersSchema],
    ['get_seller_after_sales', 'Retrieve return and cancellation cases for the authenticated seller.', schemas.getSellerAfterSalesSchema],
    ['get_seller_discounts', 'List active, scheduled, expired, and disabled product discounts owned by the authenticated seller.', schemas.getSellerDiscountsSchema],
    ['update_seller_stock', 'Update inventory stock level for a seller-owned product (requires confirmed=true).', schemas.updateSellerStockSchema],
    ['batch_update_seller_stock', 'Update inventory stock levels (exact value or increase/decrease delta) for multiple seller-owned products in one call (requires confirmed=true).', schemas.batchUpdateSellerStockSchema],
    ['create_seller_product', 'Create one or more products owned by the authenticated seller (requires confirmed=true).', schemas.createSellerProductSchema],
    ['delete_seller_product', 'Delete or safely archive one or more seller-owned products (requires confirmed=true).', schemas.deleteSellerProductSchema],
    ['update_seller_order_status', 'Update delivery status (SHIPPED or DELIVERED) for seller-owned items in an order (requires confirmed=true).', schemas.updateSellerOrderStatusSchema],
    ['decide_seller_after_sales', 'Approve or reject a customer cancellation or return request for seller-owned products (requires confirmed=true).', schemas.decideSellerAfterSalesSchema],
    ['receive_seller_return', 'Mark an approved return case as received by the seller (requires confirmed=true).', schemas.receiveSellerReturnSchema],
    ['create_product_discount', 'Create percentage or fixed-amount seller discount on one or more owned products (requires confirmed=true).', schemas.createProductDiscountSchema],
    ['update_product_discount', 'Update an existing seller-owned product discount (requires confirmed=true).', schemas.updateProductDiscountSchema],
    ['deactivate_product_discount', 'Deactivate an existing seller-owned product discount (requires confirmed=true).', schemas.deactivateProductDiscountSchema],

    // Admin Tools
    ['get_admin_analytics', 'Retrieve platform-wide analytics (Admin role only).', schemas.getAdminAnalyticsSchema],
    ['get_admin_orders', 'Retrieve recent platform orders (Admin role only).', schemas.getAdminOrdersSchema],
    ['get_admin_after_sales', 'Retrieve all after-sales cases (Admin role only).', schemas.getAdminAfterSalesSchema],
    ['list_admin_users', 'List all users with order, return/cancel, report counts, and account status (Admin only).', schemas.listAdminUsersSchema],
    ['get_admin_user_details', 'Retrieve full user profile, orders, cancellations, returns, refunds, and reports (Admin only).', schemas.getAdminUserDetailsSchema],
    ['update_admin_user_status', 'Update user status ACTIVE/SUSPENDED/BLOCKED/REMOVED with audit log (Admin only, confirmed=true).', schemas.updateAdminUserStatusSchema],
    ['list_admin_sellers', 'List all sellers with products, revenue, profit, discounts, refunds, reports, and status (Admin only).', schemas.listAdminSellersSchema],
    ['get_admin_seller_details', 'Retrieve full seller profile, products, analytics, orders, discounts, refunds, and reports (Admin only).', schemas.getAdminSellerDetailsSchema],
    ['update_admin_seller_status', 'Update seller status ACTIVE/SUSPENDED/BLOCKED/REMOVED with audit log (Admin only, confirmed=true).', schemas.updateAdminSellerStatusSchema],
    ['list_admin_reports', 'List all two-way user/seller reports with optional status filter (Admin only).', schemas.listAdminReportsSchema],
    ['resolve_admin_report', 'Resolve a report as LEGITIMATE/NOT_LEGITIMATE/RESOLVED/REJECTED/ESCALATED and optionally moderate account (Admin only, confirmed=true).', schemas.resolveAdminReportSchema],
    ['report_seller', 'Allow authenticated customer to report a seller with reason and description.', schemas.reportSellerSchema],
    ['report_customer', 'Allow authenticated seller to report a customer with reason and description.', schemas.reportCustomerSchema],
  ];

  for (const [name, description, schema] of specs) {
    server.tool(name, description, schema, wrapTool(name, handlers[name], getAuthContext));
  }
}
