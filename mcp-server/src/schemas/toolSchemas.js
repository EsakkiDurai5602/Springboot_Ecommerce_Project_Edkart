import { z } from 'zod';

export const searchProductsSchema = {
  keyword: z.string().max(150).optional().describe('Search keyword matching product name, brand, category, or specs'),
  category: z.string().max(100).optional().describe('Product category filter (e.g., Smartphones, Laptops, Headphones)'),
  subcategory: z.string().max(100).optional().describe('Subcategory filter'),
  brand: z.string().max(100).optional().describe('Brand filter (e.g., Apple, Samsung, Sony)'),
  minPrice: z.number().nonnegative().optional().describe('Minimum price in INR'),
  maxPrice: z.number().positive().optional().describe('Maximum price in INR'),
  minRating: z.number().min(0).max(5).optional().describe('Minimum customer star rating (0 to 5)'),
  minDiscount: z.number().min(0).max(90).optional().describe('Minimum active discount percentage'),
  discountedOnly: z.boolean().optional().describe('Return only products with an active seller discount'),
  inStockOnly: z.boolean().optional().describe('Return only products with stock > 0'),
  sortBy: z.enum(['featured', 'price_asc', 'price_desc', 'rating', 'newest', 'popularity', 'highest_discount']).optional(),
  page: z.number().int().min(0).max(50).optional(),
  size: z.number().int().min(1).max(50).optional(),
};

export const getProductDetailsSchema = {
  productId: z.number().int().positive().describe('Numeric product ID'),
};

export const getProductCategoriesSchema = {};

export const getProductAvailabilitySchema = {
  productId: z.number().int().positive().describe('Numeric product ID'),
};

export const compareProductsSchema = {
  productIds: z.array(z.number().int().positive()).min(2).max(4).describe('Array of 2 to 4 product IDs to compare'),
};

export const getDiscountedProductsSchema = {
  category: z.string().max(100).nullable().optional().describe('Optional category filter'),
  limit: z.number().int().min(1).max(30).nullable().optional().describe('Max discounted products to return'),
};

export const getCartSchema = {
  userId: z.number().int().positive().optional().describe('Authenticated customer user ID (verified against JWT)'),
};

export const addToCartSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().describe('Product ID to add'),
  quantity: z.number().int().min(1).max(20).default(1).describe('Quantity to add (1-20)'),
};

export const updateCartQuantitySchema = {
  userId: z.number().int().positive().optional(),
  cartItemId: z.number().int().positive().describe('Cart item ID to update'),
  quantity: z.number().int().min(0).max(20).describe('New quantity (0 removes item)'),
};

export const removeFromCartSchema = {
  userId: z.number().int().positive().optional(),
  cartItemId: z.number().int().positive().describe('Cart item ID to remove'),
  confirmed: z.boolean().default(false).describe('Must be true after explicit user confirmation'),
};

export const getSelectedCartItemsSchema = {
  userId: z.number().int().positive().optional(),
};

export const selectCartItemsSchema = {
  userId: z.number().int().positive().optional(),
  cartItemIds: z.array(z.number().int().positive()).optional().describe('Cart item IDs to mark selected or unselected'),
  selected: z.boolean().default(true).describe('Target selection state'),
  exclusive: z.boolean().default(false).describe('When true, deselects other items first so only cartItemIds stay selected'),
};

export const clearCartSchema = {
  userId: z.number().int().positive().optional(),
  confirmed: z.boolean().default(false).describe('Must be true after explicit user confirmation'),
};

export const getWishlistSchema = {
  userId: z.number().int().positive().optional().describe('Authenticated customer user ID (verified against JWT)'),
};

export const addToWishlistSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().describe('Product ID to save to wishlist'),
};

export const removeFromWishlistSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().describe('Product ID to remove from wishlist'),
  confirmed: z.boolean().default(false).describe('Must be true after explicit user confirmation'),
};

export const clearWishlistSchema = {
  userId: z.number().int().positive().optional(),
  confirmed: z.boolean().default(false).describe('Must be true after explicit user confirmation'),
};

export const moveWishlistToCartSchema = {
  userId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).optional().describe('Specific wishlist product IDs to move to cart'),
  all: z.boolean().default(false).describe('When true, moves every item in the wishlist to cart'),
  quantity: z.number().int().min(1).max(20).default(1).describe('Quantity per moved product (1-20)'),
};

export const copyWishlistToCartSchema = {
  userId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).optional().describe('Specific wishlist product IDs to copy to cart (keeps them in wishlist)'),
  all: z.boolean().default(false).describe('When true, copies every item in the wishlist to cart'),
  quantity: z.number().int().min(1).max(20).default(1).describe('Quantity per copied product (1-20)'),
};

export const checkoutWishlistItemsSchema = {
  userId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).optional().describe('Specific wishlist product IDs to checkout'),
  all: z.boolean().default(false).describe('When true, checks out all items in wishlist'),
  removeFromWishlist: z.boolean().default(false).describe('When true, moves items out of wishlist; otherwise copies them into cart for checkout'),
  quantity: z.number().int().min(1).max(20).default(1).describe('Quantity per item (1-20)'),
};

