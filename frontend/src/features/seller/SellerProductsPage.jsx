import React, { useState, useEffect, useCallback } from 'react';
import { Package, Search, Edit2, Plus, Images } from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { formatCurrency, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { CATEGORIES } from '../../utils/constants';
import { Button } from '../../components/ui/Button';
import { ProductImageManager } from './ProductImageManager';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';

const EMPTY_FORM = {
  name: '',
  category: 'Smartphones',
  brand: '',
  subcategory: '',
  specifications: '',
  price: '',
  costPrice: '',
  stock: '0',
  description: '',
  images: [],
};

const extractImageUrls = (prod) => {
  if (!prod || !Array.isArray(prod.images)) return [];
  return prod.images
    .map((img) => (typeof img === 'string' ? img : img?.url || img?.publicId || ''))
    .filter((url) => typeof url === 'string' && url.trim().length > 0);
};

export const SellerProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [hasBrokenImage, setHasBrokenImage] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadProducts = useCallback((silent = false) => {
    sellerService.getProducts().then((res) => {
      if (Array.isArray(res)) {
        setProducts(res);
      } else if (!silent) {
        setProducts([]);
      }
      if (!silent) setLoading(false);
    }).catch((err) => {
      if (!silent) {
        setError(err?.message || 'Unable to load your products.');
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    loadProducts(false);
    return subscribeLiveSync([SYNC_TOPICS.PRODUCTS, SYNC_TOPICS.DISCOUNTS], () => loadProducts(true), {
      syncOnFocus: true,
      intervalMs: 12000,
    });
  }, [loadProducts]);

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase())
  );

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setSuccessMsg('');
    setHasBrokenImage(false);
    setFormOpen(true);
  };

  const openEditForm = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name || '',
      category: product.category || 'Smartphones',
      brand: product.brand || '',
      subcategory: product.subcategory || '',
      specifications: product.specifications || '',
      price: product.originalPrice != null ? String(product.originalPrice) : (product.price != null ? String(product.price) : ''),
      costPrice: product.costPrice != null ? String(product.costPrice) : '',
      stock: product.stock != null ? String(product.stock) : '0',
      description: product.description || '',
      images: extractImageUrls(product),
    });
    setError('');
    setSuccessMsg('');
    setHasBrokenImage(false);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setHasBrokenImage(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccessMsg('');

    if (form.images.length < 2) {
      setError('Please add at least 2 product images (upload files or add image links) before saving.');
      return;
    }
    if (form.images.length > 5) {
      setError('A maximum of 5 images is allowed per product.');
      return;
    }
    if (hasBrokenImage) {
      setError('One or more image URLs could not be loaded. Please replace or remove broken images.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      brand: form.brand.trim() || null,
      subcategory: form.subcategory.trim() || null,
      specifications: form.specifications.trim() || null,
      price: Number(form.price),
      costPrice: form.costPrice === '' ? null : Number(form.costPrice),
      stock: Number(form.stock),
      description: form.description.trim(),
      images: form.images.map((url) => ({ url })),
    };

    setSaving(true);
    try {
      if (editingId) {
        const updated = await sellerService.updateProduct(editingId, payload);
        setProducts((current) => current.map((p) => (p.id === editingId ? updated : p)));
        setSuccessMsg(`Updated "${updated.name}" with ${updated.images?.length || form.images.length} images.`);
      } else {
        const created = await sellerService.createProduct(payload);
        setProducts((current) => [created, ...current]);
        setSuccessMsg(`Published "${created.name}" with ${created.images?.length || form.images.length} images.`);
      }
      emitLiveSync([SYNC_TOPICS.PRODUCTS]);
      closeForm();
    } catch (requestError) {
      setError(requestError.message || 'Could not save this product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">My Listed Products</h1>
          <p className="text-xs text-slate-500">Manage your catalog, stock, sale prices, unit costs, and 2–5 product photos.</p>
        </div>
        <Button
          onClick={() => (formOpen ? closeForm() : openCreateForm())}
          leftIcon={formOpen ? undefined : <Plus className="w-4 h-4" />}
        >
          {formOpen ? 'Close form' : 'Add product'}
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}
      {successMsg && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          {successMsg}
        </p>
      )}

      {formOpen && (
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="sm:col-span-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="font-bold text-base text-slate-900 dark:text-white">
              {editingId ? 'Edit Product & Images' : 'New Product'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={closeForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Product Name</label>
            <input
              required
              maxLength={255}
              placeholder="e.g. Apple iPhone 18 Pro"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Category</label>
            <select
              required
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.id}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Brand</label>
            <input
              maxLength={120}
              placeholder="e.g. Apple, Sony, Nike"
              value={form.brand}
              onChange={(event) => setForm({ ...form, brand: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Subcategory</label>
            <input
              maxLength={120}
              placeholder="e.g. Flagship 5G, Ultrabooks"
              value={form.subcategory}
              onChange={(event) => setForm({ ...form, subcategory: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Selling Price (₹)</label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              placeholder="Selling price (₹)"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase text-slate-500">Private Unit Cost (₹)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Your unit cost (private)"
              value={form.costPrice}
              onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1 sm:col-span-2 sm:max-w-xs">
            <label className="text-[11px] font-bold uppercase text-slate-500">Stock Quantity</label>
            <input
              required
              type="number"
              min="0"
              step="1"
              placeholder="Opening stock"
              value={form.stock}
              onChange={(event) => setForm({ ...form, stock: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase text-slate-500">Product Description</label>
              <span className="text-[10px] text-slate-400">{form.description.length}/5000</span>
            </div>
            <textarea
              required
              maxLength={5000}
              placeholder="Full product description and technical specifications..."
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              rows="4"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="text-[11px] font-bold uppercase text-slate-500">Specifications (pipe-separated Key: Value)</label>
            <input
              maxLength={2000}
              placeholder="e.g. CPU: M3 Max | RAM: 36GB | SSD: 1TB"
              value={form.specifications}
              onChange={(event) => setForm({ ...form, specifications: event.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <ProductImageManager
            images={form.images}
            onChange={(nextImages) => setForm((prev) => ({ ...prev, images: nextImages }))}
            category={form.category}
            onBrokenChange={setHasBrokenImage}
          />

          <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'List Product'}
            </Button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by product name or category..."
          className="flex-1 text-xs bg-transparent border-none text-slate-900 dark:text-white focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading catalog...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          No products found matching your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((prod) => (
            <div
              key={prod.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-3">
                <img
                  src={getProductImageUrl(prod, 0)}
                  alt={prod.name}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = CATEGORY_FALLBACK_IMAGES[prod.category] || CATEGORY_FALLBACK_IMAGES.default;
                  }}
                  className="w-16 h-16 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {prod.category}
                  </span>
                  <h3 className="font-bold text-xs text-slate-900 dark:text-white truncate">{prod.name}</h3>
                  <p className="text-xs font-black text-slate-900 dark:text-white">{formatCurrency(prod.price)}</p>
                  <p className="text-[10px] text-slate-500">
                    Unit cost: {prod.costPrice == null ? 'Not set' : formatCurrency(prod.costPrice)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100 dark:border-slate-800 gap-2">
                <span className="text-slate-400 font-semibold">Stock: {prod.stock} units</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <Images className="w-3.5 h-3.5 text-indigo-500" />
                  {prod.images?.length || 0} photos
                </span>
                <button
                  type="button"
                  onClick={() => openEditForm(prod)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 font-bold text-[11px] hover:bg-indigo-100"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
