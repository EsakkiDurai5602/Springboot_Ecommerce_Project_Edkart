import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Users, Search, ShieldAlert, Eye, RefreshCw, Ban, ShieldBan, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PromptDialog } from '../../components/ui/PromptDialog';
import { useToast } from '../../components/ui/Toast';
import apiClient from '../../services/apiClient';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

const USER_MODERATION_PRESETS = {
  SUSPENDED: ['Under investigation', 'Repeated return misuse', 'Temporary cooldown', 'Pending dispute review'],
  BLOCKED: ['Fraud or payment abuse', 'Abusive / threatening behavior', 'Repeated policy violations', 'Fake or spam orders'],
  ACTIVE: ['Issue resolved', 'Appeal approved', 'Verified legitimate', 'Cooldown completed'],
};

export const AdminUsersPage = () => {
  const { addToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(0);
  const [meta, setMeta] = useState({ totalElements: 0, totalPages: 1, size: 15 });
  const [actionBusy, setActionBusy] = useState(false);
  const [promptState, setPromptState] = useState(null);

  const load = useCallback(async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/customers', {
        params: {
          q: query || undefined,
          status: statusFilter,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          sortBy,
          sortDir,
          page: targetPage,
          size: 15,
        },
      });
      setCustomers(Array.isArray(res.data?.content) ? res.data.content : []);
      setMeta({
        totalElements: res.data?.totalElements ?? 0,
        totalPages: Math.max(1, res.data?.totalPages ?? 1),
        size: res.data?.size ?? 15,
      });
    } catch {
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, fromDate, toDate, sortBy, sortDir, page]);

  useEffect(() => { load(page); }, [statusFilter, sortBy, sortDir, page]);
  useEffect(() => subscribeLiveSync([SYNC_TOPICS.DASHBOARD, SYNC_TOPICS.REPORTS], () => load(page)), [load, page]);

  const handleSearch = () => {
    if (page === 0) load(0);
    else setPage(0);
  };

  const handleConfirmStatus = async (reason) => {
    if (!promptState) return;
    setActionBusy(true);
    try {
      await apiClient.put(`/admin/customers/${promptState.userId}/status`, { status: promptState.status, reason });
      addToast(`${promptState.userName} (#${promptState.userId}) updated to ${promptState.status}.`, promptState.status === 'ACTIVE' ? 'success' : 'warning');
      setPromptState(null);
      await load(page);
    } catch (err) {
      addToast(err.message || 'Failed to update customer status.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-brand-600 dark:text-cyan-400" /> Customers ({meta.totalElements})
          </h1>
          <p className="text-xs text-slate-500">
            Dedicated customer directory (admin and seller accounts excluded). Click any customer to open their full profile.
          </p>
        </div>
        <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => load(page)}>
          Refresh
        </Button>
      </div>

      {/* Filters & Sorting */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search customer name, email, phone, or ID..."
            className="bg-transparent text-xs outline-none flex-1"
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          {['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="Registered from date" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="Registered to date" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs" />
        <select value={`${sortBy}:${sortDir}`} onChange={(e) => { const [b, d] = e.target.value.split(':'); setSortBy(b); setSortDir(d); setPage(0); }} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="fullName:asc">Name A–Z</option>
          <option value="accountStatus:asc">Status</option>
        </select>
        <Button variant="primary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />} onClick={handleSearch}>
          Apply
        </Button>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-coastal-line dark:border-slate-800 overflow-x-auto w-full max-w-full shadow-sm">
        <table className="w-full min-w-[820px] text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="p-3 whitespace-nowrap">Customer</th>
              <th className="p-3 whitespace-nowrap">Status</th>
              <th className="p-3 whitespace-nowrap">Orders</th>
              <th className="p-3 whitespace-nowrap">Total Spent</th>
              <th className="p-3 whitespace-nowrap">Returns</th>
              <th className="p-3 whitespace-nowrap">Reports</th>
              <th className="p-3 whitespace-nowrap">Joined</th>
              <th className="p-3 whitespace-nowrap text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={8} className="p-8 text-center text-slate-400">Loading customers...</td></tr>
            ) : customers.length === 0 ? (
              <tr><td colSpan={8} className="p-8 text-center text-slate-400">No customers match your filters.</td></tr>
            ) : customers.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="p-3">
                  <Link to={`/admin/customers/${u.id}`} className="group block">
                    <p className="font-bold text-slate-900 dark:text-white group-hover:text-brand-600 transition-colors">
                      {u.fullName} <span className="text-slate-400 font-mono">#{u.id}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 break-all">{u.email}</p>
                  </Link>
                </td>
                <td className="p-3">
                  <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${u.accountStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : u.accountStatus === 'SUSPENDED' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>
                    {u.accountStatus}
                  </span>
                </td>
                <td className="p-3 font-semibold">{u.ordersCount}</td>
                <td className="p-3 font-semibold whitespace-nowrap">{formatCurrency(u.totalSpent || 0)}</td>
                <td className="p-3">{u.afterSalesCount}</td>
                <td className="p-3">{u.reportsAgainstCount > 0 ? <span className="text-rose-600 font-bold inline-flex items-center gap-1"><ShieldAlert className="w-3 h-3" />{u.reportsAgainstCount}</span> : 0}</td>
                <td className="p-3 whitespace-nowrap text-[11px] text-slate-500">{formatDateTime(u.createdAt)}</td>
                <td className="p-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Link to={`/admin/customers/${u.id}`}>
                      <Button size="xs" variant="secondary" leftIcon={<Eye className="w-3 h-3" />}>Profile</Button>
                    </Link>
                    {u.accountStatus !== 'SUSPENDED' && (
                      <Button size="xs" variant="warning" disabled={actionBusy} leftIcon={<Ban className="w-3 h-3" />} onClick={() => setPromptState({ userId: u.id, userName: u.fullName, status: 'SUSPENDED' })}>
                        Suspend
                      </Button>
                    )}
                    {u.accountStatus !== 'BLOCKED' && (
                      <Button size="xs" variant="destructiveSoft" disabled={actionBusy} leftIcon={<ShieldBan className="w-3 h-3" />} onClick={() => setPromptState({ userId: u.id, userName: u.fullName, status: 'BLOCKED' })}>
                        Block
                      </Button>
                    )}
                    {u.accountStatus !== 'ACTIVE' && (
                      <Button size="xs" variant="successSoft" disabled={actionBusy} leftIcon={<CheckCircle2 className="w-3 h-3" />} onClick={() => setPromptState({ userId: u.id, userName: u.fullName, status: 'ACTIVE' })}>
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
        <span>Page {page + 1} of {meta.totalPages} • {meta.totalElements} customers</span>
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
        title={promptState?.status === 'ACTIVE' ? 'Reactivate Customer Account' : promptState?.status === 'SUSPENDED' ? 'Suspend Customer Account' : 'Block Customer Account'}
        targetLabel={promptState ? `${promptState.userName} • #${promptState.userId}` : ''}
        subtitle={promptState?.status === 'ACTIVE' ? 'Restores login and shopping access immediately.' : `Sets account status to ${promptState?.status} and records an audit entry.`}
        label="Moderation Reason"
        defaultValue={promptState ? `Admin moderation: ${promptState.status}` : ''}
        presets={promptState ? (USER_MODERATION_PRESETS[promptState.status] || []) : []}
        confirmText={promptState?.status === 'ACTIVE' ? 'Reactivate' : promptState?.status === 'SUSPENDED' ? 'Suspend' : 'Block'}
      />
    </div>
  );
};
