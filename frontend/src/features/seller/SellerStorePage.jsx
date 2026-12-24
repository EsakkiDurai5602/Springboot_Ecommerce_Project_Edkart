import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flag, ShieldCheck, Store } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { formatCurrency, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { ReportModal } from '../../components/ui/ReportModal';
import { useAuth } from '../../context/AuthContext';

export const SellerStorePage = () => {
  const { sellerId } = useParams();
  const { isAuthenticated } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showReport, setShowReport] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setLoading(true);
    apiClient
      .get(`/sellers/${sellerId}/public`)
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [sellerId]);

  if (loading) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-slate-400">Loading seller storefront…</div>;
  }

  if (!data?.seller) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-slate-500">Seller store not found.</div>;
  }

  const { seller, products = [] } = data;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 flex-shrink-0">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black text-slate-900 dark:text-white">{seller.businessName}</h1>
              {seller.verificationStatus === 'VERIFIED' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                  <ShieldCheck className="w-3 h-3" /> Verified Seller
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">{seller.businessDescription || 'Verified merchant on EdKart.'}</p>
            <p className="text-[11px] font-semibold text-slate-400 mt-1">{products.length} active products listed</p>
          </div>
        </div>
        {isAuthenticated && (
          <button
            onClick={() => setShowReport(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <Flag className="w-3.5 h-3.5" /> Report Seller
          </button>
        )}
      </div>

      {notice && (
        <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 text-xs font-semibold">
          {notice}
        </p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {products.map((p) => (
          <Link
            key={p.id}
            to={`/product/${p.id}`}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-indigo-400 transition-colors"
          >
            <img
              src={getProductImageUrl(p)}
              alt={p.name}
              onError={(e) => { e.target.src = CATEGORY_FALLBACK_IMAGES.default; }}
              className="w-full h-44 object-cover bg-slate-100 dark:bg-slate-800"
            />
            <div className="p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase text-indigo-600">{p.category}</p>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">{p.name}</h3>
              <p className="text-sm font-black text-slate-900 dark:text-white">{formatCurrency(p.price)}</p>
            </div>
          </Link>
        ))}
      </div>

      <ReportModal
        open={showReport}
        targetType="SELLER"
        targetId={seller.id}
        targetLabel={`Seller: ${seller.businessName}`}
        contextNote={`Storefront report for ${seller.businessName}`}
        onClose={() => setShowReport(false)}
        onSuccess={(msg) => setNotice(msg)}
      />
    </div>
  );
};
