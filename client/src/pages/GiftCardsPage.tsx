import React, { useState, useEffect } from 'react';
import { 
  Gift, 
  Search, 
  Coffee, 
  MapPin, 
  Sparkles, 
  Calendar, 
  ShieldCheck, 
  Clock, 
  CreditCard,
  QrCode,
  Loader2,
  ChevronRight
} from 'lucide-react';
import { CafeGiftCardProduct } from '../types/giftCard';
import { giftCardService } from '../services/giftCardService';
import { GiftCardPurchaseModal } from '../components/giftcards/GiftCardPurchaseModal';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';

export const GiftCardsPage: React.FC = () => {
  const [products, setProducts] = useState<CafeGiftCardProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<CafeGiftCardProduct | null>(null);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await giftCardService.getPublicProducts();
      if (res.success && res.data) {
        setProducts(res.data);
      }
    } catch (err) {
      console.error('Failed to load gift card products:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.cafe?.name && p.cafe.name.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  });

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-12">
        {/* Hero Section */}
        <div className="relative rounded-3xl bg-gradient-to-br from-amber-900 via-amber-800 to-stone-900 text-white p-8 sm:p-12 overflow-hidden shadow-xl border border-amber-800/40">
          <div className="absolute right-0 top-0 -mr-16 -mt-16 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-semibold uppercase tracking-wider">
              <Gift className="w-3.5 h-3.5" />
              <span>Davao City Digital Cafe Vouchers</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
              Gift Coffee. Share Warm Moments.
            </h1>
            <p className="text-sm sm:text-base text-amber-100/90 leading-relaxed">
              Support local Davao specialty roasters and independent cafes. Send digital vouchers directly to friends, loved ones, or yourself with safe monetary tracking and instant in-store redemption.
            </p>

            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                to="/dashboard/gift-cards"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-stone-900 hover:bg-amber-50 font-bold text-sm shadow transition"
              >
                <span>My Gift Card Wallet</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* How It Works */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Coffee className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-stone-900 dark:text-white text-sm">1. Choose a Davao Cafe</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Browse artisanal cafes across Davao. Select fixed denomination cards or enter custom gift values.
              </p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-stone-900 dark:text-white text-sm">2. Personalize & Send</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Add a heartfelt note. The recipient receives an instant digital voucher link delivered securely to their inbox.
              </p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-stone-900 dark:text-white text-sm">3. Redeem in Store</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Present the digital code or voucher to the barista. Balances deduct automatically on every visit.
              </p>
            </div>
          </div>
        </div>

        {/* Catalog Section */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                Available Cafe Gift Cards
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Issued directly by verified Davao cafe partners
              </p>
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search cafe or card..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-white text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-stone-500">
              <Loader2 className="w-8 h-8 animate-spin text-amber-600 mb-3" />
              <p className="text-sm">Loading available gift cards...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-16 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-8">
              <Gift className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto mb-3" />
              <h3 className="font-bold text-stone-800 dark:text-stone-200 text-base">
                No Gift Cards Found
              </h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1">
                {searchQuery
                  ? `No vouchers matched "${searchQuery}". Try a different keyword.`
                  : 'Check back soon! Davao cafes are actively creating seasonal gift voucher products.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => {
                const fixed = product.fixedAmount ? Number(product.fixedAmount) : null;
                const minA = product.minimumAmount ? Number(product.minimumAmount) : 100;
                const maxA = product.maximumAmount ? Number(product.maximumAmount) : 5000;

                return (
                  <div
                    key={product.id}
                    className="group rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Cover or Graphic */}
                      <div className="relative h-44 bg-gradient-to-tr from-amber-900 via-amber-800 to-stone-800 overflow-hidden flex items-center justify-center p-6 text-white text-center">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : null}
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
                        
                        <div className="relative z-10 space-y-1">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-500/30 border border-amber-400/40 text-[11px] font-semibold text-amber-200">
                            {product.cafe?.name || 'Artisanal Cafe'}
                          </span>
                          <h3 className="text-xl font-bold tracking-tight text-white drop-shadow">
                            {product.name}
                          </h3>
                        </div>

                        {/* Price Badge */}
                        <div className="absolute bottom-3 right-3 px-3 py-1 rounded-lg bg-white/95 dark:bg-stone-900/95 backdrop-blur text-stone-900 dark:text-white font-bold text-xs shadow">
                          {product.isCustomAmount
                            ? `₱${minA.toLocaleString()} – ₱${maxA.toLocaleString()}`
                            : `₱${fixed?.toLocaleString()}`}
                        </div>
                      </div>

                      {/* Card Content */}
                      <div className="p-5 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="truncate">
                            {product.cafe?.city || 'Davao City'} • {product.cafe?.address || 'Participating branch'}
                          </span>
                        </div>

                        <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-2 leading-relaxed">
                          {product.description || 'Digital voucher valid for all specialty beverages and bakery items at this cafe.'}
                        </p>

                        {product.validityDays && (
                          <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                            <Clock className="w-3.5 h-3.5 text-stone-400" />
                            <span>Valid for {product.validityDays} days from issue</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action */}
                    <div className="p-5 pt-0">
                      <button
                        onClick={() => setSelectedProduct(product)}
                        className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-2"
                      >
                        <Gift className="w-4 h-4" />
                        <span>Send / Buy Gift Card</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      </PageContainer>

      {/* Purchase Modal */}
      {selectedProduct && (
        <GiftCardPurchaseModal
          product={selectedProduct}
          isOpen={Boolean(selectedProduct)}
          onClose={() => setSelectedProduct(null)}
          onSuccess={() => loadProducts()}
        />
      )}
    </MainLayout>
  );
};

export default GiftCardsPage;
