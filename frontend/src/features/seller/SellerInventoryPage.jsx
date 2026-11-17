import React, { useState, useEffect } from 'react';
import { Layers, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency } from '../../utils/formatters';

export const SellerInventoryPage = () => {
  const [products, setProducts] = useState([]);
  const [stockInputs, setStockInputs] = useState({});
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  useEffect(() => {
    sellerService.getProducts().then((res) => {
      setProducts(res || []);
      const inputs = {};
      (res || []).forEach((p) => {
        inputs[p.id] = p.stock;
      });
      setStockInputs(inputs);
      setLoading(false);
    });
  }, []);

  const handleUpdateStock = async (productId) => {
    const newStock = stockInputs[productId];
    if (newStock === undefined || newStock < 0) return;

    setUpdatingId(productId);
    try {
      await sellerService.updateStock(productId, newStock);
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, stock: Number(newStock) } : p))
      );
      setSuccessMsg(`Stock updated successfully for item #${productId}`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } finally {
      setUpdatingId(null);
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

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading inventory...</div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="p-4">Product Details</th>
                <th className="p-4">Unit Price</th>
                <th className="p-4">Current Stock</th>
                <th className="p-4">Update Level</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="p-4 font-semibold text-slate-900 dark:text-white">
                    <p className="truncate max-w-xs">{p.name}</p>
                    <span className="text-[10px] text-slate-400">{p.category}</span>
                  </td>
                  <td className="p-4 text-slate-600 dark:text-slate-300 font-bold">{formatCurrency(p.price)}</td>
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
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
                      className="w-24 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleUpdateStock(p.id)}
                      disabled={updatingId === p.id}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 ml-auto"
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
