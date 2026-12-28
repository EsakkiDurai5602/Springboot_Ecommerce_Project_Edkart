import React, { useState, useEffect, useCallback } from 'react';
import { Layers, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency } from '../../utils/formatters';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const SellerInventoryPage = () => {
  const [products, setProducts] = useState([]);
  const [stockInputs, setStockInputs] = useState({});
  const [costInputs, setCostInputs] = useState({});
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [error, setError] = useState('');
  const [costUpdatingId, setCostUpdatingId] = useState(null);

  const loadInventory = useCallback((silent = false) => {
    sellerService.getProducts().then((res) => {
      if (!Array.isArray(res)) {
        if (!silent) setLoading(false);
        return;
      }
      setProducts(res);
      const inputs = {};
      const costs = {};
      res.forEach((p) => {
        inputs[p.id] = p.stock;
        costs[p.id] = p.costPrice ?? '';
      });
      setStockInputs(inputs);
      setCostInputs(costs);
      if (!silent) setLoading(false);
    }).catch(() => {
      if (!silent) setLoading(false);
    });
  }, []);

  useEffect(() => {
    loadInventory(false);
    return subscribeLiveSync([SYNC_TOPICS.PRODUCTS, SYNC_TOPICS.ORDERS], () => loadInventory(true), {
      syncOnFocus: true,
      intervalMs: 12000,
    });
  }, [loadInventory]);

  const handleUpdateStock = async (productId) => {
    const newStock = stockInputs[productId];
    if (newStock === undefined || newStock < 0) return;

    setUpdatingId(productId);
    try {
      await sellerService.updateStock(productId, newStock);
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, stock: Number(newStock) } : p))
      );
      emitLiveSync([SYNC_TOPICS.PRODUCTS]);
      setSuccessMsg(`Stock updated successfully for item #${productId}`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateCost = async (productId) => {
    const rawCost = costInputs[productId];
    if (rawCost === '' || rawCost === undefined || Number(rawCost) < 0) {
      setError('Enter a non-negative unit cost before saving.');
      return;
    }
    setError('');
    setCostUpdatingId(productId);
    try {
      const updated = await sellerService.updateProduct(productId, { costPrice: Number(rawCost) });
      setProducts((current) => current.map((product) => product.id === productId ? updated : product));
      emitLiveSync([SYNC_TOPICS.PRODUCTS]);
    } catch (requestError) {
      setError(requestError.message || 'Could not save this unit cost.');
    } finally {
      setCostUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">Inventory Management</h1>
        <p className="text-xs text-slate-500">Monitor stock levels and apply verified warehouse adjustments</p>
      </div>

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && <div role="alert" className="p-3 rounded-xl bg-red-50 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</div>}

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading inventory...</div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto w-full shadow-sm">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="p-4 whitespace-nowrap">Product Details</th>
                <th className="p-4 whitespace-nowrap">Unit Price</th>
                <th className="p-4 whitespace-nowrap">Unit Cost (private)</th>
                <th className="p-4 whitespace-nowrap">Current Stock</th>
                <th className="p-4 whitespace-nowrap">Update Level</th>
                <th className="p-4 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="p-4 font-semibold text-slate-900 dark:text-white">
                    <p className="font-semibold text-slate-900 dark:text-white max-w-[240px] break-words leading-snug">{p.name}</p>
                    <span className="text-[10px] text-slate-400">{p.category}</span>
                  </td>
                  <td className="p-4 text-slate-600 dark:text-slate-300 font-bold">{formatCurrency(p.price)}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Unit cost for ${p.name}`}
                        value={costInputs[p.id] ?? ''}
                        onChange={(e) => setCostInputs({ ...costInputs, [p.id]: e.target.value })}
                        className="w-28 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        onClick={() => handleUpdateCost(p.id)}
                        disabled={costUpdatingId === p.id}
                        className="px-2.5 py-1.5 rounded-lg bg-brand-600 text-white text-[10px] font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {costUpdatingId === p.id ? 'Saving' : 'Save'}
                      </button>
                    </div>
                  </td>
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center whitespace-nowrap gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        p.stock <= 10
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                      }`}
                    >
                      {p.stock <= 10 && <AlertTriangle className="w-3 h-3" />}
                      {p.stock} units
                    </span>
                  </td>
                  <td className="p-4">
                    <input
                      type="number"
                      min="0"
                      value={stockInputs[p.id] !== undefined ? stockInputs[p.id] : p.stock}
                      onChange={(e) =>
                        setStockInputs({ ...stockInputs, [p.id]: Number(e.target.value) })
                      }
                      className="w-24 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleUpdateStock(p.id)}
                      disabled={updatingId === p.id}
                      className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ml-auto"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{updatingId === p.id ? 'Saving...' : 'Apply'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
