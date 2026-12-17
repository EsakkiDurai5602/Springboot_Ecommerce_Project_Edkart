import React, { useEffect, useState, useCallback } from 'react';
import { Tag, Plus, Trash2, Edit2 } from 'lucide-react';
import { adminService } from '../../services/ecommerceServices';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { formatCurrency } from '../../utils/formatters';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

const EMPTY_COUPON = {
  code: '',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: '10',
  minOrderAmount: '0',
  maxDiscountAmount: '',
  usageLimit: '',
  active: true,
};

export const AdminCouponsPage = () => {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadCoupons = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await adminService.getCoupons();
      if (Array.isArray(list)) {
        setCoupons(list);
      } else if (!silent) {
        setCoupons([]);
      }
    } catch (err) {
      if (!silent) setError(err?.message || 'Unable to load platform coupons.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons(false);
    return subscribeLiveSync([SYNC_TOPICS.COUPONS], () => loadCoupons(true), {
      syncOnFocus: true,
      intervalMs: 15000,
    });
  }, [loadCoupons]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_COUPON);
    setError('');
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      code: c.code || '',
      description: c.description || '',
      discountType: c.discountType || 'PERCENTAGE',
      discountValue: String(c.discountValue || ''),
      minOrderAmount: String(c.minOrderAmount || 0),
      maxDiscountAmount: c.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '',
      usageLimit: c.usageLimit != null ? String(c.usageLimit) : '',
      active: c.active !== false,
    });
    setError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const payload = {
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      minOrderAmount: Number(form.minOrderAmount || 0),
      maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      active: form.active,
    };

    try {
      if (editingId) {
        await adminService.updateCoupon(editingId, payload);
        setSuccess(`Updated coupon ${payload.code}.`);
      } else {
        await adminService.createCoupon(payload);
        setSuccess(`Created coupon ${payload.code}.`);
      }
      setFormOpen(false);
      await loadCoupons(true);
      emitLiveSync([SYNC_TOPICS.COUPONS]);
    } catch (err) {
      setError(err?.message || 'Failed to save coupon.');
    }
  };

  const handleDelete = async (id, code) => {
    setError('');
    try {
      await adminService.deleteCoupon(id);
      setSuccess(`Deleted coupon ${code}.`);
      await loadCoupons(true);
      emitLiveSync([SYNC_TOPICS.COUPONS]);
    } catch (err) {
      setError(err?.message || 'Failed to delete coupon.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Platform Coupons</h1>
          <p className="text-xs text-slate-500">Create and manage platform-wide promo codes validated authoritatively on the backend.</p>
        </div>
        <Button onClick={() => (formOpen ? setFormOpen(false) : openCreate())} leftIcon={formOpen ? undefined : <Plus className="w-4 h-4" />}>
          {formOpen ? 'Close Form' : 'Create Coupon'}
        </Button>
      </div>

      {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert variant="success" onClose={() => setSuccess('')}>{success}</Alert>}

      {formOpen && (
        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Coupon Code</label>
            <input
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="e.g. FESTIVE15"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 font-mono uppercase text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Discount Type</label>
            <select
              value={form.discountType}
              onChange={(e) => setForm({ ...form, discountType: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED">Fixed Amount (₹)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Discount Value</label>
            <input
              required
              type="number"
              min="1"
              step="0.01"
              value={form.discountValue}
              onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Minimum Order (₹)</label>
            <input
              type="number"
              min="0"
              value={form.minOrderAmount}
              onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Max Discount Cap (₹)</label>
            <input
              type="number"
              min="0"
              placeholder="Optional"
              value={form.maxDiscountAmount}
              onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Usage Limit</label>
            <input
              type="number"
              min="1"
              placeholder="Unlimited"
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="font-bold uppercase text-[11px] text-slate-500">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Short description shown to admins"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end justify-between gap-3">
            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 pb-2">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              <span>Active</span>
            </label>
            <Button type="submit">{editingId ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading coupons...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coupons.map((c) => (
            <div key={c.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono font-black text-sm text-indigo-600 dark:text-indigo-400">
                  <Tag className="w-4 h-4" />
                  {c.code}
                </span>
                <Badge variant={c.active ? 'success' : 'danger'} size="sm">
                  {c.active ? 'ACTIVE' : 'INACTIVE'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{c.description || 'Platform promo code'}</p>
              <div className="text-[11px] text-slate-500 space-y-0.5">
                <p>
                  Value: <strong>{c.discountType === 'PERCENTAGE' ? `${c.discountValue}% off` : formatCurrency(c.discountValue)}</strong>
                </p>
                <p>Min order: {formatCurrency(c.minOrderAmount || 0)} · Uses: {c.usageCount || 0}{c.usageLimit ? `/${c.usageLimit}` : ''}</p>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button variant="secondary" size="sm" onClick={() => openEdit(c)} leftIcon={<Edit2 className="w-3 h-3" />}>Edit</Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(c.id, c.code)} leftIcon={<Trash2 className="w-3 h-3" />}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
