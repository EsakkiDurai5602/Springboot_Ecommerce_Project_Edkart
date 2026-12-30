import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Store, Search, Eye, RefreshCw, ShieldAlert, Ban, ShieldBan, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PromptDialog } from '../../components/ui/PromptDialog';
import { useToast } from '../../components/ui/Toast';
import apiClient from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

const SELLER_MODERATION_PRESETS = {
  SUSPENDED: ['Under compliance review', 'Delivery SLA breaches', 'Pending buyer disputes', 'Product quality check'],
  BLOCKED: ['Counterfeit or misleading items', 'Fraudulent seller activity', 'Repeated policy violations', 'Abusive behavior'],
  ACTIVE: ['Compliance verified', 'Issue resolved', 'Appeal approved', 'Store reinstated'],
};

export const AdminSellersPage = () => {
  const { addToast } = useToast();
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [verifFilter, setVerifFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(0);
  const [meta, setMeta] = useState({ totalElements: 0, totalPages: 1 });
  const [actionBusy, setActionBusy] = useState(false);
  const [promptState, setPromptState] = useState(null);

  const load = useCallback(async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/sellers/directory', {
        params: {
          q: query || undefined,
          status: statusFilter,
          verificationStatus: verifFilter,
          sortBy,
          sortDir,
          page: targetPage,
          size: 15,
        },
      });
      setSellers(Array.isArray(res.data?.content) ? res.data.content : []);
      setMeta({
        totalElements: res.data?.totalElements ?? 0,
        totalPages: Math.max(1, res.data?.totalPages ?? 1),
      });
    } catch {
      setSellers([]);
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, verifFilter, sortBy, sortDir, page]);

  useEffect(() => { load(page); }, [statusFilter, verifFilter, sortBy, sortDir, page]);
  useEffect(() => subscribeLiveSync([SYNC_TOPICS.DASHBOARD, SYNC_TOPICS.REPORTS, SYNC_TOPICS.PRODUCTS], () => load(page)), [load, page]);

  const handleSearch = () => {
    if (page === 0) load(0);
    else setPage(0);
  };

  const handleConfirmStatus = async (reason) => {
    if (!promptState) return;
    setActionBusy(true);
    try {
      await apiClient.put(`/admin/sellers/${promptState.sellerId}/status`, { status: promptState.status, reason });
      addToast(`${promptState.businessName} (#${promptState.sellerId}) updated to ${promptState.status}.`, promptState.status === 'ACTIVE' ? 'success' : 'warning');
      setPromptState(null);
      await load(page);
    } catch (err) {
      addToast(err.message || 'Failed to update seller status.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-6 h-6 text-teal-600 dark:text-amber-400" /> Sellers ({meta.totalElements})
          </h1>
          <p className="text-xs text-slate-500">
            Dedicated merchant directory with KYC verification, revenue & profit metrics. Click any seller to open their full profile.
          </p>
        </div>
        <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => load(page)}>
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search seller store name, email, phone, or ID..." className="bg-transparent text-xs outline-none flex-1" />
        </div>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          {['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED'].map((s) => <option key={s} value={s}>Status: {s}</option>)}
        </select>
        <select value={verifFilter} onChange={(e) => { setVerifFilter(e.target.value); setPage(0); }} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          {['ALL', 'VERIFIED', 'PENDING', 'REJECTED', 'SUSPENDED'].map((v) => <option key={v} value={v}>KYC: {v}</option>)}
        </select>
        <select value={`${sortBy}:${sortDir}`} onChange={(e) => { const [b, d] = e.target.value.split(':'); setSortBy(b); setSortDir(d); setPage(0); }} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          <option value="createdAt:desc">Newest first</option>
          <option value="businessName:asc">Store A–Z</option>
          <option value="verificationStatus:asc">KYC Status</option>
        </select>
        <Button variant="primary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />} onClick={handleSearch}>
          Apply
        </Button>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-coastal-line dark:border-slate-800 overflow-x-auto w-full max-w-full shadow-sm">
        <table className="w-full min-w-[880px] text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="p-3 whitespace-nowrap">Seller Store</th>
              <th className="p-3 whitespace-nowrap">Status</th>
              <th className="p-3 whitespace-nowrap">KYC</th>
              <th className="p-3 whitespace-nowrap">Products</th>
              <th className="p-3 whitespace-nowrap">Revenue</th>
              <th className="p-3 whitespace-nowrap">Profit</th>
              <th className="p-3 whitespace-nowrap">Reports</th>
              <th className="p-3 whitespace-nowrap text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={8} className="p-8 text-center text-slate-400">Loading sellers...</td></tr>
            ) : sellers.length === 0 ? (
              <tr><td colSpan={8} className="p-8 text-center text-slate-400">No sellers match your filters.</td></tr>
            ) : sellers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="p-3">
                  <Link to={`/admin/sellers/${s.id}`} className="group block">
                    <p className="font-bold text-slate-900 dark:text-white group-hover:text-brand-600 transition-colors">
                      {s.businessName} <span className="text-slate-400 font-mono">#{s.id}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 break-all">{s.businessEmail}</p>
                  </Link>
                </td>
                <td className="p-3">
                  <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${s.moderationStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {s.moderationStatus}
                  </span>
                </td>
                <td className="p-3">
                  <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${s.verificationStatus === 'VERIFIED' ? 'bg-sky-100 text-sky-700' : 'bg-amber-100 text-amber-800'}`}>
                    {s.verificationStatus}
                  </span>
                </td>
                <td className="p-3 font-semibold">{s.productsCount}</td>
                <td className="p-3 font-semibold whitespace-nowrap">{formatCurrency(s.totalRevenue || 0)}</td>
                <td className="p-3 font-semibold text-emerald-600 whitespace-nowrap">{s.grossProfit != null ? formatCurrency(s.grossProfit) : 'N/A'}</td>
                <td className="p-3">{s.reportsAgainstCount > 0 ? <span className="text-rose-600 font-bold inline-flex items-center gap-1"><ShieldAlert className="w-3 h-3" />{s.reportsAgainstCount}</span> : 0}</td>
                <td className="p-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Link to={`/admin/sellers/${s.id}`}>
                      <Button size="xs" variant="secondary" leftIcon={<Eye className="w-3 h-3" />}>Profile</Button>
                    </Link>
                    {s.moderationStatus !== 'SUSPENDED' && (
                      <Button size="xs" variant="warning" disabled={actionBusy} leftIcon={<Ban className="w-3 h-3" />} onClick={() => setPromptState({ sellerId: s.id, businessName: s.businessName, status: 'SUSPENDED' })}>
                        Suspend
                      </Button>
                    )}
                    {s.moderationStatus !== 'BLOCKED' && (
                      <Button size="xs" variant="destructiveSoft" disabled={actionBusy} leftIcon={<ShieldBan className="w-3 h-3" />} onClick={() => setPromptState({ sellerId: s.id, businessName: s.businessName, status: 'BLOCKED' })}>
                        Block
                      </Button>
                    )}
                    {s.moderationStatus !== 'ACTIVE' && (
                      <Button size="xs" variant="successSoft" disabled={actionBusy} leftIcon={<CheckCircle2 className="w-3 h-3" />} onClick={() => setPromptState({ sellerId: s.id, businessName: s.businessName, status: 'ACTIVE' })}>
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

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Page {page + 1} of {meta.totalPages} • {meta.totalElements} sellers</span>
        <div className="flex items-center gap-2">
          <Button size="xs" variant="outline" disabled={page <= 0} leftIcon={<ChevronLeft className="w-3.5 h-3.5" />} onClick={() => setPage((p) => Math.max(0, p - 1))}>Prev</Button>
          <Button size="xs" variant="outline" disabled={page + 1 >= meta.totalPages} rightIcon={<ChevronRight className="w-3.5 h-3.5" />} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      <PromptDialog
        isOpen={!!promptState}
        onClose={() => setPromptState(null)}
        onSubmit={handleConfirmStatus}
        isLoading={actionBusy}
        tone={promptState?.status === 'ACTIVE' ? 'success' : promptState?.status === 'SUSPENDED' ? 'warning' : 'danger'}
        title={promptState?.status === 'ACTIVE' ? 'Reactivate Seller Store' : promptState?.status === 'SUSPENDED' ? 'Suspend Seller Store' : 'Block Seller Store'}
        targetLabel={promptState ? `${promptState.businessName} • #${promptState.sellerId}` : ''}
        subtitle={promptState?.status === 'ACTIVE' ? 'Restores storefront access and makes active products visible again.' : `Sets seller status to ${promptState?.status}.`}
        label="Moderation Reason"
        defaultValue={promptState ? `Admin moderation: ${promptState.status}` : ''}
        presets={promptState ? (SELLER_MODERATION_PRESETS[promptState.status] || []) : []}
        confirmText={promptState?.status === 'ACTIVE' ? 'Reactivate' : promptState?.status === 'SUSPENDED' ? 'Suspend' : 'Block'}
      />
    </div>
  );
};
