import React, { useEffect, useState } from 'react';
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

const PRODUCT_REASONS = [
  { value: 'FAKE_PRODUCT', label: 'Counterfeit or fake product' },
  { value: 'MISLEADING_DESCRIPTION', label: 'Misleading description or photos' },
  { value: 'MISLEADING_PRICE', label: 'Wrong price or deceptive discount' },
  { value: 'DAMAGED_OR_UNSAFE', label: 'Damaged, defective, or unsafe item' },
  { value: 'PROHIBITED_ITEM', label: 'Prohibited or policy-violating item' },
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
  const reasons =
    targetType === 'PRODUCT'
      ? PRODUCT_REASONS
      : targetType === 'SELLER'
      ? SELLER_REASONS
      : USER_REASONS;
  const [reasonCode, setReasonCode] = useState(reasons[0].value);
  const [severity, setSeverity] = useState('MEDIUM');
  const [description, setDescription] = useState(contextNote);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReasonCode(reasons[0].value);
      setDescription(contextNote || '');
      setEvidenceUrl('');
      setError('');
    }
  }, [open, targetType, contextNote]);

  if (!open) return null;

  const heading =
    targetType === 'PRODUCT'
      ? 'Report Product'
      : targetType === 'SELLER'
      ? 'Report Seller'
      : 'Report Customer';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint =
        targetType === 'PRODUCT'
          ? '/reports/product'
          : targetType === 'SELLER'
          ? '/reports/seller'
          : '/reports/user';
      const payload =
        targetType === 'PRODUCT'
          ? { productId: Number(targetId), reasonCode, severity, description, evidenceUrl: evidenceUrl.trim() || undefined }
          : targetType === 'SELLER'
          ? { sellerId: Number(targetId), reasonCode, severity, description, evidenceUrl: evidenceUrl.trim() || undefined }
          : { userId: Number(targetId), reasonCode, severity, description, evidenceUrl: evidenceUrl.trim() || undefined };
      await apiClient.post(endpoint, payload);
      onSuccess?.('Report submitted confidentially for Admin review.');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to submit report right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 border border-coastal-line dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-rose-500" />
              {heading}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{targetLabel}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg">
            <X className="w-5 h-5" />
          </button>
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
              placeholder="Describe the issue clearly..."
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

          <p className="text-[11px] text-slate-400">Your identity stays confidential and is never shared with the reported account.</p>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-60">
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
