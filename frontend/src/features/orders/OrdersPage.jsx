import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { orderService, paymentService } from '../../services/ecommerceServices';
import { formatCurrency, formatDateTime, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  Package,
  ShoppingBag,
  CheckCircle2,
  Clock,
  Truck,
  ArrowRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

export const OrdersPage = () => {
  const { isAuthenticated, user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [paymentAttempts, setPaymentAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const visiblePaymentAttempts = paymentAttempts.filter(
    (attempt) => String(attempt.status).toUpperCase() !== 'PAID'
  );

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setOrders([]);
      setPaymentAttempts([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    setLoadError('');
    Promise.all([orderService.getOrders(), paymentService.getMyAttempts()])
      .then(([orderResults, attemptResults]) => {
        if (active) {
          setOrders(orderResults || []);
          setPaymentAttempts(attemptResults || []);
        }
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'We could not load your orders. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, refreshKey]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Package className="w-12 h-12 mx-auto text-indigo-600 dark:text-indigo-400" />
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">Sign In to View Your Orders</h2>
        <p className="text-xs text-slate-500">Track delivery status, view invoices, and manage your past purchases.</p>
        <Link to="/login">
          <Button variant="primary">Sign In</Button>
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 flex items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-brand-600 animate-bounce flex items-center justify-center text-white font-black">
          EK
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Your Orders
            </h1>
            <p className="text-xs text-slate-500 mt-1">See payment, shipping, and delivery updates for your purchases.</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => setRefreshKey((current) => current + 1)}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="p-8 text-center rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 space-y-4 max-w-lg mx-auto">
          <p className="text-sm text-red-700 dark:text-red-300">{loadError}</p>
          <Button variant="secondary" onClick={() => setRefreshKey((current) => current + 1)}>
            Try again
          </Button>
        </div>
      ) : orders.length === 0 && visiblePaymentAttempts.length === 0 ? (
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mx-auto">
            <Package className="w-8 h-8" />
          </div>
          <h3 className="font-bold text-base text-slate-900 dark:text-white">No orders yet</h3>
          <p className="text-xs text-slate-500">When you place an order, its payment and delivery updates will appear here.</p>
          <Link to="/shop">
            <Button variant="primary" size="md">
              Start Shopping
            </Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {visiblePaymentAttempts.map((attempt, index) => (
            <div
              key={attempt.razorpayOrderId || index}
              className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 space-y-4 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Payment attempt</span>
                  <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                    {attempt.razorpayOrderId}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">{formatDateTime(attempt.createdAt)}</p>
                </div>
                <Badge variant={attempt.status === 'FAILED' ? 'danger' : 'warning'} size="md" dot>
                  {attempt.status === 'FAILED' ? 'Payment failed' : 'Payment not completed'}
                </Badge>
              </div>
              <div className="space-y-2">
                {(attempt.items || []).map((item, index) => (
                  <div key={`${item.productId}-${index}`} className="flex justify-between gap-4 text-xs">
                    <span className="text-slate-700 dark:text-slate-300">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {formatCurrency((item.unitPrice || 0) * (item.quantity || 0))}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-bold">
                  <span>Payment amount</span>
                  <span>{formatCurrency(attempt.amountInr)}</span>
                </div>
              </div>
              {attempt.failureDescription && (
                <p className="text-xs text-red-600 dark:text-red-400">{attempt.failureDescription}</p>
              )}
              <Link to="/cart">
                <Button variant="secondary" size="sm">Return to cart</Button>
              </Link>
            </div>
          ))}
          {orders.map((ord, index) => (
            <div
              key={ord.id || ord.orderNumber || ord.orderNo || index}
              className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 shadow-sm"
            >
              {/* Top Order Metadata Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Order Reference</span>
                  <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">{ord.orderNumber}</p>
                </div>

                <div className="space-y-1 sm:text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Date Placed</span>
                  <p className="font-semibold text-slate-700 dark:text-slate-300">{formatDateTime(ord.orderDate)}</p>
                </div>

                <div className="space-y-1 sm:text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Order Total</span>
                  <p className="font-mono font-black text-sm text-brand-600 dark:text-amber-400">
                    {formatCurrency(ord.totalAmount)}
                  </p>
                </div>

                <Badge
                  variant={
                    ord.orderStatus === 'DELIVERED'
                      ? 'success'
                      : ord.orderStatus === 'SHIPPED'
                      ? 'brand'
                      : 'warning'
                  }
                  size="md"
                  dot
                >
                  {ord.orderStatus === 'PROCESSING' ? 'Processing' : ord.orderStatus === 'SHIPPED' ? 'On the way' : ord.orderStatus === 'DELIVERED' ? 'Delivered' : ord.orderStatus}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                <span>
                  Payment: <strong className={ord.paymentStatus === 'PAID' ? 'text-emerald-600 dark:text-emerald-400' : ord.paymentStatus === 'FAILED' ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}>
                    {ord.paymentStatus === 'PAID' ? 'Paid' : ord.paymentStatus === 'PENDING' ? 'Pending' : ord.paymentStatus === 'FAILED' ? 'Failed' : 'Status unavailable'}
                  </strong>
                </span>
              </div>

              {/* Order Items */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {ord.items?.map((item, i) => (
                  <div key={i} className="py-3 first:pt-0 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={getProductImageUrl(item)}
                        alt={item.name}
                        onError={(e) => {
                          e.target.src = CATEGORY_FALLBACK_IMAGES.default;
                        }}
                        className="w-14 h-14 rounded-2xl object-cover bg-slate-100 dark:bg-slate-800 flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <Link to={`/product/${item.productId}`}>
                          <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate hover:text-brand-600">
                            {item.name}
                          </h4>
                        </Link>
                        <p className="text-[11px] text-slate-400 mt-0.5">Quantity: {item.quantity}</p>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Footer */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-slate-500">
                  <Truck className="w-4 h-4 text-brand-500" />
                  <span>
                    Delivery to: <strong className="text-slate-800 dark:text-slate-200">
                      {[ord.shippingAddress?.street, ord.shippingAddress?.city, ord.shippingAddress?.state]
                        .filter(Boolean)
                        .join(', ') || 'Address on file'}
                    </strong>
                  </span>
                </div>

                <Link to={`/orders/success/${ord.orderNumber}`}>
                  <Button variant="secondary" size="sm" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                    View Tax Invoice
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
