/**
 * E-Commerce Constants & Metadata
 */

export const CATEGORIES = [
  { id: 'all', name: 'All Categories', slug: 'all' },
  { id: 'Smartphones', name: 'Smartphones', slug: 'smartphones' },
  { id: 'Laptops', name: 'Laptops', slug: 'laptops' },
  { id: 'Electronics', name: 'Electronics', slug: 'electronics' },
  { id: 'Headphones', name: 'Headphones', slug: 'headphones' },
  { id: 'Smartwatches', name: 'Smartwatches', slug: 'smartwatches' },
  { id: 'Cameras', name: 'Cameras', slug: 'cameras' },
  { id: 'Gaming Accessories', name: 'Gaming Accessories', slug: 'gaming-accessories' },
  { id: 'Computer Accessories', name: 'Computer Accessories', slug: 'computer-accessories' },
  { id: 'Home Appliances', name: 'Home Appliances', slug: 'home-appliances' },
  { id: 'Fashion', name: 'Fashion', slug: 'fashion' },
  { id: 'Footwear', name: 'Footwear', slug: 'footwear' },
  { id: 'Books', name: 'Books', slug: 'books' },
  { id: 'Home & Kitchen', name: 'Home & Kitchen', slug: 'home-and-kitchen' },
];

export const SAMPLE_EMAIL_PLACEHOLDERS = [
  'alex.carter@example.com',
  'maya.sharma@example.com',
  'rohan.mehta@example.com',
  'sophia.patel@example.com',
  'daniel.brooks@example.com',
  'ananya.rao@example.com',
];

export const getRandomEmailPlaceholder = () =>
  SAMPLE_EMAIL_PLACEHOLDERS[Math.floor(Math.random() * SAMPLE_EMAIL_PLACEHOLDERS.length)];

export const PAYMENT_METHODS = [
  {
    id: 'razorpay',
    name: 'Razorpay Secure Checkout (UPI, Cards, Netbanking)',
    description: 'Pay instantly via Razorpay Test/Live Gateway (Google Pay, PhonePe, Visa, MasterCard)',
  },
  {
    id: 'cod',
    name: 'Cash on Delivery (COD)',
    description: 'Pay cash or UPI upon doorstep delivery',
  },
];

export const COUPONS = {
  EDKART10: { code: 'EDKART10', discountPercent: 10, discountType: 'PERCENTAGE', discountValue: 10, description: '10% Instant Discount on Tech' },
  SUPER20: { code: 'SUPER20', discountPercent: 20, discountType: 'PERCENTAGE', discountValue: 20, description: '20% Mega Festive Discount' },
};