export const validateCouponSchema = {
  code: z.string().min(2).max(40).describe('Coupon code (e.g., EDKART10, SUPER20)'),
  subtotal: z.number().min(0).default(0).describe('Subtotal in INR to preview discount eligibility'),
};

export const getUserOrdersSchema = {
  userId: z.number().int().positive().optional(),
};

export const getOrderDetailsSchema = {
  userId: z.number().int().positive().optional(),
  orderNo: z.string().min(4).max(64).describe('EdKart order number (e.g., EDK-XXXXXXXX)'),
};

export const trackOrderSchema = {
  userId: z.number().int().positive().optional(),
  orderNo: z.string().min(4).max(64).describe('EdKart order number to track'),
};

export const getCustomerAfterSalesSchema = {
  userId: z.number().int().positive().optional(),
};

export const requestOrderAfterSalesSchema = {
  userId: z.number().int().positive().optional(),
  orderNo: z.string().min(4).max(64).describe('Target EdKart order number'),
  caseType: z.enum(['CANCELLATION', 'RETURN']).describe('CANCELLATION for PROCESSING items or RETURN for DELIVERED items'),
  reasonCode: z.string().min(2).max(100).default('CUSTOMER_REQUEST').describe('Reason code'),
  customerNote: z.string().max(400).optional().describe('Optional note from customer'),
  items: z
    .array(
      z.object({
        orderItemId: z.number().int().positive(),
        quantity: z.number().int().positive().max(20),
      })
    )
    .min(1)
    .describe('Order items and quantities to cancel or return'),
  confirmed: z.boolean().default(false).describe('Must be true after explicit user confirmation'),
};

export const getSellerProductsSchema = {
  sellerId: z.number().int().positive().optional(),
};

export const getSellerProfileSchema = {
  sellerId: z.number().int().positive().optional(),
};

export const getSellerSalesSummarySchema = {
  sellerId: z.number().int().positive().optional(),
  period: z.enum(['ALL_TIME', 'LAST_30_DAYS', 'LAST_7_DAYS']).default('ALL_TIME'),
};

export const getSellerOrdersSchema = {
  sellerId: z.number().int().positive().optional(),
};

export const getSellerAfterSalesSchema = {
  sellerId: z.number().int().positive().optional(),
};

export const getSellerDiscountsSchema = {
  sellerId: z.number().int().positive().optional(),
  status: z.enum(['ALL', 'ACTIVE', 'SCHEDULED', 'EXPIRED', 'DISABLED']).optional(),
};

export const updateSellerStockSchema = {
  sellerId: z.number().int().positive().optional(),
  productId: z.number().int().positive().describe('Owned product ID'),
  stock: z.number().int().min(0).max(100000).describe('New non-negative stock quantity'),
  confirmed: z.boolean().default(false).describe('Must be true after explicit seller confirmation'),
};

export const batchUpdateSellerStockSchema = {
  sellerId: z.number().int().positive().optional(),
  updates: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        stock: z.number().int().min(0).max(100000).optional(),
        delta: z.number().int().min(-10000).max(10000).optional(),
      })
    )
    .min(1)
    .describe('List of stock updates (use stock for exact value or delta to increase/decrease)'),
  confirmed: z.boolean().default(false).describe('Must be true after explicit seller confirmation'),
};

export const createSellerProductSchema = {
  sellerId: z.number().int().positive().optional(),
  products: z
    .array(
      z.object({
        name: z.string().min(2).max(255),
        category: z.string().min(2).max(100),
        subcategory: z.string().max(100).optional(),
        brand: z.string().max(100).optional(),
        description: z.string().min(5).max(5000),
        specifications: z.string().max(4000).optional(),
        price: z.number().min(0),
        costPrice: z.number().min(0).optional(),
        stock: z.number().int().min(0).max(100000),
        images: z
          .array(z.object({ url: z.string().min(5).max(1000) }))
          .min(2)
          .max(5),
      })
    )
    .min(1)
    .describe('One or more products to create'),
  confirmed: z.boolean().default(false),
};

export const deleteSellerProductSchema = {
  sellerId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).min(1).describe('One or more owned product IDs to delete/archive'),
  confirmed: z.boolean().default(false),
};

export const updateSellerOrderStatusSchema = {
  sellerId: z.number().int().positive().optional(),
  orderNo: z.string().min(4).max(64).describe('Order number containing seller products'),
  status: z.enum(['SHIPPED', 'DELIVERED']).describe('Next delivery status'),
  confirmed: z.boolean().default(false),
};

export const decideSellerAfterSalesSchema = {
  sellerId: z.number().int().positive().optional(),
  caseId: z.number().int().positive().describe('After-sales case ID owned by seller'),
  decision: z.enum(['APPROVE', 'REJECT']).describe('Approve or reject the cancellation/return request'),
  note: z.string().max(400).optional(),
  confirmed: z.boolean().default(false),
};

