import React, { useState, useEffect } from 'react';
import { Truck } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';

export const SellerOrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingOrder, setUpdatingOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    sellerService.getOrders()
      .then((res) => {
        if (active) setOrders(res || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load customer orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateStatus = async (orderNo, status) => {
    setError('');
    setUpdatingOrder(orderNo);
    try {
      const updated = await sellerService.updateOrderStatus(orderNo, status);
      setOrders((current) => current.map((order) => (
        order.orderNo === orderNo ? { ...order, ...updated } : order
      )));
    } catch (err) {
      setError(err.message || 'Could not update this order. Please try again.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">Customer Orders</h1>
        <p className="text-xs text-slate-500">Orders placed for your merchant products</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          No orders received for your products yet.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id || order.orderNo}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Order #{order.orderNo}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {order.status === 'SHIPPED' ? 'On the way' : order.status === 'DELIVERED' ? 'Delivered' : order.status === 'CANCELLED' ? 'Cancelled' : 'Processing'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">{formatDateTime(order.createdAt)}</p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Order Value</span>
                  <p className="text-sm font-black text-slate-900 dark:text-white">{formatCurrency(order.totalAmount)}</p>
                </div>
              </div>

              {/* Items in order */}
              {order.orderItem && order.orderItem.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Ordered Items</span>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {order.orderItem.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{item.name}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400">Qty: {item.quantity}</span>
                          <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(item.price)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {order.status === 'PROCESSING' && (
                <Button
                  onClick={() => updateStatus(order.orderNo, 'SHIPPED')}
                  variant="secondary"
                  size="sm"
                  disabled={updatingOrder === order.orderNo}
                  leftIcon={<Truck className="w-3.5 h-3.5" />}
                >
                  {updatingOrder === order.orderNo ? 'Updating...' : 'Mark as shipped'}
                </Button>
              )}
              {order.status === 'SHIPPED' && (
                <Button
                  onClick={() => updateStatus(order.orderNo, 'DELIVERED')}
                  variant="primary"
                  size="sm"
                  disabled={updatingOrder === order.orderNo}
                  leftIcon={<Truck className="w-3.5 h-3.5" />}
                >
                  {updatingOrder === order.orderNo ? 'Updating...' : 'Mark delivered'}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
