import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { addressService } from '../../services/ecommerceServices';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Home,
  Briefcase,
  Navigation,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';

const EMPTY_FORM = {
  label: 'Home',
  fullName: '',
  phone: '',
  street: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  default: false,
};

export const AddressesPage = () => {
  const { isAuthenticated, user } = useAuth();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const loadAddresses = async () => {
    setLoading(true);
    try {
      const list = await addressService.getAddresses();
      setAddresses(list);
    } catch (err) {
      setError(err.message || 'Unable to load saved delivery addresses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAddresses();
    } else {
      setAddresses([]);
      setShowForm(false);
      setEditingId(null);
      setError(null);
      setSuccessMsg(null);
      setLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  const handleOpenNew = () => {
    setEditingId(null);
    setFormData({
      ...EMPTY_FORM,
      fullName: user?.fullName || '',
      phone: user?.phone || '',
      default: addresses.length === 0,
    });
    setShowForm(true);
    setError(null);
  };

  const handleEdit = (addr) => {
    setEditingId(addr.id);
    setFormData({
      label: addr.label || 'Home',
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      street: addr.street || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      default: !!addr.default,
    });
    setShowForm(true);
    setError(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (editingId) {
        await addressService.updateAddress(editingId, formData);
        setSuccessMsg('Delivery address updated.');
      } else {
        await addressService.addAddress(formData);
        setSuccessMsg('New delivery address added.');
      }
      setShowForm(false);
      setEditingId(null);
      await loadAddresses();
    } catch (err) {
      setError(err.message || 'Failed to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await addressService.deleteAddress(id);
      setSuccessMsg('Address removed.');
      await loadAddresses();
    } catch (err) {
      setError(err.message || 'Failed to remove address.');
    }
  };

  const handleSetDefault = async (id) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await addressService.setDefaultAddress(id);
      setSuccessMsg('Default delivery address updated.');
      await loadAddresses();
    } catch (err) {
      setError(err.message || 'Failed to set default address.');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <MapPin className="w-12 h-12 mx-auto text-indigo-600 dark:text-indigo-400" />
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">Sign In to Manage Addresses</h2>
        <p className="text-xs text-slate-500">Save multiple delivery locations for faster express checkout.</p>
        <Link to="/login">
          <Button variant="primary">Sign In</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline mb-2">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Shopping</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            My Delivery Addresses
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add, edit, or switch between your Home, Office, and custom delivery locations.
          </p>
        </div>

        <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenNew}>
          Add New Address
        </Button>
      </div>

      {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert variant="success" onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 shadow-fintech space-y-5 animate-fade-in"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
              {editingId ? 'Edit Delivery Address' : 'Add New Delivery Address'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Cancel
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {['Home', 'Work', 'Other'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFormData({ ...formData, label: tag })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  formData.label === tag
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Recipient Full Name"
              required
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            />
            <Input
              label="Mobile Phone"
              type="tel"
              required
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Street Address / Flat / Building"
              required
              value={formData.street}
              onChange={(e) => setFormData({ ...formData, street: e.target.value })}
            />
            <Input
              label="Landmark (Optional)"
              placeholder="e.g. Near Metro Gate 2"
              value={formData.landmark}
              onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="City"
              required
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
            />
            <Input
              label="State"
              required
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
            />
            <Input
              label="Pincode"
              required
              value={formData.pincode}
              onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.default}
              onChange={(e) => setFormData({ ...formData, default: e.target.checked })}
              className="rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span>Make this my default delivery address</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              {editingId ? 'Save Changes' : 'Save Address'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-3xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : addresses.length === 0 ? (
        <div className="p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <MapPin className="w-10 h-10 mx-auto text-indigo-500" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No saved addresses yet</h3>
          <p className="text-xs text-slate-500">Add your home or office address for one-click Razorpay checkout.</p>
          <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenNew}>
            Add First Address
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {addresses.map((addr) => {
            const Icon = addr.label === 'Work' ? Briefcase : addr.label === 'Home' ? Home : Navigation;
            return (
              <div
                key={addr.id}
                className={`p-6 rounded-3xl border-2 bg-white dark:bg-slate-900 transition-all flex flex-col justify-between gap-4 ${
                  addr.default
                    ? 'border-indigo-600 dark:border-indigo-500 shadow-fintech'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      <Icon className="w-3.5 h-3.5" />
                      {addr.label}
                    </span>
                    {addr.default && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Default
                      </span>
                    )}
                  </div>

                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white pt-1">{addr.fullName}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {addr.street}
                    {addr.landmark ? `, ${addr.landmark}` : ''}
                    <br />
                    {addr.city}, {addr.state} — <span className="font-mono font-bold">{addr.pincode}</span>
                  </p>
                  <p className="text-xs text-slate-500 font-mono">Phone: {addr.phone}</p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleEdit(addr)}
                      className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(addr.id)}
                      className="inline-flex items-center gap-1 font-bold text-rose-500 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  {!addr.default && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(addr.id)}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Set as Default
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 justify-center pt-2">
        <ShieldCheck className="w-4 h-4 text-emerald-500" />
        <span>All delivery addresses are encrypted at rest and isolated to your account.</span>
      </div>
    </div>
  );
};
