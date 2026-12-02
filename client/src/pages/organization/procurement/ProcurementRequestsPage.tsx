import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import {
  EmptyStateBox,
  ProcurementSubnav,
  StatusLabel,
  formatMoney,
} from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import { procurementService } from '@/services/procurementService';
import type { ConsolidatedInventoryItem } from '@/types/organization';
import type {
  PurchaseRequestDTO,
  PurchaseRequestStatus,
  SupplierProductItem,
  SupplierSummary,
} from '@/types/procurement';

interface DraftPrLine {
  cafeProductId: string;
  supplierProductId: string;
  suggestedSupplierId: string;
  productName: string;
  requestedQuantity: number;
  unitOfMeasure: string;
  estimatedUnitPrice: number;
}

export default function ProcurementRequestsPage() {
  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const canCreate = can('CREATE_PURCHASE_REQUESTS') && activeOrg?.status !== 'SUSPENDED';
  const canApprove = can('APPROVE_PURCHASE_REQUESTS') && activeOrg?.status !== 'SUSPENDED';

  const [requests, setRequests] = useState<PurchaseRequestDTO[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [supplierProducts, setSupplierProducts] = useState<SupplierProductItem[]>([]);
  const [branchProducts, setBranchProducts] = useState<ConsolidatedInventoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<PurchaseRequestStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  // Create PR Modal
  const [showCreate, setShowCreate] = useState(false);
  const [prCafeId, setPrCafeId] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [submitImmediately, setSubmitImmediately] = useState(true);
  const [lines, setLines] = useState<DraftPrLine[]>([
    {
      cafeProductId: '',
      supplierProductId: '',
      suggestedSupplierId: '',
      productName: '',
      requestedQuantity: 10,
      unitOfMeasure: 'UNIT',
      estimatedUnitPrice: 0,
    },
  ]);
  const [creating, setCreating] = useState(false);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState<PurchaseRequestDTO | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    if (selectedBranchId !== 'ALL') {
      setPrCafeId(selectedBranchId);
    } else if (accessibleBranches.length > 0 && !prCafeId) {
      setPrCafeId(accessibleBranches[0].id);
    }
  }, [selectedBranchId, accessibleBranches, prCafeId]);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [prList, supList, spList, invRes] = await Promise.all([
        procurementService.listPurchaseRequests(activeOrg.id, {
          cafeId: branchParam,
          status: statusFilter,
          search: search.trim() || undefined,
        }),
        procurementService.listSuppliers(activeOrg.id, { status: 'ACTIVE' }),
        procurementService.listSupplierProducts(activeOrg.id, { activeOnly: true }),
        organizationService.getInventory(activeOrg.id),
      ]);
      setRequests(prList);
      setSuppliers(supList);
      setSupplierProducts(spList);
      setBranchProducts(invRes.items);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load purchase requests');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, statusFilter, search, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const branchScopedProducts = branchProducts.filter((bp) => bp.cafeId === prCafeId);

  const updateLine = (idx: number, patch: Partial<DraftPrLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleSelectSupplierProduct = (idx: number, spId: string) => {
    const sp = supplierProducts.find((s) => s.id === spId);
    if (!sp) {
      updateLine(idx, { supplierProductId: '' });
      return;
    }
    updateLine(idx, {
      supplierProductId: sp.id,
      suggestedSupplierId: sp.supplierId,
      productName: sp.supplierProductName,
      unitOfMeasure: sp.unitOfMeasure,
      estimatedUnitPrice: sp.purchaseUnitPrice,
      cafeProductId:
        sp.cafeProduct && sp.cafeProduct.cafeId === prCafeId
          ? sp.cafeProduct.id
          : lines[idx].cafeProductId,
    });
  };

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canCreate) return;
    if (!prCafeId) {
      toast.error('Select a requesting branch.');
      return;
    }
    if (reason.trim().length < 3) {
      toast.error('Enter a request reason (at least 3 characters).');
      return;
    }
    try {
      setCreating(true);
      await procurementService.createPurchaseRequest(activeOrg.id, {
        cafeId: prCafeId,
        requiredDate: requiredDate || null,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
        submitImmediately,
        items: lines.map((l) => ({
          cafeProductId: l.cafeProductId || null,
          supplierProductId: l.supplierProductId || null,
          suggestedSupplierId: l.suggestedSupplierId || null,
          productName: l.productName.trim() || undefined,
          requestedQuantity: Math.max(1, Number(l.requestedQuantity) || 1),
          unitOfMeasure: l.unitOfMeasure.trim().toUpperCase() || 'UNIT',
          estimatedUnitPrice: Number(l.estimatedUnitPrice) || 0,
        })),
      });
      toast.success(submitImmediately ? 'Purchase request submitted.' : 'Purchase request saved as draft.');
      setShowCreate(false);
      setReason('');
      setNotes('');
      setLines([
        {
          cafeProductId: '',
          supplierProductId: '',
          suggestedSupplierId: '',
          productName: '',
          requestedQuantity: 10,
          unitOfMeasure: 'UNIT',
          estimatedUnitPrice: 0,
        },
      ]);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create purchase request');
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (fn: () => Promise<any>, okMsg: string) => {
    try {
      await fn();
      toast.success(okMsg);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Please enter a rejection reason.');
      return;
    }
    try {
      await procurementService.rejectPurchaseRequest(activeOrg.id, rejectTarget.id, rejectReason.trim());
      toast.success(`Purchase request ${rejectTarget.requestNumber} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject purchase request');
    }
  };

  return (
    <OrganizationShell
      title="Internal Purchase Requests"
      subtitle="Branch replenishment requisitions with manager review, approval tracking, and one-time conversion into purchase orders."
      headerActions={
        canCreate ? (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Purchase Request
          </button>
        ) : undefined
      }
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Viewing purchase requests requires VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search PR number, branch, reason..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PurchaseRequestStatus | 'ALL')}
                className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="CONVERTED_TO_PURCHASE_ORDER">Converted to PO</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="text-xs text-stone-500 tabular-nums">{requests.length} requests</div>
          </div>

          {loading && requests.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Loading purchase requests...
            </div>
          ) : requests.length === 0 ? (
            <EmptyStateBox
              title="No purchase requests found"
              description="Branch managers and authorized staff can request restocks before converting them into formal purchase orders."
            />
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Request #</th>
                      <th className="px-4 py-3 font-semibold">Branch &amp; Requester</th>
                      <th className="px-4 py-3 font-semibold">Reason &amp; Items</th>
                      <th className="px-4 py-3 font-semibold text-right">Est. Value</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {requests.map((pr) => {
                      const estTotal = pr.items.reduce(
                        (s, i) => s + i.requestedQuantity * i.estimatedUnitPrice,
                        0
                      );
                      return (
                        <tr key={pr.id} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3">
                            <Link
                              to={`/organization/procurement/requests/${pr.id}`}
                              className="font-mono font-semibold text-brand-coffee hover:underline"
                            >
                              {pr.requestNumber}
                            </Link>
                            <div className="text-[11px] text-stone-500">
                              {new Date(pr.requestedDate).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-brand-charcoal">{pr.cafe.name}</div>
                            <div className="text-[11px] text-stone-500">by {pr.requestedBy.name}</div>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <div className="text-stone-700 truncate">{pr.reason}</div>
                            <div className="text-[11px] text-stone-500 tabular-nums">
                              {pr.items.length} line item(s)
                              {pr.convertedPurchaseOrder
                                ? ` · Converted to ${pr.convertedPurchaseOrder.poNumber}`
                                : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-medium text-brand-charcoal">
                            {formatMoney(estTotal, activeOrg.defaultCurrency || 'PHP')}
                          </td>
                          <td className="px-4 py-3">
                            <StatusLabel status={pr.status} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            <Link
                              to={`/organization/procurement/requests/${pr.id}`}
                              className="text-xs font-medium text-brand-coffee hover:underline"
                            >
                              Open
                            </Link>
                            {canCreate && pr.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(
                                    () => procurementService.submitPurchaseRequest(activeOrg.id, pr.id),
                                    `${pr.requestNumber} submitted.`
                                  )
                                }
                                className="text-xs text-brand-charcoal hover:underline cursor-pointer"
                              >
                                Submit
                              </button>
                            )}
                            {canApprove && (pr.status === 'SUBMITTED' || pr.status === 'UNDER_REVIEW') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAction(
                                      () => procurementService.approvePurchaseRequest(activeOrg.id, pr.id),
                                      `${pr.requestNumber} approved.`
                                    )
                                  }
                                  className="text-xs text-emerald-700 font-medium hover:underline cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectTarget(pr);
                                    setRejectReason('');
                                  }}
                                  className="text-xs text-red-700 hover:underline cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Purchase Request Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">Create Purchase Request</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-xs text-stone-500 cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreatePr} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={prCafeId}
                    onChange={(e) => setPrCafeId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Select branch...</option>
                    {accessibleBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Required Date</label>
                  <input
                    type="date"
                    value={requiredDate}
                    onChange={(e) => setRequiredDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={submitImmediately}
                      onChange={(e) => setSubmitImmediately(e.target.checked)}
                      className="rounded border-stone-300 text-brand-coffee"
                    />
                    Submit immediately for approval
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Request Reason *</label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Weekly espresso roast and oat milk replenishment"
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-charcoal">Requested Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          cafeProductId: '',
                          supplierProductId: '',
                          suggestedSupplierId: '',
                          productName: '',
                          requestedQuantity: 5,
                          unitOfMeasure: 'UNIT',
                          estimatedUnitPrice: 0,
                        },
                      ])
                    }
                    className="text-xs font-medium text-brand-coffee hover:underline cursor-pointer"
                  >
                    + Add Line Item
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div
                    key={idx}
                    className="border border-stone-200 rounded-lg p-3 grid grid-cols-1 md:grid-cols-6 gap-2 bg-stone-50/50"
                  >
                    <div className="md:col-span-2">
                      <label className="block text-[10px] text-stone-500 mb-0.5">Supplier Product</label>
                      <select
                        value={line.supplierProductId}
                        onChange={(e) => handleSelectSupplierProduct(idx, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                      >
                        <option value="">Custom / Manual item...</option>
                        {supplierProducts.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.supplierProductName} ({sp.supplier?.companyName}) — {sp.currency} {sp.purchaseUnitPrice}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] text-stone-500 mb-0.5">Branch Inventory Item</label>
                      <select
                        value={line.cafeProductId}
                        onChange={(e) => {
                          const prod = branchScopedProducts.find((p) => p.id === e.target.value);
                          updateLine(idx, {
                            cafeProductId: e.target.value,
                            productName: line.productName || prod?.name || '',
                          });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                      >
                        <option value="">Optional branch product...</option>
                        {branchScopedProducts.map((bp) => (
                          <option key={bp.id} value={bp.id}>
                            {bp.name} (Stock: {bp.availableQuantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-stone-500 mb-0.5">Qty *</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={line.requestedQuantity}
                        onChange={(e) => updateLine(idx, { requestedQuantity: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded bg-white"
                      />
                    </div>
                    <div className="flex items-end gap-1">
                      <div className="flex-1">
                        <label className="block text-[10px] text-stone-500 mb-0.5">Est. Unit Price</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.estimatedUnitPrice}
                          onChange={(e) =>
                            updateLine(idx, { estimatedUnitPrice: Number(e.target.value) })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded bg-white"
                        />
                      </div>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="md:col-span-4">
                      <input
                        type="text"
                        placeholder="Item description / product name *"
                        required
                        value={line.productName}
                        onChange={(e) => updateLine(idx, { productName: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <select
                        value={line.suggestedSupplierId}
                        onChange={(e) => updateLine(idx, { suggestedSupplierId: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                      >
                        <option value="">Suggested supplier (optional)</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.companyName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Saving...' : submitImmediately ? 'Submit Request' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Reject Purchase Request {rejectTarget.requestNumber}
            </h2>
            <form onSubmit={handleReject} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Rejection Reason (Required) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Explain why this purchase request cannot be approved..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
