import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Edit3,
  Heart,
  Mail,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  ShoppingBag,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { PromptDialog } from '../../components/ui/PromptDialog';
import { useToast } from '../../components/ui/Toast';

const MODERATION_PRESETS = {
  SUSPENDED: ['Under investigation', 'Repeated return misuse', 'Temporary cooldown', 'Pending dispute review'],
  BLOCKED: ['Fraud or payment abuse', 'Abusive / threatening behavior', 'Repeated policy violations'],
  ACTIVE: ['Issue resolved', 'Appeal approved', 'Verified legitimate'],
};

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'orders', label: 'Orders' },
  { id: 'returns', label: 'Returns & Refunds' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'reports', label: 'Reports' },
];

export const AdminCustomerProfilePage = () => {
  const { id } = useParams();
  const { addToast } = useToast();
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const [promptStatus, setPromptStatus] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(`/admin/customers/${id}`);
      setCustomer(res.data);
      setForm({
        fullName: res.data.fullName || '',
        phone: res.data.phone || '',
        street: res.data.street || '',
        city: res.data.city || '',
        state: res.data.state || '',
        pincode: res.data.pincode || '',
        emailVerified: Boolean(res.data.emailVerified),
        phoneVerified: Boolean(res.data.phoneVerified),
      });
    } catch (err) {
      setError(err?.message || 'Unable to load customer profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.put(`/admin/customers/${id}`, form);
      setCustomer(res.data);
      setEditing(false);
      addToast('Customer profile updated.', 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to save customer profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleModerate = async (reason) => {
    if (!promptStatus) return;
    setActionBusy(true);
    try {
      await apiClient.put(`/admin/customers/${id}/status`, { status: promptStatus, reason });
      addToast(`Customer #${id} updated to ${promptStatus}.`, promptStatus === 'ACTIVE' ? 'success' : 'warning');
      setPromptStatus(null);
      await load();
    } catch (err) {
      addToast(err?.message || 'Failed to update account status.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-sm text-slate-400">Loading customer profile...</div>;
  }

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <Link to="/admin/customers" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline">
          <ArrowLeft className="w-4 h-4" /> Back to Customers
        </Link>
        <Card className="p-8 text-center text-sm text-rose-600">{error || 'Customer not found.'}</Card>
      </div>
    );
  }

  const s = customer.spendingSummary || {};
  const initials = (customer.fullName || 'C').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const statusVariant = customer.accountStatus === 'ACTIVE' ? 'success' : customer.accountStatus === 'SUSPENDED' ? 'warning' : 'danger';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/customers" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-brand-600">
          <ArrowLeft className="w-4 h-4" /> Back to Customers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" leftIcon={<Edit3 className="w-3.5 h-3.5" />} onClick={() => setEditing((v) => !v)}>
            {editing ? 'Cancel Edit' : 'Edit Info'}
          </Button>
          {customer.accountStatus !== 'SUSPENDED' && (
            <Button size="sm" variant="warning" leftIcon={<Ban className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('SUSPENDED')}>
              Suspend
            </Button>
          )}
          {customer.accountStatus !== 'BLOCKED' && (
            <Button size="sm" variant="destructiveSoft" leftIcon={<ShieldBan className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('BLOCKED')}>
              Block
            </Button>
          )}
          {customer.accountStatus !== 'ACTIVE' && (
            <Button size="sm" variant="successSoft" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('ACTIVE')}>
              Reactivate
            </Button>
          )}
        </div>
      </div>

      {/* Hero Profile Header */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-600 to-cyan-500 text-white font-black text-xl flex items-center justify-center flex-shrink-0 shadow-md">
            {initials}
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                {customer.fullName}
              </h1>
              <span className="text-xs font-mono text-slate-400">#{customer.id}</span>
              <Badge variant={statusVariant} size="sm" dot>{customer.accountStatus}</Badge>
              <Badge variant={customer.emailVerified ? 'info' : 'neutral'} size="sm">
                Email {customer.emailVerified ? 'Verified' : 'Unverified'}
              </Badge>
              <Badge variant={customer.phoneVerified ? 'success' : 'neutral'} size="sm">
                Phone {customer.phoneVerified ? 'Verified' : 'Unverified'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />{customer.email}</span>
              <span className="inline-flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{customer.phone || 'No phone'}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{[customer.city, customer.state].filter(Boolean).join(', ') || 'No location'}</span>
              <span>Joined {formatDateTime(customer.createdAt)}</span>
            </div>
            {customer.moderationReason && (
              <p className="text-xs text-amber-700 dark:text-amber-300 font-semibold">
                Moderation note: {customer.moderationReason}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Total Orders', value: s.totalOrders ?? 0, icon: ShoppingBag, tone: 'text-brand-600 bg-sky-50 dark:bg-slate-800' },
          { label: 'Total Spent', value: formatCurrency(s.totalSpent || 0), icon: Wallet, tone: 'text-emerald-600 bg-emerald-50 dark:bg-slate-800' },
          { label: 'Avg Order', value: formatCurrency(s.avgOrderValue || 0), icon: Package, tone: 'text-cyan-600 bg-cyan-50 dark:bg-slate-800' },
          { label: 'Cancelled', value: s.cancelledCount ?? 0, icon: RotateCcw, tone: 'text-amber-600 bg-amber-50 dark:bg-slate-800' },
          { label: 'Returns', value: s.returnsCount ?? 0, icon: RotateCcw, tone: 'text-rose-600 bg-rose-50 dark:bg-slate-800' },
          { label: 'Refunds', value: formatCurrency(s.refundsTotal || 0), icon: ShieldCheck, tone: 'text-violet-600 bg-violet-50 dark:bg-slate-800' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4 space-y-2">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${kpi.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{kpi.label}</p>
              <p className="text-lg font-black text-slate-900 dark:text-white truncate">{kpi.value}</p>
            </Card>
          );
        })}
      </div>

      {/* Edit Form */}
      {editing && (
        <Card className="p-6">
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Full Name</span>
              <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Phone</span>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">City</span>
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">State</span>
              <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Pincode</span>
              <input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Street</span>
              <input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <div className="flex items-center gap-6 sm:col-span-2">
              <label className="inline-flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={form.emailVerified} onChange={(e) => setForm({ ...form, emailVerified: e.target.checked })} /> Email verified
              </label>
              <label className="inline-flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={form.phoneVerified} onChange={(e) => setForm({ ...form, phoneVerified: e.target.checked })} /> Phone verified
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" isLoading={saving} leftIcon={<Save className="w-4 h-4" />}>Save Changes</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
              {t.id === 'orders' ? ` (${customer.orders?.length || 0})` : ''}
              {t.id === 'returns' ? ` (${customer.afterSalesCases?.length || 0})` : ''}
              {t.id === 'wishlist' ? ` (${customer.wishlistItems?.length || 0})` : ''}
              {t.id === 'reports' ? ` (${(customer.reportsAgainst?.length || 0) + (customer.reportsSubmitted?.length || 0)})` : ''}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm flex items-center gap-2"><UserIcon className="w-4 h-4 text-brand-600" /> Account Details</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-slate-400">Customer ID</span><p className="font-mono font-bold">#{customer.id}</p></div>
              <div><span className="text-slate-400">Warnings</span><p className="font-bold">{customer.warningCount || 0}</p></div>
              <div><span className="text-slate-400">Registered</span><p className="font-semibold">{formatDateTime(customer.createdAt)}</p></div>
              <div><span className="text-slate-400">Last Updated</span><p className="font-semibold">{formatDateTime(customer.updatedAt || customer.createdAt)}</p></div>
              <div className="col-span-2"><span className="text-slate-400">Address</span><p className="font-semibold">{[customer.street, customer.city, customer.state, customer.pincode].filter(Boolean).join(', ') || 'Not provided'}</p></div>
            </div>
          </Card>
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-rose-500" /> Recent Orders & Risk Snapshot</h3>
            <p className="text-slate-500">Reports against customer: <strong className="text-slate-900 dark:text-white">{customer.reportsAgainst?.length || 0}</strong></p>
            <p className="text-slate-500">Reports submitted by customer: <strong className="text-slate-900 dark:text-white">{customer.reportsSubmitted?.length || 0}</strong></p>
            <p className="text-slate-500">Saved wishlist items: <strong className="text-slate-900 dark:text-white">{customer.wishlistItems?.length || 0}</strong></p>
          </Card>
        </div>
      )}

      {activeTab === 'orders' && (
        <Card className="p-5 space-y-3">
          {(customer.orders || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No orders placed by this customer yet.</p>
          ) : (customer.orders || []).map((o) => (
            <div key={o.orderNo || o.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-mono font-bold text-slate-900 dark:text-white">#{o.orderNo} • {(o.orderItem || []).length} product(s)</p>
                <p className="text-slate-500">{formatDateTime(o.createdAt)} • {o.paymentMethod || 'N/A'} ({o.paymentStatus || 'PENDING'})</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={o.status === 'DELIVERED' ? 'success' : o.status === 'CANCELLED' ? 'danger' : 'warning'} size="sm">{o.status}</Badge>
                <span className="font-black text-slate-900 dark:text-white whitespace-nowrap">{formatCurrency(o.totalAmount || 0)}</span>
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'returns' && (
        <Card className="p-5 space-y-3">
          {(customer.afterSalesCases || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No returns, cancellations, or refund cases.</p>
          ) : (customer.afterSalesCases || []).map((c) => (
            <div key={c.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold">Case #{c.id} • {c.caseType} • Order #{c.orderNo}</p>
                <p className="text-slate-500">Reason: {c.reasonCode} • {formatDateTime(c.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                {c.refund?.amount != null && <span className="font-bold text-emerald-600">{formatCurrency(c.refund.amount)}</span>}
                <Badge variant="info" size="sm">{c.status}</Badge>
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'wishlist' && (
        <Card className="p-5 space-y-3">
          {(customer.wishlistItems || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">Wishlist is currently empty.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(customer.wishlistItems || []).map((w) => (
                <div key={w.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center gap-3">
                  <Heart className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold truncate">{w.name}</p>
                    <p className="text-slate-500">{w.category} • {formatCurrency(w.price || 0)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Reports Against Customer ({customer.reportsAgainst?.length || 0})</h3>
            {(customer.reportsAgainst || []).length === 0 ? (
              <p className="text-slate-400 py-4">No reports against this customer.</p>
            ) : (customer.reportsAgainst || []).map((r) => (
              <div key={r.id} className="p-3 rounded-xl border border-rose-200 dark:border-rose-900">
                <p className="font-bold">Report #{r.id} • {r.reasonCode} • {r.status}</p>
                <p className="text-slate-500 mt-1">{r.description}</p>
              </div>
            ))}
          </Card>
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Reports Submitted ({customer.reportsSubmitted?.length || 0})</h3>
            {(customer.reportsSubmitted || []).length === 0 ? (
              <p className="text-slate-400 py-4">No reports submitted by this customer.</p>
            ) : (customer.reportsSubmitted || []).map((r) => (
              <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold">Report #{r.id} • {r.targetType} • {r.status}</p>
                <p className="text-slate-500 mt-1">{r.description}</p>
              </div>
            ))}
          </Card>
        </div>
      )}

      <PromptDialog
        isOpen={!!promptStatus}
        onClose={() => setPromptStatus(null)}
        onSubmit={handleModerate}
        isLoading={actionBusy}
        tone={promptStatus === 'ACTIVE' ? 'success' : promptStatus === 'SUSPENDED' ? 'warning' : 'danger'}
        title={promptStatus === 'ACTIVE' ? 'Reactivate Customer' : promptStatus === 'SUSPENDED' ? 'Suspend Customer' : 'Block Customer'}
        targetLabel={`${customer.fullName} • #${customer.id}`}
        subtitle={promptStatus === 'ACTIVE' ? 'Restores login and shopping access immediately.' : `Sets account status to ${promptStatus} and logs an audit record.`}
        label="Moderation Reason"
        defaultValue={promptStatus ? `Admin moderation: ${promptStatus}` : ''}
        presets={promptStatus ? (MODERATION_PRESETS[promptStatus] || []) : []}
        confirmText={promptStatus === 'ACTIVE' ? 'Reactivate' : promptStatus === 'SUSPENDED' ? 'Suspend' : 'Block'}
      />
    </div>
  );
};
