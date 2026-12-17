import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import apiClient from '../services/apiClient';
import { aiService } from '../services/aiService';
import { sellerService } from '../services/sellerService';
import { MarkdownMessage } from '../components/ai/MarkdownMessage';

vi.mock('../services/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('AI Assistant & Seller Portal Services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends customer AI chat query via apiClient', async () => {
    apiClient.post.mockResolvedValueOnce({
      data: {
        conversation_id: 'conv_abc',
        message: 'Here are the best laptops matching your criteria.',
        intent: 'PRODUCT_SEARCH',
        tools_executed: ['search_products'],
        products: [{ id: 1, name: 'MacBook Pro 16' }],
        cart_summary: null,
        orders: null,
      },
    });

    const response = await aiService.chat('Find laptops under 60000', 'conv_abc');

    expect(apiClient.post).toHaveBeenCalledWith('/ai/chat', {
      message: 'Find laptops under 60000',
      conversation_id: 'conv_abc',
    }, { timeout: 45000 });
    expect(response.message).toContain('Here are the best laptops');
    expect(response.products.length).toBe(1);
    expect(response.intent).toBe('PRODUCT_SEARCH');
  });

  it('fetches tenant-isolated seller products via apiClient', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: [
        { id: 10, name: 'Apple iPhone 15 Pro Max', price: 159900, stock: 15 },
        { id: 11, name: 'Apple iPad Pro M4', price: 129900, stock: 8 },
      ],
    });

    const products = await sellerService.getProducts();

    expect(apiClient.get).toHaveBeenCalledWith('/seller/products');
    expect(products.length).toBe(2);
    expect(products[0].name).toBe('Apple iPhone 15 Pro Max');
  });

  it('updates stock for seller-owned product via apiClient', async () => {
    apiClient.put.mockResolvedValueOnce({
      data: { id: 10, stock: 35, message: 'Stock updated successfully' },
    });

    const result = await sellerService.updateStock(10, 35);

    expect(apiClient.put).toHaveBeenCalledWith('/seller/products/10/stock', {
      stock: 35,
    });
    expect(result.stock).toBe(35);
  });

  it('fetches seller analytics summary via apiClient', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: {
        totalOrders: 42,
        totalRevenue: 520000,
        fulfilledOrders: 38,
        pendingOrders: 4,
      },
    });

    const summary = await sellerService.getAnalytics();

    expect(apiClient.get).toHaveBeenCalledWith('/seller/analytics?period=ALL_TIME');
    expect(summary.totalRevenue).toBe(520000);
    expect(summary.fulfilledOrders).toBe(38);
  });

  it('renders Markdown bold, italic, and bullet lists without literal ** markers', () => {
    const sample = [
      '*Live store summary*',
      '',
      '**Your Shopping Cart Summary**',
      '- **OnePlus 12 5G** × 1 — ₹64,999.00',
      '1. **Dell XPS 16**',
    ].join('\n');

    const { container } = render(<MarkdownMessage content={sample} />);

    expect(screen.getByText('Live store summary').tagName).toBe('EM');
    expect(screen.getByText('Your Shopping Cart Summary').tagName).toBe('STRONG');
    expect(screen.getByText('OnePlus 12 5G').tagName).toBe('STRONG');
    expect(screen.getByText('Dell XPS 16').tagName).toBe('STRONG');
    expect(container.textContent).not.toContain('**');
  });
});
