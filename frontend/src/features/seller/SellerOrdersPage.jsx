import React, { useState, useEffect } from 'react';
import { ShoppingBag, CheckCircle2, Clock, Truck } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const SellerOrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    sellerService.getOrders().then((res) => {
      setOrders(res || []);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">Customer Orders</h1>
        <p className="text-xs text-slate-500">Orders placed for your merchant products</p>
      </div>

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
                      {order.status || 'PROCESSING'}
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
