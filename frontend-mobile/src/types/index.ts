export type UserRole = 'USER' | 'SELLER' | 'ADMIN';
export type ThemeMode = 'light' | 'dark';
export type CurrencyCode = 'INR' | 'USD';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  phone?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  sellerId?: number | null;
}

export interface ProductImage {
  id?: number;
  url: string;
  publicId?: string;
}

export interface ProductReview {
  id: number;
  productId?: number;
  userId?: number;
  userName?: string;
  rating: number;
  comment: string;
  createdAt?: string;
}

export interface Product {
  id: number;
  productId?: number;
  name: string;
  price: number;
  originalPrice?: number;
  discountAmount?: number;
  discountPercent?: number;
  activeDiscountName?: string;
  brand?: string;
  category: string;
  subcategory?: string;
  description?: string;
  specifications?: string;
  seller?: string;
  sellerId?: number;
  stock: number;
  status?: string;
  rating: number;
  numOfReviews?: number;
  images?: ProductImage[];
  imageUrl?: string;
  reviews?: ProductReview[];
}

export interface CatalogResponse {
  products: Product[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export interface CatalogFacets {
  categories: string[];
  subcategories: string[];
  brands: string[];
  sellers: string[];
}

export interface CartItem {
  id: number;
  productId: number;
  name: string;
  category?: string;
  description?: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  quantity: number;
  selected: boolean;
  imageUrl?: string;
  stock?: number;
  seller?: string;
  itemTotal: number;
}

export interface CartResponse {
  id?: number;
  userId?: number;
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  selectedItemCount?: number;
  selectedSubtotal?: number;
  selectedProductDiscount?: number;
  selectedTax?: number;
  selectedShippingFee?: number;
  selectedTotalAmount?: number;
}

export interface WishlistResponse {
  userId?: number;
  totalItems: number;
  items: Product[];
}

export interface DeliveryAddress {
  id?: number;
  label: string;
  fullName: string;
  phone: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  default?: boolean;
}

export interface OrderItem {
  id: number;
  productId?: number;
  name: string;
  quantity: number;
  price: number;
  imageUrl?: string;
  status?: string;
  fulfillmentStatus?: string;
}

export interface Order {
  id?: number;
  orderNo: string;
  orderNumber?: string;
  status: string;
  orderStatus?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  totalAmount: number;
  subtotal?: number;
  discount?: number;
  tax?: number;
  shippingFee?: number;
  couponCode?: string;
  createdAt?: string;
  orderDate?: string;
  items?: OrderItem[];
  orderItem?: OrderItem[];
  shippingAddress?: DeliveryAddress;
}

export interface CouponValidationResult {
  valid: boolean;
  code: string;
  discountType?: 'PERCENTAGE' | 'FIXED';
  discountValue?: number;
  discountAmount?: number;
  description?: string;
  message?: string;
}

export interface AiChatResponse {
  conversation_id: string;
  response: string;
  intent?: string;
  user_role?: string;
  tool_executed?: string;
  data?: {
    action?: string;
    redirect_url?: string;
    coupon_code?: string;
    products?: Product[];
    cart?: CartResponse;
    selected_cart?: CartResponse;
    wishlist?: WishlistResponse;
    selected_items?: CartItem[];
    unselected_items?: CartItem[];
    after_sales_cases?: unknown[];
  };
  suggested_queries?: string[];
}

export interface SyncEvent {
  eventId: string;
  version: number;
  topic: 'CART' | 'WISHLIST' | 'ORDERS' | 'PRODUCTS' | 'DISCOUNTS' | 'COUPONS' | 'ADDRESSES' | 'PROFILE' | 'ALL';
  userId?: number;
  action: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  topic: string;
  timestamp: string;
  read: boolean;
}
