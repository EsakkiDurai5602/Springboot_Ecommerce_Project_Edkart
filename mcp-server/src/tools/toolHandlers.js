import {
  requireAdminContext,
  requireCustomerContext,
  requireSellerContext,
} from '../auth/serviceAuth.js';
import { assertNonNegativeInt, assertPositiveInt, sanitizeText, ValidationError } from '../validation/inputValidator.js';

function confirmationRequired(action, preview, message) {
  return {
    status: 'CONFIRMATION_REQUIRED',
    requiresConfirmation: true,
    action,
    preview,
    message,
  };
}

export function createToolHandlers(backendClient) {
  return {
    // ================= PRODUCT TOOLS (PUBLIC / READ-ONLY) =================
    async search_products(args) {
      const params = {
        keyword: sanitizeText(args.keyword, 'keyword', 150),
        category: sanitizeText(args.category, 'category', 100),
        subcategory: sanitizeText(args.subcategory, 'subcategory', 100),
        brand: sanitizeText(args.brand, 'brand', 100),
        minPrice: args.minPrice,
        maxPrice: args.maxPrice,
        ratings: args.minRating,
        minDiscount: args.minDiscount,
        discountedOnly: args.discountedOnly,
        inStock: args.inStockOnly,
        sortBy: args.sortBy || 'featured',
        page: args.page ?? 0,
        size: args.size ?? 12,
      };
      const result = await backendClient.searchProducts(params);
      return {
        status: 'SUCCESS',
        products: result.products || [],
        totalElements: result.totalElements ?? (result.products || []).length,
        facets: result.facets || {},
      };
    },

    async get_product_details(args) {
      const id = assertPositiveInt(args.productId, 'productId');
      const product = await backendClient.getProductById(id);
      return { status: 'SUCCESS', product };
    },

    async get_product_categories() {
      const facets = await backendClient.getCatalogFacets();
      return {
        status: 'SUCCESS',
        categories: facets.categories || [],
        subcategories: facets.subcategories || [],
        brands: facets.brands || [],
      };
    },

    async get_product_availability(args) {
      const id = assertPositiveInt(args.productId, 'productId');
      const product = await backendClient.getProductById(id);
      const stock = Number(product.stock || 0);
      return {
        status: 'SUCCESS',
        productId: product.id,
        name: product.name,
        inStock: stock > 0 && String(product.status || '').toUpperCase() !== 'INACTIVE',
        stock,
        productStatus: product.status,
        price: product.price,
        originalPrice: product.originalPrice,
        discountPercent: product.discountPercent || 0,
      };
    },

    async compare_products(args) {
      const ids = Array.isArray(args.productIds) ? [...new Set(args.productIds.map((id) => assertPositiveInt(id, 'productId')))] : [];
      if (ids.length < 2) {
        throw new ValidationError('Provide at least 2 distinct product IDs to compare.');
      }
      const products = await Promise.all(ids.map((id) => backendClient.getProductById(id)));
      return {
        status: 'SUCCESS',
        count: products.length,
        products,
      };
    },

    async get_discounted_products(args) {
      const all = await backendClient.getDiscountedProducts();
      const cat = sanitizeText(args.category, 'category', 100);
      let list = Array.isArray(all) ? all : [];
      if (cat && cat.toLowerCase() !== 'all') {
        list = list.filter((p) => String(p.category || '').toLowerCase() === cat.toLowerCase());
      }
      const limit = args.limit ? Math.min(Number(args.limit), 30) : 10;
      return {
        status: 'SUCCESS',
        count: list.slice(0, limit).length,
        products: list.slice(0, limit),
      };
    },

    // ================= CART TOOLS (CUSTOMER-SCOPED) =================
    async get_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const cart = await backendClient.getCart(userId);
      return { status: 'SUCCESS', cart };
    },

    async get_selected_cart_items(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const cart = await backendClient.getSelectedCart(userId);
      return { status: 'SUCCESS', cart };
    },

    async select_cart_items(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const selected = args.selected !== false;
      const exclusive = Boolean(args.exclusive);
      const ids = Array.isArray(args.cartItemIds)
        ? [...new Set(args.cartItemIds.map((id) => assertPositiveInt(id, 'cartItemId')))]
        : [];

      let cart = null;
      if (exclusive) {
        cart = await backendClient.selectAllCart(userId, false);
      }
      if (ids.length > 0) {
        for (const itemId of ids) {
          cart = await backendClient.selectCartItem(userId, itemId, selected);
        }
      } else if (!exclusive) {
        cart = await backendClient.selectAllCart(userId, selected);
      }
      if (!cart) {
        cart = await backendClient.getCart(userId);
      }
      const selectedCart = await backendClient.getSelectedCart(userId);
      return { status: 'SUCCESS', cart, selectedCart };
    },

    async add_to_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = assertPositiveInt(args.productId, 'productId');
      const quantity = assertPositiveInt(args.quantity ?? 1, 'quantity');
      const cart = await backendClient.addToCart(userId, productId, quantity);
      return { status: 'SUCCESS', addedQuantity: quantity, cart };
    },

    async update_cart_quantity(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const itemId = assertPositiveInt(args.cartItemId, 'cartItemId');
      const quantity = assertNonNegativeInt(args.quantity, 'quantity');
      const cart = await backendClient.updateCartQuantity(userId, itemId, quantity);
      return { status: 'SUCCESS', cart };
    },

    async remove_from_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const itemId = assertPositiveInt(args.cartItemId, 'cartItemId');
      if (!args.confirmed) {
        return confirmationRequired(
          'remove_from_cart',
          { userId, cartItemId: itemId },
          'Please confirm removing this item from your shopping cart.'
        );
      }
      const cart = await backendClient.removeFromCart(userId, itemId);
      return { status: 'SUCCESS', cart };
    },

    async clear_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      if (!args.confirmed) {
        return confirmationRequired(
          'clear_cart',
          { userId },
          'Please confirm clearing all items from your shopping cart.'
        );
      }
      const cart = await backendClient.clearCart(userId);
      return { status: 'SUCCESS', cart };
    },

    // ================= WISHLIST TOOLS (CUSTOMER-SCOPED) =================
    async get_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const wishlist = await backendClient.getWishlist(userId);
      return { status: 'SUCCESS', wishlist };
    },

    async add_to_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = assertPositiveInt(args.productId, 'productId');
      const wishlist = await backendClient.addToWishlist(userId, productId);
      return { status: 'SUCCESS', productId, wishlist };
    },

    async remove_from_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = assertPositiveInt(args.productId, 'productId');
      if (!args.confirmed) {
        return confirmationRequired(
          'remove_from_wishlist',
          { userId, productId },
          'Please confirm removing this item from your wishlist.'
        );
      }
      const wishlist = await backendClient.removeFromWishlist(userId, productId);
      return { status: 'SUCCESS', productId, wishlist };
    },

    async clear_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      if (!args.confirmed) {
        return confirmationRequired(
          'clear_wishlist',
          { userId },
          'Please confirm clearing all items from your wishlist.'
        );
      }
      const wishlist = await backendClient.clearWishlist(userId);
      return { status: 'SUCCESS', wishlist };
    },

    async move_wishlist_to_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const qty = assertPositiveInt(args.quantity ?? 1, 'quantity');
      const currentWishlist = await backendClient.getWishlist(userId);
      const items = Array.isArray(currentWishlist?.items) ? currentWishlist.items : [];
      const targetIds = args.all
        ? items.map((it) => Number(it.productId ?? it.id)).filter((id) => id > 0)
        : [...new Set((args.productIds || []).map((id) => assertPositiveInt(id, 'productId')))];

      if (targetIds.length === 0) {
        return {
          status: 'NOT_FOUND',
          message: 'No matching wishlist items found to move to cart.',
          wishlist: currentWishlist,
        };
      }

      let lastResult = null;
      const movedProductIds = [];
      for (const productId of targetIds) {
        lastResult = await backendClient.moveWishlistToCart(userId, productId, qty);
        movedProductIds.push(productId);
      }
      return {
        status: 'SUCCESS',
        action: 'MOVED_TO_CART',
        movedProductIds,
        wishlist: lastResult?.wishlist || (await backendClient.getWishlist(userId)),
        cart: lastResult?.cart || (await backendClient.getCart(userId)),
      };
    },

    async copy_wishlist_to_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const qty = assertPositiveInt(args.quantity ?? 1, 'quantity');
      const currentWishlist = await backendClient.getWishlist(userId);
      const items = Array.isArray(currentWishlist?.items) ? currentWishlist.items : [];
      const targetIds = args.all
        ? items.map((it) => Number(it.productId ?? it.id)).filter((id) => id > 0)
        : [...new Set((args.productIds || []).map((id) => assertPositiveInt(id, 'productId')))];

      if (targetIds.length === 0) {
        return {
          status: 'NOT_FOUND',
          message: 'No matching wishlist items found to copy to cart.',
          wishlist: currentWishlist,
        };
      }

      let lastResult = null;
      const copiedProductIds = [];
      for (const productId of targetIds) {
        lastResult = await backendClient.copyWishlistToCart(userId, productId, qty);
        copiedProductIds.push(productId);
      }
      return {
        status: 'SUCCESS',
        action: 'COPIED_TO_CART',
        copiedProductIds,
        wishlist: lastResult?.wishlist || (await backendClient.getWishlist(userId)),
        cart: lastResult?.cart || (await backendClient.getCart(userId)),
      };
    },

    async checkout_wishlist_items(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const qty = assertPositiveInt(args.quantity ?? 1, 'quantity');
      const removeFromWishlist = Boolean(args.removeFromWishlist);
      const currentWishlist = await backendClient.getWishlist(userId);
      const wishlistItems = Array.isArray(currentWishlist?.items) ? currentWishlist.items : [];
      const targetProductIds = args.all
        ? wishlistItems.map((it) => Number(it.productId ?? it.id)).filter((id) => id > 0)
        : [...new Set((args.productIds || []).map((id) => assertPositiveInt(id, 'productId')))];

      if (targetProductIds.length === 0) {
        return {
          status: 'NOT_FOUND',
          message: 'No matching wishlist items found for checkout.',
          wishlist: currentWishlist,
        };
      }

      let latestWishlist = currentWishlist;
      let latestCart = await backendClient.getCart(userId);
      const targetIdSet = new Set(targetProductIds.map((id) => String(id)));

      for (const productId of targetProductIds) {
        const res = removeFromWishlist
          ? await backendClient.moveWishlistToCart(userId, productId, qty)
          : await backendClient.copyWishlistToCart(userId, productId, qty);
        if (res?.wishlist) latestWishlist = res.wishlist;
        if (res?.cart) latestCart = res.cart;
      }

      // Exclusively select the requested wishlist products in cart for /checkout
      const cartItems = Array.isArray(latestCart?.items) ? latestCart.items : [];
      const cartItemIdsToSelect = cartItems
        .filter((it) => targetIdSet.has(String(it.productId)))
        .map((it) => Number(it.id))
        .filter((id) => id > 0);

      await backendClient.selectAllCart(userId, false);
      for (const cartItemId of cartItemIdsToSelect) {
        latestCart = await backendClient.selectCartItem(userId, cartItemId, true);
      }
      const selectedCart = await backendClient.getSelectedCart(userId);
      const selectedItems = (selectedCart?.items || []).filter((it) => it.selected !== false);

      return {
        status: 'SUCCESS',
        action: 'REDIRECT_CHECKOUT',
        redirectUrl: '/checkout',
        source: 'WISHLIST',
        removeFromWishlist,
        selectedItems,
        wishlist: latestWishlist,
        cart: latestCart,
        selectedCart,
      };
    },

    async validate_coupon(args) {
      const code = sanitizeText(args.code, 'code', 40).toUpperCase();
      const subtotal = Number(args.subtotal || 0);
      const result = await backendClient.validateCoupon(code, subtotal);
      return { status: 'SUCCESS', coupon: result };
    },

    // ================= ORDER TOOLS (CUSTOMER-SCOPED) =================
    async get_user_orders(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const [orders, paymentAttempts] = await Promise.all([
        backendClient.getUserOrders(userId),
        backendClient.getUserPaymentAttempts(userId),
      ]);
      return {
        status: 'SUCCESS',
        ordersCount: Array.isArray(orders) ? orders.length : 0,
        orders: Array.isArray(orders) ? orders.slice(0, 15) : [],
        paymentAttempts: Array.isArray(paymentAttempts) ? paymentAttempts.slice(0, 10) : [],
      };
    },

    async get_order_details(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const orderNo = sanitizeText(args.orderNo, 'orderNo', 64);
      const order = await backendClient.getOrderDetails(userId, orderNo);
      return { status: 'SUCCESS', order };
    },

    async track_order(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const orderNo = sanitizeText(args.orderNo, 'orderNo', 64);
      const order = await backendClient.getOrderDetails(userId, orderNo);
      return {
        status: 'SUCCESS',
        orderNo: order.orderNo,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
        items: order.orderItem || [],
        order,
      };
    },

    async get_customer_after_sales(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const cases = await backendClient.getCustomerAfterSales(userId);
      return {
        status: 'SUCCESS',
        casesCount: Array.isArray(cases) ? cases.length : 0,
        cases: Array.isArray(cases) ? cases : [],
      };
    },

    async request_order_after_sales(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const orderNo = sanitizeText(args.orderNo, 'orderNo', 64);
      const caseType = args.caseType;
      const reasonCode = sanitizeText(args.reasonCode || 'CUSTOMER_REQUEST', 'reasonCode', 100);
      const customerNote = args.customerNote ? sanitizeText(args.customerNote, 'customerNote', 400) : undefined;
      const items = (args.items || []).map((it) => ({
        orderItemId: assertPositiveInt(it.orderItemId, 'orderItemId'),
        quantity: assertPositiveInt(it.quantity, 'quantity'),
      }));
      if (items.length === 0) {
        throw new ValidationError('At least one order item must be specified.');
      }
      if (!args.confirmed) {
        return confirmationRequired(
          'request_order_after_sales',
          { userId, orderNo, caseType, itemCount: items.length },
          `Please confirm submitting this ${caseType.toLowerCase()} request for order ${orderNo}.`
        );
      }
      const cases = await backendClient.requestCustomerAfterSales(userId, {
        orderNo,
        caseType,
        reasonCode,
        customerNote,
        items,
      });
      return {
        status: 'SUCCESS',
        casesCount: Array.isArray(cases) ? cases.length : 0,
        cases: Array.isArray(cases) ? cases : [],
      };
    },

    // ================= SELLER TOOLS (SELLER-SCOPED + OWNERSHIP) =================
    async get_seller_profile(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const profile = await backendClient.getSellerProfile(sellerId);
      return { status: 'SUCCESS', profile };
    },

    async get_seller_products(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const products = await backendClient.getSellerProducts(sellerId);
      return {
        status: 'SUCCESS',
        productsCount: Array.isArray(products) ? products.length : 0,
        products: Array.isArray(products) ? products : [],
      };
    },

    async get_seller_sales_summary(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const analytics = await backendClient.getSellerSalesSummary(sellerId, args.period || 'ALL_TIME');
      return { status: 'SUCCESS', analytics };
    },

    async get_seller_orders(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const orders = await backendClient.getSellerOrders(sellerId);
      return {
        status: 'SUCCESS',
        ordersCount: Array.isArray(orders) ? orders.length : 0,
        orders: Array.isArray(orders) ? orders : [],
      };
    },

    async get_seller_after_sales(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const cases = await backendClient.getSellerAfterSales(sellerId);
      return {
        status: 'SUCCESS',
        casesCount: Array.isArray(cases) ? cases.length : 0,
        cases: Array.isArray(cases) ? cases : [],
      };
    },

    async get_seller_discounts(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const discounts = await backendClient.getSellerDiscounts(sellerId, args.status);
      return {
        status: 'SUCCESS',
        discountsCount: Array.isArray(discounts) ? discounts.length : 0,
        discounts: Array.isArray(discounts) ? discounts : [],
      };
    },

    async update_seller_stock(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const productId = assertPositiveInt(args.productId, 'productId');
      const stock = assertNonNegativeInt(args.stock, 'stock');
      if (!args.confirmed) {
        return confirmationRequired(
          'update_seller_stock',
          { sellerId, productId, newStock: stock },
          `Confirm updating stock of product #${productId} to ${stock} units.`
        );
      }
      const product = await backendClient.updateSellerStock(sellerId, productId, stock);
      return { status: 'SUCCESS', product };
    },

    async batch_update_seller_stock(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const updates = Array.isArray(args.updates) ? args.updates : [];
      if (updates.length === 0) {
        throw new ValidationError('Provide at least one stock update.');
      }
      if (!args.confirmed) {
        return confirmationRequired(
          'batch_update_seller_stock',
          { sellerId, count: updates.length, updates },
          `Confirm updating stock for ${updates.length} product(s).`
        );
      }
      const sellerProducts = await backendClient.getSellerProducts(sellerId);
      const byId = new Map((Array.isArray(sellerProducts) ? sellerProducts : []).map((p) => [Number(p.id), p]));
      const updatedProducts = [];
      for (const upd of updates) {
        const productId = assertPositiveInt(upd.productId, 'productId');
        const current = byId.get(productId);
        if (!current) {
          throw new ValidationError(`Product #${productId} does not belong to your store.`);
        }
        const nextStock =
          upd.stock !== undefined
            ? assertNonNegativeInt(upd.stock, 'stock')
            : Math.max(0, Number(current.stock || 0) + Number(upd.delta || 0));
        const res = await backendClient.updateSellerStock(sellerId, productId, nextStock);
        updatedProducts.push(res);
      }
      return { status: 'SUCCESS', updatedCount: updatedProducts.length, products: updatedProducts };
    },

    async create_seller_product(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const list = Array.isArray(args.products) ? args.products : [];
      if (list.length === 0) {
        throw new ValidationError('Provide at least one product to create.');
      }
      if (!args.confirmed) {
        return confirmationRequired(
          'create_seller_product',
          { sellerId, count: list.length },
          `Confirm adding ${list.length} product(s) to your store.`
        );
      }
      const created = [];
      for (const prod of list) {
        const res = await backendClient.createSellerProduct(sellerId, prod);
        created.push(res);
      }
      return { status: 'SUCCESS', createdCount: created.length, products: created };
    },

    async delete_seller_product(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const productIds = [...new Set((args.productIds || []).map((id) => assertPositiveInt(id, 'productId')))];
      if (productIds.length === 0) {
        throw new ValidationError('Provide at least one productId to delete.');
      }
      if (!args.confirmed) {
        return confirmationRequired(
          'delete_seller_product',
          { sellerId, productIds },
          `Confirm deleting ${productIds.length} product(s) from your store.`
        );
      }
      const results = [];
      for (const pid of productIds) {
        const res = await backendClient.deleteSellerProduct(sellerId, pid);
        results.push(res);
      }
      return { status: 'SUCCESS', deletedCount: results.length, results };
    },

    async update_seller_order_status(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const orderNo = sanitizeText(args.orderNo, 'orderNo', 64);
      const status = String(args.status || '').toUpperCase();
      if (!args.confirmed) {
        return confirmationRequired(
          'update_seller_order_status',
          { sellerId, orderNo, status },
          `Confirm marking order ${orderNo} as ${status}.`
        );
      }
      const order = await backendClient.updateSellerOrderStatus(sellerId, orderNo, status);
      return { status: 'SUCCESS', order };
    },

    async decide_seller_after_sales(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const caseId = assertPositiveInt(args.caseId, 'caseId');
      const decision = String(args.decision || '').toUpperCase();
      const approved = decision === 'APPROVE' || decision === 'APPROVED';
      if (!args.confirmed) {
        return confirmationRequired(
          'decide_seller_after_sales',
          { sellerId, caseId, decision },
          `Confirm ${decision.toLowerCase()}ing after-sales case #${caseId}.`
        );
      }
      const result = await backendClient.decideSellerAfterSales(sellerId, caseId, {
        approved,
        note: args.note || '',
      });
      return { status: 'SUCCESS', case: result };
    },

    async receive_seller_return(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const caseId = assertPositiveInt(args.caseId, 'caseId');
      const restock = args.restock !== undefined ? Boolean(args.restock) : true;
      if (!args.confirmed) {
        return confirmationRequired(
          'receive_seller_return',
          { sellerId, caseId, restock },
          `Confirm marking return case #${caseId} as received (restock=${restock}).`
        );
      }
      const result = await backendClient.receiveSellerReturn(sellerId, caseId, {
        restock,
        note: args.note || '',
      });
      return { status: 'SUCCESS', case: result };
    },

    async deactivate_product_discount(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const discountId = assertPositiveInt(args.discountId, 'discountId');
      if (!args.confirmed) {
        return confirmationRequired(
          'deactivate_product_discount',
          { sellerId, discountId },
          `Confirm deactivating discount #${discountId}.`
        );
      }
      const discount = await backendClient.deactivateProductDiscount(sellerId, discountId);
      return { status: 'SUCCESS', discount };
    },

    async create_product_discount(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const name = sanitizeText(args.name, 'name', 180);
      if (!args.productId && (!args.productIds || args.productIds.length === 0)) {
        throw new ValidationError('Provide productId or productIds to create a discount.');
      }
      if (!args.confirmed) {
        return confirmationRequired(
          'create_product_discount',
          {
            sellerId,
            productId: args.productId,
            productIds: args.productIds,
            name,
            discountType: args.discountType,
            discountValue: args.discountValue,
            startDate: args.startDate,
            endDate: args.endDate,
          },
          `Confirm creating ${args.discountType} discount "${name}" (${args.discountValue}).`
        );
      }
      const discounts = await backendClient.createProductDiscount(sellerId, {
        productId: args.productId,
        productIds: args.productIds,
        name,
        discountType: args.discountType,
        discountValue: args.discountValue,
        startDate: args.startDate,
        endDate: args.endDate,
        active: args.active ?? true,
      });
      return { status: 'SUCCESS', discounts };
    },

    async update_product_discount(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const discountId = assertPositiveInt(args.discountId, 'discountId');
      const name = sanitizeText(args.name, 'name', 180);
      if (!args.confirmed) {
        return confirmationRequired(
          'update_product_discount',
          {
            sellerId,
            discountId,
            name,
            discountType: args.discountType,
            discountValue: args.discountValue,
            startDate: args.startDate,
            endDate: args.endDate,
            active: args.active ?? true,
          },
          `Confirm updating seller discount #${discountId} ("${name}").`
        );
      }
      const discount = await backendClient.updateProductDiscount(sellerId, discountId, {
        name,
        discountType: args.discountType,
        discountValue: args.discountValue,
        startDate: args.startDate,
        endDate: args.endDate,
        active: args.active ?? true,
      });
      return { status: 'SUCCESS', discount };
    },

    // ================= ADMIN TOOLS (ADMIN-SCOPED) =================
    async get_admin_analytics(_args, authContext) {
      requireAdminContext(authContext);
      const analytics = await backendClient.getAdminAnalytics();
      return { status: 'SUCCESS', analytics };
    },

    async get_admin_orders(_args, authContext) {
      requireAdminContext(authContext);
      const orders = await backendClient.getAdminOrders();
      return {
        status: 'SUCCESS',
        ordersCount: Array.isArray(orders) ? orders.length : 0,
        orders: Array.isArray(orders) ? orders.slice(0, 20) : [],
      };
    },

    async get_admin_after_sales(_args, authContext) {
      requireAdminContext(authContext);
      const cases = await backendClient.getAdminAfterSales();
      return {
        status: 'SUCCESS',
        casesCount: Array.isArray(cases) ? cases.length : 0,
        cases: Array.isArray(cases) ? cases : [],
      };
    },

    async list_admin_users(args, authContext) {
      requireAdminContext(authContext);
      const users = await backendClient.getAdminUsersSummary(args.q, args.status);
      return { status: 'SUCCESS', count: Array.isArray(users) ? users.length : 0, users: users || [] };
    },

    async get_admin_user_details(args, authContext) {
      requireAdminContext(authContext);
      const userId = assertPositiveInt(args.userId, 'userId');
      const details = await backendClient.getAdminUserDetails(userId);
      return { status: 'SUCCESS', user: details };
    },

    async update_admin_user_status(args, authContext) {
      const admin = requireAdminContext(authContext);
      const userId = assertPositiveInt(args.userId, 'userId');
      const nextStatus = String(args.status || '').toUpperCase();
      if (!args.confirmed) {
        return confirmationRequired(
          'update_admin_user_status',
          { userId, status: nextStatus },
          `Confirm changing user #${userId} status to ${nextStatus}.`
        );
      }
      const result = await backendClient.updateAdminUserStatus(admin.userId, userId, nextStatus, args.reason || '');
      return { status: 'SUCCESS', result };
    },

    async list_admin_sellers(args, authContext) {
      requireAdminContext(authContext);
      const sellers = await backendClient.getAdminSellersSummary(args.q, args.status);
      return { status: 'SUCCESS', count: Array.isArray(sellers) ? sellers.length : 0, sellers: sellers || [] };
    },

    async get_admin_seller_details(args, authContext) {
      requireAdminContext(authContext);
      const sellerId = assertPositiveInt(args.sellerId, 'sellerId');
      const details = await backendClient.getAdminSellerDetails(sellerId);
      return { status: 'SUCCESS', seller: details };
    },

    async update_admin_seller_status(args, authContext) {
      const admin = requireAdminContext(authContext);
      const sellerId = assertPositiveInt(args.sellerId, 'sellerId');
      const nextStatus = String(args.status || '').toUpperCase();
      if (!args.confirmed) {
        return confirmationRequired(
          'update_admin_seller_status',
          { sellerId, status: nextStatus },
          `Confirm changing seller #${sellerId} status to ${nextStatus}.`
        );
      }
      const result = await backendClient.updateAdminSellerStatus(admin.userId, sellerId, nextStatus, args.reason || '');
      return { status: 'SUCCESS', result };
    },

    async list_admin_reports(args, authContext) {
      requireAdminContext(authContext);
      const reports = await backendClient.getAdminReports(args.status);
      return { status: 'SUCCESS', count: Array.isArray(reports) ? reports.length : 0, reports: reports || [] };
    },

    async resolve_admin_report(args, authContext) {
      const admin = requireAdminContext(authContext);
      const reportId = assertPositiveInt(args.reportId, 'reportId');
      if (!args.confirmed) {
        return confirmationRequired(
          'resolve_admin_report',
          { reportId, status: args.status, accountAction: args.accountAction || 'NONE' },
          `Confirm resolving report #${reportId} as ${args.status} (account action: ${args.accountAction || 'NONE'}).`
        );
      }
      const report = await backendClient.resolveAdminReport(admin.userId, reportId, {
        status: args.status,
        accountAction: args.accountAction || 'NONE',
        adminNote: args.adminNote || '',
      });
      return { status: 'SUCCESS', report };
    },

    async report_seller(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const sellerId = assertPositiveInt(args.sellerId, 'sellerId');
      const report = await backendClient.userReportSeller(userId, {
        sellerId,
        reasonCode: args.reasonCode || 'OTHER',
        severity: args.severity || 'MEDIUM',
        description: args.description || '',
      });
      return { status: 'SUCCESS', report };
    },

    async report_customer(args, authContext) {
      const sellerId = requireSellerContext(authContext, args.sellerId);
      const targetUserId = assertPositiveInt(args.targetUserId, 'targetUserId');
      const report = await backendClient.sellerReportUser(sellerId, {
        userId: targetUserId,
        reasonCode: args.reasonCode || 'OTHER',
        severity: args.severity || 'MEDIUM',
        description: args.description || '',
      });
      return { status: 'SUCCESS', report };
    },

    // ================= ATOMIC COMPOSITE TOOLS (CUSTOMER-SCOPED) =================
    async copy_cart_to_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = args.productId != null ? assertPositiveInt(args.productId, 'productId') : null;
      const productIds = Array.isArray(args.productIds)
        ? [...new Set(args.productIds.map((id) => assertPositiveInt(id, 'productId')))]
        : null;
      return backendClient.copyCartToWishlist(userId, productId, Boolean(args.all), productIds);
    },

    async move_cart_to_wishlist(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = args.productId != null ? assertPositiveInt(args.productId, 'productId') : null;
      const productIds = Array.isArray(args.productIds)
        ? [...new Set(args.productIds.map((id) => assertPositiveInt(id, 'productId')))]
        : null;
      return backendClient.moveCartToWishlist(userId, productId, Boolean(args.all), productIds);
    },

    async move_wishlist_items_to_cart(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productId = args.productId != null ? assertPositiveInt(args.productId, 'productId') : null;
      const productIds = Array.isArray(args.productIds)
        ? [...new Set(args.productIds.map((id) => assertPositiveInt(id, 'productId')))]
        : null;
      const qty = assertPositiveInt(args.quantity ?? 1, 'quantity');
      return backendClient.moveWishlistItemsToCart(userId, productId, Boolean(args.all), qty, productIds);
    },

    async remove_wishlist_items(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const productIds = Array.isArray(args.productIds)
        ? [...new Set(args.productIds.map((id) => assertPositiveInt(id, 'productId')))]
        : null;
      if (!args.confirmed) {
        return confirmationRequired(
          'remove_wishlist_items',
          { userId, productIds, all: Boolean(args.all) },
          'Please confirm removing the selected item(s) from your wishlist.'
        );
      }
      return backendClient.removeWishlistItems(userId, productIds, Boolean(args.all));
    },

    async reorder_from_past_order(args, authContext) {
      const userId = requireCustomerContext(authContext, args.userId);
      const orderNo = sanitizeText(args.orderNo, 'orderNo', 60);
      if (!orderNo) {
        throw new ValidationError('orderNo is required.');
      }
      return backendClient.reorderFromPastOrder(userId, orderNo);
    },
  };
}
