import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Plus, Search, ShoppingBag } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import { formatMoney } from '@/services/biAnalyticsService';
import type { OrgOrderItem } from '@/types/organization';

export default function OrganizationOrdersPage() {
  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const [tab, setTab] = useState<'orders' | 'bookings'>('orders');

  // Orders state
  const [orders, setOrders] = useState<OrgOrderItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Reservations & Events state
  const [reservations, setReservations] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  // Create Branch Event form
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventCafeId, setEventCafeId] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventStartAt, setEventStartAt] = useState('');
  const [eventEndAt, setEventEndAt] = useState('');
  const [eventCapacity, setEventCapacity] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const fetchOrders = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setOrdersLoading(true);
      const res = await organizationService.listOrders(activeOrg.id, {
        cafeId: branchParam,
        status: statusFilter || undefined,
        paymentStatus: paymentFilter || undefined,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setOrders(res.orders);
      setTotalPages(Math.max(1, res.pagination.totalPages));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load orders');
    } finally {
      setOrdersLoading(false);
    }
  }, [activeOrg?.id, branchParam, statusFilter, paymentFilter, search, page]);

  const fetchBookings = useCallback(async () => {
    if (!activeOrg || !can('VIEW_RESERVATIONS_EVENTS')) return;
    try {
      setBookingsLoading(true);
      const res = await organizationService.listReservationsAndEvents(activeOrg.id, branchParam);
      setReservations(res.reservations);
      setEvents(res.events);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load reservations and events');
    } finally {
      setBookingsLoading(false);
    }
  }, [activeOrg?.id, branchParam, can]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    if (tab === 'bookings') {
      fetchBookings();
    }
  }, [tab, fetchBookings]);

  useEffect(() => {
    if (accessibleBranches.length > 0 && !eventCafeId) {
      setEventCafeId(
        selectedBranchId !== 'ALL' ? selectedBranchId : accessibleBranches[0].id
      );
    }
  }, [accessibleBranches, selectedBranchId, eventCafeId]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !eventCafeId) return;
    try {
      setSavingEvent(true);
      await organizationService.createBranchEvent(activeOrg.id, {
        cafeId: eventCafeId,
        title: eventTitle.trim(),
        description: eventDescription.trim(),
        startAt: new Date(eventStartAt).toISOString(),
        endAt: new Date(eventEndAt).toISOString(),
        capacity: eventCapacity ? Number(eventCapacity) : undefined,
      });
      toast.success('Branch event published.');
      setEventTitle('');
      setEventDescription('');
      setShowEventForm(false);
      await fetchBookings();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create branch event');
    } finally {
      setSavingEvent(false);
    }
  };

  return (
    <OrganizationShell
      title="Multi-Branch Orders, Reservations & Events"
      subtitle="View customer orders by branch without altering branch settlement currency, and coordinate branch reservations or community events."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'orders' ? 'bg-white text-brand-charcoal shadow-xs' : 'text-stone-600'
              }`}
            >
              Store Orders
            </button>
            {can('VIEW_RESERVATIONS_EVENTS') && (
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'bookings' ? 'bg-white text-brand-charcoal shadow-xs' : 'text-stone-600'
                }`}
              >
                Reservations &amp; Events
              </button>
            )}
          </div>

          {tab === 'orders' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Order #, customer..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                />
              </div>
              <select
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="">All Payments</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="REFUNDED">Refunded</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="">All Order Statuses</option>
                <option value="PENDING_PAYMENT">Pending Payment</option>
                <option value="PAYMENT_CONFIRMED">Payment Confirmed</option>
                <option value="PROCESSING">Processing</option>
                <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                <option value="DELIVERED">Delivered</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          ) : (
            can('MANAGE_RESERVATIONS_EVENTS') && (
              <button
                type="button"
                onClick={() => setShowEventForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Create Branch Event
              </button>
            )
          )}
        </div>

        {tab === 'orders' ? (
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {ordersLoading ? (
              <div className="p-10 text-center text-sm text-stone-500">Loading orders...</div>
            ) : orders.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <ShoppingBag className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p className="text-sm text-stone-600">No orders match the current branch and filters.</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                        <th className="py-3 px-4">Order #</th>
                        <th className="py-3 px-4">Branch</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Fulfillment · Status</th>
                        <th className="py-3 px-4">Payment</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-stone-50/70">
                          <td className="py-3 px-4 font-mono font-semibold text-brand-charcoal">
                            {o.orderNumber}
                            {o.appliedCouponCode && (
                              <div className="text-[11px] font-normal text-brand-coffee">
                                Coupon: {o.appliedCouponCode}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium text-stone-800">{o.cafe.name}</td>
                          <td className="py-3 px-4">
                            <div className="text-brand-charcoal">{o.customerName}</div>
                            <div className="text-[11px] text-stone-500">{o.customerEmail}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div>{o.fulfillmentMethod.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-stone-500">{o.status}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={
                                o.paymentStatus === 'PAID'
                                  ? 'text-emerald-700 font-semibold'
                                  : o.paymentStatus === 'REFUNDED'
                                  ? 'text-red-700 font-semibold'
                                  : 'text-amber-700 font-semibold'
                              }
                            >
                              {o.paymentStatus}
                            </span>
                            {o.totalRefundedAmount > 0 && (
                              <div className="text-[11px] text-red-600 font-mono tabular-nums">
                                Refunded {formatMoney(o.totalRefundedAmount, o.currency)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatMoney(o.totalAmount, o.currency)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-stone-500">
                            {new Date(o.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-stone-200 flex items-center justify-between text-xs">
                    <span className="text-stone-500 tabular-nums">
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                        className="px-3 py-1 border border-stone-300 rounded disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => p + 1)}
                        className="px-3 py-1 border border-stone-300 rounded disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        ) : (
          <div className="space-y-6">
            {showEventForm && (
              <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-brand-charcoal">
                  Publish Branch Event
                </h2>
                <form onSubmit={handleCreateEvent} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Branch *</label>
                    <select
                      value={eventCafeId}
                      onChange={(e) => setEventCafeId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      {accessibleBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Event Title *</label>
                    <input
                      type="text"
                      required
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder="Single-Origin Pour-Over Tasting"
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Start Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={eventStartAt}
                      onChange={(e) => setEventStartAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">End Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={eventEndAt}
                      onChange={(e) => setEventEndAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-stone-700">Description *</label>
                    <input
                      type="text"
                      required
                      value={eventDescription}
                      onChange={(e) => setEventDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Capacity</label>
                    <input
                      type="number"
                      min="1"
                      value={eventCapacity}
                      onChange={(e) => setEventCapacity(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEventForm(false)}
                      className="px-4 py-2 text-xs border border-stone-300 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEvent}
                      className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                    >
                      {savingEvent ? 'Publishing...' : 'Publish Event'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Reservation &amp; Private Event Inquiries ({reservations.length})
                  </h2>
                  <Link
                    to="/owner/inquiries"
                    className="text-xs font-medium text-brand-coffee hover:underline"
                  >
                    Open Inbox
                  </Link>
                </div>
                {bookingsLoading ? (
                  <p className="text-xs text-stone-500">Loading reservations...</p>
                ) : reservations.length === 0 ? (
                  <p className="text-xs text-stone-500 py-6 text-center">
                    No reservation inquiries for the selected branch scope.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200">
                    {reservations.slice(0, 15).map((r) => (
                      <div key={r.id} className="py-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-brand-charcoal">{r.subject}</span>
                          <span className="text-stone-500">{r.status}</span>
                        </div>
                        <p className="text-stone-500 mt-0.5">
                          {r.cafe?.name} · {r.user?.name || r.guestName || 'Guest'} ·{' '}
                          {new Date(r.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Branch Events ({events.length})
                  </h2>
                  <Calendar className="w-4 h-4 text-stone-400" aria-hidden="true" />
                </div>
                {bookingsLoading ? (
                  <p className="text-xs text-stone-500">Loading events...</p>
                ) : events.length === 0 ? (
                  <p className="text-xs text-stone-500 py-6 text-center">
                    No branch events scheduled yet.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200">
                    {events.slice(0, 15).map((ev) => (
                      <div key={ev.id} className="py-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-brand-charcoal">{ev.title}</span>
                          <span className="text-emerald-700 font-medium">{ev.status}</span>
                        </div>
                        <p className="text-stone-500 mt-0.5 tabular-nums">
                          {ev.cafe?.name} · {new Date(ev.startAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </OrganizationShell>
  );
}
