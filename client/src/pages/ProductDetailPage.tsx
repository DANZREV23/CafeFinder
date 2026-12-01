import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShoppingBag,
  Store,
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Coffee,
  Minus,
  Plus,
  MapPin,
  Star,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { storeService } from '@/services/storeService';
import { CafeProduct, CafeProductVariant } from '@/types/store';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { PromotionalBanner } from '@/components/promotions/PromotionalBanner';
import { advertisingApiService } from '@/services/advertisingService';
import toast from 'react-hot-toast';

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();

  const [product, setProduct] = useState<CafeProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<CafeProductVariant | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError('');
    storeService
      .getProductBySlug(slug)
      .then((res) => {
        if (res.success && res.data) {
          setProduct(res.data);
          if (res.data.cafeId) {
            void advertisingApiService
              .recordConversion({
                cafeId: res.data.cafeId,
                productId: res.data.id,
                conversionType: 'PRODUCT_VIEW',
              })
              .catch(() => {});
          }
          if (res.data.variants && res.data.variants.length > 0) {
            const firstAvailable = res.data.variants.find((v) => v.stockQuantity > 0) || res.data.variants[0];
            setSelectedVariant(firstAvailable);
          } else {
            setSelectedVariant(null);
          }
          setActiveImageIdx(0);
          setQuantity(1);
        } else {
          setError('Product not found');
        }
      })
      .catch((err) => {
        setError(err?.message || 'Unable to load product details');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <MainLayout>
        <PageContainer className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
          <p className="text-sm text-brand-muted">Loading product details...</p>
        </PageContainer>
      </MainLayout>
    );
  }

  if (error || !product) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">Product Unavailable</h1>
            <p className="text-sm text-brand-muted">{error || 'This cafe product could not be found.'}</p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Store
            </Link>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  const images = product.images && product.images.length > 0 ? product.images : [];
  const activeImgUrl = images[activeImageIdx]?.imageUrl || images[activeImageIdx]?.url;

  const activePrice = selectedVariant ? selectedVariant.price : product.price;
  const activeStock = selectedVariant ? selectedVariant.stockQuantity : product.stockQuantity;
  const isOutOfStock = activeStock <= 0 || product.status === 'OUT_OF_STOCK';

  const handleAddToCart = async (goToCart = false) => {
    if (!isAuthenticated) {
      toast.error('Please sign in to shop');
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    setAdding(true);
    try {
      await addToCart({
        productId: product.id,
        variantId: selectedVariant?.id,
        quantity,
      });
      toast.success(`Added ${quantity} × ${product.name} to cart`);
      if (goToCart) {
        navigate('/cart');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add to cart');
    } finally {
      setAdding(false);
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Breadcrumb */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-muted hover:text-brand-coffee transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Cafe Store
            </Link>
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-charcoal hover:border-brand-coffee transition"
            >
              <ShoppingBag className="w-4 h-4 text-brand-coffee" /> View Shopping Cart
            </Link>
          </div>

          {/* Product Main Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 bg-white border border-brand-border rounded-3xl p-6 sm:p-10 shadow-xs">
            {/* Image Gallery */}
            <div className="lg:col-span-6 space-y-4">
              <div className="aspect-square rounded-2xl bg-brand-cream overflow-hidden border border-brand-border/60">
                {activeImgUrl ? (
                  <img
                    src={activeImgUrl}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                    <Coffee className="w-20 h-20" />
                  </div>
                )}
              </div>

              {images.length > 1 && (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {images.map((img, idx) => {
                    const src = img.imageUrl || img.url;
                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                          activeImageIdx === idx ? 'border-brand-coffee shadow-sm' : 'border-brand-border opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img src={src} alt={img.altText || product.name} className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Details & Purchase Controls */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                {/* Cafe Attribution & Category */}
                <div className="flex flex-wrap items-center gap-3">
                  {product.cafe && (
                    <Link
                      to={`/cafes/${product.cafe.slug}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition"
                    >
                      <Store className="w-3.5 h-3.5 text-amber-700" />
                      <span>{product.cafe.name}</span>
                    </Link>
                  )}
                  {product.category && (
                    <span className="px-3 py-1 rounded-lg bg-brand-cream/70 text-brand-charcoal text-xs font-semibold">
                      {product.category.name}
                    </span>
                  )}
                  {(selectedVariant?.sku || product.sku) && (
                    <span className="text-xs font-mono text-brand-muted">
                      SKU: {selectedVariant?.sku || product.sku}
                    </span>
                  )}
                </div>

                <div>
                  <h1 className="text-3xl sm:text-4xl font-serif font-bold text-brand-charcoal leading-tight">
                    {product.name}
                  </h1>
                  {product.shortDescription && (
                    <p className="mt-2 text-brand-muted text-sm sm:text-base leading-relaxed">
                      {product.shortDescription}
                    </p>
                  )}
                </div>

                {/* Price & Stock */}
                <div className="flex flex-wrap items-center justify-between gap-4 py-4 border-y border-brand-border/70">
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold text-brand-charcoal">
                      ₱{activePrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                    {product.compareAtPrice && product.compareAtPrice > activePrice && (
                      <span className="text-base text-brand-muted line-through">
                        ₱{product.compareAtPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    )}
                  </div>

                  <div>
                    {isOutOfStock ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                        <AlertCircle className="w-3.5 h-3.5" /> Out of Stock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {activeStock} in stock
                      </span>
                    )}
                  </div>
                </div>

                {/* Variant Selector */}
                {product.variants && product.variants.length > 0 && (
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal block">
                      Select Option / Size
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {product.variants.map((variant) => {
                        const isSelected = selectedVariant?.id === variant.id;
                        const variantOut = variant.stockQuantity <= 0;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => {
                              setSelectedVariant(variant);
                              setQuantity(1);
                            }}
                            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                              isSelected
                                ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                                : 'border-brand-border bg-white hover:border-brand-coffee/50'
                            } ${variantOut ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-brand-charcoal">{variant.name}</span>
                              <span className="text-sm font-extrabold text-brand-coffee">
                                ₱{variant.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="text-[11px] text-brand-muted mt-0.5">
                              {variantOut ? 'Out of stock' : `${variant.stockQuantity} available`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity & Add to Cart */}
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center border border-brand-border rounded-xl bg-brand-background/40">
                      <button
                        type="button"
                        disabled={isOutOfStock || quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="p-3 text-brand-charcoal hover:text-brand-coffee disabled:opacity-40 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="px-4 text-sm font-bold text-brand-charcoal min-w-[3rem] text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isOutOfStock || quantity >= activeStock}
                        onClick={() => setQuantity((q) => Math.min(activeStock, q + 1))}
                        className="p-3 text-brand-charcoal hover:text-brand-coffee disabled:opacity-40 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isOutOfStock || adding}
                      onClick={() => handleAddToCart(false)}
                      className="flex-1 py-3.5 px-6 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:bg-stone-200 disabled:text-stone-500 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                      <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
                    </button>

                    {!isOutOfStock && (
                      <button
                        type="button"
                        disabled={adding}
                        onClick={() => handleAddToCart(true)}
                        className="py-3.5 px-5 rounded-xl border border-brand-coffee text-brand-coffee hover:bg-amber-50 font-bold text-sm transition cursor-pointer"
                      >
                        Buy Now
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Fulfillment & Store Policies */}
              <div className="rounded-2xl bg-brand-cream/40 border border-brand-border p-4 space-y-3 text-xs text-brand-charcoal">
                <div className="flex items-start gap-3">
                  <Store className="w-4 h-4 text-brand-coffee shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Store Pickup: </span>
                    {product.availableForPickup && product.storeSettings?.pickupEnabled !== false ? (
                      <span className="text-brand-muted">
                        Available. {product.storeSettings?.pickupInstructions || 'Ready at barista counter once confirmed.'}
                      </span>
                    ) : (
                      <span className="text-brand-muted">Not offered for this item.</span>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Truck className="w-4 h-4 text-brand-coffee shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Delivery & Shipping: </span>
                    {product.requiresShipping && product.storeSettings?.shippingEnabled !== false ? (
                      <span className="text-brand-muted">
                        Standard fee ₱{(product.storeSettings?.defaultShippingFee ?? 100).toFixed(2)}
                        {product.storeSettings?.freeShippingThreshold
                          ? ` • Free shipping on orders ₱${product.storeSettings.freeShippingThreshold.toFixed(0)}+`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-brand-muted">In-store pickup only.</span>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span className="text-brand-muted">
                    Server-verified inventory & pricing • Earn CafeFinder Loyalty points when fulfilled by participating cafes.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {product.cafe && (
            <PromotionalBanner
              cafeId={product.cafe.id}
              cafeSlug={product.cafe.slug}
              limit={3}
              compact
              contained={false}
              title={`Promotions from ${product.cafe.name}`}
              subtitle="Check if this product qualifies for an active cafe offer."
            />
          )}

          {/* Full Description & Cafe Info */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 bg-white border border-brand-border rounded-3xl p-6 sm:p-8 space-y-4">
              <h2 className="text-xl font-serif font-bold text-brand-charcoal">Product Details</h2>
              <p className="text-sm text-brand-charcoal/90 whitespace-pre-line leading-relaxed">
                {product.description || product.shortDescription || 'Crafted in small batches by our partner cafe.'}
              </p>

              {(product.weight || product.dimensions) && (
                <div className="pt-4 border-t border-brand-border flex flex-wrap gap-6 text-xs text-brand-muted">
                  {product.weight && (
                    <div className="flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-brand-coffee" />
                      <span>Weight: <strong className="text-brand-charcoal">{product.weight}g</strong></span>
                    </div>
                  )}
                  {product.dimensions && (
                    <div>
                      Dimensions: <strong className="text-brand-charcoal">{product.dimensions}</strong>
                    </div>
                  )}
                </div>
              )}
            </div>

            {product.cafe && (
              <div className="lg:col-span-4 bg-white border border-brand-border rounded-3xl p-6 sm:p-8 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-brand-coffee">Sold By</div>
                <h3 className="text-xl font-serif font-bold text-brand-charcoal">{product.cafe.name}</h3>
                {product.cafe.address && (
                  <p className="text-xs text-brand-muted flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-brand-coffee shrink-0" />
                    <span>{product.cafe.address}{product.cafe.city ? `, ${product.cafe.city}` : ''}</span>
                  </p>
                )}
                {product.cafe.rating !== undefined && product.cafe.rating > 0 && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-charcoal">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span>{Number(product.cafe.rating).toFixed(1)}</span>
                    <span className="text-brand-muted">({product.cafe.reviewCount || 0} reviews)</span>
                  </div>
                )}
                <div className="flex flex-col gap-2 pt-2">
                  <Link
                    to={`/shop?cafeId=${product.cafe.id}`}
                    className="w-full py-2.5 px-4 rounded-xl bg-brand-cream hover:bg-brand-cream/80 text-brand-charcoal text-xs font-bold text-center transition"
                  >
                    Browse All Products from This Cafe
                  </Link>
                  <Link
                    to={`/cafes/${product.cafe.slug}`}
                    className="w-full py-2.5 px-4 rounded-xl border border-brand-border hover:border-brand-coffee text-brand-charcoal text-xs font-semibold text-center transition"
                  >
                    Visit Cafe Profile
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </PageContainer>
    </MainLayout>
  );
}
