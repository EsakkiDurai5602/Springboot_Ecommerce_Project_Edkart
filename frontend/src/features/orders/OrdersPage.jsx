import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import {
  useAcknowledgeRefundMutation,
  useGetCustomerCasesQuery,
  useGetCustomerOrdersQuery,
  useGetPaymentAttemptsQuery,
  useRequestAfterSalesCaseMutation,
} from '../../store/edkartApi';
import { formatCurrency, formatDateTime, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ReportModal } from '../../components/ui/ReportModal';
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
  const skipPrivateQueries = !isAuthenticated || !user?.id;
  const queryOpts = {
    skip: skipPrivateQueries,
    pollingInterval: skipPrivateQueries ? 0 : 8000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  };
  const ordersQuery = useGetCustomerOrdersQuery(user?.id, queryOpts);
  const paymentAttemptsQuery = useGetPaymentAttemptsQuery(user?.id, queryOpts);
  const afterSalesQuery = useGetCustomerCasesQuery(user?.id, queryOpts);
  const orders = ordersQuery.data || [];
  const paymentAttempts = paymentAttemptsQuery.data || [];
  const afterSalesCases = afterSalesQuery.data || [];
  const loading = isAuthenticated
    && (ordersQuery.isLoading || paymentAttemptsQuery.isLoading || afterSalesQuery.isLoading);
  const loadError = [ordersQuery.error, paymentAttemptsQuery.error, afterSalesQuery.error]
    .map((error) => error?.data?.message || error?.message)
    .find(Boolean) || '';
  const refreshing = ordersQuery.isFetching || paymentAttemptsQuery.isFetching || afterSalesQuery.isFetching;
  const refreshData = useCallback(() => {
    if (skipPrivateQueries) return;
    ordersQuery.refetch();
    paymentAttemptsQuery.refetch();
    afterSalesQuery.refetch();
  }, [skipPrivateQueries, ordersQuery.refetch, paymentAttemptsQuery.refetch, afterSalesQuery.refetch]);

  useEffect(() => {
    if (skipPrivateQueries) return undefined;
    return subscribeLiveSync([SYNC_TOPICS.ORDERS], refreshData);
  }, [skipPrivateQueries, refreshData]);
  const [requestDraft, setRequestDraft] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [requestCase, { isLoading: requestBusy }] = useRequestAfterSalesCaseMutation();
  const [acknowledgeRefundRequest] = useAcknowledgeRefundMutation();
  const visiblePaymentAttempts = paymentAttempts.filter(
    (attempt) => String(attempt.status).toUpperCase() !== 'PAID'
  );

  const submitAfterSalesRequest = async (event) => {
    event.preventDefault();
    if (!requestDraft) return;
    setActionError('');
    setActionMessage('');
    try {
      await requestCase({
        orderNo: requestDraft.orderNo,
        caseType: requestDraft.caseType,
        reasonCode: requestDraft.reasonCode,
        customerNote: requestDraft.customerNote,
        items: [{ orderItemId: requestDraft.orderItemId, quantity: Number(requestDraft.quantity) }],
      }).unwrap();
      setRequestDraft(null);
      emitLiveSync([SYNC_TOPICS.ORDERS]);
      setActionMessage(requestDraft.caseType === 'RETURN'
        ? 'Your return request was sent to the seller.'
        : 'Your cancellation request was sent to the seller.');
    } catch (error) {
      setActionError(error?.data?.message || error.message || 'We could not submit your request. Please try again.');
    }
  };

  const acknowledgeRefund = async (caseId) => {
    setActionError('');
    try {
      await acknowledgeRefundRequest(caseId).unwrap();
    } catch (error) {
      setActionError(error?.data?.message || error.message || 'Could not acknowledge this refund yet.');
    }
  };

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
            disabled={refreshing}
            onClick={refreshData}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="p-8 text-center rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 space-y-4 max-w-lg mx-auto">
          <p className="text-sm text-red-700 dark:text-red-300">{loadError}</p>
          <Button variant="secondary" onClick={refreshData}>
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
          {actionMessage && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{actionMessage}</p>}
          {actionError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">{actionError}</p>}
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

                <div className="space-y-1 sm:text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Products</span>
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {(ord.items || []).length} {(ord.items || []).length === 1 ? 'product' : 'products'} (
                    {(ord.items || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0)}{' '}
                    {(ord.items || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0) === 1 ? 'unit' : 'units'})
                  </p>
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
                      : ord.orderStatus === 'CANCELLED' || ord.orderStatus === 'RETURNED'
                      ? 'danger'
                      : ord.orderStatus === 'SHIPPED'
                      ? 'brand'
                      : 'warning'
                  }
                  size="md"
                  dot
                >
                  {ord.orderStatus === 'PROCESSING' ? 'Processing' : ord.orderStatus === 'SHIPPED' ? 'On the way' : ord.orderStatus === 'DELIVERED' ? 'Delivered' : ord.orderStatus === 'CANCELLED' ? 'Cancelled' : ord.orderStatus}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                <span>
                  Payment: <strong className={ord.paymentStatus === 'PAID' ? 'text-emerald-600 dark:text-emerald-400' : ord.paymentStatus === 'FAILED' ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}>
                    {ord.paymentStatus === 'PAID' ? 'Paid' : ord.paymentStatus === 'PARTIALLY_REFUNDED' ? 'Partially refunded' : ord.paymentStatus === 'REFUNDED' ? 'Refunded' : ord.paymentStatus === 'PENDING' ? 'Pending' : ord.paymentStatus === 'FAILED' ? 'Failed' : 'Status unavailable'}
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
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-[10px] text-slate-500">
                            {item.fulfillmentStatus === 'DELIVERED' ? 'Delivered' : item.fulfillmentStatus === 'SHIPPED' ? 'Shipped' : item.fulfillmentStatus === 'CANCELLED' ? 'Cancelled' : item.fulfillmentStatus === 'RETURNED' ? 'Returned' : item.fulfillmentStatus === 'CANCEL_REQUESTED' ? 'Cancellation requested' : 'Processing'}
                          </span>
                          {item.fulfillmentStatus === 'PROCESSING' && (
                            <button
                              className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              onClick={() => {
                                setActionError('');
                                setRequestDraft({ orderNo: ord.orderNumber, orderItemId: item.id, quantity: item.quantity, caseType: 'CANCELLATION', reasonCode: 'CHANGED_MIND', customerNote: '' });
                              }}
                            >
                              Request cancellation
                            </button>
                          )}
                          {item.fulfillmentStatus === 'DELIVERED' && (
                            <button
                              className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              onClick={() => {
                                setActionError('');
                                setRequestDraft({ orderNo: ord.orderNumber, orderItemId: item.id, quantity: item.quantity, caseType: 'RETURN', reasonCode: 'OTHER', customerNote: '' });
                              }}
                            >
                              Start return
                            </button>
                          )}
                          {(item.sellerId || item.product?.sellerProfile?.id) && (
                            <button
                              type="button"
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-[10px] font-bold transition-colors dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                              onClick={() =>
                                setReportTarget({
                                  sellerId: item.sellerId || item.product?.sellerProfile?.id,
                                  label: `Seller for ${item.name} (#${ord.orderNumber})`,
                                  note: `Order #${ord.orderNumber}: Issue with ${item.name}.`,
                                })
                              }
                            >
                              Report seller
                            </button>
                          )}
                        </div>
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
          {afterSalesCases.length > 0 && (
            <section className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="font-bold text-slate-900 dark:text-white">Returns, cancellations & refunds</h2>
              {afterSalesCases.map((item) => (
                <article key={item.id} className="border-t border-slate-100 dark:border-slate-800 pt-4 text-xs space-y-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{item.caseType === 'RETURN' ? 'Return' : 'Cancellation'} · {item.orderNo}</strong>
                    <span className="font-semibold">{item.status.replaceAll('_', ' ')}</span>
                  </div>
                  <p className="text-slate-500">{item.items?.map((line) => `${line.name} × ${line.quantity}`).join(', ')} · Seller: {item.sellerName}</p>
                  {item.refund && (
                    <p className="text-slate-600 dark:text-slate-300">
                      Refund {formatCurrency(item.refund.amount)} · {item.refund.status.replaceAll('_', ' ')}
                      {item.refund.reference ? ` · Ref: ${item.refund.reference}` : ''}
                    </p>
                  )}
                  {item.refund?.status === 'COMPLETED' && !item.refund.acknowledgedAt && (
                    <Button size="sm" onClick={() => acknowledgeRefund(item.id)}>Acknowledge refund</Button>
                  )}
                  {item.refund?.acknowledgedAt && <p className="text-emerald-600">Refund acknowledged</p>}
                </article>
              ))}
            </section>
          )}
        </div>
      )}
      {requestDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 p-4 flex items-center justify-center">
          <form onSubmit={submitAfterSalesRequest} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div>
              <h2 className="font-bold text-lg text-slate-900 dark:text-white">{requestDraft.caseType === 'RETURN' ? 'Request a return' : 'Request a cancellation'}</h2>
              <p className="text-xs text-slate-500 mt-1">Requests are reviewed by the seller. Return requests must be made within 7 days of delivery.</p>
            </div>
            <label className="block text-xs font-semibold">
              Reason
              <select value={requestDraft.reasonCode} onChange={(event) => setRequestDraft({ ...requestDraft, reasonCode: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2">
                <option value="CHANGED_MIND">Changed my mind</option>
                <option value="DAMAGED">Item arrived damaged</option>
                <option value="WRONG_ITEM">Received the wrong item</option>
                <option value="NOT_AS_DESCRIBED">Not as described</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="block text-xs font-semibold">
              Quantity
              <input type="number" min="1" max={requestDraft.quantity} value={requestDraft.quantity} onChange={(event) => setRequestDraft({ ...requestDraft, quantity: event.target.value })} required className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
            </label>
            <label className="block text-xs font-semibold">
              Note (optional)
              <textarea value={requestDraft.customerNote} onChange={(event) => setRequestDraft({ ...requestDraft, customerNote: event.target.value })} maxLength={1000} rows="3" className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setRequestDraft(null)}>Close</Button>
              <Button type="submit" disabled={requestBusy}>{requestBusy ? 'Submitting...' : 'Submit request'}</Button>
            </div>
          </form>
        </div>
      )}
      <ReportModal
        open={Boolean(reportTarget)}
        targetType="SELLER"
        targetId={reportTarget?.sellerId}
        targetLabel={reportTarget?.label}
        contextNote={reportTarget?.note}
        onClose={() => setReportTarget(null)}
        onSuccess={(msg) => setActionMessage(msg)}
      />
    </div>
  );
};
