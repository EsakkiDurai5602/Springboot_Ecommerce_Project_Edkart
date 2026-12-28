import React, { useEffect, useState } from 'react';
import {
  Flag,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Ban,
  ShieldBan,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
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
          <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={load}>
            Refresh
          </Button>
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
                <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-bold bg-brand-100 text-brand-700">{r.status}</span>
              </div>
              {r.description && <p className="text-xs text-slate-700 dark:text-slate-300">{r.description}</p>}
              {r.adminNote && <p className="text-[11px] text-slate-500 italic">Admin note: {r.adminNote}</p>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button size="xs" variant="warning" leftIcon={<AlertTriangle className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'LEGITIMATE', 'WARN')}>
                  Issue Warning
                </Button>
                <Button size="xs" variant="successSoft" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'LEGITIMATE', 'NONE')}>
                  Mark Legitimate
                </Button>
                <Button size="xs" variant="secondary" leftIcon={<XCircle className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'NOT_LEGITIMATE', 'NONE')}>
                  Not Legitimate
                </Button>
                <Button size="xs" variant="warning" leftIcon={<Ban className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'RESOLVED', 'SUSPENDED', 7)}>
                  Suspend 7 Days
                </Button>
                <Button size="xs" variant="destructiveSoft" leftIcon={<ShieldBan className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'RESOLVED', 'BLOCKED')}>
                  Permanent Block
                </Button>
                <Button size="xs" variant="destructive" leftIcon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'RESOLVED', 'REMOVED')}>
                  Remove Account
                </Button>
                <Button size="xs" variant="outline" leftIcon={<XCircle className="w-3.5 h-3.5" />} onClick={() => resolve(r.id, 'REJECTED', 'NONE')}>
                  Dismiss Report
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
