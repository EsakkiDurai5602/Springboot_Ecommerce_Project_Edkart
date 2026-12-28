import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, Flag, RefreshCw, Truck, XCircle } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { ReportModal } from '../../components/ui/ReportModal';
import { useAuth } from '../../context/AuthContext';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const SellerOrdersPage = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [afterSalesCases, setAfterSalesCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingOrder, setUpdatingOrder] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportNotice, setReportNotice] = useState('');
  const [error, setError] = useState('');
  const [refundReferences, setRefundReferences] = useState({});

  const loadOrdersAndCases = useCallback(async (silent = false) => {
    try {
      const [ordersResult, casesResult] = await Promise.all([
        sellerService.getOrders(),
        sellerService.getAfterSalesCases(),
      ]);
      if (Array.isArray(ordersResult)) setOrders(ordersResult);
      else if (!silent) setOrders([]);
      if (Array.isArray(casesResult)) setAfterSalesCases(casesResult);
      else if (!silent) setAfterSalesCases([]);
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Could not load customer orders.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadOrdersAndCases(false);
    return subscribeLiveSync([SYNC_TOPICS.ORDERS], () => loadOrdersAndCases(true), {
      syncOnFocus: true,
      intervalMs: 10000,
    });
  }, [loadOrdersAndCases]);

  const refreshAfterSalesCases = async () => {
    setAfterSalesCases(await sellerService.getAfterSalesCases());
  };

  const updateStatus = async (orderNo, status) => {
    setError('');
    setUpdatingOrder(orderNo);
    try {
      const updated = await sellerService.updateOrderStatus(orderNo, status);
      setOrders((current) => current.map((order) => (
        order.orderNo === orderNo ? { ...order, ...updated } : order
      )));
      emitLiveSync([SYNC_TOPICS.ORDERS]);
    } catch (err) {
      setError(err.message || 'Could not update this order. Please try again.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const decideCase = async (caseId, approved) => {
    setError('');
    try {
      await sellerService.decideAfterSalesCase(caseId, approved);
      await refreshAfterSalesCases();
      const refreshedOrders = await sellerService.getOrders();
      setOrders(refreshedOrders || []);
      emitLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
    } catch (err) {
      setError(err.message || 'Could not update this request.');
    }
  };

  const receiveReturn = async (caseId, restock) => {
    setError('');
    try {
      await sellerService.receiveReturn(caseId, restock);
      await refreshAfterSalesCases();
      setOrders(await sellerService.getOrders());
      emitLiveSync([SYNC_TOPICS.ORDERS, SYNC_TOPICS.PRODUCTS]);
    } catch (err) {
      setError(err.message || 'Could not record the returned items.');
    }
  };

  const recordCodRefund = async (caseId) => {
    setError('');
    try {
      await sellerService.recordCodRefund(caseId, refundReferences[caseId]);
      await refreshAfterSalesCases();
      emitLiveSync([SYNC_TOPICS.ORDERS]);
    } catch (err) {
      setError(err.message || 'Could not record the refund.');
    }
  };

  const confirmCodCollection = async (orderNo) => {
    setError('');
    try {
      const updated = await sellerService.confirmCodCollection(orderNo);
      setOrders((current) => current.map((order) => order.orderNo === orderNo ? updated : order));
      emitLiveSync([SYNC_TOPICS.ORDERS]);
    } catch (err) {
      setError(err.message || 'Could not confirm COD collection.');
    }
  };

  const retryRefund = async (caseId) => {
    setError('');
    try {
      await sellerService.retryRefund(caseId);
      await refreshAfterSalesCases();
      emitLiveSync([SYNC_TOPICS.ORDERS]);
    } catch (err) {
      setError(err.message || 'Could not retry the online refund.');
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
          {orders.map((order) => {
            const ownedItems = (order.orderItem || []).filter((item) => Number(item.sellerId) === Number(user?.sellerId));
            const hasProcessingItems = ownedItems.some((item) => item.fulfillmentStatus === 'PROCESSING');
            const hasShippedItems = ownedItems.some((item) => item.fulfillmentStatus === 'SHIPPED');
            const isCod = /cod|cash on delivery/i.test(order.paymentMethod || '');
            const canConfirmCod = isCod
              && ownedItems.length > 0
              && ownedItems.every((item) => item.fulfillmentStatus === 'DELIVERED')
              && ownedItems.some((item) => !item.paymentCollected);
            return (
            <div
              key={order.id || order.orderNo}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Order #{order.orderNo}</span>
                    <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-cyan-300">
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
              {ownedItems.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Ordered Items</span>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {ownedItems.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{item.name}</span>
                          <p className="text-[10px] text-slate-500">{item.fulfillmentStatus?.replaceAll('_', ' ') || 'PROCESSING'}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400">Qty: {item.quantity}</span>
                          <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(item.price)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasProcessingItems && (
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
              {hasShippedItems && (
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
              {canConfirmCod && (
                <Button
                  onClick={() => confirmCodCollection(order.orderNo)}
                  variant="secondary"
                  size="sm"
                  disabled={updatingOrder === order.orderNo}
                >
                  Confirm cash collected
                </Button>
              )}
              {(order.userId || order.user?.id || order.customerId) && (
                <Button
                  onClick={() =>
                    setReportTarget({
                      userId: order.userId || order.user?.id || order.customerId,
                      label: `Customer for order #${order.orderNo}`,
                      note: `Order #${order.orderNo}: Customer issue.`,
                    })
                  }
                  variant="destructiveSoft"
                  size="sm"
                  leftIcon={<Flag className="w-3.5 h-3.5" />}
                >
                  Report customer
                </Button>
              )}
            </div>
          );})}
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-black text-slate-900 dark:text-white">Cancellation & return requests</h2>
        {afterSalesCases.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">No after-sales requests are waiting for your store.</div>
        ) : afterSalesCases.map((request) => (
          <article key={request.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{request.caseType === 'RETURN' ? 'Return' : 'Cancellation'} · {request.orderNo}</strong>
              <span className="font-semibold">{request.status.replaceAll('_', ' ')}</span>
            </div>
            <p className="text-slate-500">{request.items?.map((item) => `${item.name} × ${item.quantity}`).join(', ')} · Reason: {request.reasonCode}</p>
            {request.customerNote && <p className="text-slate-600 dark:text-slate-300">{request.customerNote}</p>}
            {request.refund && (
              <p className="text-slate-600 dark:text-slate-300">Refund {formatCurrency(request.refund.amount)} · {request.refund.paymentMethod} · {request.refund.status.replaceAll('_', ' ')}</p>
            )}
            {request.status === 'REQUESTED' && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="success" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => decideCase(request.id, true)}>Approve</Button>
                <Button size="sm" variant="destructiveSoft" leftIcon={<XCircle className="w-3.5 h-3.5" />} onClick={() => decideCase(request.id, false)}>Reject</Button>
              </div>
            )}
            {request.caseType === 'RETURN' && request.status === 'APPROVED' && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="success" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => receiveReturn(request.id, true)}>Received · restock</Button>
                <Button size="sm" variant="secondary" leftIcon={<XCircle className="w-3.5 h-3.5" />} onClick={() => receiveReturn(request.id, false)}>Received · do not restock</Button>
              </div>
            )}
            {request.refund?.paymentMethod === 'COD' && request.refund.status === 'PENDING' && (
              <div className="flex flex-wrap gap-2">
                <input
                  value={refundReferences[request.id] || ''}
                  onChange={(event) => setRefundReferences((current) => ({ ...current, [request.id]: event.target.value }))}
                  placeholder="Cash refund receipt / transaction reference"
                  className="min-w-[220px] flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <Button size="sm" onClick={() => recordCodRefund(request.id)}>Record COD refund</Button>
              </div>
            )}
            {request.refund?.paymentMethod === 'RAZORPAY' && request.refund.status === 'FAILED' && (
              <Button size="sm" variant="warning" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => retryRefund(request.id)}>Retry online refund</Button>
            )}
          </article>
        ))}
      </section>
      {reportNotice && (
        <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {reportNotice}
        </p>
      )}
      <ReportModal
        open={Boolean(reportTarget)}
        targetType="USER"
        targetId={reportTarget?.userId}
        targetLabel={reportTarget?.label}
        contextNote={reportTarget?.note}
        onClose={() => setReportTarget(null)}
        onSuccess={(msg) => setReportNotice(msg)}
      />
    </div>
  );
};
