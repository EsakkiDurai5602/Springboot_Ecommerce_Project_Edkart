import React, { useEffect, useState } from 'react';
import { Users, Search, ShieldAlert, Eye, X, RefreshCw, Ban, ShieldBan, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import apiClient from '../../services/apiClient';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const AdminUsersPage = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/users', { params: { q: query || undefined, status: statusFilter } });
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [statusFilter]);
  useEffect(() => subscribeLiveSync([SYNC_TOPICS.DASHBOARD, SYNC_TOPICS.REPORTS], load), [statusFilter, query]);

  const openDetails = async (userId) => {
    setDetailLoading(true);
    try {
      const res = await apiClient.get(`/admin/users/${userId}`);
      setSelected(res.data);
    } finally {
      setDetailLoading(false);
    }
  };

  const updateStatus = async (userId, status) => {
    const reason = window.prompt(`Reason for setting user #${userId} to ${status}:`, `Admin moderation: ${status}`);
    if (reason === null) return;
    setActionBusy(true);
    setMessage('');
    try {
      await apiClient.put(`/admin/users/${userId}/status`, { status, reason });
      setMessage(`User #${userId} updated to ${status}.`);
      await load();
      if (selected?.id === userId) await openDetails(userId);
    } catch (err) {
      setMessage(err.message || 'Failed to update status.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-amber-500" /> User Management
          </h1>
          <p className="text-xs text-slate-500">View all customers, orders, returns, refunds, cancellations, reports & account status.</p>
        </div>
        <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={load}>
          Refresh
        </Button>
      </div>

      {message && <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 text-xs font-semibold">{message}</div>}

      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search by name, email, phone, or ID..."
            className="bg-transparent text-xs outline-none flex-1"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
          {['ALL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'REMOVED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button variant="primary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />} onClick={load}>
          Search
        </Button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto w-full max-w-full">
        <table className="w-full min-w-[760px] text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="p-3 whitespace-nowrap">User</th>
              <th className="p-3 whitespace-nowrap">Role</th>
              <th className="p-3 whitespace-nowrap">Status</th>
              <th className="p-3 whitespace-nowrap">Orders</th>
              <th className="p-3 whitespace-nowrap">Returns/Cancels</th>
              <th className="p-3 whitespace-nowrap">Reports</th>
              <th className="p-3 whitespace-nowrap text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">Loading users...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">No users found.</td></tr>
            ) : users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="p-3">
                  <p className="font-bold text-slate-900 dark:text-white">{u.fullName} <span className="text-slate-400 font-mono">#{u.id}</span></p>
                  <p className="text-[11px] text-slate-500 break-all">{u.email}</p>
                </td>
                <td className="p-3 font-semibold">{u.role}</td>
                <td className="p-3">
                  <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold ${u.accountStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {u.accountStatus}
                  </span>
                </td>
                <td className="p-3">{u.ordersCount}</td>
                <td className="p-3">{u.afterSalesCount}</td>
                <td className="p-3">{u.reportsAgainstCount > 0 ? <span className="text-rose-600 font-bold flex items-center gap-1"><ShieldAlert className="w-3 h-3" />{u.reportsAgainstCount}</span> : 0}</td>
                <td className="p-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button size="xs" variant="secondary" leftIcon={<Eye className="w-3 h-3" />} onClick={() => openDetails(u.id)}>
                      Details
                    </Button>
                    {u.role !== 'ADMIN' && u.accountStatus !== 'SUSPENDED' && (
                      <Button size="xs" variant="warning" disabled={actionBusy} leftIcon={<Ban className="w-3 h-3" />} onClick={() => updateStatus(u.id, 'SUSPENDED')}>
                        Suspend
                      </Button>
                    )}
                    {u.role !== 'ADMIN' && u.accountStatus !== 'BLOCKED' && (
                      <Button size="xs" variant="destructiveSoft" disabled={actionBusy} leftIcon={<ShieldBan className="w-3 h-3" />} onClick={() => updateStatus(u.id, 'BLOCKED')}>
                        Block
                      </Button>
                    )}
                    {u.role !== 'ADMIN' && u.accountStatus !== 'ACTIVE' && (
                      <Button size="xs" variant="successSoft" disabled={actionBusy} leftIcon={<CheckCircle2 className="w-3 h-3" />} onClick={() => updateStatus(u.id, 'ACTIVE')}>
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
                <h2 className="text-lg font-black">{selected.fullName} (#{selected.id})</h2>
                <p className="text-xs text-slate-500">{selected.email} • {selected.phone || 'No phone'} • Status: {selected.accountStatus}</p>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            {detailLoading ? <p className="text-xs text-slate-400">Loading details...</p> : (
              <>
                <div className="space-y-2">
                  <h3 className="font-bold text-sm">Orders ({selected.orders?.length || 0})</h3>
                  {(selected.orders || []).slice(0, 10).map((o) => (
                    <div key={o.orderNo || o.orderNumber} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between">
                      <div>
                        <p className="font-mono font-bold">#{o.orderNumber || o.orderNo} ({(o.items || o.orderItem || []).length} products)</p>
                        <p className="text-slate-500">{formatDateTime(o.orderDate || o.createdAt)} • {o.orderStatus || o.status}</p>
                      </div>
                      <span className="font-bold">{formatCurrency(o.totalAmount)}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <h3 className="font-bold text-sm">Returns, Cancellations & Refunds ({selected.afterSalesCases?.length || 0})</h3>
                  {(selected.afterSalesCases || []).map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between">
                      <span>Case #{c.id} • {c.caseType} • Order #{c.orderNo}</span>
                      <span className="font-bold">{c.status}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <h3 className="font-bold text-sm">Reports Against User ({selected.reportsAgainst?.length || 0})</h3>
                  {(selected.reportsAgainst || []).map((r) => (
                    <div key={r.id} className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 text-xs">
                      <p className="font-bold">Report #{r.id} • {r.reasonCode} • {r.status}</p>
                      <p className="text-slate-500">{r.description}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
