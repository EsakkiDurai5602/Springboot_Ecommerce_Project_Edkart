import React, { useEffect, useState, useCallback } from 'react';
import { Tag, Plus, Edit2, Ban, Calendar, Percent, IndianRupee } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

const toLocalDatetimeInput = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const EMPTY_FORM = () => {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  return {
    name: '',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    startDate: toLocalDatetimeInput(now),
    endDate: toLocalDatetimeInput(nextWeek),
    productIds: [],
    active: true,
  };
};

export const SellerDiscountsPage = () => {
  const [discounts, setDiscounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [discList, prodList] = await Promise.all([
        sellerService.getDiscounts(),
        sellerService.getProducts(),
      ]);
      if (Array.isArray(discList)) setDiscounts(discList);
      else if (!silent) setDiscounts([]);
      if (Array.isArray(prodList)) setProducts(prodList);
      else if (!silent) setProducts([]);
    } catch (err) {
      if (!silent) setError(err?.message || 'Unable to load seller discounts.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
    return subscribeLiveSync([SYNC_TOPICS.DISCOUNTS, SYNC_TOPICS.PRODUCTS], () => loadAll(true), {
      syncOnFocus: true,
      intervalMs: 15000,
    });
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM());
    setError('');
    setSuccess('');
    setFormOpen(true);
  };

  const openEdit = (d) => {
    setEditingId(d.id);
    setForm({
      name: d.name || '',
      discountType: d.discountType || 'PERCENTAGE',
      discountValue: String(d.discountValue || ''),
      startDate: d.startDate ? d.startDate.slice(0, 16) : toLocalDatetimeInput(new Date()),
      endDate: d.endDate ? d.endDate.slice(0, 16) : toLocalDatetimeInput(new Date(Date.now() + 7 * 86400000)),
      productIds: d.productId ? [d.productId] : [],
      active: d.active !== false,
    });
    setError('');
    setSuccess('');
    setFormOpen(true);
  };

  const toggleProductSelection = (productId) => {
    setForm((prev) => {
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : [...prev.productIds, productId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!editingId && form.productIds.length === 0) {
      setError('Select at least one product for this promotion.');
      return;
    }

    const val = Number(form.discountValue);
    if (!val || val <= 0) {
      setError('Discount value must be greater than zero.');
      return;
    }
    if (form.discountType === 'PERCENTAGE' && (val < 1 || val > 90)) {
      setError('Percentage discounts must be between 1% and 90%.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      discountType: form.discountType,
      discountValue: val,
      startDate: form.startDate.length === 16 ? `${form.startDate}:00` : form.startDate,
      endDate: form.endDate.length === 16 ? `${form.endDate}:00` : form.endDate,
      active: form.active,
      productIds: form.productIds,
    };

    setSaving(true);
    try {
      if (editingId) {
        await sellerService.updateDiscount(editingId, { ...payload, productId: form.productIds[0] });
        setSuccess('Promotion updated successfully.');
      } else {
        await sellerService.createDiscount(payload);
        setSuccess(`Created promotion across ${form.productIds.length} product(s).`);
      }
      setFormOpen(false);
      await loadAll(true);
      emitLiveSync([SYNC_TOPICS.DISCOUNTS, SYNC_TOPICS.PRODUCTS]);
    } catch (err) {
      setError(err?.message || 'Failed to save discount.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (id) => {
    setError('');
    setSuccess('');
    try {
      await sellerService.deactivateDiscount(id);
      setSuccess('Discount deactivated.');
      await loadAll(true);
      emitLiveSync([SYNC_TOPICS.DISCOUNTS, SYNC_TOPICS.PRODUCTS]);
    } catch (err) {
      setError(err?.message || 'Unable to deactivate discount.');
    }
  };

  const filtered = discounts.filter((d) => statusFilter === 'ALL' || d.status === statusFilter);

  const statusBadgeVariant = (status) => {
    if (status === 'ACTIVE') return 'success';
    if (status === 'SCHEDULED') return 'warning';
    if (status === 'EXPIRED') return 'default';
    return 'danger';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Discounts &amp; Promotions
          </h1>
          <p className="text-xs text-slate-500">
            Create percentage or fixed-amount promotions on your products with scheduled start and end dates.
          </p>
        </div>
        <Button onClick={() => (formOpen ? setFormOpen(false) : openCreate())} leftIcon={formOpen ? undefined : <Plus className="w-4 h-4" />}>
          {formOpen ? 'Close Form' : 'Create Promotion'}
        </Button>
      </div>

      {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert variant="success" onClose={() => setSuccess('')}>{success}</Alert>}

      {formOpen && (
        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="font-bold text-base text-slate-900 dark:text-white">
            {editingId ? 'Edit Promotion' : 'New Product Promotion'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-bold uppercase text-[11px] text-slate-500">Promotion Name</label>
              <input
                required
                maxLength={180}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Weekend Tech Deal"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase text-[11px] text-slate-500">Discount Type</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="PERCENTAGE">Percentage (% Off)</option>
                <option value="FIXED">Fixed Amount (₹ Off)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase text-[11px] text-slate-500">
                {form.discountType === 'PERCENTAGE' ? 'Percentage (1–90%)' : 'Amount (₹)'}
              </label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                max={form.discountType === 'PERCENTAGE' ? 90 : undefined}
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase text-[11px] text-slate-500">Start Date &amp; Time</label>
              <input
                required
                type="datetime-local"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase text-[11px] text-slate-500">End Date &amp; Time</label>
              <input
                required
                type="datetime-local"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                <span>Promotion Enabled</span>
              </label>
            </div>
          </div>

          {!editingId && (
            <div className="space-y-2 text-xs">
              <label className="font-bold uppercase text-[11px] text-slate-500 block">
                Select Products ({form.productIds.length} selected)
              </label>
              {products.length === 0 ? (
                <p className="text-slate-400">Add products to your catalog before creating discounts.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  {products.map((p) => {
                    const checked = form.productIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                          checked
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProductSelection(p.id)}
                          className="rounded text-indigo-600"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{formatCurrency(p.originalPrice || p.price)}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>
              {editingId ? 'Save Changes' : 'Publish Promotion'}
            </Button>
          </div>
        </form>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-2">
        {['ALL', 'ACTIVE', 'SCHEDULED', 'EXPIRED', 'DISABLED'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              statusFilter === st
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading promotions...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Tag className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No promotions found</p>
          <p className="text-xs text-slate-400">Create a promotion to boost conversion on your catalog items.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((d) => (
            <div key={d.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{d.name}</h3>
                    <Badge variant={statusBadgeVariant(d.status)} size="sm">{d.status}</Badge>
                  </div>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">{d.productName}</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                  {d.discountType === 'PERCENTAGE' ? <Percent className="w-3.5 h-3.5" /> : <IndianRupee className="w-3.5 h-3.5" />}
                  {d.discountType === 'PERCENTAGE' ? `${d.discountValue}% OFF` : `${formatCurrency(d.discountValue)} OFF`}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {d.startDate?.slice(0, 10)} → {d.endDate?.slice(0, 10)}
                </span>
                {d.originalPrice != null && d.discountedPrice != null && (
                  <span>
                    <span className="line-through mr-1.5">{formatCurrency(d.originalPrice)}</span>
                    <strong className="text-slate-900 dark:text-white">{formatCurrency(d.discountedPrice)}</strong>
                  </span>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" size="sm" onClick={() => openEdit(d)} leftIcon={<Edit2 className="w-3 h-3" />}>
                  Edit
                </Button>
                {d.active && (
                  <Button type="button" variant="danger" size="sm" onClick={() => handleDeactivate(d.id)} leftIcon={<Ban className="w-3 h-3" />}>
                    Deactivate
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
