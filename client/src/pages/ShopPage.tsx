import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Search,
  Coffee,
  Package,
  Truck,
  Store,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  X,
  Plus,
  ClipboardList,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { storeService } from '@/services/storeService';
import { CafeProduct, CafeProductCategory } from '@/types/store';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { PromotionalBanner } from '@/components/promotions/PromotionalBanner';
import { SponsoredAdSlot } from '@/components/advertising/SponsoredAdSlot';
import toast from 'react-hot-toast';

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart, totalItems } = useCart();

  const initialCafeId = searchParams.get('cafeId') || '';
  const initialCategoryId = searchParams.get('categoryId') || '';
  const initialSearch = searchParams.get('search') || '';

  const [products, setProducts] = useState<CafeProduct[]>([]);
  const [categories, setCategories] = useState<CafeProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingProductId, setAddingProductId] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedCafeId, setSelectedCafeId] = useState(initialCafeId);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId);
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'all' | 'pickup' | 'shipping'>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price_asc' | 'price_desc'>('featured');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    storeService.getCategories().then((res) => {
      if (res.success && res.data) {
        setCategories(res.data);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts();
  }, [selectedCafeId, selectedCategoryId, debouncedSearch, fulfillmentFilter, sortBy, page]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await storeService.getProducts({
        cafeId: selectedCafeId || undefined,
        categoryId: selectedCategoryId || undefined,
        search: debouncedSearch || undefined,
        requiresShipping: fulfillmentFilter === 'shipping' ? true : undefined,
        availableForPickup: fulfillmentFilter === 'pickup' ? true : undefined,
        sortBy,
        page,
        limit: 12,
      });
      if (res.success && res.data) {
        setProducts(res.data.products);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to load store products:', err);
      toast.error('Unable to load cafe products');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAdd = async (product: CafeProduct) => {
    if (product.variants && product.variants.length > 0) {
      navigate(`/shop/${product.slug}`);
      return;
    }

    if (!isAuthenticated) {
      toast.error('Please sign in to add items to your cart');
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    setAddingProductId(product.id);
    try {
      await addToCart({ productId: product.id, quantity: 1 });
      toast.success(`Added ${product.name} to cart`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not add item to cart');
    } finally {
      setAddingProductId(null);
    }
  };

  const clearCafeFilter = () => {
    setSelectedCafeId('');
    searchParams.delete('cafeId');
    setSearchParams(searchParams);
    setPage(1);
  };

  const activeCafeName = selectedCafeId && products.length > 0 ? products[0]?.cafe?.name : null;

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-10">
          {/* Hero Section matching CafeFinder warm espresso/amber aesthetic */}
          <div className="relative rounded-3xl bg-gradient-to-br from-amber-900 via-amber-800 to-stone-900 text-white p-8 sm:p-12 overflow-hidden shadow-xl border border-amber-800/40">
            <div className="absolute right-0 top-0 -mr-16 -mt-16 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-semibold uppercase tracking-wider">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>CafeFinder Roastery & Merch Store</span>
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold tracking-tight">
                  Local Beans, Gear & Cafe Goods.
                </h1>
                <p className="text-sm sm:text-base text-amber-100/90 leading-relaxed">
                  Shop freshly roasted whole beans, single-serve drip bags, brewing gear, mugs, and signature merchandise directly from Davao&apos;s independent coffee shops.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  to="/cart"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-stone-900 hover:bg-amber-50 font-bold text-sm shadow transition"
                >
                  <ShoppingBag className="w-4 h-4 text-amber-700" />
                  <span>Shopping Cart ({totalItems})</span>
                </Link>
                {isAuthenticated && (
                  <Link
                    to="/dashboard/orders"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-700/60 hover:bg-amber-700/80 text-white border border-amber-400/30 font-semibold text-sm transition"
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>My Orders</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          <PromotionalBanner
            cafeId={selectedCafeId || undefined}
            limit={3}
            compact
            contained={false}
            title="Active Store Coupons & Bundles"
            subtitle="Copy a code below and apply it in your checkout summary."
          />

          <SponsoredAdSlot
            placementKey="PRODUCT_DISCOVERY"
            cafeId={selectedCafeId || undefined}
            query={debouncedSearch || undefined}
            title="Sponsored Products & Featured Roasters"
            compact
          />

          {/* Search & Filters */}
          <div className="bg-white border border-brand-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search coffee beans, drip bags, mugs, or cafe name..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-brand-border bg-brand-background/40 text-sm text-brand-charcoal placeholder:text-brand-muted focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 bg-brand-background/60 border border-brand-border rounded-xl p-1">
                  {(['all', 'pickup', 'shipping'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setFulfillmentFilter(mode);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        fulfillmentFilter === mode
                          ? 'bg-brand-coffee text-white shadow-xs'
                          : 'text-brand-muted hover:text-brand-charcoal'
                      }`}
                    >
                      {mode === 'all' ? 'All Fulfillment' : mode === 'pickup' ? 'Store Pickup' : 'Shipping'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-brand-muted" />
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as any);
                      setPage(1);
                    }}
                    aria-label="Sort products"
                    className="px-3 py-2 rounded-xl border border-brand-border bg-white text-xs font-semibold text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                  >
                    <option value="featured">Featured First</option>
                    <option value="newest">Newest Arrivals</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Category Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('');
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                  selectedCategoryId === ''
                    ? 'bg-brand-charcoal text-white border-brand-charcoal'
                    : 'bg-brand-cream/40 text-brand-charcoal border-brand-border hover:border-brand-coffee'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(cat.id);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? 'bg-brand-charcoal text-white border-brand-charcoal'
                      : 'bg-brand-cream/40 text-brand-charcoal border-brand-border hover:border-brand-coffee'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {selectedCafeId && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <div className="flex items-center gap-2 text-amber-900 font-semibold">
                  <Store className="w-4 h-4 text-amber-700" />
                  <span>
                    Filtering catalog by cafe{activeCafeName ? `: ${activeCafeName}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearCafeFilter}
                  className="inline-flex items-center gap-1 text-amber-800 hover:text-amber-950 font-bold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Show All Cafes
                </button>
              </div>
            )}
          </div>

          {/* Results Info */}
          <div className="flex items-center justify-between text-xs text-brand-muted font-medium">
            <span>
              Showing {products.length} of {total} verified cafe products
            </span>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
              <p className="text-sm text-brand-muted font-medium">Loading cafe storefront...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white border border-dashed border-brand-border rounded-3xl p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-brand-cream flex items-center justify-center text-brand-coffee">
                <Package className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-xl font-serif font-bold text-brand-charcoal">No matching products found</h2>
                <p className="text-sm text-brand-muted">
                  Try clearing your search filters or exploring other categories from our participating cafes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setSelectedCategoryId('');
                  setFulfillmentFilter('all');
                  clearCafeFilter();
                }}
                className="px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold hover:bg-brand-coffee-dark transition cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {products.map((product) => {
                const coverImg =
                  product.images?.find((img) => img.isCover)?.imageUrl ||
                  product.images?.[0]?.imageUrl ||
                  product.images?.[0]?.url;
                const hasVariants = product.variants && product.variants.length > 0;
                const isLowStock = product.stockQuantity > 0 && product.stockQuantity <= product.lowStockThreshold;
                const isOutOfStock = product.stockQuantity <= 0 || product.status === 'OUT_OF_STOCK';

                return (
                  <div
                    key={product.id}
                    className="group bg-white border border-brand-border rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:border-brand-coffee/40 transition-all flex flex-col"
                  >
                    <Link to={`/shop/${product.slug}`} className="relative aspect-[4/3] bg-brand-cream overflow-hidden block">
                      {coverImg ? (
                        <img
                          src={coverImg}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                          <Coffee className="w-12 h-12" />
                        </div>
                      )}

                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {product.featured && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-bold shadow-xs">
                            <Sparkles className="w-3 h-3" /> Featured
                          </span>
                        )}
                        {isOutOfStock ? (
                          <span className="px-2.5 py-1 rounded-md bg-stone-900/90 text-white text-[11px] font-bold">
                            Out of Stock
                          </span>
                        ) : isLowStock ? (
                          <span className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold">
                            Only {product.stockQuantity} left
                          </span>
                        ) : null}
                      </div>
                    </Link>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-coffee">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCafeId(product.cafeId);
                              setPage(1);
                            }}
                            className="hover:underline truncate text-left cursor-pointer"
                          >
                            {product.cafe?.name || 'Local Cafe'}
                          </button>
                          {product.category && (
                            <span className="text-brand-muted shrink-0">{product.category.name}</span>
                          )}
                        </div>

                        <Link to={`/shop/${product.slug}`} className="block">
                          <h3 className="font-serif font-bold text-base text-brand-charcoal group-hover:text-brand-coffee transition-colors line-clamp-2">
                            {product.name}
                          </h3>
                        </Link>

                        {product.shortDescription && (
                          <p className="text-xs text-brand-muted line-clamp-2 leading-relaxed">
                            {product.shortDescription}
                          </p>
                        )}
                      </div>

                      <div className="space-y-3 pt-2 border-t border-brand-border/60">
                        <div className="flex items-center justify-between">
                          <div className="flex items-baseline gap-2">
                            <span className="text-lg font-extrabold text-brand-charcoal">
                              ₱{product.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                            </span>
                            {product.compareAtPrice && product.compareAtPrice > product.price && (
                              <span className="text-xs text-brand-muted line-through">
                                ₱{product.compareAtPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-brand-muted font-medium">
                            {product.availableForPickup && (
                              <span title="Pickup Available" className="inline-flex">
                                <Store className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {product.requiresShipping && (
                              <span title="Shipping Available" className="inline-flex">
                                <Truck className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isOutOfStock || addingProductId === product.id}
                            onClick={() => handleQuickAdd(product)}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:bg-stone-200 disabled:text-stone-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                          >
                            {addingProductId === product.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : hasVariants ? (
                              <span>Select Options</span>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>{isOutOfStock ? 'Unavailable' : 'Add to Cart'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-2.5 rounded-xl border border-brand-border bg-white text-brand-charcoal disabled:opacity-40 hover:border-brand-coffee transition cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-brand-charcoal px-3">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-2.5 rounded-xl border border-brand-border bg-white text-brand-charcoal disabled:opacity-40 hover:border-brand-coffee transition cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
