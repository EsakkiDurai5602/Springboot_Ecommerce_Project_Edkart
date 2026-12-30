import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  productService,
  wishlistService,
  recentlyViewedService,
} from '../../services/ecommerceServices';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useGetProductByIdQuery } from '../../store/edkartApi';
import { formatCurrency, formatDate, getProductImageUrl, CATEGORY_FALLBACK_IMAGES, getCategorySvgFallback } from '../../utils/formatters';
import { StarRating } from '../../components/ui/StarRating';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Alert } from '../../components/ui/Alert';
import { ReportModal } from '../../components/ui/ReportModal';
import {
  ShoppingBag,
  Truck,
  ShieldCheck,
  RotateCcw,
  Plus,
  Minus,
  Check,
  Star,
  MessageSquarePlus,
  ArrowLeft,
  Share2,
  Heart,
  ZoomIn,
  Zap,
  MapPin,
  Tag,
  Sparkles,
  Store,
  Flag,
} from 'lucide-react';

export const ProductDetailPage = () => {
  const { id } = useParams();
  const [reportTarget, setReportTarget] = useState(null);
  const [reportNotice, setReportNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { isAuthenticated } = useAuth();

  const productQuery = useGetProductByIdQuery(id, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true,
  });
  const product = productQuery.data || null;
  const loading = productQuery.isLoading;
  const error = productQuery.error?.data?.message || productQuery.error?.message;
  const [selectedImage, setSelectedImage] = useState(0);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [touchStartX, setTouchStartX] = useState(null);
  const [quantity, setQuantity] = useState(1);

  // Real-world PDP enhancements
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [pincode, setPincode] = useState('');
  const [deliveryEstimate, setDeliveryEstimate] = useState(null);
  const [pincodeError, setPincodeError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [recentProducts, setRecentProducts] = useState([]);

  // Review modal state
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);

  useEffect(() => {
    setSelectedImage(0);
    setQuantity(1);
    setDeliveryEstimate(null);
    setPincodeError('');
  }, [id]);

  useEffect(() => {
    if (!product?.id) return;
    setIsWishlisted(wishlistService.isSaved(product.id));
    recentlyViewedService.trackView(product);
    setRecentProducts(recentlyViewedService.getRecent(product.id).slice(0, 4));

    let cancelled = false;
    productService
      .getProducts({ category: product.category, size: 5 })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.products) ? res.products : [];
        setRelatedProducts(list.filter((p) => String(p.id) !== String(product.id)).slice(0, 4));
      })
      .catch(() => {
        if (!cancelled) setRelatedProducts([]);
      });

    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.category]);

  const handleToggleWishlist = () => {
    if (!product) return;
    const nextList = wishlistService.toggleItem(product);
    setIsWishlisted(nextList.some((p) => String(p.id) === String(product.id)));
  };

  const handleCheckPincode = (e) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      setDeliveryEstimate(null);
      setPincodeError('Enter a valid 6-digit Indian PIN code (e.g., 560001).');
      return;
    }
    setPincodeError('');
    const fastMetro = ['1', '4', '5', '6'].includes(cleaned[0]);
    const etaDate = new Date(Date.now() + (fastMetro ? 2 : 4) * 86400000).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    setDeliveryEstimate(
      `Free Express Delivery by ${etaDate} to ${cleaned} • Cash on Delivery & Easy 7-day replacement available`
    );
  };

  const handleShareProduct = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      setCopiedShare(false);
    }
  };

  const requireLoginForPurchase = () => {
    navigate('/login', {
      state: {
        from: location,
        authNotice: 'Please sign in or create an account to add items to your cart and buy.',
      },
    });
  };

  const handleAddToCart = () => {
    if (!product) return;
    if (!isAuthenticated) {
      requireLoginForPurchase();
      return;
    }
    addToCart(product, quantity);
    setIsCartDrawerOpen(true);
  };

  const handleBuyNow = () => {
    if (!product) return;
    if (!isAuthenticated) {
      requireLoginForPurchase();
      return;
    }
    addToCart(product, quantity);
    navigate('/checkout');
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;

    await productService.addReview(product.id, {
      user: reviewerName.trim() || 'Verified Shopper',
      rating: reviewRating,
      comment: reviewComment,
    });

    setIsReviewModalOpen(false);
    setReviewComment('');
    setReviewerName('');
    setReviewSuccess(true);
    await productQuery.refetch();
    setTimeout(() => setReviewSuccess(false), 4000);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
        <div className="lg:col-span-6 aspect-square rounded-3xl bg-slate-200 dark:bg-slate-800" />
        <div className="lg:col-span-6 space-y-5">
          <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-9 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-28 w-full rounded-3xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-24 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-xl font-black text-slate-900 dark:text-white">Product Not Found</h2>
        <p className="text-xs text-slate-500">The product you are looking for is currently unavailable or removed.</p>
        <Link to="/shop">
          <Button variant="primary" size="md">
            Return to Store
          </Button>
        </Link>
      </div>
    );
  }

  const inStock = product.stock > 0;
  const totalImages = product.images?.length || 1;
  const goToPrevImage = () => setSelectedImage((prev) => (prev > 0 ? prev - 1 : totalImages - 1));
  const goToNextImage = () => setSelectedImage((prev) => (prev < totalImages - 1 ? prev + 1 : 0));

  const handleTouchStart = (e) => {
    setTouchStartX(e.touches?.[0]?.clientX ?? null);
  };

  const handleTouchEnd = (e) => {
    if (touchStartX == null || totalImages <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = touchStartX - endX;
    if (Math.abs(delta) >= 40) {
      if (delta > 0) goToNextImage();
      else goToPrevImage();
    }
    setTouchStartX(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Back Breadcrumbs */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <Link to="/shop" className="hover:text-brand-600 flex items-center gap-1.5 font-bold">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalog</span>
        </Link>
        <span>Category: <strong className="text-slate-800 dark:text-slate-200">{product.category}</strong></span>
      </div>

      {reviewSuccess && (
        <Alert variant="success" onClose={() => setReviewSuccess(false)}>
          Thank you! Your verified review has been published.
        </Alert>
      )}

      {/* Main Product Hero Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Gallery - Amazon-Style Multi-Side Image Slider */}
        <div className="lg:col-span-6">
          <div className="flex flex-col-reverse md:flex-row gap-4 items-start">
            {/* Left Vertical Thumbnail Rail (Amazon Style) */}
            {product.images && product.images.length > 1 && (
              <div className="flex md:flex-col gap-2.5 overflow-x-auto md:overflow-y-auto w-full md:w-20 md:max-h-[480px] pb-2 md:pb-0 flex-shrink-0 select-none">
                {product.images.map((img, idx) => {
                  const angleNames = ['Front View', 'Side Angle', 'Back / Rear', 'Ports & Details', 'In-Use / Box'];
                  const isSelected = selectedImage === idx;
                  return (
                    <button
                      key={idx}
                      onMouseEnter={() => setSelectedImage(idx)}
                      onClick={() => setSelectedImage(idx)}
                      className={`group relative rounded-2xl overflow-hidden border-2 transition-all flex-shrink-0 bg-slate-100 dark:bg-slate-800 ${
                        isSelected
                          ? 'border-brand-600 dark:border-amber-400 ring-2 ring-brand-500/20 shadow-md scale-100'
                          : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100 hover:border-slate-400'
                      } w-16 h-16 sm:w-20 sm:h-20`}
                      title={`View ${angleNames[idx] || `Angle ${idx + 1}`}`}
                    >
                      <img
                        src={getProductImageUrl(product, idx)}
                        alt={`Side ${idx + 1}`}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = CATEGORY_FALLBACK_IMAGES[product.category] || getCategorySvgFallback(product.category, product.name);
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-[8px] text-white font-bold py-0.5 text-center truncate px-0.5">
                        {angleNames[idx] || `Side ${idx + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main High-Res Image Stage with Slide Navigation Controls & Touch Swipe */}
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onKeyDown={(e) => {
                if (totalImages <= 1) return;
                if (e.key === 'ArrowLeft') goToPrevImage();
                if (e.key === 'ArrowRight') goToNextImage();
              }}
              tabIndex={0}
              className="flex-1 w-full relative aspect-square sm:aspect-[4/3] md:aspect-square rounded-3xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl group focus:outline-none"
            >
              <img
                src={getProductImageUrl(product, selectedImage)}
                alt={`${product.name} view ${selectedImage + 1}`}
                onClick={() => setIsZoomOpen(true)}
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = CATEGORY_FALLBACK_IMAGES[product.category] || getCategorySvgFallback(product.category, product.name);
                }}
                className="w-full h-full object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-105"
              />

              {/* Zoom Button */}
              <button
                type="button"
                onClick={() => setIsZoomOpen(true)}
                aria-label="Enlarge product image"
                className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              {/* Badge Overlay */}
              {product.badge && (
                <div className="absolute top-4 left-4 z-10">
                  <Badge variant="warning" size="md">
                    {product.badge}
                  </Badge>
                </div>
              )}

              {/* Active Angle Indicator Tag */}
              <div className="absolute bottom-4 left-4 z-10 bg-slate-950/80 backdrop-blur-md text-white text-[10px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span>
                  {selectedImage + 1}/{totalImages} ·{' '}
                  {['Front View', 'Side Profile', 'Rear / Visor', 'Close-Up Details', 'Lifestyle / In-Box'][selectedImage] || `Angle ${selectedImage + 1}`}
                </span>
              </div>

              {/* Slide Dots */}
              {totalImages > 1 && (
                <div className="absolute bottom-4 right-4 z-10 flex items-center gap-1.5 bg-slate-950/70 backdrop-blur-md px-2.5 py-1.5 rounded-full">
                  {product.images.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to image ${idx + 1}`}
                      onClick={() => setSelectedImage(idx)}
                      className={`h-2 rounded-full transition-all ${
                        selectedImage === idx ? 'w-5 bg-amber-400' : 'w-2 bg-white/50 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Slide Left / Next Buttons */}
              {totalImages > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={(e) => {
                      e.stopPropagation();
                      goToPrevImage();
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-white shadow-xl flex items-center justify-center transition-all opacity-80 hover:opacity-100 hover:scale-110 z-10"
                    title="Previous image"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={(e) => {
                      e.stopPropagation();
                      goToNextImage();
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-white shadow-xl flex items-center justify-center transition-all opacity-80 hover:opacity-100 hover:scale-110 z-10"
                    title="Next image"
                  >
                    <ArrowLeft className="w-4 h-4 rotate-180" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Product Details */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="brand" size="sm">
                {product.category.toUpperCase()}
              </Badge>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleWishlist}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    isWishlisted
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-300'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
                  {isWishlisted ? 'Wishlisted' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleShareProduct}
                  aria-label="Share product"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-brand-300 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {copiedShare ? 'Copied' : 'Share'}
                </button>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => setReportTarget('PRODUCT')}
                    aria-label="Report product"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 dark:hover:border-rose-800 whitespace-nowrap transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report
                  </button>
                )}
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {product.name}
            </h1>

            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1">
                <StarRating rating={product.rating} size="sm" />
                <span className="font-bold text-slate-900 dark:text-white ml-1">{product.rating}</span>
              </div>
              <span className="text-slate-400">•</span>
              <a href="#reviews" className="text-brand-600 dark:text-amber-400 font-semibold hover:underline">
                {product.numOfReviews} Customer Reviews
              </a>
              <span className="text-slate-400">•</span>
              <span className="text-slate-500">Seller: <strong className="text-slate-800 dark:text-slate-200">{product.seller}</strong></span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {(product.sellerId || product.seller) && (
                <Link to={product.sellerId ? `/seller-store/${product.sellerId}` : `/shop?keyword=${encodeURIComponent(product.seller)}`}>
                  <Button size="xs" variant="outline" leftIcon={<Store className="w-3.5 h-3.5 text-brand-600 dark:text-cyan-400" />}>
                    View Seller Details
                  </Button>
                </Link>
              )}
              {isAuthenticated && product.sellerId && (
                <Button
                  size="xs"
                  variant="destructiveSoft"
                  leftIcon={<Flag className="w-3.5 h-3.5" />}
                  onClick={() => setReportTarget('SELLER')}
                >
                  Report Seller
                </Button>
              )}
            </div>
            {reportNotice && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1">{reportNotice}</p>
            )}
            <ReportModal
              open={!!reportTarget}
              targetType={reportTarget || 'PRODUCT'}
              targetId={reportTarget === 'SELLER' ? product.sellerId : product.id}
              targetLabel={
                reportTarget === 'SELLER'
                  ? `Seller: ${product.seller} (${product.name})`
                  : `Product: ${product.name}`
              }
              contextNote={reportTarget === 'SELLER' ? `Product: ${product.name}` : `Product #${product.id}: ${product.name}`}
              onClose={() => setReportTarget(null)}
              onSuccess={(msg) => setReportNotice(msg)}
            />
          </div>

          {/* Price Box */}
          <div className="p-5 rounded-3xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-black text-slate-900 dark:text-white">
                {formatCurrency(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-sm text-slate-400 line-through">
                  {formatCurrency(product.originalPrice)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
              Inclusive of all taxes & free express insured shipping
            </p>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                <span>
                  Promo codes available in checkout: <strong className="font-mono">EDKART10</strong> (10% off up to ₹2,500) &amp; <strong className="font-mono">SAVE500</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  No-Cost EMI starts at <strong>{formatCurrency(Math.ceil((product.price || 0) / 12))}/mo</strong> for 12 months
                </span>
              </div>
              {Number(product.price || 0) * quantity > 500000 && (
                <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  Order value exceeds ₹5,00,000 Razorpay single-transaction limit — Cash on Delivery (COD) will be available at checkout.
                </p>
              )}
            </div>
          </div>

          {/* Delivery Pincode Checker */}
          <form onSubmit={handleCheckPincode} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <label htmlFor="delivery-pincode" className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-brand-500" />
              Check Delivery &amp; COD Availability
            </label>
            <div className="flex items-center gap-2">
              <input
                id="delivery-pincode"
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Enter 6-digit PIN code"
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              <Button type="submit" variant="secondary" size="sm">
                Check
              </Button>
            </div>
            {pincodeError && <p className="text-[11px] font-semibold text-rose-500">{pincodeError}</p>}
            {deliveryEstimate && <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">{deliveryEstimate}</p>}
          </form>

          {/* Description & Structured Specifications */}
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {product.description}
          </p>

          {(product.brand || product.subcategory || product.specifications) && (
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Specifications</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {product.brand && (
                  <div className="flex justify-between px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Brand</span>
                    <span className="font-bold text-slate-900 dark:text-white">{product.brand}</span>
                  </div>
                )}
                {product.subcategory && (
                  <div className="flex justify-between px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Subcategory</span>
                    <span className="font-bold text-slate-900 dark:text-white">{product.subcategory}</span>
                  </div>
                )}
                {product.specifications && product.specifications.split('|').map((part, idx) => {
                  const [k, ...rest] = part.split(':');
                  const v = rest.join(':').trim();
                  if (!k || !v) return null;
                  return (
                    <div key={idx} className="flex justify-between px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 gap-2">
                      <span className="text-slate-500 truncate">{k.trim()}</span>
                      <span className="font-bold text-slate-900 dark:text-white text-right">{v}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stock & Quantity */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Availability:</span>
              <Badge variant={inStock ? 'success' : 'danger'} size="sm" dot>
                {inStock ? `In Stock (${product.stock} units)` : 'Out of Stock'}
              </Badge>
            </div>

            {inStock && (
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-bold text-sm font-mono text-slate-900 dark:text-white">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                    className="px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 grid grid-cols-2 gap-3">
                  <Button
                    onClick={handleAddToCart}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    leftIcon={<ShoppingBag className="w-4 h-4" />}
                  >
                    Add to Cart
                  </Button>

                  <Button
                    onClick={handleBuyNow}
                    variant="primary"
                    size="lg"
                    fullWidth
                    leftIcon={<Zap className="w-4 h-4" />}
                  >
                    Buy Now
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Value Props */}
          <div className="grid grid-cols-3 gap-3 pt-6 border-t border-slate-200 dark:border-slate-800 text-center text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <Truck className="w-5 h-5 text-brand-500 mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">Free Shipping</span>
              <span className="text-[9px] text-slate-400">2-Day Express</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <ShieldCheck className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">100% Genuine</span>
              <span className="text-[9px] text-slate-400">Brand Warranty</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <RotateCcw className="w-5 h-5 text-amber-500 mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">30-Day Return</span>
              <span className="text-[9px] text-slate-400">Instant Refund</span>
            </div>
          </div>
        </div>
      </div>

      {/* Similar Products & Recently Viewed */}
      {(relatedProducts.length > 0 || recentProducts.length > 0) && (
        <div className="space-y-8 pt-6 border-t border-slate-200 dark:border-slate-800">
          {relatedProducts.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Similar in {product.category}
                </h2>
                <Link
                  to={`/shop?category=${encodeURIComponent(product.category)}`}
                  className="text-xs font-bold text-brand-600 dark:text-amber-400 hover:underline"
                >
                  View All
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {relatedProducts.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/products/${rel.id}`}
                    className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-300 transition-colors flex flex-col gap-2"
                  >
                    <img
                      src={getProductImageUrl(rel, 0)}
                      alt={rel.name}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = CATEGORY_FALLBACK_IMAGES[rel.category] || getCategorySvgFallback(rel.category, rel.name);
                      }}
                      className="w-full h-32 object-cover rounded-xl bg-slate-100 dark:bg-slate-800"
                    />
                    <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{rel.name}</span>
                    <span className="text-xs font-black text-brand-600 dark:text-amber-400">{formatCurrency(rel.price)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {recentProducts.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Recently Viewed
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {recentProducts.map((rec) => (
                  <Link
                    key={rec.id}
                    to={`/products/${rec.id}`}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-brand-300 transition-colors flex flex-col gap-2"
                  >
                    <img
                      src={getProductImageUrl(rec, 0)}
                      alt={rec.name}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = CATEGORY_FALLBACK_IMAGES[rec.category] || getCategorySvgFallback(rec.category, rec.name);
                      }}
                      className="w-full h-24 object-cover rounded-xl bg-slate-100 dark:bg-slate-800"
                    />
                    <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{rec.name}</span>
                    <span className="text-xs font-black text-slate-700 dark:text-slate-300">{formatCurrency(rec.price)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Customer Reviews Section */}
      <section id="reviews" className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Customer Reviews ({product.reviews?.length || 0})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Verified purchaser ratings and feedback</p>
          </div>

          <Button
            onClick={() => setIsReviewModalOpen(true)}
            variant="primary"
            size="sm"
            leftIcon={<MessageSquarePlus className="w-4 h-4" />}
          >
            Write a Review
          </Button>
        </div>

        {/* Reviews List */}
        {product.reviews && product.reviews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {product.reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{rev.user}</h4>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                      <Check className="w-3 h-3" /> Verified Purchase
                    </span>
                  </div>
                  <StarRating rating={rev.rating} size="sm" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{rev.comment}</p>
                <span className="text-[10px] text-slate-400 block pt-1">{formatDate(rev.date)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-10 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <p className="text-xs text-slate-500">No reviews yet for this product. Be the first to share your experience!</p>
            <Button onClick={() => setIsReviewModalOpen(true)} variant="secondary" size="sm">
              Write the First Review
            </Button>
          </div>
        )}
      </section>

      {/* Review Submission Modal */}
      <Modal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        title={`Review ${product.name}`}
        subtitle="Share your honest experience to help other tech buyers"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 mb-1.5">
              Your Rating
            </label>
            <StarRating rating={reviewRating} size="lg" interactive onRatingChange={setReviewRating} />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 mb-1.5">
              Your Name / Handle
            </label>
            <input
              type="text"
              placeholder="e.g. Alex Carter"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 mb-1.5">
              Your Feedback & Experience
            </label>
            <textarea
              rows={4}
              required
              placeholder="How is the performance, build quality, and battery life?"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full text-xs p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>

          <Button type="submit" variant="primary" fullWidth size="lg">
            Submit Verified Review
          </Button>
        </form>
      </Modal>

      {/* Enlarged Image Zoom Modal */}
      <Modal
        isOpen={isZoomOpen}
        onClose={() => setIsZoomOpen(false)}
        title={`${product.name} (${selectedImage + 1}/${totalImages})`}
      >
        <div className="relative flex flex-col items-center gap-4">
          <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900">
            <img
              src={getProductImageUrl(product, selectedImage)}
              alt={`${product.name} enlarged ${selectedImage + 1}`}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = CATEGORY_FALLBACK_IMAGES[product.category] || getCategorySvgFallback(product.category, product.name);
              }}
              className="w-full h-full object-contain"
            />
            {totalImages > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Zoom previous image"
                  onClick={goToPrevImage}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-800 text-slate-900 dark:text-white shadow-lg flex items-center justify-center"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom next image"
                  onClick={goToNextImage}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-800 text-slate-900 dark:text-white shadow-lg flex items-center justify-center"
                >
                  <ArrowLeft className="w-4 h-4 rotate-180" />
                </button>
              </>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
