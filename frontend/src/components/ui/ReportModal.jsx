import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import apiClient from '../../services/apiClient';

const SELLER_REASONS = [
  { value: 'FAKE_PRODUCT', label: 'Fake or unusual product' },
  { value: 'NON_DELIVERY', label: 'Not delivered properly' },
  { value: 'POOR_QUALITY', label: 'Poor product quality' },
  { value: 'WRONG_PRODUCT', label: 'Wrong product delivered' },
  { value: 'REFUND_ISSUE', label: 'Refund / return issue' },
  { value: 'MISLEADING_DISCOUNT', label: 'Misleading pricing or discount' },
  { value: 'FRAUD', label: 'Fraudulent or suspicious activity' },
  { value: 'ABUSIVE_BEHAVIOR', label: 'Unprofessional / abusive behavior' },
  { value: 'OTHER', label: 'Other' },
];

const USER_REASONS = [
  { value: 'DAMAGED_RETURN', label: 'Damaged product returned' },
  { value: 'THREATENING_BEHAVIOR', label: 'Threatening / abusive behavior' },
  { value: 'INCORRECT_PAYMENT', label: 'Incorrect payment / payment fraud' },
  { value: 'FAKE_ORDER', label: 'Repeated fake orders' },
  { value: 'FALSE_RETURN_CLAIM', label: 'False return claim' },
  { value: 'OTHER', label: 'Other' },
];

export const ReportModal = ({ open, targetType, targetId, targetLabel, contextNote = '', onClose, onSuccess }) => {
  const reasons = targetType === 'SELLER' ? SELLER_REASONS : USER_REASONS;
  const [reasonCode, setReasonCode] = useState(reasons[0].value);
  const [severity, setSeverity] = useState('MEDIUM');
  const [description, setDescription] = useState(contextNote);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = targetType === 'SELLER' ? '/reports/seller' : '/reports/user';
      const payload =
        targetType === 'SELLER'
          ? { sellerId: Number(targetId), reasonCode, severity, description, evidenceUrl: evidenceUrl.trim() || undefined }
          : { userId: Number(targetId), reasonCode, severity, description, evidenceUrl: evidenceUrl.trim() || undefined };
      await apiClient.post(endpoint, payload);
      onSuccess?.('Report submitted to Admin for review.');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to submit report right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-rose-500" />
              {targetType === 'SELLER' ? 'Report Seller' : 'Report Customer'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{targetLabel}</p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>

        {error && <p className="text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-lg">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Reason</label>
            <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
              {reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">Severity</label>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">Details</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Evidence URL (optional)</label>
            <input
              type="url"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold disabled:opacity-60">
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
