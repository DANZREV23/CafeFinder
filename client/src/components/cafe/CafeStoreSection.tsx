import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, ArrowRight, Coffee, Store, Truck } from 'lucide-react';
import { storeService } from '@/services/storeService';
import { CafeProduct } from '@/types/store';

interface CafeStoreSectionProps {
  cafeId: string;
  cafeName: string;
}

export const CafeStoreSection: React.FC<CafeStoreSectionProps> = ({ cafeId, cafeName }) => {
  const [products, setProducts] = useState<CafeProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!cafeId) return;
    setLoading(true);
    storeService
      .getProducts({ cafeId, limit: 4 })
      .then((res) => {
        if (res.success && res.data) {
          setProducts(res.data.products);
          setTotal(res.data.total);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cafeId]);

  if (loading || products.length === 0) {
    return null;
  }

  return (
    <section className="space-y-6 pt-8 border-t border-brand-border" aria-labelledby="cafe-store-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee">
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Roastery & Merchandise Store</span>
          </div>
          <h2 id="cafe-store-heading" className="text-3xl font-serif font-bold text-brand-charcoal">
            Shop {cafeName}
          </h2>
        </div>

        <Link
          to={`/shop?cafeId=${cafeId}`}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-cream hover:bg-brand-coffee hover:text-white text-brand-charcoal text-xs font-bold transition"
        >
          <span>View All Products ({total})</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {products.map((product) => {
          const coverImg =
            product.images?.find((i) => i.isCover)?.imageUrl ||
            product.images?.[0]?.imageUrl ||
            product.images?.[0]?.url;

          return (
            <Link
              key={product.id}
              to={`/shop/${product.slug}`}
              className="group bg-white border border-brand-border rounded-2xl overflow-hidden hover:border-brand-coffee/40 hover:shadow-md transition flex"
            >
              <div className="w-28 sm:w-32 bg-brand-cream shrink-0 overflow-hidden">
                {coverImg ? (
                  <img
                    src={coverImg}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                    <Coffee className="w-8 h-8" />
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between min-w-0">
                <div className="space-y-1">
                  {product.category && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-brand-coffee">
                      {product.category.name}
                    </div>
                  )}
                  <h3 className="font-serif font-bold text-base text-brand-charcoal group-hover:text-brand-coffee transition line-clamp-1">
                    {product.name}
                  </h3>
                  {product.shortDescription && (
                    <p className="text-xs text-brand-muted line-clamp-2">{product.shortDescription}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="font-extrabold text-sm text-brand-charcoal">
                    ₱{product.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-brand-muted">
                    {product.availableForPickup && <Store className="w-3.5 h-3.5" />}
                    {product.requiresShipping && <Truck className="w-3.5 h-3.5" />}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};
