import React, { useEffect, useState } from 'react';
import { Flag, RefreshCw } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

export const AdminReportsPage = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/reports', { params: { status: statusFilter } });
      setReports(Array.isArray(res.data) ? res.data : []);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [statusFilter]);
  useEffect(() => subscribeLiveSync([SYNC_TOPICS.REPORTS], load), [statusFilter]);

  const resolve = async (reportId, status, accountAction = 'NONE', durationDays = null) => {
    const adminNote = window.prompt(`Admin note for Report #${reportId} (${status} / ${accountAction}):`, `Marked ${status}`);
    if (adminNote === null) return;
    try {
      await apiClient.put(`/admin/reports/${reportId}/resolve`, { status, accountAction, adminNote, durationDays });
      setMessage(`Report #${reportId} resolved as ${status}${accountAction !== 'NONE' ? ` (${accountAction}${durationDays ? ` ${durationDays}d` : ''})` : ''}.`);
      load();
    } catch (err) {
      setMessage(err.message || 'Unable to resolve report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Flag className="w-6 h-6 text-rose-500" /> Reports &amp; Disputes
          </h1>
          <p className="text-xs text-slate-500">Review customer-vs-seller and seller-vs-customer reports. Mark legitimate, suspend, block, remove, or dismiss.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold">
            {['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'LEGITIMATE', 'NOT_LEGITIMATE', 'RESOLVED', 'REJECTED', 'ESCALATED'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>
      </div>

      {message && <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-4 py-2.5 text-xs font-semibold">{message}</div>}

      {loading ? (
        <p className="text-xs text-slate-400">Loading reports...</p>
      ) : reports.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">No reports found.</div>
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <div key={r.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap justify-between gap-2 items-start">
                <div>
                  <p className="font-black text-sm">Report #{r.id} • {r.targetType === 'SELLER' ? `Against Seller: ${r.reportedSellerName}` : `Against User: ${r.reportedUserName}`}</p>
                  <p className="text-xs text-slate-500">By {r.reporterName} ({r.reporterRole}) • {formatDateTime(r.createdAt)} • Reason: <strong>{r.reasonCode}</strong></p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">{r.status}</span>
              </div>
              {r.description && <p className="text-xs text-slate-700 dark:text-slate-300">{r.description}</p>}
              {r.adminNote && <p className="text-[11px] text-slate-500 italic">Admin note: {r.adminNote}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <button onClick={() => resolve(r.id, 'LEGITIMATE', 'WARN')} className="px-3 py-1.5 rounded-lg bg-yellow-100 text-yellow-800 text-xs font-bold">Issue Warning</button>
                <button onClick={() => resolve(r.id, 'LEGITIMATE', 'NONE')} className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-700 text-xs font-bold">Mark Legitimate</button>
                <button onClick={() => resolve(r.id, 'NOT_LEGITIMATE', 'NONE')} className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">Not Legitimate</button>
                <button onClick={() => resolve(r.id, 'RESOLVED', 'SUSPENDED', 7)} className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold">Suspend 7 Days</button>
                <button onClick={() => resolve(r.id, 'RESOLVED', 'BLOCKED')} className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-700 text-xs font-bold">Permanent Block</button>
                <button onClick={() => resolve(r.id, 'RESOLVED', 'REMOVED')} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">Remove Account</button>
                <button onClick={() => resolve(r.id, 'REJECTED', 'NONE')} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold">Dismiss Report</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
