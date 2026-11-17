import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  Store,
  Truck,
  ArrowRight,
  AlertCircle,
  Loader2,
  Coffee,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function CartPage() {
  const { isAuthenticated } = useAuth();
  const { cart, loading, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);

  const handleQtyChange = async (cartItemId: string, nextQty: number) => {
    setUpdatingItemId(cartItemId);
    try {
      await updateQuantity(cartItemId, nextQty);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update item quantity');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleRemove = async (cartItemId: string, name: string) => {
    setUpdatingItemId(cartItemId);
    try {
      await removeItem(cartItemId);
      toast.success(`Removed ${name} from cart`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to remove item');
    } finally {
      setUpdatingItemId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-5 shadow-xs">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-cream flex items-center justify-center text-brand-coffee">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-serif font-bold text-brand-charcoal">Your Shopping Cart</h1>
              <p className="text-sm text-brand-muted">
                Sign in to save cafe merchandise, beans, and brewing gear to your account cart.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <Link
                to="/login?redirect=/cart"
                className="px-6 py-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white font-bold text-sm transition"
              >
                Sign In to View Cart
              </Link>
              <Link
                to="/shop"
                className="px-6 py-3 rounded-xl border border-brand-border hover:border-brand-coffee text-brand-charcoal font-semibold text-sm transition"
              >
                Browse Cafe Store
              </Link>
            </div>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Continue Shopping
              </Link>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold text-brand-charcoal">
                Shopping Cart
              </h1>
              <p className="text-sm text-brand-muted">
                Orders are fulfilled directly by each participating cafe — checkout is completed per cafe.
              </p>
            </div>

            <Link
              to="/dashboard/orders"
              className="px-4 py-2.5 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-charcoal hover:border-brand-coffee transition"
            >
              View Order History
            </Link>
          </div>

          {loading && !cart ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
              <p className="text-sm text-brand-muted font-medium">Loading your cart...</p>
            </div>
          ) : !cart || cart.cafeGroups.length === 0 ? (
            <div className="bg-white border border-dashed border-brand-border rounded-3xl p-12 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-cream flex items-center justify-center text-brand-coffee">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-2xl font-serif font-bold text-brand-charcoal">Your cart is empty</h2>
                <p className="text-sm text-brand-muted">
                  Explore freshly roasted whole beans, drip bags, mugs, and cafe merchandise from local shops.
                </p>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white font-bold text-sm shadow transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Explore Cafe Store</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-8">
              {cart.cafeGroups.length > 1 && (
                <div className="px-5 py-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-950">
                  <Store className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Items from {cart.cafeGroups.length} different cafes: </span>
                    Each cafe manages its own pickup counter, shipping carrier, and gift card acceptance, so you&apos;ll place one checkout per cafe.
                  </div>
                </div>
              )}

              {cart.cafeGroups.map((group) => {
                const hasUnavailableItem = group.items.some((it) => !it.isAvailable);
                const freeShippingThreshold = group.freeShippingThreshold;
                const amountToFreeShipping =
                  freeShippingThreshold && group.subtotal < freeShippingThreshold
                    ? freeShippingThreshold - group.subtotal
                    : 0;
                const qualifiedFreeShipping =
                  freeShippingThreshold !== null && group.subtotal >= freeShippingThreshold;

                return (
                  <div
                    key={group.cafeId}
                    className="bg-white border border-brand-border rounded-3xl overflow-hidden shadow-xs"
                  >
                    {/* Cafe Header */}
                    <div className="px-6 py-4 bg-brand-cream/50 border-b border-brand-border flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-coffee text-white flex items-center justify-center shrink-0">
                          <Store className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/cafes/${group.cafeSlug}`}
                              className="font-serif font-bold text-lg text-brand-charcoal hover:text-brand-coffee transition"
                            >
                              {group.cafeName}
                            </Link>
                            {group.city && (
                              <span className="text-xs text-brand-muted font-medium">• {group.city}</span>
                            )}
                          </div>
                          <p className="text-xs text-brand-muted">
                            {group.items.reduce((sum, i) => sum + i.quantity, 0)} item(s) in this store checkout
                          </p>
                        </div>
                      </div>

                      <Link
                        to={`/shop?cafeId=${group.cafeId}`}
                        className="text-xs font-bold text-brand-coffee hover:underline"
                      >
                        + Add more from {group.cafeName}
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12">
                      {/* Items List */}
                      <div className="lg:col-span-8 divide-y divide-brand-border/70">
                        {group.items.map((item) => {
                          const isBusy = updatingItemId === item.id;
                          return (
                            <div key={item.id} className="p-5 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-center">
                              <Link
                                to={`/shop/${item.productSlug}`}
                                className="w-20 h-20 rounded-2xl bg-brand-cream border border-brand-border overflow-hidden shrink-0"
                              >
                                {item.coverImage ? (
                                  <img
                                    src={item.coverImage}
                                    alt={item.productName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                                    <Coffee className="w-8 h-8" />
                                  </div>
                                )}
                              </Link>

                              <div className="flex-1 min-w-0 space-y-1">
                                <Link
                                  to={`/shop/${item.productSlug}`}
                                  className="font-serif font-bold text-base text-brand-charcoal hover:text-brand-coffee transition line-clamp-1"
                                >
                                  {item.productName}
                                </Link>
                                {item.variantName && (
                                  <div className="text-xs font-semibold text-brand-coffee">
                                    Option: {item.variantName}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-3 text-xs text-brand-muted">
                                  <span>
                                    ₱{item.unitPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })} each
                                  </span>
                                  {item.availableForPickup && (
                                    <span className="inline-flex items-center gap-1 text-stone-600">
                                      <Store className="w-3 h-3" /> Pickup
                                    </span>
                                  )}
                                  {item.requiresShipping && (
                                    <span className="inline-flex items-center gap-1 text-stone-600">
                                      <Truck className="w-3 h-3" /> Shipping
                                    </span>
                                  )}
                                </div>

                                {!item.isAvailable && (
                                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 mt-1">
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    {item.availableStock <= 0
                                      ? 'Currently out of stock — please remove item'
                                      : `Only ${item.availableStock} left in stock — reduce quantity`}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0">
                                {/* Quantity Stepper */}
                                <div className="flex items-center border border-brand-border rounded-xl bg-brand-background/40">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                                    className="p-2 text-brand-charcoal hover:text-brand-coffee disabled:opacity-40 cursor-pointer"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="px-3 text-sm font-bold text-brand-charcoal min-w-[2.25rem] text-center">
                                    {isBusy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin inline text-brand-coffee" />
                                    ) : (
                                      item.quantity
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy || item.quantity >= item.availableStock}
                                    onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                                    className="p-2 text-brand-charcoal hover:text-brand-coffee disabled:opacity-40 cursor-pointer"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {/* Line Total */}
                                <div className="text-right min-w-[5.5rem]">
                                  <div className="font-extrabold text-brand-charcoal">
                                    ₱{item.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                                  </div>
                                </div>

                                {/* Remove */}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemove(item.id, item.productName)}
                                  className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  aria-label={`Remove ${item.productName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Cafe Checkout Summary Sidebar */}
                      <div className="lg:col-span-4 bg-brand-background/40 border-t lg:border-t-0 lg:border-l border-brand-border p-6 flex flex-col justify-between space-y-6">
                        <div className="space-y-4">
                          <h3 className="font-serif font-bold text-lg text-brand-charcoal">
                            Order Summary
                          </h3>

                          {group.requiresShipping && freeShippingThreshold !== null && (
                            <div className="p-3.5 rounded-xl bg-white border border-brand-border space-y-2 text-xs">
                              {qualifiedFreeShipping ? (
                                <p className="font-bold text-emerald-700 flex items-center gap-1.5">
                                  <Truck className="w-4 h-4" /> Free shipping unlocked for this cafe!
                                </p>
                              ) : (
                                <>
                                  <p className="text-brand-charcoal font-medium">
                                    Add{' '}
                                    <strong className="text-brand-coffee">
                                      ₱{amountToFreeShipping.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                                    </strong>{' '}
                                    more for free shipping
                                  </p>
                                  <div className="h-1.5 w-full rounded-full bg-brand-cream overflow-hidden">
                                    <div
                                      className="h-full bg-brand-coffee transition-all"
                                      style={{
                                        width: `${Math.min(100, (group.subtotal / freeShippingThreshold) * 100)}%`,
                                      }}
                                    />
                                  </div>
                                </>
                              )}
                            </div>
                          )}

                          <div className="space-y-2.5 text-sm">
                            <div className="flex justify-between text-brand-muted">
                              <span>Subtotal</span>
                              <span className="font-semibold text-brand-charcoal">
                                ₱{group.subtotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="flex justify-between text-brand-muted">
                              <span>Estimated Shipping</span>
                              <span className="font-semibold text-brand-charcoal">
                                {group.shippingFee === 0
                                  ? 'Free (or Pickup)'
                                  : `₱${group.shippingFee.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                              </span>
                            </div>
                            <div className="pt-2.5 border-t border-brand-border flex justify-between items-baseline">
                              <span className="font-bold text-brand-charcoal">Estimated Total</span>
                              <span className="text-xl font-extrabold text-brand-coffee-dark">
                                ₱{group.estimatedTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-muted">
                              Choose Pickup (₱0 shipping) or Delivery on the next step. Final totals are verified by the server.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={hasUnavailableItem}
                          onClick={() => navigate(`/checkout?cafeId=${group.cafeId}`)}
                          className="w-full py-3.5 px-5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:bg-stone-200 disabled:text-stone-500 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <span>Checkout with {group.cafeName}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
