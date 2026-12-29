import { useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  ShoppingBag,
  Package,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Layers,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  useGetSellerAnalyticsQuery,
  useGetSellerOrdersQuery,
  useGetSellerProductsQuery,
} from '../../store/edkartApi';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const SellerDashboardPage = () => {
  const { user } = useAuth();
  const sellerId = user?.id;
  const queryOpts = {
    skip: !sellerId,
    pollingInterval: sellerId ? 10000 : 0,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  };
  const analyticsQuery = useGetSellerAnalyticsQuery(
    { sellerId, period: 'ALL_TIME' },
    queryOpts
  );
  const productsQuery = useGetSellerProductsQuery(sellerId, queryOpts);
  const ordersQuery = useGetSellerOrdersQuery(sellerId, queryOpts);
  const analytics = analyticsQuery.data;
  const products = productsQuery.data || [];
  const orders = ordersQuery.data || [];
  const loading = analyticsQuery.isLoading || productsQuery.isLoading || ordersQuery.isLoading;
  const error = [analyticsQuery.error, productsQuery.error, ordersQuery.error]
    .map((item) => item?.data?.message || item?.message)
    .find(Boolean);
  const refreshData = useCallback(() => {
    if (!sellerId) return;
    analyticsQuery.refetch();
    productsQuery.refetch();
    ordersQuery.refetch();
  }, [sellerId, analyticsQuery.refetch, productsQuery.refetch, ordersQuery.refetch]);

  useEffect(() => {
    if (!sellerId) return undefined;
    return subscribeLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS, SYNC_TOPICS.DISCOUNTS], refreshData);
  }, [sellerId, refreshData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <div className="w-10 h-10 rounded-2xl bg-brand-600 animate-bounce flex items-center justify-center text-white font-black text-sm">
          SP
        </div>
      </div>
    );
  }

  const lowStockProducts = products.filter((p) => (p.stock || 0) <= 10);

  return (
    <div className="space-y-8">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={refreshData}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}
      {/* Welcome Banner with AI Assistant Callout */}
      <div className="relative overflow-hidden p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#E4F6F0] via-[#E8F4FD] to-[#FAF3E6] dark:from-[#050B18] dark:via-[#0B1E3D] dark:to-brand-700 coastal-wave-pattern border border-coastal-line dark:border-sky-400/20 text-[#0E2438] dark:text-white shadow-coastal dark:shadow-xl">
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/80 dark:bg-brand-500/30 text-teal-800 dark:text-brand-200 border border-teal-200/80 dark:border-cyan-400/30">
            <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-cyan-300" />
            <span>Merchant Operations Active</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0E2438] dark:text-white">
            Welcome to your Merchant Command Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-brand-200 leading-relaxed">
            Manage your product inventory, monitor live customer sales, and use EDZIA Seller to streamline restocks, discounts, and order fulfillment.
          </p>
          <div className="pt-2">
            <Link to="/seller/ai-assistant">
              <Button variant="primary" size="md" className="bg-gradient-to-r from-brand-600 to-teal-600 hover:from-brand-700 hover:to-teal-700 text-white dark:bg-white dark:from-white dark:to-white dark:text-brand-950 font-bold border-0 shadow-md">
                <Sparkles className="w-4 h-4 mr-1.5" />
                Ask EDZIA Seller
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase text-slate-500">Gross profit</p>
          <p className="mt-2 text-xl font-black text-slate-900 dark:text-white">
            {analytics?.grossProfit == null ? 'Cost data incomplete' : formatCurrency(analytics.grossProfit)}
          </p>
          {analytics?.grossProfit == null && <p className="text-[11px] text-amber-600 mt-1">Add unit cost for sold items to calculate profit.</p>}
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase text-slate-500">Units in stock</p>
          <p className="mt-2 text-xl font-black text-slate-900 dark:text-white">{analytics?.totalStock ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">{analytics?.totalProducts ?? products.length} catalog products</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase text-slate-500">Inventory cost value</p>
          <p className="mt-2 text-xl font-black text-slate-900 dark:text-white">
            {analytics?.inventoryValue == null ? 'Cost data incomplete' : formatCurrency(analytics.inventoryValue)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Based on seller-entered unit costs</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Sales</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            {formatCurrency(analytics?.totalRevenue || 0)}
          </p>
          <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Live Verified Revenue
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Orders Received</span>
            <div className="w-8 h-8 rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-950 dark:text-cyan-400 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            {orders.length}
          </p>
          <p className="text-[11px] text-slate-400">Total customer orders fulfilled</p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Catalog Items</span>
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-violet-600 dark:bg-purple-950 dark:text-purple-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            {products.length}
          </p>
          <p className="text-[11px] text-slate-400">Active listed electronics</p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Low Stock Alert</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-amber-500">
            {lowStockProducts.length}
          </p>
          <p className="text-[11px] text-slate-400">Items below 10 units</p>
        </div>
      </div>

      {/* Grid: Low Stock Alert + Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Low Stock Items */}
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Critical Stock Attention</h3>
            </div>
            <Link to="/seller/inventory" className="text-xs font-semibold text-brand-600 hover:underline">
              View All
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">All product inventory levels are healthy.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowStockProducts.slice(0, 5).map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{p.name}</h4>
                    <p className="text-[11px] text-slate-400">{formatCurrency(p.price)}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                    {(p.stock || 0) <= 0 ? 'Out of stock' : `${p.stock} units`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Recent Orders */}
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-brand-600" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Recent Customer Orders</h3>
            </div>
            <Link to="/seller/orders" className="text-xs font-semibold text-brand-600 hover:underline">
              View All
            </Link>
          </div>

          {orders.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No orders received yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.slice(0, 5).map((o) => (
                <div key={o.id || o.orderNo} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">#{o.orderNo}</h4>
                    <p className="text-[11px] text-slate-400">{formatDateTime(o.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{formatCurrency(o.totalAmount)}</p>
                    <span className="text-[10px] uppercase font-bold text-brand-600">{o.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
