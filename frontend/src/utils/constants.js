/**
 * E-Commerce Constants & Metadata
 */

export const CATEGORIES = [
  { id: 'all', name: 'All Categories', slug: 'all' },
  { id: 'Smartphones', name: 'Smartphones & Mobile', slug: 'smartphones' },
  { id: 'Laptops', name: 'Laptops & Computers', slug: 'laptops' },
  { id: 'Audio', name: 'Audio & Headphones', slug: 'audio' },
  { id: 'Wearables', name: 'Smart Wearables & Watches', slug: 'wearables' },
  { id: 'Accessories', name: 'Tech Accessories & Cables', slug: 'accessories' },
  { id: 'Gaming', name: 'Gaming Consoles & Gear', slug: 'gaming' },
  { id: 'Electronics', name: 'Smart Home & Electronics', slug: 'electronics' },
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

export const DEMO_USERS = {
  customer: {
    email: 'esakkidurai5600+user1@gmail.com',
    password: 'Password@123',
    fullName: 'User 1',
    role: 'USER',
  },
  seller: {
    email: 'esakkidurai5600+seller.apple@gmail.com',
    password: 'Password@123',
    fullName: 'Apple Store Manager',
    role: 'SELLER',
  },
  admin: {
    email: 'esakkidurai5600+admin@gmail.com',
    password: 'Admin@123',
    fullName: 'Store Operations Admin',
    role: 'ADMIN',
  },
};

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
  EDKART10: { code: 'EDKART10', discountPercent: 10, description: '10% Instant Discount on Tech' },
  SUPER20: { code: 'SUPER20', discountPercent: 20, description: '20% Mega Festive Discount' },
};
