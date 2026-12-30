import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { productService } from '../../services/ecommerceServices';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { CATEGORIES } from '../../utils/constants';
import { StarRating } from '../../components/ui/StarRating';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  ShoppingBag,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Flame,
  Zap,
  ShieldCheck,
  Truck,
  RotateCcw,
  Check,
} from 'lucide-react';

export const HomePage = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    productService.getProducts().then((res) => {
      setProducts(res.products || []);
      setLoading(false);
    });
  }, []);

  const featuredProducts = products.slice(0, 4);
  const flashDeals = products.slice(2, 6);

  const handleQuickAdd = (e, product) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', {
        state: {
          from: location,
          authNotice: 'Please sign in or create an account to add items to your cart and place orders.',
        },
      });
      return;
    }
    addToCart(product, 1);
    setIsCartDrawerOpen(true);
  };

  return (
    <div className="space-y-12 sm:space-y-16 pb-16">
      {/* Hero Showcase Banner */}
      <section className="relative overflow-hidden coastal-hero-light coastal-wave-pattern text-[#0E2438] dark:text-white pt-16 sm:pt-24 pb-20 sm:pb-28 px-4 sm:px-6 lg:px-8 border-b border-coastal-line dark:border-sky-500/20">
        {/* Soft coastal light orbs (dark mode keeps deep ambient glow) */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-sky-300/35 dark:bg-blue-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 w-[28rem] h-[28rem] rounded-full bg-emerald-200/35 dark:bg-violet-600/25 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 left-1/2 w-72 h-72 rounded-full bg-amber-200/30 dark:bg-cyan-500/15 blur-3xl" />
        <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Hero Text */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-gradient-to-r dark:from-emerald-500/15 dark:to-cyan-500/15 border border-coastal-line dark:border-cyan-400/30 text-teal-800 dark:text-cyan-200 text-xs font-bold backdrop-blur-sm shadow-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>VERIFIED MERCHANTS • RAZORPAY PROTECTED • LIVE SYNC</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.08] text-[#0E2438] dark:text-white">
              Next-Gen Shopping,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 via-cyan-600 to-teal-600 dark:from-cyan-300 dark:via-blue-400 dark:to-violet-400">
                Built on Trust.
              </span>
            </h1>

            <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Discover verified smartphones, laptops, audio, cameras, fashion, home appliances, and books — with instant deals, selective checkout, and secure Razorpay payments.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-2">
              <Link to="/shop">
                <Button variant="primary" size="lg" className="w-full sm:w-auto text-sm bg-gradient-to-r from-brand-600 via-blue-500 to-cyan-600 hover:from-brand-700 hover:to-cyan-700 border-0 shadow-lg shadow-brand-600/25" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Shop Flagship Catalog
                </Button>
              </Link>
              <Link to="/shop?category=Smartphones">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto text-sm bg-white/85 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-[#0E2438] dark:text-white border-coastal-line dark:border-white/20 backdrop-blur-sm">
                  Explore Smartphones
                </Button>
              </Link>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-3 gap-3 pt-6 max-w-md mx-auto lg:mx-0 text-left">
              <div className="rounded-2xl bg-white/75 dark:bg-white/5 border border-coastal-line/90 dark:border-white/10 backdrop-blur-sm p-3 shadow-sm dark:shadow-none">
                <span className="font-black text-lg sm:text-2xl text-[#0E2438] dark:text-white block">100%</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Verified Sellers</span>
              </div>
              <div className="rounded-2xl bg-white/75 dark:bg-white/5 border border-coastal-line/90 dark:border-white/10 backdrop-blur-sm p-3 shadow-sm dark:shadow-none">
                <span className="font-black text-lg sm:text-2xl text-brand-600 dark:text-cyan-300 block">2-Day</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Express Delivery</span>
              </div>
              <div className="rounded-2xl bg-white/75 dark:bg-white/5 border border-coastal-line/90 dark:border-white/10 backdrop-blur-sm p-3 shadow-sm dark:shadow-none">
                <span className="font-black text-lg sm:text-2xl text-emerald-600 dark:text-emerald-400 block">4.9★</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Buyer Protection</span>
              </div>
            </div>
          </div>

          {/* Hero Featured Visual */}
          <div className="lg:col-span-5 relative flex justify-center">
            <div className="relative w-full max-w-md aspect-square rounded-3xl overflow-hidden shadow-2xl shadow-cyan-700/15 dark:shadow-brand-500/20 border border-white/90 dark:border-slate-700 ring-4 ring-white/50 dark:ring-0 group">
              <img
                src="https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=1000&auto=format&fit=crop&q=80"
                alt="iPhone 16 Pro Max"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent flex flex-col justify-end p-6">
                <Badge variant="warning" size="sm" className="self-start mb-2">
                  FLAGSHIP OF THE YEAR
                </Badge>
                <h3 className="font-extrabold text-xl text-white">Apple iPhone 16 Pro Max</h3>
                <p className="text-xs text-slate-300 mt-1">Starting at ₹1,44,900 with Zero Cost EMI</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Grid Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Browse Top Categories
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Engineered for creators, pros, and gamers</p>
          </div>
          <Link to="/shop" className="text-xs font-bold text-brand-600 dark:text-amber-400 hover:underline flex items-center gap-1">
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
            <Link
              key={cat.id}
              to={`/shop?category=${encodeURIComponent(cat.id)}`}
              className="group p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500 dark:hover:border-amber-500 hover:shadow-lg transition-all"
            >
              <div className="h-10 w-10 rounded-xl bg-brand-50 dark:bg-slate-800 text-brand-600 dark:text-amber-400 flex items-center justify-center font-black group-hover:scale-105 transition-transform mb-2.5">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-amber-400 transition-colors">
                {cat.name}
              </h3>
              <span className="text-[11px] text-slate-400 block mt-1">Browse {cat.name} →</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500 fill-amber-500" />
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Featured Tech Drops
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Top-rated bestsellers handpicked by our specialists</p>
          </div>
          <Link to="/shop" className="text-xs font-bold text-brand-600 dark:text-amber-400 hover:underline">
            Browse All ({products.length})
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredProducts.map((p) => (
            <div
              key={p.id}
              className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:shadow-2xl hover:border-brand-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between overflow-hidden"
            >
              <div>
                {/* Product Thumbnail */}
                <Link to={`/product/${p.id}`} className="relative block h-56 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <img
                    src={getProductImageUrl(p)}
                    alt={p.name}
                    onError={(e) => {
                      e.target.src = CATEGORY_FALLBACK_IMAGES[p.category] || CATEGORY_FALLBACK_IMAGES.default;
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {p.badge && (
                    <div className="absolute top-3 left-3">
                      <Badge variant="warning" size="sm">
                        {p.badge}
                      </Badge>
                    </div>
                  )}
                </Link>

                {/* Info */}
                <div className="p-5 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-amber-400">
                    {p.category}
                  </span>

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

              {/* Add to Cart Footer */}
              <div className="p-5 pt-0">
                <Button
                  onClick={(e) => handleQuickAdd(e, p)}
                  variant="primary"
                  fullWidth
                  size="sm"
                  leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
                >
                  Add to Cart
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Today's Deals & Best Sellers Discovery Carousels (real backend catalog) */}
      {products.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-rose-500" />
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Today&apos;s Deals &amp; Top Rated
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Live discounts and customer favorites across verified sellers</p>
            </div>
            <Link to="/shop?sortBy=highest_discount" className="text-xs font-bold text-brand-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              See all deals
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
            {products
              .slice()
              .sort((a, b) => Number(b.discountPercent || 0) - Number(a.discountPercent || 0) || Number(b.rating || 0) - Number(a.rating || 0))
              .slice(0, 8)
              .map((p) => (
                <div
                  key={`deal-${p.id}`}
                  className="snap-start flex-shrink-0 w-56 rounded-2xl bg-white/95 dark:bg-slate-900 border border-coastal-line dark:border-slate-800 hover:shadow-lg transition-all overflow-hidden flex flex-col"
                >
                  <Link to={`/product/${p.id}`} className="relative block h-40 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <img
                      src={getProductImageUrl(p)}
                      alt={p.name}
                      onError={(e) => {
                        e.target.src = CATEGORY_FALLBACK_IMAGES[p.category] || CATEGORY_FALLBACK_IMAGES.default;
                      }}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                    {Number(p.discountPercent || 0) > 0 && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white whitespace-nowrap">
                        {Math.round(p.discountPercent)}% OFF
                      </span>
                    )}
                  </Link>
                  <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-brand-600 dark:text-cyan-400 truncate">{p.category}</p>
                      <Link to={`/product/${p.id}`} className="font-bold text-xs text-slate-900 dark:text-white line-clamp-2 hover:text-brand-600">
                        {p.name}
                      </Link>
                    </div>
                    <div className="pt-1 flex items-baseline justify-between gap-2">
                      <span className="font-black text-sm text-slate-900 dark:text-white">{formatCurrency(p.price)}</span>
                      {p.originalPrice && p.originalPrice > p.price && (
                        <span className="text-[10px] text-slate-400 line-through">{formatCurrency(p.originalPrice)}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Special Offer Promotional Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#050B18] via-brand-700 to-cyan-600 text-white p-8 sm:p-12 shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl text-center md:text-left z-10">
            <span className="text-xs uppercase font-extrabold tracking-wider bg-white/20 px-3 py-1 rounded-full">
              LIMITED TIME FESTIVE PROMO
            </span>
            <h2 className="text-2xl sm:text-4xl font-black leading-tight">
              Get 10% Instant Cash Discount with Coupon <span className="font-mono underline">EDKART10</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-100">
              Applicable on all MacBooks, PlayStation 5, and Flagship Smart Audio. Free 2-Day Express Home Delivery included.
            </p>
            <Link to="/shop">
              <Button variant="secondary" size="lg" className="mt-2 bg-white text-slate-900 hover:bg-slate-100 font-bold">
                Redeem Promo Now
              </Button>
            </Link>
          </div>

          <div className="w-48 h-48 rounded-full bg-white/10 flex items-center justify-center font-black text-6xl text-white/40 select-none">
            %
          </div>
        </div>
      </section>
    </div>
  );
};
