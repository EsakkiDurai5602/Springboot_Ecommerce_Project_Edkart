import React, { useState, useEffect } from 'react';
import { Package, Plus, Search, Edit2, Trash2 } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency, getProductImageUrl } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';

export const SellerProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    sellerService.getProducts().then((res) => {
      setProducts(res || []);
      setLoading(false);
    });
  }, []);

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">My Listed Products</h1>
          <p className="text-xs text-slate-500">Products exclusive to your merchant storefront</p>
        </div>
      </div>

      <div className="flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by product name or category..."
          className="flex-1 text-xs bg-transparent border-none text-slate-900 dark:text-white focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading catalog...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          No products found matching your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((prod) => (
            <div
              key={prod.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-3">
                <img
                  src={getProductImageUrl(prod.images?.[0]?.url, prod.category)}
                  alt={prod.name}
                  className="w-14 h-14 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {prod.category}
                  </span>
                  <h3 className="font-bold text-xs text-slate-900 dark:text-white truncate">{prod.name}</h3>
                  <p className="text-xs font-black text-slate-900 dark:text-white">{formatCurrency(prod.price)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 font-semibold">Stock: {prod.stock} units</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  prod.stock > 10 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                }`}>
                  {prod.stock > 0 ? 'ACTIVE' : 'OUT_OF_STOCK'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
