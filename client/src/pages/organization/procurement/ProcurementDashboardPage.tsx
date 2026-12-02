import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardList,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { ProcurementSubnav, StatusLabel, formatMoney } from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type {
  ProcurementDashboardData,
  PurchaseOrderDTO,
  PurchaseRequestDTO,
  ReorderSuggestionRow,
} from '@/types/procurement';

export default function ProcurementDashboardPage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const [dashboard, setDashboard] = useState<ProcurementDashboardData | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PurchaseOrderDTO[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PurchaseRequestDTO[]>([]);
  const [reorderAlerts, setReorderAlerts] = useState<ReorderSuggestionRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [dash, orders, requests, reorder] = await Promise.all([
        procurementService.getDashboard(activeOrg.id, branchParam),
        procurementService.listPurchaseOrders(activeOrg.id, {
          cafeId: branchParam,
          status: 'PENDING_APPROVAL',
        }),
        procurementService.listPurchaseRequests(activeOrg.id, {
          cafeId: branchParam,
          status: 'SUBMITTED',
        }),
        procurementService.listReorderPlanning(activeOrg.id, {
          cafeId: branchParam,
          onlyNeedsReorder: true,
        }),
      ]);
      setDashboard(dash);
      setPendingOrders(orders.slice(0, 6));
      setPendingRequests(requests.slice(0, 6));
      setReorderAlerts(reorder.suggestions.slice(0, 6));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load procurement overview');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <OrganizationShell
      title="Procurement & Supplier Management"
      subtitle="Manage suppliers, purchase requests, multi-branch purchase orders, approvals, goods receiving, and stock replenishment."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/organization/procurement/requests"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-brand-charcoal rounded-lg hover:bg-stone-50"
          >
            <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
            Purchase Requests
          </Link>
          <Link
            to="/organization/procurement/orders"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark"
          >
            <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
            Purchase Orders
          </Link>
        </div>
      }
    >
      <ProcurementSubnav />

      {!activeOrg ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Select or create an organization first.
        </div>
      ) : !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          You do not have permission to view organization procurement.
        </div>
      ) : loading && !dashboard ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
          Loading procurement metrics...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Primary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                Active Suppliers
              </div>
              <div className="text-2xl font-bold text-brand-charcoal tabular-nums">
                {dashboard?.activeSuppliersCount ?? 0}
              </div>
              <Link
                to="/organization/procurement/suppliers"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-coffee hover:underline pt-1"
              >
                Directory <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                Pending Approvals
              </div>
              <div className="text-2xl font-bold text-brand-charcoal tabular-nums">
                {(dashboard?.pendingApprovalPosCount ?? 0) + (dashboard?.pendingRequestsCount ?? 0)}
              </div>
              <div className="text-xs text-stone-500 tabular-nums">
                {dashboard?.pendingApprovalPosCount ?? 0} POs · {dashboard?.pendingRequestsCount ?? 0} Requests
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                Awaiting Delivery
              </div>
              <div className="text-2xl font-bold text-brand-charcoal tabular-nums">
                {dashboard?.awaitingDeliveryPosCount ?? 0}
              </div>
              <Link
                to="/organization/procurement/receiving"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-coffee hover:underline pt-1"
              >
                Open receiving <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                Reorder Alerts
              </div>
              <div className="text-2xl font-bold text-brand-charcoal tabular-nums">
                {dashboard?.reorderAlertsCount ?? 0}
              </div>
              <div className="text-xs text-stone-500 tabular-nums">
                {dashboard?.belowMinimumCount ?? 0} at or below minimum stock
              </div>
            </div>
          </div>

          {/* Currency-Separated Spend Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Open Purchase Commitments (By Currency)
              </h2>
              {dashboard && Object.keys(dashboard.openSpendByCurrency).length > 0 ? (
                <div className="flex flex-wrap gap-6 pt-1">
                  {Object.entries(dashboard.openSpendByCurrency).map(([currency, amount]) => (
                    <div key={currency}>
                      <div className="text-[11px] text-stone-500 font-mono">{currency}</div>
                      <div className="text-lg font-bold text-brand-charcoal tabular-nums">
                        {formatMoney(amount, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-500">No open approved/in-transit purchase commitments.</p>
              )}
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  30-Day Committed Procurement Spend
                </h2>
                <span className="text-xs text-stone-500 tabular-nums">
                  {dashboard?.confirmedReceiptsCount ?? 0} confirmed receipts ·{' '}
                  {dashboard?.discrepancyReceiptsCount ?? 0} flagged discrepancies
                </span>
              </div>
              {dashboard && Object.keys(dashboard.thirtyDaySpendByCurrency).length > 0 ? (
                <div className="flex flex-wrap gap-6 pt-1">
                  {Object.entries(dashboard.thirtyDaySpendByCurrency).map(([currency, amount]) => (
                    <div key={currency}>
                      <div className="text-[11px] text-stone-500 font-mono">{currency}</div>
                      <div className="text-lg font-bold text-brand-charcoal tabular-nums">
                        {formatMoney(amount, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-500">No committed purchase orders in the last 30 days.</p>
              )}
            </div>
          </div>

          {/* Action Queues */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* POs Pending Approval */}
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Purchase Orders Pending Approval
                  </h2>
                </div>
                <Link
                  to="/organization/procurement/orders"
                  className="text-xs font-medium text-brand-coffee hover:underline"
                >
                  View all
                </Link>
              </div>
              {pendingOrders.length === 0 ? (
                <div className="p-6 text-xs text-stone-500">No purchase orders waiting for approval.</div>
              ) : (
                <div className="divide-y divide-stone-200">
                  {pendingOrders.map((po) => (
                    <Link
                      key={po.id}
                      to={`/organization/procurement/orders/${po.id}`}
                      className="flex items-center justify-between px-5 py-3 hover:bg-stone-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-brand-charcoal font-mono">
                          {po.poNumber}
                        </div>
                        <div className="text-[11px] text-stone-500 truncate">
                          {po.supplier.companyName} ·{' '}
                          {po.allocationMode === 'MULTI_BRANCH'
                            ? 'Multi-Branch Allocation'
                            : po.destinationCafe?.name || 'Branch'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <div className="text-xs font-semibold text-brand-charcoal tabular-nums">
                          {formatMoney(po.grandTotal, po.currency)}
                        </div>
                        <StatusLabel status={po.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Reorder Alerts */}
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Low-Stock Reorder Alerts
                  </h2>
                </div>
                <Link
                  to="/organization/procurement/reorder-planning"
                  className="text-xs font-medium text-brand-coffee hover:underline"
                >
                  Open planner
                </Link>
              </div>
              {reorderAlerts.length === 0 ? (
                <div className="p-6 text-xs text-stone-500">All tracked branch products are above reorder points.</div>
              ) : (
                <div className="divide-y divide-stone-200">
                  {reorderAlerts.map((r) => (
                    <div
                      key={r.cafeProductId}
                      className="flex items-center justify-between px-5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-brand-charcoal truncate flex items-center gap-1.5">
                          {r.isBelowMinimum && (
                            <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
                          )}
                          <span>{r.productName}</span>
                        </div>
                        <div className="text-[11px] text-stone-500 truncate">
                          {r.branchName} · Available: <span className="tabular-nums font-medium">{r.availableStock}</span> ·
                          Incoming: <span className="tabular-nums">{r.pendingIncomingQty}</span> · Reorder Pt:{' '}
                          <span className="tabular-nums">{r.reorderPoint}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <div className="text-xs font-semibold text-brand-coffee tabular-nums">
                          Suggest +{r.suggestedOrderQty}
                        </div>
                        <div className="text-[11px] text-stone-500 truncate max-w-[140px]">
                          {r.preferredSupplier?.companyName || 'No preferred supplier'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Pending Requests + Quick Shortcuts */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Submitted Purchase Requests Awaiting Review
                </h2>
              </div>
              <Link
                to="/organization/procurement/requests"
                className="text-xs font-medium text-brand-coffee hover:underline"
              >
                Manage requests
              </Link>
            </div>
            {pendingRequests.length === 0 ? (
              <div className="p-6 text-xs text-stone-500">
                No pending purchase requests right now.
              </div>
            ) : (
              <div className="divide-y divide-stone-200">
                {pendingRequests.map((pr) => (
                  <Link
                    key={pr.id}
                    to={`/organization/procurement/requests/${pr.id}`}
                    className="flex items-center justify-between px-5 py-3 hover:bg-stone-50 transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-brand-charcoal font-mono">
                        {pr.requestNumber}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {pr.cafe.name} · Requested by {pr.requestedBy.name} · {pr.items.length} item(s)
                      </div>
                    </div>
                    <StatusLabel status={pr.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/organization/procurement/catalog"
              className="bg-white border border-stone-200 rounded-xl p-4 hover:border-brand-coffee transition-colors flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-semibold text-brand-charcoal">Compare Supplier Prices</div>
                <div className="text-[11px] text-stone-500 mt-0.5">Review purchase quotes and lead times cleanly.</div>
              </div>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </Link>
            <Link
              to="/organization/procurement/receiving"
              className="bg-white border border-stone-200 rounded-xl p-4 hover:border-brand-coffee transition-colors flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-semibold text-brand-charcoal">Receive Supplier Deliveries</div>
                <div className="text-[11px] text-stone-500 mt-0.5">Verify counts, flag damage, and update stock ledger.</div>
              </div>
              <PackageCheck className="w-4 h-4 text-stone-400" />
            </Link>
            <Link
              to="/organization/procurement/reports"
              className="bg-white border border-stone-200 rounded-xl p-4 hover:border-brand-coffee transition-colors flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-semibold text-brand-charcoal">Procurement Spend &amp; CSV</div>
                <div className="text-[11px] text-stone-500 mt-0.5">Branch/supplier spend and discrepancy audits.</div>
              </div>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </Link>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
