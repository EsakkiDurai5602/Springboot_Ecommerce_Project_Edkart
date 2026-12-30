import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Edit3,
  Mail,
  Package,
  Phone,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldBan,
  ShoppingBag,
  Store,
  TrendingUp,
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
  SUSPENDED: ['Compliance review', 'Delivery SLA breaches', 'Pending buyer disputes', 'Product quality check'],
  BLOCKED: ['Counterfeit or misleading items', 'Fraudulent seller activity', 'Repeated policy violations'],
  ACTIVE: ['Compliance verified', 'Issue resolved', 'Store reinstated'],
};

const TABS = [
  { id: 'overview', label: 'Overview & KYC' },
  { id: 'products', label: 'Products' },
  { id: 'orders', label: 'Orders' },
  { id: 'returns', label: 'Returns & Refunds' },
  { id: 'reports', label: 'Reports' },
];

export const AdminSellerProfilePage = () => {
  const { id } = useParams();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const [kycStatus, setKycStatus] = useState('VERIFIED');
  const [kycNotes, setKycNotes] = useState('');
  const [kycBusy, setKycBusy] = useState(false);
  const [promptStatus, setPromptStatus] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(`/admin/sellers/${id}`);
      setData(res.data);
      const p = res.data.profile || {};
      setForm({
        businessName: p.businessName || '',
        businessEmail: p.businessEmail || '',
        businessPhone: p.businessPhone || '',
        businessAddress: p.businessAddress || '',
        businessDescription: p.businessDescription || '',
      });
      setKycStatus(p.verificationStatus || 'VERIFIED');
      setKycNotes(p.kycNotes || '');
    } catch (err) {
      setError(err?.message || 'Unable to load seller profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.put(`/admin/sellers/${id}`, form);
      setData(res.data);
      setEditing(false);
      addToast('Seller business profile updated.', 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to update seller profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKyc = async () => {
    setKycBusy(true);
    try {
      await apiClient.put(`/admin/sellers/${id}/verification`, { verificationStatus: kycStatus, kycNotes });
      addToast(`Seller verification set to ${kycStatus}.`, 'success');
      await load();
    } catch (err) {
      addToast(err?.message || 'Failed to update verification status.', 'error');
    } finally {
      setKycBusy(false);
    }
  };

  const handleModerate = async (reason) => {
    if (!promptStatus) return;
    setActionBusy(true);
    try {
      await apiClient.put(`/admin/sellers/${id}/status`, { status: promptStatus, reason });
      addToast(`Seller #${id} updated to ${promptStatus}.`, promptStatus === 'ACTIVE' ? 'success' : 'warning');
      setPromptStatus(null);
      await load();
    } catch (err) {
      addToast(err?.message || 'Failed to update seller status.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-sm text-slate-400">Loading seller profile...</div>;
  }

  if (error || !data?.profile) {
    return (
      <div className="space-y-4">
        <Link to="/admin/sellers" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline">
          <ArrowLeft className="w-4 h-4" /> Back to Sellers
        </Link>
        <Card className="p-8 text-center text-sm text-rose-600">{error || 'Seller not found.'}</Card>
      </div>
    );
  }

  const p = data.profile;
  const owner = data.owner || {};
  const a = data.analytics || {};
  const modVariant = p.moderationStatus === 'ACTIVE' ? 'success' : p.moderationStatus === 'SUSPENDED' ? 'warning' : 'danger';
  const kycVariant = p.verificationStatus === 'VERIFIED' ? 'info' : p.verificationStatus === 'PENDING' ? 'warning' : 'danger';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/sellers" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-brand-600">
          <ArrowLeft className="w-4 h-4" /> Back to Sellers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" leftIcon={<Edit3 className="w-3.5 h-3.5" />} onClick={() => setEditing((v) => !v)}>
            {editing ? 'Cancel Edit' : 'Edit Store'}
          </Button>
          {p.moderationStatus !== 'SUSPENDED' && (
            <Button size="sm" variant="warning" leftIcon={<Ban className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('SUSPENDED')}>
              Suspend
            </Button>
          )}
          {p.moderationStatus !== 'BLOCKED' && (
            <Button size="sm" variant="destructiveSoft" leftIcon={<ShieldBan className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('BLOCKED')}>
              Block
            </Button>
          )}
          {p.moderationStatus !== 'ACTIVE' && (
            <Button size="sm" variant="successSoft" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => setPromptStatus('ACTIVE')}>
              Reactivate
            </Button>
          )}
        </div>
      </div>

      {/* Hero Store Header */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-brand-600 text-white font-black text-xl flex items-center justify-center flex-shrink-0 shadow-md">
            <Store className="w-8 h-8" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">{p.businessName}</h1>
              <span className="text-xs font-mono text-slate-400">#{p.id}</span>
              <Badge variant={modVariant} size="sm" dot>{p.moderationStatus || 'ACTIVE'}</Badge>
              <Badge variant={kycVariant} size="sm">KYC: {p.verificationStatus}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />{p.businessEmail || owner.email}</span>
              <span className="inline-flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{p.businessPhone || owner.phone || 'No phone'}</span>
              <span>Owner: <strong className="text-slate-800 dark:text-slate-200">{owner.fullName || 'N/A'}</strong></span>
              <span>Registered {formatDateTime(p.createdAt)}</span>
            </div>
            {p.moderationReason && (
              <p className="text-xs text-amber-700 dark:text-amber-300 font-semibold">Moderation note: {p.moderationReason}</p>
            )}
          </div>
        </div>
      </Card>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Revenue', value: formatCurrency(a.totalRevenue || 0), icon: TrendingUp, tone: 'text-emerald-600 bg-emerald-50 dark:bg-slate-800' },
          { label: 'Gross Profit', value: a.grossProfit != null ? formatCurrency(a.grossProfit) : 'N/A', icon: Wallet, tone: 'text-brand-600 bg-sky-50 dark:bg-slate-800' },
          { label: 'Orders', value: a.totalOrders ?? data.orders?.length ?? 0, icon: ShoppingBag, tone: 'text-cyan-600 bg-cyan-50 dark:bg-slate-800' },
          { label: 'Products', value: data.products?.length || 0, icon: Package, tone: 'text-teal-600 bg-teal-50 dark:bg-slate-800' },
          { label: 'Returns/Cases', value: data.afterSalesCases?.length || 0, icon: RotateCcw, tone: 'text-amber-600 bg-amber-50 dark:bg-slate-800' },
          { label: 'Reports', value: data.reportsAgainst?.length || 0, icon: ShieldAlert, tone: 'text-rose-600 bg-rose-50 dark:bg-slate-800' },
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
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Business Name</span>
              <input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} required className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Business Email</span>
              <input value={form.businessEmail} onChange={(e) => setForm({ ...form, businessEmail: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Business Phone</span>
              <input value={form.businessPhone} onChange={(e) => setForm({ ...form, businessPhone: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Business Address</span>
              <input value={form.businessAddress} onChange={(e) => setForm({ ...form, businessAddress: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">Description</span>
              <textarea rows={2} value={form.businessDescription} onChange={(e) => setForm({ ...form, businessDescription: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" isLoading={saving} leftIcon={<Save className="w-4 h-4" />}>Save Store Details</Button>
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
                active ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
              {t.id === 'products' ? ` (${data.products?.length || 0})` : ''}
              {t.id === 'orders' ? ` (${data.orders?.length || 0})` : ''}
              {t.id === 'returns' ? ` (${data.afterSalesCases?.length || 0})` : ''}
              {t.id === 'reports' ? ` (${data.reportsAgainst?.length || 0})` : ''}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm flex items-center gap-2"><BadgeCheck className="w-4 h-4 text-teal-600" /> KYC & Verification</h3>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Verification Status</span>
              <select value={kycStatus} onChange={(e) => setKycStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold">
                {['VERIFIED', 'PENDING', 'REJECTED', 'SUSPENDED'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">KYC Review Notes</span>
              <textarea rows={2} value={kycNotes} onChange={(e) => setKycNotes(e.target.value)} placeholder="Internal KYC verification notes..." className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <Button size="sm" isLoading={kycBusy} onClick={handleSaveKyc} leftIcon={<BadgeCheck className="w-4 h-4" />}>
              Update Verification
            </Button>
          </Card>

          <Card className="p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Owner & Settlement Summary</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-slate-400">Owner Name</span><p className="font-bold">{owner.fullName || 'N/A'}</p></div>
              <div><span className="text-slate-400">Owner Email</span><p className="font-semibold break-all">{owner.email || 'N/A'}</p></div>
              <div><span className="text-slate-400">Active Discounts</span><p className="font-bold">{data.discounts?.length || 0}</p></div>
              <div><span className="text-slate-400">Warnings</span><p className="font-bold">{p.warningCount || 0}</p></div>
              <div><span className="text-slate-400">Refunds Completed</span><p className="font-bold">{formatCurrency(a.completedRefunds || 0)}</p></div>
              <div><span className="text-slate-400">Inventory Value</span><p className="font-bold">{a.inventoryValue != null ? formatCurrency(a.inventoryValue) : 'N/A'}</p></div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'products' && (
        <Card className="p-5 space-y-2.5">
          {(data.products || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No products listed by this seller yet.</p>
          ) : (data.products || []).map((prod) => (
            <div key={prod.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{prod.name} <span className="text-slate-400 font-mono">#{prod.id}</span></p>
                <p className="text-slate-500">{prod.category} • Status: {prod.status || 'ACTIVE'}</p>
              </div>
              <div className="flex items-center gap-3 whitespace-nowrap">
                <Badge variant={(prod.stock || 0) <= 5 ? 'danger' : 'success'} size="sm">{prod.stock} in stock</Badge>
                <span className="font-black">{formatCurrency(prod.price || 0)}</span>
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'orders' && (
        <Card className="p-5 space-y-2.5">
          {(data.orders || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No orders received for this seller yet.</p>
          ) : (data.orders || []).map((o) => (
            <div key={o.orderNo || o.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-mono font-bold">#{o.orderNo}</p>
                <p className="text-slate-500">{o.customerName || 'Customer'} • {formatDateTime(o.createdAt)}</p>
              </div>
              <div className="flex items-center gap-3 whitespace-nowrap">
                <Badge variant={o.status === 'DELIVERED' ? 'success' : 'warning'} size="sm">{o.status}</Badge>
                <span className="font-black">{formatCurrency(o.totalAmount || 0)}</span>
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'returns' && (
        <Card className="p-5 space-y-2.5">
          {(data.afterSalesCases || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No returns or cancellation requests.</p>
          ) : (data.afterSalesCases || []).map((c) => (
            <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold">Case #{c.id} • {c.caseType} • Order #{c.orderNo}</p>
                <p className="text-slate-500">{c.reasonCode} • {formatDateTime(c.createdAt)}</p>
              </div>
              <Badge variant="info" size="sm">{c.status}</Badge>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'reports' && (
        <Card className="p-5 space-y-2.5">
          {(data.reportsAgainst || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No complaints or reports recorded against this seller.</p>
          ) : (data.reportsAgainst || []).map((r) => (
            <div key={r.id} className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 text-xs">
              <p className="font-bold">Report #{r.id} • {r.reasonCode} • {r.status}</p>
              <p className="text-slate-500 mt-1">{r.description}</p>
            </div>
          ))}
        </Card>
      )}

      <PromptDialog
        isOpen={!!promptStatus}
        onClose={() => setPromptStatus(null)}
        onSubmit={handleModerate}
        isLoading={actionBusy}
        tone={promptStatus === 'ACTIVE' ? 'success' : promptStatus === 'SUSPENDED' ? 'warning' : 'danger'}
        title={promptStatus === 'ACTIVE' ? 'Reactivate Seller Store' : promptStatus === 'SUSPENDED' ? 'Suspend Seller Store' : 'Block Seller Store'}
        targetLabel={`${p.businessName} • #${p.id}`}
        subtitle={promptStatus === 'ACTIVE' ? 'Restores storefront access and active product visibility.' : `Sets seller status to ${promptStatus}.`}
        label="Moderation Reason"
        defaultValue={promptStatus ? `Admin moderation: ${promptStatus}` : ''}
        presets={promptStatus ? (MODERATION_PRESETS[promptStatus] || []) : []}
        confirmText={promptStatus === 'ACTIVE' ? 'Reactivate' : promptStatus === 'SUSPENDED' ? 'Suspend' : 'Block'}
      />
    </div>
  );
};