export const receiveSellerReturnSchema = {
  sellerId: z.number().int().positive().optional(),
  caseId: z.number().int().positive().describe('Return case ID'),
  restock: z.boolean().default(true).describe('True to restock returned quantity into inventory, false if damaged'),
  note: z.string().max(400).optional(),
  confirmed: z.boolean().default(false),
};

export const reportSellerSchema = {
  userId: z.number().int().positive().optional(),
  sellerId: z.number().int().positive().describe('Seller profile ID to report'),
  reasonCode: z.string().min(2).max(60).default('OTHER'),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  description: z.string().max(1000).optional(),
};

export const reportCustomerSchema = {
  sellerId: z.number().int().positive().optional(),
  targetUserId: z.number().int().positive().describe('Customer user ID to report'),
  reasonCode: z.string().min(2).max(60).default('OTHER'),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  description: z.string().max(1000).optional(),
};

export const deactivateProductDiscountSchema = {
  sellerId: z.number().int().positive().optional(),
  discountId: z.number().int().positive().describe('Discount ID to deactivate'),
  confirmed: z.boolean().default(false),
};

export const createProductDiscountSchema = {
  sellerId: z.number().int().positive().optional(),
  productId: z.number().int().positive().optional().describe('Single target product ID'),
  productIds: z.array(z.number().int().positive()).optional().describe('Multiple target product IDs'),
  name: z.string().min(2).max(180).describe('Promotion name'),
  discountType: z.enum(['PERCENTAGE', 'FIXED']).describe('PERCENTAGE (1-90) or FIXED amount in INR'),
  discountValue: z.number().positive().describe('Discount percentage or INR amount'),
  startDate: z.string().min(10).describe('ISO-8601 start datetime'),
  endDate: z.string().min(10).describe('ISO-8601 end datetime'),
  active: z.boolean().default(true),
  confirmed: z.boolean().default(false).describe('Must be true after explicit seller confirmation'),
};

export const updateProductDiscountSchema = {
  sellerId: z.number().int().positive().optional(),
  discountId: z.number().int().positive().describe('Existing discount ID owned by seller'),
  name: z.string().min(2).max(180),
  discountType: z.enum(['PERCENTAGE', 'FIXED']),
  discountValue: z.number().positive(),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  active: z.boolean().default(true),
  confirmed: z.boolean().default(false).describe('Must be true after explicit seller confirmation'),
};

export const getAdminAnalyticsSchema = {};
export const getAdminOrdersSchema = {};
export const getAdminAfterSalesSchema = {};

export const listAdminUsersSchema = {
  q: z.string().max(120).optional(),
  status: z.enum(['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED']).optional(),
};

export const getAdminUserDetailsSchema = {
  userId: z.number().int().positive(),
};

export const updateAdminUserStatusSchema = {
  userId: z.number().int().positive(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED']),
  reason: z.string().max(400).optional(),
  confirmed: z.boolean().default(false),
};

export const listAdminSellersSchema = {
  q: z.string().max(120).optional(),
  status: z.enum(['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED']).optional(),
};

export const getAdminSellerDetailsSchema = {
  sellerId: z.number().int().positive(),
};

export const updateAdminSellerStatusSchema = {
  sellerId: z.number().int().positive(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED']),
  reason: z.string().max(400).optional(),
  confirmed: z.boolean().default(false),
};

export const listAdminReportsSchema = {
  status: z.string().max(40).optional(),
};

export const resolveAdminReportSchema = {
  reportId: z.number().int().positive(),
  status: z.enum(['UNDER_REVIEW', 'NEED_MORE_INFORMATION', 'LEGITIMATE', 'NOT_LEGITIMATE', 'RESOLVED', 'REJECTED', 'ESCALATED']),
  accountAction: z.enum(['NONE', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED']).default('NONE'),
  adminNote: z.string().max(500).optional(),
  confirmed: z.boolean().default(false),
};

export const copyCartToWishlistSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().nullable().optional(),
  productIds: z.array(z.number().int().positive()).optional(),
  all: z.boolean().default(false),
};

export const moveCartToWishlistSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().nullable().optional(),
  productIds: z.array(z.number().int().positive()).optional(),
  all: z.boolean().default(false),
};

export const moveWishlistItemsToCartSchema = {
  userId: z.number().int().positive().optional(),
  productId: z.number().int().positive().nullable().optional(),
  productIds: z.array(z.number().int().positive()).optional(),
  all: z.boolean().default(false),
  quantity: z.number().int().min(1).max(20).default(1),
};

export const removeWishlistItemsSchema = {
  userId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).optional(),
  all: z.boolean().default(false),
  confirmed: z.boolean().default(false),
};

export const reorderFromPastOrderSchema = {
  userId: z.number().int().positive().optional(),
  orderNo: z.string().min(2).max(60),
};
