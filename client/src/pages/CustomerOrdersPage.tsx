import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Store,
  Truck,
  Navigation,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { storeService } from '@/services/storeService';
import { CafeOrder, CafeOrderStatus, FulfillmentStatus } from '@/types/store';
import toast from 'react-hot-toast';

const STATUS_BADGES: Record<CafeOrderStatus, { label: string; className: string }> = {
  PENDING_PAYMENT: { label: 'Pending Payment', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  PAYMENT_CONFIRMED: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  PROCESSING: { label: 'Processing', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  READY_FOR_PICKUP: { label: 'Ready for Pickup', className: 'bg-teal-50 text-teal-800 border-teal-200' },
  READY_TO_SHIP: { label: 'Ready to Ship', className: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  SHIPPED: { label: 'Shipped', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  DELIVERED: { label: 'Delivered', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  CANCELLED: { label: 'Cancelled', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  REFUNDED: { label: 'Refunded', className: 'bg-stone-100 text-stone-700 border-stone-300' },
  FAILED: { label: 'Failed', className: 'bg-rose-100 text-rose-800 border-rose-300' },
};

const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  UNFULFILLED: 'Unfulfilled',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  READY_FOR_DISPATCH: 'Ready for Dispatch',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  PICKED_UP: 'Picked Up',
  FULFILLMENT_FAILED: 'Fulfillment Issue',
  CANCELLED: 'Cancelled',
};

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<CafeOrderStatus | ''>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    loadOrders();
  }, [statusFilter, page]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await storeService.getCustomerOrders({
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      if (res.success && res.data) {
        setOrders(res.data.orders);
        setTotalPages(res.data.totalPages || 1);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load store orders');
    } finally {
      setLoading(false);
    }
  };

  const filterTabs: Array<{ value: CafeOrderStatus | ''; label: string }> = [
    { value: '', label: 'All Orders' },
    { value: 'PENDING_PAYMENT', label: 'Pending Payment' },
    { value: 'PAYMENT_CONFIRMED', label: 'Confirmed' },
    { value: 'PROCESSING', label: 'Preparing' },
    { value: 'READY_FOR_PICKUP', label: 'Ready' },
    { value: 'SHIPPED', label: 'Shipped / Transit' },
    { value: 'DELIVERED', label: 'Delivered' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-coffee">
                Customer Account
              </p>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold text-brand-charcoal">
                My Store Orders
              </h1>
              <p className="text-sm text-brand-muted">
                Track preparation, pickup verification codes, local deliveries, and return requests.
              </p>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-sm font-bold transition shadow-xs whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" /> Browse Cafe Store
            </Link>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                  statusFilter === tab.value
                    ? 'bg-brand-coffee text-white border-brand-coffee'
                    : 'bg-white text-brand-charcoal border-brand-border hover:border-brand-coffee'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
              <p className="text-sm text-brand-muted">Loading your order history...</p>
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-dashed border-brand-border rounded-3xl p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-brand-cream flex items-center justify-center text-brand-coffee">
                <Package className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-xl font-serif font-bold text-brand-charcoal">No orders found</h2>
                <p className="text-sm text-brand-muted">
                  {statusFilter
                    ? 'Try switching status filters or browse the store to place your first order.'
                    : "You haven't placed any store orders yet."}
                </p>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold"
              >
                Shop Cafe Products
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const badge = STATUS_BADGES[order.status] || {
                  label: order.status,
                  className: 'bg-stone-100 text-stone-800 border-stone-200',
                };
                const fulfillmentLabel = order.fulfillmentStatus
                  ? FULFILLMENT_LABELS[order.fulfillmentStatus] || order.fulfillmentStatus
                  : null;
                const activeReturnsCount = order.returnRequests?.length ?? 0;

                return (
                  <div
                    key={order.id}
                    className="bg-white border border-brand-border rounded-2xl p-5 sm:p-6 shadow-xs hover:border-brand-coffee/40 transition space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-border/70">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-brand-charcoal">
                            {order.orderNumber}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {fulfillmentLabel && (
                            <span className="text-xs font-semibold text-brand-charcoal">
                              • Fulfillment: {fulfillmentLabel}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-muted">
                            {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                              <>
                                <Store className="w-3.5 h-3.5 text-brand-coffee" /> Store Pickup
                              </>
                            ) : order.fulfillmentMethod === 'LOCAL_DELIVERY' ? (
                              <>
                                <Navigation className="w-3.5 h-3.5 text-brand-coffee" /> Local Delivery
                              </>
                            ) : (
                              <>
                                <Truck className="w-3.5 h-3.5 text-brand-coffee" /> Shipping
                              </>
                            )}
                          </span>
                        </div>
                        <div className="text-xs text-brand-muted flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-brand-charcoal">{order.cafe?.name}</span>
                          <span>•</span>
                          <span className="tabular-nums">
                            {new Date(order.createdAt).toLocaleDateString('en-PH', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                          {order.pickupSlotStart && (
                            <>
                              <span>•</span>
                              <span className="text-brand-charcoal font-medium tabular-nums">
                                Pickup:{' '}
                                {new Date(order.pickupSlotStart).toLocaleString('en-PH', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  timeZone: order.pickupTimezone || 'Asia/Manila',
                                })}
                              </span>
                            </>
                          )}
                          {order.deliveryZoneName && (
                            <>
                              <span>•</span>
                              <span className="text-brand-charcoal font-medium">
                                Zone: {order.deliveryZoneName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-xs text-brand-muted">Order Total</div>
                          <div className="text-lg font-extrabold text-brand-charcoal tabular-nums">
                            ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                        <Link
                          to={`/dashboard/orders/${order.id}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-cream hover:bg-brand-coffee hover:text-white text-brand-charcoal text-xs font-bold transition whitespace-nowrap shrink-0"
                        >
                          <span>Details &amp; Track</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-brand-muted">
                      <div className="space-y-1">
                        {order.items.slice(0, 3).map((item) => (
                          <div key={item.id} className="text-brand-charcoal font-medium">
                            {item.quantity} × {item.productName}
                            {item.variantName ? ` (${item.variantName})` : ''}
                          </div>
                        ))}
                        {order.items.length > 3 && (
                          <div className="text-brand-muted font-medium">
                            +{order.items.length - 3} more item(s)
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {activeReturnsCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-brand-coffee font-semibold">
                            <RotateCcw className="w-3.5 h-3.5" /> {activeReturnsCount} return request
                            {activeReturnsCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {(order.totalRefundedAmount ?? 0) > 0 && (
                          <span className="text-emerald-700 font-semibold tabular-nums">
                            Refunded: ₱{Number(order.totalRefundedAmount).toFixed(2)}
                          </span>
                        )}
                        {order.status === 'PENDING_PAYMENT' && (
                          <Link
                            to={`/dashboard/orders/${order.id}`}
                            className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg font-bold hover:bg-amber-100"
                          >
                            <Clock className="w-3.5 h-3.5" /> Submit Payment Proof
                          </Link>
                        )}
                        {(order.status === 'COMPLETED' ||
                          order.fulfillmentStatus === 'PICKED_UP' ||
                          order.fulfillmentStatus === 'DELIVERED') && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Fulfilled
                          </span>
                        )}
                        {order.status === 'CANCELLED' && (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                            <XCircle className="w-3.5 h-3.5" /> Cancelled
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-4">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-xl border border-brand-border bg-white disabled:opacity-40 cursor-pointer"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold text-brand-charcoal tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2 rounded-xl border border-brand-border bg-white disabled:opacity-40 cursor-pointer"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
