import { apiClient } from '../api/client';
import { cacheCategories, cacheProducts } from '../database/offlineDb';
import { CatalogFacets, CatalogResponse, Product } from '../types';

export interface CatalogQueryParams {
  category?: string;
  subcategory?: string;
  brand?: string;
  keyword?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  inStock?: boolean;
  discountedOnly?: boolean;
  sortBy?: 'featured' | 'price_asc' | 'price_desc' | 'rating' | 'newest' | 'popularity' | 'highest_discount';
  page?: number;
  size?: number;
}

export const productService = {
  async getCatalog(params: CatalogQueryParams = {}): Promise<CatalogResponse> {
    const res = await apiClient.get<CatalogResponse>('/products/catalog', {
      params: {
        page: params.page ?? 0,
        size: params.size ?? 24,
        ...(params.category && params.category !== 'All' ? { category: params.category } : {}),
        ...(params.subcategory ? { subcategory: params.subcategory } : {}),
        ...(params.brand ? { brand: params.brand } : {}),
        ...(params.keyword ? { keyword: params.keyword } : {}),
        ...(params.minPrice !== undefined ? { minPrice: params.minPrice } : {}),
        ...(params.maxPrice !== undefined ? { maxPrice: params.maxPrice } : {}),
        ...(params.rating ? { rating: params.rating } : {}),
        ...(params.inStock ? { inStock: true } : {}),
        ...(params.discountedOnly ? { discountedOnly: true } : {}),
        ...(params.sortBy ? { sortBy: params.sortBy } : {}),
      },
    });
    if (Array.isArray(res.data?.products) && res.data.products.length > 0) {
      cacheProducts(res.data.products).catch(() => {});
    }
    return res.data;
  },

  async getProductById(productId: number): Promise<Product> {
    const res = await apiClient.get<Product>(`/products/${productId}`);
    return res.data;
  },

  async getFacets(): Promise<CatalogFacets> {
    const res = await apiClient.get<CatalogFacets>('/products/facets');
    if (Array.isArray(res.data?.categories)) {
      cacheCategories(res.data.categories).catch(() => {});
    }
    return res.data;
  },

  async getDiscounted(): Promise<Product[]> {
    const res = await apiClient.get<Product[]>('/products/discounted');
    return Array.isArray(res.data) ? res.data : [];
  },

  async addReview(productId: number, rating: number, comment: string) {
    const res = await apiClient.post('/product/reviews', { productId, rating, comment });
    return res.data;
  },
};
