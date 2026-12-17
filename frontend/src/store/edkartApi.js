import { createApi } from '@reduxjs/toolkit/query/react';
import apiClient from '../services/apiClient';
import {
  normalizeOrder,
  productService,
} from '../services/ecommerceServices';
import { emitLiveSync, SYNC_TOPICS } from '../utils/liveSync';

const axiosBaseQuery = async (args) => {
  const { url, method = 'get', data, params } = typeof args === 'string' ? { url: args } : args;
  try {
    const request = apiClient[method.toLowerCase()];
    const config = {};
    if (params !== undefined) config.params = params;
    if (data !== undefined) config.data = data;
    const response = ['get', 'delete'].includes(method.toLowerCase())
      ? await (Object.keys(config).length > 0 ? request(url, config) : request(url))
      : await request(url, data, { params });
    return { data: response.data };
  } catch (error) {
    return {
      error: {
        status: error.status || error.response?.status || 500,
        data: { message: error.message || 'The server request failed.' },
      },
    };
  }
};

const mapOrders = (orders) => (Array.isArray(orders) ? orders.map(normalizeOrder) : []);

export const edkartApi = createApi({
  reducerPath: 'edkartApi',
  baseQuery: axiosBaseQuery,
  refetchOnFocus: true,
  refetchOnReconnect: true,
  refetchOnMountOrArgChange: true,
  tagTypes: [
    'Products',
    'Cart',
    'CustomerOrders',
    'PaymentAttempts',
    'CustomerCases',
    'SellerProfile',
    'SellerProducts',
    'SellerInventory',
    'SellerOrders',
    'SellerCases',
    'SellerAnalytics',
    'AdminOrders',
    'AdminCases',
    'AdminAnalytics',
  ],
  endpoints: (builder) => ({
    getProducts: builder.query({
      queryFn: async (params = {}) => {
        try {
          return { data: await productService.getProducts(params) };
        } catch (error) {
          return {
            error: {
              status: error.status || 500,
              data: { message: error.message || 'Products could not be loaded.' },
            },
          };
        }
      },
      providesTags: ['Products'],
    }),
    getProductById: builder.query({
      queryFn: async (productId) => {
        try {
          return { data: await productService.getProductById(productId) };
        } catch (error) {
          return {
            error: {
              status: error.status || 500,
              data: { message: error.message || 'The product could not be loaded.' },
            },
          };
        }
      },
      providesTags: (_result, _error, productId) => [{ type: 'Products', id: productId }],
    }),
    getCustomerCart: builder.query({
      query: () => '/cart',
      providesTags: ['Cart'],
    }),
    getCustomerOrders: builder.query({
      query: () => '/orders/my-orders',
      transformResponse: mapOrders,
      providesTags: (_result, _error, userId) => [{ type: 'CustomerOrders', id: userId }],
    }),
    getPaymentAttempts: builder.query({
      query: () => '/payments/my-attempts',
      providesTags: (_result, _error, userId) => [{ type: 'PaymentAttempts', id: userId }],
    }),
    getCustomerCases: builder.query({
      query: () => '/after-sales/cases/my',
      providesTags: (_result, _error, userId) => [{ type: 'CustomerCases', id: userId }],
    }),
    getSellerProfile: builder.query({
      query: () => '/seller/profile',
      providesTags: (_result, _error, sellerId) => [{ type: 'SellerProfile', id: sellerId }],
    }),
    getSellerProducts: builder.query({
      query: () => '/seller/products',
      providesTags: (_result, _error, sellerId) => [{ type: 'SellerProducts', id: sellerId }],
    }),
    getSellerInventory: builder.query({
      query: () => '/seller/inventory',
      providesTags: (_result, _error, sellerId) => [{ type: 'SellerInventory', id: sellerId }],
    }),
    getSellerOrders: builder.query({
      query: () => '/seller/orders',
      providesTags: (_result, _error, sellerId) => [{ type: 'SellerOrders', id: sellerId }],
    }),
    getSellerCases: builder.query({
      query: () => '/seller/after-sales',
      providesTags: (_result, _error, sellerId) => [{ type: 'SellerCases', id: sellerId }],
    }),
    getSellerAnalytics: builder.query({
      query: ({ period = 'ALL_TIME' } = {}) => ({ url: '/seller/analytics', params: { period } }),
      providesTags: (_result, _error, { sellerId } = {}) => [{ type: 'SellerAnalytics', id: sellerId }],
    }),
    getAdminOrders: builder.query({
      query: () => '/orders',
      transformResponse: mapOrders,
      providesTags: ['AdminOrders'],
    }),
    getAdminCases: builder.query({
      query: () => '/admin/after-sales',
      providesTags: ['AdminCases'],
    }),
    getAdminAnalytics: builder.query({
      query: () => '/admin/analytics',
      providesTags: ['AdminAnalytics'],
    }),
    requestAfterSalesCase: builder.mutation({
      query: (data) => ({ url: '/after-sales/cases', method: 'post', data }),
      invalidatesTags: ['CustomerCases', 'CustomerOrders', 'SellerCases', 'SellerOrders', 'SellerAnalytics', 'AdminCases', 'AdminOrders', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Mutation failed; no sync broadcast
        }
      },
    }),
    acknowledgeRefund: builder.mutation({
      query: (caseId) => ({
        url: `/after-sales/cases/${caseId}/acknowledge-refund`,
        method: 'post',
      }),
      invalidatesTags: ['CustomerCases', 'CustomerOrders', 'SellerCases', 'AdminCases'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Ignore error
        }
      },
    }),
    decideSellerCase: builder.mutation({
      query: ({ caseId, approved, note = '' }) => ({
        url: `/seller/after-sales/${caseId}/decision`,
        method: 'put',
        data: { approved, note },
      }),
      invalidatesTags: ['SellerCases', 'SellerOrders', 'SellerAnalytics', 'SellerInventory', 'CustomerCases', 'CustomerOrders', 'AdminCases', 'AdminOrders', 'AdminAnalytics', 'Products'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
        } catch {
          // Ignore error
        }
      },
    }),
    receiveSellerReturn: builder.mutation({
      query: ({ caseId, restock, note = '' }) => ({
        url: `/seller/after-sales/${caseId}/received`,
        method: 'put',
        data: { restock, note },
      }),
      invalidatesTags: ['SellerCases', 'SellerOrders', 'SellerAnalytics', 'SellerInventory', 'CustomerCases', 'CustomerOrders', 'AdminCases', 'AdminOrders', 'AdminAnalytics', 'Products'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
        } catch {
          // Ignore error
        }
      },
    }),
    recordSellerCodRefund: builder.mutation({
      query: ({ caseId, refundReference }) => ({
        url: `/seller/after-sales/${caseId}/cod-refund`,
        method: 'post',
        data: { refundReference },
      }),
      invalidatesTags: ['SellerCases', 'SellerOrders', 'SellerAnalytics', 'CustomerCases', 'CustomerOrders', 'AdminCases', 'AdminOrders', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Ignore error
        }
      },
    }),
    retrySellerRefund: builder.mutation({
      query: (caseId) => ({
        url: `/seller/after-sales/${caseId}/refund/retry`,
        method: 'post',
      }),
      invalidatesTags: ['SellerCases', 'SellerOrders', 'SellerAnalytics', 'CustomerCases', 'CustomerOrders', 'AdminCases', 'AdminOrders', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Ignore error
        }
      },
    }),
    updateSellerStock: builder.mutation({
      query: ({ productId, stock }) => ({
        url: `/seller/products/${productId}/stock`,
        method: 'put',
        data: { stock: Number(stock) },
      }),
      invalidatesTags: ['SellerProducts', 'SellerInventory', 'SellerAnalytics', 'Products', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.PRODUCTS]);
        } catch {
          // Ignore error
        }
      },
    }),
    updateSellerOrderStatus: builder.mutation({
      query: ({ orderNo, status }) => ({
        url: `/seller/orders/${orderNo}/status`,
        method: 'put',
        data: { status },
      }),
      invalidatesTags: ['SellerOrders', 'SellerAnalytics', 'CustomerOrders', 'CustomerCases', 'AdminOrders', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Ignore error
        }
      },
    }),
    confirmSellerCodCollection: builder.mutation({
      query: (orderNo) => ({
        url: `/seller/orders/${orderNo}/collect-cod`,
        method: 'post',
      }),
      invalidatesTags: ['SellerOrders', 'SellerAnalytics', 'CustomerOrders', 'AdminOrders', 'AdminAnalytics'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          emitLiveSync([SYNC_TOPICS.ORDERS]);
        } catch {
          // Ignore error
        }
      },
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductByIdQuery,
  useGetCustomerCartQuery,
  useGetCustomerOrdersQuery,
  useGetPaymentAttemptsQuery,
  useGetCustomerCasesQuery,
  useGetSellerProfileQuery,
  useGetSellerProductsQuery,
  useGetSellerInventoryQuery,
  useGetSellerOrdersQuery,
  useGetSellerCasesQuery,
  useGetSellerAnalyticsQuery,
  useGetAdminOrdersQuery,
  useGetAdminCasesQuery,
  useGetAdminAnalyticsQuery,
  useRequestAfterSalesCaseMutation,
  useAcknowledgeRefundMutation,
  useDecideSellerCaseMutation,
  useReceiveSellerReturnMutation,
  useRecordSellerCodRefundMutation,
  useRetrySellerRefundMutation,
  useUpdateSellerStockMutation,
  useUpdateSellerOrderStatusMutation,
  useConfirmSellerCodCollectionMutation,
} = edkartApi;
