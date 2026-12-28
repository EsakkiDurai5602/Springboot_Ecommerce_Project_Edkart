import React, { useEffect, useState } from 'react';
import { Store, Search, Eye, X, RefreshCw, ShieldAlert, Ban, ShieldBan, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import apiClient from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const AdminSellersPage = () => {
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/sellers', { params: { q: query || undefined, status: statusFilter } });
      setSellers(Array.isArray(res.data) ? res.data : []);
    } catch {
      setSellers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [statusFilter]);
  useEffect(() => subscribeLiveSync([SYNC_TOPICS.DASHBOARD, SYNC_TOPICS.REPORTS, SYNC_TOPICS.PRODUCTS], load), [statusFilter, query]);

  const openDetails = async (sellerId) => {
    const res = await apiClient.get(`/admin/sellers/${sellerId}`);
    setSelected(res.data);
  };

  const updateStatus = async (sellerId, status) => {
    const reason = window.prompt(`Reason for setting seller #${sellerId} to ${status}:`, `Admin moderation: ${status}`);
    if (reason === null) return;
    try {
      await apiClient.put(`/admin/sellers/${sellerId}/status`, { status, reason });
      setMessage(`Seller #${sellerId} updated to ${status}.`);
      await load();
      if (selected?.profile?.id === sellerId) await openDetails(sellerId);
    } catch (err) {
      setMessage(err.message || 'Failed to update seller status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-6 h-6 text-amber-500" /> Seller Management
          </h1>
          <p className="text-xs text-slate-500">Monitor seller products, revenue, profit, discounts, refunds, reports & account status.</p>
        </div>
        <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={load}>
          Refresh
        </Button>
      </div>

      {message && <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 text-xs font-semibold">{message}</div>}

      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="Search seller business name, email, or ID..." className="bg-transparent text-xs outline-none flex-1" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          {['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button variant="primary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />} onClick={load}>
          Search
        </Button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto w-full max-w-full">
        <table className="w-full min-w-[820px] text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="p-3 whitespace-nowrap">Seller</th>
              <th className="p-3 whitespace-nowrap">Status</th>
              <th className="p-3 whitespace-nowrap">Products</th>
              <th className="p-3 whitespace-nowrap">Revenue</th>
              <th className="p-3 whitespace-nowrap">Profit</th>
              <th className="p-3 whitespace-nowrap">Discounts</th>
              <th className="p-3 whitespace-nowrap">Reports</th>
              <th className="p-3 whitespace-nowrap text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={8} className="p-6 text-center text-slate-400">Loading sellers...</td></tr>
            ) : sellers.length === 0 ? (
              <tr><td colSpan={8} className="p-6 text-center text-slate-400">No sellers found.</td></tr>
            ) : sellers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="p-3">
                  <p className="font-bold text-slate-900 dark:text-white">{s.businessName} <span className="text-slate-400 font-mono">#{s.id}</span></p>
                  <p className="text-[11px] text-slate-500 break-all">{s.businessEmail}</p>
                </td>
                <td className="p-3"><span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold ${s.moderationStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{s.moderationStatus}</span></td>
                <td className="p-3">{s.productsCount}</td>
                <td className="p-3 font-semibold">{formatCurrency(s.totalRevenue || 0)}</td>
                <td className="p-3 font-semibold text-emerald-600">{s.grossProfit != null ? formatCurrency(s.grossProfit) : 'N/A'}</td>
                <td className="p-3">{s.discountsCount}</td>
                <td className="p-3">{s.reportsAgainstCount > 0 ? <span className="text-rose-600 font-bold flex items-center gap-1"><ShieldAlert className="w-3 h-3" />{s.reportsAgainstCount}</span> : 0}</td>
                <td className="p-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button size="xs" variant="secondary" leftIcon={<Eye className="w-3 h-3" />} onClick={() => openDetails(s.id)}>
                      Details
                    </Button>
                    {s.moderationStatus !== 'SUSPENDED' && (
                      <Button size="xs" variant="warning" leftIcon={<Ban className="w-3 h-3" />} onClick={() => updateStatus(s.id, 'SUSPENDED')}>
                        Suspend
                      </Button>
                    )}
                    {s.moderationStatus !== 'BLOCKED' && (
                      <Button size="xs" variant="destructiveSoft" leftIcon={<ShieldBan className="w-3 h-3" />} onClick={() => updateStatus(s.id, 'BLOCKED')}>
                        Block
                      </Button>
                    )}
                    {s.moderationStatus !== 'ACTIVE' && (
                      <Button size="xs" variant="successSoft" leftIcon={<CheckCircle2 className="w-3 h-3" />} onClick={() => updateStatus(s.id, 'ACTIVE')}>
                        Reactivate
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-lg font-black">{selected.profile?.businessName} (#{selected.profile?.id})</h2>
                <p className="text-xs text-slate-500">{selected.profile?.businessEmail} • Status: {selected.profile?.moderationStatus}</p>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Revenue</p><p className="font-black">{formatCurrency(selected.analytics?.totalRevenue || 0)}</p></div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Profit</p><p className="font-black text-emerald-600">{selected.analytics?.grossProfit != null ? formatCurrency(selected.analytics.grossProfit) : 'N/A'}</p></div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Products</p><p className="font-black">{selected.products?.length || 0}</p></div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Discounts</p><p className="font-black">{selected.discounts?.length || 0}</p></div>
            </div>
            <div>
              <h3 className="font-bold text-sm mb-2">Products ({selected.products?.length || 0})</h3>
              <div className="space-y-1.5 text-xs">
                {(selected.products || []).slice(0, 12).map((p) => (
                  <div key={p.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between">
                    <span className="font-semibold">{p.name}</span>
                    <span>{formatCurrency(p.price)} • Stock: {p.stock}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-bold text-sm mb-2">Reports Against Seller ({selected.reportsAgainst?.length || 0})</h3>
              <div className="space-y-1.5 text-xs">
                {(selected.reportsAgainst || []).map((r) => (
                  <div key={r.id} className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900">
                    <p className="font-bold">Report #{r.id} • {r.reasonCode} • {r.status}</p>
                    <p className="text-slate-500">{r.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
