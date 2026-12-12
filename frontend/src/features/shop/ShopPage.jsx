import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { useGetProductsQuery } from '../../store/edkartApi';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { wishlistService } from '../../services/ecommerceServices';
import { formatCurrency, getProductImageUrl, CATEGORY_FALLBACK_IMAGES, getCategorySvgFallback } from '../../utils/formatters';
import { CATEGORIES } from '../../utils/constants';
import { StarRating } from '../../components/ui/StarRating';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  ShoppingBag,
  SlidersHorizontal,
  Search,
  Check,
  Grid,
  List,
  RotateCcw,
  X,
  Heart,
  Zap,
} from 'lucide-react';

const BUDGET_PRESETS = [
  { label: 'All Budgets', min: 0, max: 500000 },
  { label: 'Under ₹15K', min: 0, max: 15000 },
  { label: 'Under ₹50K', min: 0, max: 50000 },
  { label: '₹50K – ₹1.5L', min: 50000, max: 150000 },
  { label: '₹1.5L+', min: 150000, max: 500000 },
];

export const ShopPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState('grid');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const currentCategory = searchParams.get('category') || 'all';
  const currentKeyword = searchParams.get('keyword') || '';
  const [selectedCategory, setSelectedCategory] = useState(currentCategory);
  const [keywordInput, setKeywordInput] = useState(currentKeyword);
  const [priceMin, setPriceMin] = useState(0);
  const [priceMax, setPriceMax] = useState(500000);
  const [minRating, setMinRating] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const [wishlistIds, setWishlistIds] = useState(() => wishlistService.getItems().map((i) => String(i.id)));

  useEffect(() => {
    const syncWishlist = () => setWishlistIds(wishlistService.getItems().map((i) => String(i.id)));
    window.addEventListener('edkart:wishlist_updated', syncWishlist);
    return () => window.removeEventListener('edkart:wishlist_updated', syncWishlist);
  }, []);

  const productsQuery = useGetProductsQuery({
    category: selectedCategory,
    keyword: keywordInput,
    minPrice: priceMin,
    maxPrice: priceMax,
    rating: minRating,
    inStock: inStockOnly,
    sortBy,
  });
  const products = productsQuery.currentData?.products || [];
  const loading = productsQuery.isFetching && !productsQuery.currentData;
  const error = productsQuery.error?.data?.message || productsQuery.error?.message;

  useEffect(() => {
    setSelectedCategory(searchParams.get('category') || 'all');
    setKeywordInput(searchParams.get('keyword') || '');
  }, [searchParams]);

  const handleCategoryClick = (catId) => {
    setSelectedCategory(catId);
    const newParams = new URLSearchParams(searchParams);
    if (catId === 'all') {
      newParams.delete('category');
    } else {
      newParams.set('category', catId);
    }
    setSearchParams(newParams);
  };

  const handleKeywordChange = (value) => {
    setKeywordInput(value);
    const newParams = new URLSearchParams(searchParams);
    if (value.trim()) {
      newParams.set('keyword', value);
    } else {
      newParams.delete('keyword');
    }
    setSearchParams(newParams, { replace: true });
  };

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setKeywordInput('');
    setPriceMin(0);
    setPriceMax(500000);
    setMinRating(0);
    setInStockOnly(false);
    setSortBy('featured');
    setSearchParams({});
  };

  const requireAuthForAction = () => {
    navigate('/login', {
      state: {
        from: location,
        authNotice: 'Please sign in or create an account to add items to your cart and place orders.',
      },
    });
  };

  const handleQuickAdd = (e, product) => {
    e.preventDefault();
    if (!isAuthenticated) {
      requireAuthForAction();
      return;
    }
    addToCart(product, 1);
    setIsCartDrawerOpen(true);
  };

  const handleBuyNow = (e, product) => {
    e.preventDefault();
    if (!isAuthenticated) {
      requireAuthForAction();
      return;
    }
    addToCart(product, 1);
    navigate('/checkout');
  };

  const activeFilters = [];
  if (selectedCategory !== 'all') {
    activeFilters.push({
      key: 'category',
      label: `Category: ${selectedCategory}`,
      clear: () => handleCategoryClick('all'),
    });
  }
  if (keywordInput.trim()) {
    activeFilters.push({
      key: 'keyword',
      label: `Search: "${keywordInput.trim()}"`,
      clear: () => handleKeywordChange(''),
    });
  }
  if (priceMin > 0 || priceMax < 500000) {
    activeFilters.push({
      key: 'price',
      label: `Price: ${formatCurrency(priceMin)} – ${formatCurrency(priceMax)}`,
      clear: () => {
        setPriceMin(0);
        setPriceMax(500000);
      },
    });
  }
  if (minRating > 0) {
    activeFilters.push({
      key: 'rating',
      label: `${minRating}★ & Above`,
      clear: () => setMinRating(0),
    });
  }
  if (inStockOnly) {
    activeFilters.push({
      key: 'inStock',
      label: 'In Stock Only',
      clear: () => setInStockOnly(false),
    });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Top Header + Inline Search + Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Flagship Electronics Store
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Showing <strong className="text-slate-800 dark:text-slate-200">{products.length}</strong> authenticated products
            {selectedCategory !== 'all' ? ` in ${selectedCategory}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Inline Search Input */}
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => handleKeywordChange(e.target.value)}
              placeholder="Search products, brands..."
              aria-label="Filter catalog by keyword"
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {keywordInput && (
              <button
                type="button"
                aria-label="Clear search keyword"
                onClick={() => handleKeywordChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilters.length > 0 ? ` (${activeFilters.length})` : ''}</span>
          </button>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort products"
            className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none"
          >
            <option value="featured">Sort by: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Customer Rated</option>
            <option value="newest">Newest Arrivals</option>
          </select>

          <div className="flex rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
            <button
              onClick={() => setViewMode('grid')}
              aria-label="Grid View"
              className={`p-2 ${viewMode === 'grid' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              title="Grid View"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              aria-label="List View"
              className={`p-2 ${viewMode === 'list' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-4">
          {activeFilters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={f.clear}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100"
            >
              <span>{f.label}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-bold text-slate-500 hover:text-rose-600 px-2 py-1"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Grid: Sidebar Filters + Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
        <aside className={`lg:col-span-3 space-y-6 ${showMobileFilters ? 'block' : 'hidden lg:block'}`}>
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brand-500" />
                <span>Filters</span>
              </h3>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] text-slate-400 hover:text-brand-600 font-semibold flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Category Filter */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Category</label>
              <div className="space-y-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      selectedCategory.toLowerCase() === cat.id.toLowerCase()
                        ? 'bg-brand-500 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{cat.name}</span>
                    {selectedCategory.toLowerCase() === cat.id.toLowerCase() && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget Quick Presets & Price Range */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold uppercase tracking-wider text-slate-400">Budget Range</label>
                <span className="font-mono font-bold text-brand-600 dark:text-amber-400">
                  Up to {formatCurrency(priceMax)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {BUDGET_PRESETS.map((preset) => {
                  const active = priceMin === preset.min && priceMax === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setPriceMin(preset.min);
                        setPriceMax(preset.max);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="range"
                min="5000"
                max="500000"
                step="5000"
                value={priceMax}
                onChange={(e) => setPriceMax(Number(e.target.value))}
                aria-label="Maximum price filter"
                className="w-full accent-brand-600"
              />
            </div>

            {/* Minimum Star Rating */}
            <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Customer Rating</label>
              <div className="space-y-1.5 text-xs">
                {[4, 3, 2].map((stars) => (
                  <label key={stars} className="flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="radio"
                      name="rating"
                      checked={minRating === stars}
                      onChange={() => setMinRating(stars)}
                      className="text-brand-600"
                    />
                    <div className="flex items-center gap-1">
                      <StarRating rating={stars} size="sm" />
                      <span className="text-[11px]">&amp; Above</span>
                    </div>
                  </label>
                ))}
                <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="radio"
                    name="rating"
                    checked={minRating === 0}
                    onChange={() => setMinRating(0)}
                    className="text-brand-600"
                  />
                  <span className="text-[11px]">All Ratings</span>
                </label>
              </div>
            </div>

            {/* In-Stock Toggle */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="rounded text-brand-600"
                />
                <span>In Stock Items Only</span>
              </label>
            </div>
          </div>
        </aside>

        {/* Products Grid */}
        <main className="lg:col-span-9">
          {loading ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-500">Loading products...</p>
            </div>
          ) : error ? (
            <div role="alert" className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900">
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          ) : products.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mx-auto">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">No products found</h3>
              <p className="text-xs text-slate-500">Try adjusting your category, budget range, or search keywords.</p>
              <Button onClick={handleResetFilters} variant="primary" size="sm">
                Reset All Filters
              </Button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((p) => {
                const inStock = (p.stock ?? 0) > 0;
                const wishlisted = wishlistIds.includes(String(p.id));
                return (
                  <div
                    key={p.id}
                    className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:shadow-2xl hover:border-brand-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between overflow-hidden"
                  >
                    <div>
                      <div className="relative h-56 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <Link to={`/product/${p.id}`} className="block w-full h-full">
                          <img
                            src={getProductImageUrl(p)}
                            alt={p.name}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = CATEGORY_FALLBACK_IMAGES[p.category] || getCategorySvgFallback(p.category, p.name);
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>
                        {p.badge && (
                          <div className="absolute top-3 left-3">
                            <Badge variant="warning" size="sm">
                              {p.badge}
                            </Badge>
                          </div>
                        )}
                        <button
                          type="button"
                          aria-label={wishlisted ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}
                          onClick={() => wishlistService.toggleItem(p)}
                          className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-colors ${
                            wishlisted
                              ? 'bg-rose-500 text-white'
                              : 'bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <div className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-amber-400">
                            {p.category}
                          </span>
                          {!inStock && <Badge variant="danger" size="sm">Out of Stock</Badge>}
                        </div>

                        <Link to={`/product/${p.id}`}>
                          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-amber-400 transition-colors line-clamp-2">
                            {p.name}
                          </h3>
                        </Link>

                        <div className="flex items-center gap-1.5 text-xs">
                          <StarRating rating={p.rating} size="sm" />
                          <span className="font-bold text-slate-700 dark:text-slate-300">{p.rating}</span>
                          <span className="text-slate-400 text-[10px]">({p.numOfReviews})</span>
                        </div>

                        <div className="pt-2 flex items-baseline gap-2">
                          <span className="text-base font-black text-slate-900 dark:text-white">
                            {formatCurrency(p.price)}
                          </span>
                          {p.originalPrice && (
                            <span className="text-xs text-slate-400 line-through">
                              {formatCurrency(p.originalPrice)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-5 pt-0 grid grid-cols-2 gap-2">
                      <Button
                        onClick={(e) => handleQuickAdd(e, p)}
                        variant="secondary"
                        disabled={!inStock}
                        size="sm"
                        leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
                      >
                        Add to Cart
                      </Button>
                      <Button
                        onClick={(e) => handleBuyNow(e, p)}
                        variant="primary"
                        disabled={!inStock}
                        size="sm"
                        leftIcon={<Zap className="w-3.5 h-3.5" />}
                      >
                        Buy Now
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="space-y-4">
              {products.map((p) => {
                const inStock = (p.stock ?? 0) > 0;
                const wishlisted = wishlistIds.includes(String(p.id));
                return (
                  <div
                    key={p.id}
                    className="group p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-6 items-center hover:shadow-xl transition-all"
                  >
                    <Link to={`/product/${p.id}`} className="w-full sm:w-48 h-44 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 flex-shrink-0">
                      <img
                        src={getProductImageUrl(p)}
                        alt={p.name}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = CATEGORY_FALLBACK_IMAGES[p.category] || getCategorySvgFallback(p.category, p.name);
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </Link>

                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-amber-400">{p.category}</span>
                        <button
                          type="button"
                          aria-label={wishlisted ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}
                          onClick={() => wishlistService.toggleItem(p)}
                          className={`p-1.5 rounded-lg ${wishlisted ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'}`}
                        >
                          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <Link to={`/product/${p.id}`}>
                        <h3 className="font-extrabold text-base text-slate-900 dark:text-white hover:text-brand-600 transition-colors">{p.name}</h3>
                      </Link>
                      <p className="text-xs text-slate-500 line-clamp-2">{p.description}</p>
                      <div className="flex items-center gap-1.5 text-xs">
                        <StarRating rating={p.rating} size="sm" />
                        <span className="font-bold text-slate-700 dark:text-slate-300">{p.rating}</span>
                        <span className="text-slate-400 text-[10px]">({p.numOfReviews} verified reviews)</span>
                      </div>
                    </div>

                    <div className="w-full sm:w-52 flex flex-col items-end justify-between self-stretch pt-2 sm:pt-0 sm:border-l sm:border-slate-100 sm:dark:border-slate-800 sm:pl-6 space-y-3">
                      <div className="text-right">
                        <span className="text-lg font-black text-slate-900 dark:text-white block">{formatCurrency(p.price)}</span>
                        {p.originalPrice && <span className="text-xs text-slate-400 line-through">{formatCurrency(p.originalPrice)}</span>}
                      </div>
                      <div className="w-full grid grid-cols-1 gap-2">
                        <Button onClick={(e) => handleQuickAdd(e, p)} variant="secondary" disabled={!inStock} size="sm" fullWidth leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}>
                          Add to Cart
                        </Button>
                        <Button onClick={(e) => handleBuyNow(e, p)} variant="primary" disabled={!inStock} size="sm" fullWidth leftIcon={<Zap className="w-3.5 h-3.5" />}>
                          {inStock ? 'Buy Now' : 'Out of Stock'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
