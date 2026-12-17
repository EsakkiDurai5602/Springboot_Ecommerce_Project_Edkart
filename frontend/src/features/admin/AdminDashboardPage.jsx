import { useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  useGetAdminAnalyticsQuery,
  useGetAdminOrdersQuery,
  useGetProductsQuery,
} from '../../store/edkartApi';
import { formatCurrency, formatDateTime, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  Package,
  ShoppingBag,
  TrendingUp,
  AlertTriangle,
  Plus,
  ArrowRight,
  Sparkles,
  RefreshCw,
  RotateCcw,
  CircleDollarSign,
  Boxes,
} from 'lucide-react';

const formatStatus = (status = 'Processing') =>
  status.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export const AdminDashboardPage = () => {
  const { user } = useAuth();
  const liveOpts = {
    pollingInterval: 10000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  };
  const productsQuery = useGetProductsQuery({}, liveOpts);
  const ordersQuery = useGetAdminOrdersQuery(user?.id, liveOpts);
  const analyticsQuery = useGetAdminAnalyticsQuery(user?.id, liveOpts);
  const products = productsQuery.data?.products || [];
  const orders = ordersQuery.data || [];
  const analytics = analyticsQuery.data;
  const analyticsError = [productsQuery.error, ordersQuery.error, analyticsQuery.error]
    .map((error) => error?.data?.message || error?.message)
    .find(Boolean);
  const refreshData = useCallback(() => {
    productsQuery.refetch();
    ordersQuery.refetch();
    analyticsQuery.refetch();
  }, [productsQuery.refetch, ordersQuery.refetch, analyticsQuery.refetch]);

  useEffect(() => {
    return subscribeLiveSync([SYNC_TOPICS.ALL], refreshData);
  }, [refreshData]);

  const lowStockProducts = products.filter((product) => product.stock <= 15);
  const categoryCount = new Set(products.map((product) => product.category).filter(Boolean)).size;
  const metrics = [
    {
      label: 'Net sales revenue',
      value: formatCurrency(analytics?.salesRevenue || 0),
      description: 'Delivered orders, after completed refunds',
      icon: TrendingUp,
      iconClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300',
      emphasis: true,
    },
    {
      label: 'Completed refunds',
      value: formatCurrency(analytics?.completedRefunds || 0),
      description: 'Refunds returned to customers',
      icon: RotateCcw,
      iconClass: 'bg-violet-50 text-violet-600 dark:bg-violet-400/10 dark:text-violet-300',
    },
    {
      label: 'Gross profit',
      value: analytics?.grossProfit == null ? 'Not available' : formatCurrency(analytics.grossProfit),
      description: analytics?.grossProfit == null ? 'Add product cost prices to view profit' : 'Based on recorded product costs',
      icon: CircleDollarSign,
      iconClass: 'bg-sky-50 text-sky-600 dark:bg-sky-400/10 dark:text-sky-300',
    },
    {
      label: 'Units in stock',
      value: analytics?.totalStock ?? '—',
      description: 'Units across the product catalog',
      icon: Boxes,
      iconClass: 'bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300',
    },
    {
      label: 'Inventory cost value',
      value: analytics?.inventoryValue == null ? 'Not available' : formatCurrency(analytics.inventoryValue),
      description: analytics?.inventoryValue == null ? 'Add product cost prices to calculate value' : 'Based on current stock and unit costs',
      icon: Package,
      iconClass: 'bg-amber-50 text-amber-600 dark:bg-amber-400/10 dark:text-amber-300',
    },
    {
      label: 'Customer orders',
      value: orders.length,
      description: 'Orders recorded in your store',
      icon: ShoppingBag,
      iconClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300',
    },
    {
      label: 'Products in catalog',
      value: products.length,
      description: `${categoryCount} ${categoryCount === 1 ? 'category' : 'categories'}`,
      icon: Package,
      iconClass: 'bg-rose-50 text-rose-600 dark:bg-rose-400/10 dark:text-rose-300',
    },
    {
      label: 'Low-stock products',
      value: lowStockProducts.length,
      description: '15 units or fewer; consider restocking',
      icon: AlertTriangle,
      iconClass: 'bg-orange-50 text-orange-600 dark:bg-orange-400/10 dark:text-orange-300',
      alert: lowStockProducts.length > 0,
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 font-sans">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-6 bg-gradient-to-br from-white via-white to-amber-50/70 p-6 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/50 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-800 dark:bg-amber-400/10 dark:text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Store operations
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Store overview
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Monitor sales, orders and inventory from one place. Your latest store performance is below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={refreshData}
              disabled={productsQuery.isFetching || ordersQuery.isFetching || analyticsQuery.isFetching}
              aria-label="Refresh store data"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${(productsQuery.isFetching || ordersQuery.isFetching || analyticsQuery.isFetching) ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Link to="/admin/product-logs">
              <Button variant="secondary" leftIcon={<Sparkles className="h-4 w-4" />}>
                Catalog activity
              </Button>
            </Link>
            <Link to="/admin/products">
              <Button variant="cyan" leftIcon={<Plus className="h-4 w-4" />}>
                Add product
              </Button>
            </Link>
            <Link to="/admin/orders">
              <Button variant="secondary">
                View orders <span className="ml-1 tabular-nums">({orders.length})</span>
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {analyticsError && (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
          Store data could not be fully loaded: {analyticsError}
        </div>
      )}

      <section aria-labelledby="store-performance-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="store-performance-heading" className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Store performance
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              A snapshot of sales, customer activity and inventory.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">All-time figures</span>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <Card
                key={metric.label}
                className={`min-w-0 rounded-2xl p-5 shadow-sm transition-shadow hover:shadow-fintech ${metric.emphasis ? 'border-emerald-200 dark:border-emerald-900/70' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{metric.label}</p>
                  <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${metric.iconClass}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className={`mt-5 break-words text-2xl font-bold leading-tight tracking-tight tabular-nums sm:text-[1.75rem] ${metric.alert ? 'text-orange-700 dark:text-orange-300' : 'text-slate-950 dark:text-white'}`}>
                  {metric.value}
                </p>
                <p className="mt-2 min-h-10 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {metric.description}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7">
          <Card className="h-full rounded-2xl shadow-sm">
            <CardHeader
              title="Recent orders"
              subtitle="The latest orders placed by your customers"
              action={
                <Link to="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700 dark:text-amber-400 dark:hover:text-amber-300">
                  View all
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
            {orders.length ? (
              <CardBody className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
                {orders.slice(0, 5).map((order) => (
                  <div key={order.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {order.customerName || 'Customer'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">{order.orderNumber}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatDateTime(order.orderDate)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(order.totalAmount)}
                      </span>
                      <Badge variant={order.orderStatus === 'DELIVERED' ? 'success' : 'warning'} size="sm">
                        {formatStatus(order.orderStatus)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </CardBody>
            ) : (
              <CardBody className="flex min-h-40 flex-col items-center justify-center text-center">
                <ShoppingBag className="h-8 w-8 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">No orders yet</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">New customer orders will appear here.</p>
              </CardBody>
            )}
          </Card>
        </section>

        <section className="xl:col-span-5">
          <Card className="h-full rounded-2xl shadow-sm">
            <CardHeader
              title="Restock recommendations"
              subtitle="Products with 15 units or fewer in stock"
              action={lowStockProducts.length > 0 ? (
                <Badge variant="danger" size="sm">{lowStockProducts.length} items</Badge>
              ) : null}
            />
            {lowStockProducts.length ? (
              <CardBody className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
                {lowStockProducts.slice(0, 5).map((product) => (
                  <div key={product.id} className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={getProductImageUrl(product)}
                        alt=""
                        onError={(event) => {
                          event.currentTarget.src = CATEGORY_FALLBACK_IMAGES[product.category] || CATEGORY_FALLBACK_IMAGES.default;
                        }}
                        className="h-11 w-11 flex-shrink-0 rounded-xl bg-slate-100 object-cover dark:bg-slate-800"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{product.name}</h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{product.category}</p>
                      </div>
                    </div>
                    <Badge variant="danger" size="sm">
                      {product.stock <= 0 ? 'Out of stock' : `${product.stock} ${product.stock === 1 ? 'unit' : 'units'}`}
                    </Badge>
                  </div>
                ))}
                {lowStockProducts.length > 5 && (
                  <div className="px-6 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                    And {lowStockProducts.length - 5} more products to review
                  </div>
                )}
              </CardBody>
            ) : (
              <CardBody className="flex min-h-40 flex-col items-center justify-center text-center">
                <Package className="h-8 w-8 text-emerald-500" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Stock levels look healthy</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">No products currently need restocking.</p>
              </CardBody>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
};
