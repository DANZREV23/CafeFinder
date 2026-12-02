import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  PurchaseOrderAllocationMode,
  PurchaseOrderDTO,
  PurchaseOrderStatus,
  SupplierProductItem,
  SupplierSummary,
} from '@/types/procurement';

interface PoAllocDraft {
  cafeId: string;
  cafeProductId: string;
  allocatedQuantity: number;
}

interface PoLineDraft {
  supplierProductId: string;
  cafeProductId: string;
  supplierProductCode: string;
  supplierProductName: string;
  unitOfMeasure: string;
  unitPrice: number;
  orderedQuantity: number;
  branchAllocations: PoAllocDraft[];
}

export default function ProcurementOrdersPage() {
  const navigate = useNavigate();
  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;
  const canManageOrders = can('MANAGE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';

  const [orders, setOrders] = useState<PurchaseOrderDTO[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [supplierProducts, setSupplierProducts] = useState<SupplierProductItem[]>([]);
  const [branchProducts, setBranchProducts] = useState<ConsolidatedInventoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<PurchaseOrderStatus | 'ALL'>('ALL');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create Manual PO modal
  const [showCreate, setShowCreate] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [allocationMode, setAllocationMode] = useState<PurchaseOrderAllocationMode>('SINGLE_BRANCH');
  const [destinationCafeId, setDestinationCafeId] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxRatePercent, setTaxRatePercent] = useState('0');
  const [shippingCost, setShippingCost] = useState('0');
  const [poNotes, setPoNotes] = useState('');
  const [lines, setLines] = useState<PoLineDraft[]>([
    {
      supplierProductId: '',
      cafeProductId: '',
      supplierProductCode: '',
      supplierProductName: '',
      unitOfMeasure: 'UNIT',
      unitPrice: 0,
      orderedQuantity: 10,
      branchAllocations: [],
    },
  ]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (selectedBranchId !== 'ALL') {
      setDestinationCafeId(selectedBranchId);
    } else if (accessibleBranches.length > 0 && !destinationCafeId) {
      setDestinationCafeId(accessibleBranches[0].id);
    }
  }, [selectedBranchId, accessibleBranches, destinationCafeId]);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [poList, supList, spList, invRes] = await Promise.all([
        procurementService.listPurchaseOrders(activeOrg.id, {
          cafeId: branchParam,
          supplierId: supplierFilter || undefined,
          status: statusFilter,
          search: search.trim() || undefined,
        }),
        procurementService.listSuppliers(activeOrg.id, { status: 'ACTIVE' }),
        procurementService.listSupplierProducts(activeOrg.id, { activeOnly: true }),
        organizationService.getInventory(activeOrg.id),
      ]);
      setOrders(poList);
      setSuppliers(supList);
      setSupplierProducts(spList);
      setBranchProducts(invRes.items);
      if (supList.length > 0 && !poSupplierId) {
        setPoSupplierId(supList[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, supplierFilter, statusFilter, search, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedSupplier = suppliers.find((s) => s.id === poSupplierId);
  const supplierScopedProducts = supplierProducts.filter((sp) => sp.supplierId === poSupplierId);

  const updateLine = (idx: number, patch: Partial<PoLineDraft>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleSelectSp = (idx: number, spId: string) => {
    const sp = supplierScopedProducts.find((s) => s.id === spId);
    if (!sp) {
      updateLine(idx, { supplierProductId: '' });
      return;
    }
    updateLine(idx, {
      supplierProductId: sp.id,
      supplierProductCode: sp.supplierProductCode,
      supplierProductName: sp.supplierProductName,
      unitOfMeasure: sp.unitOfMeasure,
      unitPrice: sp.purchaseUnitPrice,
      orderedQuantity: Math.max(sp.minimumOrderQuantity, lines[idx].orderedQuantity),
      cafeProductId:
        allocationMode === 'SINGLE_BRANCH' && sp.cafeProduct?.cafeId === destinationCafeId
          ? sp.cafeProduct.id
          : lines[idx].cafeProductId,
    });
  };

  const subtotalPreview = lines.reduce(
    (sum, l) => sum + (Number(l.unitPrice) || 0) * (Number(l.orderedQuantity) || 0),
    0
  );
  const discNum = Math.max(0, Number(discountAmount) || 0);
  const taxable = Math.max(0, subtotalPreview - discNum);
  const taxNum = taxable * ((Number(taxRatePercent) || 0) / 100);
  const shipNum = Math.max(0, Number(shippingCost) || 0);
  const grandTotalPreview = taxable + taxNum + shipNum;

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canManageOrders) return;
    if (!poSupplierId) {
      toast.error('Select an active supplier.');
      return;
    }
    if (allocationMode === 'SINGLE_BRANCH' && !destinationCafeId) {
      toast.error('Select a destination branch.');
      return;
    }

    if (allocationMode === 'MULTI_BRANCH') {
      for (const l of lines) {
        const sumAlloc = l.branchAllocations.reduce((s, a) => s + (Number(a.allocatedQuantity) || 0), 0);
        if (sumAlloc !== l.orderedQuantity) {
          toast.error(
            `Multi-branch allocations for "${l.supplierProductName || 'item'}" (${sumAlloc}) must equal ordered quantity (${l.orderedQuantity}).`
          );
          return;
        }
      }
    }

    try {
      setCreating(true);
      const po = await procurementService.createPurchaseOrder(activeOrg.id, {
        supplierId: poSupplierId,
        allocationMode,
        destinationCafeId: allocationMode === 'SINGLE_BRANCH' ? destinationCafeId : null,
        expectedDeliveryDate: expectedDeliveryDate || null,
        discountAmount: discNum,
        taxRatePercent: Number(taxRatePercent) || 0,
        shippingCost: shipNum,
        notes: poNotes.trim() || undefined,
        items: lines.map((l) => ({
          supplierProductId: l.supplierProductId || null,
          cafeProductId: allocationMode === 'SINGLE_BRANCH' ? l.cafeProductId || null : null,
          supplierProductCode: l.supplierProductCode.trim() || undefined,
          supplierProductName: l.supplierProductName.trim() || undefined,
          unitOfMeasure: l.unitOfMeasure.trim().toUpperCase() || 'UNIT',
          unitPrice: Number(l.unitPrice) || 0,
          orderedQuantity: Math.max(1, Number(l.orderedQuantity) || 1),
          branchAllocations:
            allocationMode === 'MULTI_BRANCH'
              ? l.branchAllocations.map((a) => ({
                  cafeId: a.cafeId,
                  cafeProductId: a.cafeProductId,
                  allocatedQuantity: Math.max(1, Number(a.allocatedQuantity) || 1),
                }))
              : undefined,
        })),
      });

      toast.success(
        po.warnings && po.warnings.length > 0
          ? `Draft PO ${po.poNumber} created (${po.warnings[0]})`
          : `Draft PO ${po.poNumber} created.`
      );
      setShowCreate(false);
      navigate(`/organization/procurement/orders/${po.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create purchase order');
    } finally {
      setCreating(false);
    }
  };

  return (
    <OrganizationShell
      title="Purchase Orders"
      subtitle="Create single-branch or multi-branch supplier orders, manage approvals, issue PDFs, and track fulfillment."
      headerActions={
        canManageOrders ? (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Purchase Order
          </button>
        ) : undefined
      }
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Viewing purchase orders requires VIEW_PROCUREMENT permission.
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
                  placeholder="Search PO number or supplier..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PurchaseOrderStatus | 'ALL')}
                className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="SENT_TO_SUPPLIER">Sent to Supplier</option>
                <option value="PARTIALLY_RECEIVED">Partially Received</option>
                <option value="FULLY_RECEIVED">Fully Received</option>
                <option value="CLOSED">Closed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.companyName}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-xs text-stone-500 tabular-nums">{orders.length} orders</div>
          </div>

          {loading && orders.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Loading purchase orders...
            </div>
          ) : orders.length === 0 ? (
            <EmptyStateBox
              title="No purchase orders found"
              description="Convert an approved purchase request or create a manual purchase order to get started."
            />
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">PO Number</th>
                      <th className="px-4 py-3 font-semibold">Supplier</th>
                      <th className="px-4 py-3 font-semibold">Destination</th>
                      <th className="px-4 py-3 font-semibold text-right">Received / Ordered</th>
                      <th className="px-4 py-3 font-semibold text-right">Grand Total</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {orders.map((po) => {
                      const orderedSum = po.items.reduce((s, i) => s + i.orderedQuantity, 0);
                      const receivedSum = po.items.reduce((s, i) => s + i.receivedQuantity, 0);
                      return (
                        <tr key={po.id} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3">
                            <Link
                              to={`/organization/procurement/orders/${po.id}`}
                              className="font-mono font-semibold text-brand-coffee hover:underline"
                            >
                              {po.poNumber}
                            </Link>
                            <div className="text-[11px] text-stone-500">
                              {new Date(po.orderDate).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-brand-charcoal">
                            {po.supplier.companyName}
                          </td>
                          <td className="px-4 py-3 text-stone-600">
                            {po.allocationMode === 'MULTI_BRANCH'
                              ? `Multi-Branch (${po._count?.branchAllocations || 0} allocs)`
                              : po.destinationCafe?.name || '—'}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-stone-700">
                            {receivedSum} / {orderedSum}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-semibold text-brand-charcoal">
                            {formatMoney(po.grandTotal, po.currency)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusLabel status={po.status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/organization/procurement/orders/${po.id}`}
                              className="text-xs font-medium text-brand-coffee hover:underline"
                            >
                              View / Manage
                            </Link>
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

      {/* Create Manual PO Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">
                Create Manual Purchase Order (Draft)
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-xs text-stone-500 cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreatePo} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Supplier *</label>
                  <select
                    required
                    value={poSupplierId}
                    onChange={(e) => setPoSupplierId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName} ({s.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Allocation Mode</label>
                  <select
                    value={allocationMode}
                    onChange={(e) =>
                      setAllocationMode(e.target.value as PurchaseOrderAllocationMode)
                    }
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="SINGLE_BRANCH">Single Branch</option>
                    <option value="MULTI_BRANCH">Multi-Branch Allocation</option>
                  </select>
                </div>
                {allocationMode === 'SINGLE_BRANCH' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Destination Branch *
                    </label>
                    <select
                      required
                      value={destinationCafeId}
                      onChange={(e) => setDestinationCafeId(e.target.value)}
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
                )}
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-charcoal">Order Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          supplierProductId: '',
                          cafeProductId: '',
                          supplierProductCode: '',
                          supplierProductName: '',
                          unitOfMeasure: 'UNIT',
                          unitPrice: 0,
                          orderedQuantity: 10,
                          branchAllocations: [],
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
                    className="border border-stone-200 rounded-lg p-3 space-y-2.5 bg-stone-50/50"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
                      <div className="md:col-span-2">
                        <label className="block text-[10px] text-stone-500 mb-0.5">
                          Supplier Catalog Item
                        </label>
                        <select
                          value={line.supplierProductId}
                          onChange={(e) => handleSelectSp(idx, e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                        >
                          <option value="">Custom item...</option>
                          {supplierScopedProducts.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.supplierProductName} ({sp.supplierProductCode}) — {sp.currency} {sp.purchaseUnitPrice}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] text-stone-500 mb-0.5">
                          Item Name Snapshot *
                        </label>
                        <input
                          type="text"
                          required
                          value={line.supplierProductName}
                          onChange={(e) => updateLine(idx, { supplierProductName: e.target.value })}
                          placeholder="Product name"
                          className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">Ordered Qty *</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={line.orderedQuantity}
                          onChange={(e) => updateLine(idx, { orderedQuantity: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded bg-white"
                        />
                      </div>
                      <div className="flex items-end gap-1">
                        <div className="flex-1">
                          <label className="block text-[10px] text-stone-500 mb-0.5">Unit Price</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.unitPrice}
                            disabled={Boolean(line.supplierProductId)}
                            onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) })}
                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded bg-white disabled:bg-stone-100"
                          />
                        </div>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {allocationMode === 'SINGLE_BRANCH' ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Vendor SKU Code"
                          value={line.supplierProductCode}
                          onChange={(e) =>
                            updateLine(idx, { supplierProductCode: e.target.value.toUpperCase() })
                          }
                          className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded bg-white"
                        />
                        <select
                          value={line.cafeProductId}
                          onChange={(e) => updateLine(idx, { cafeProductId: e.target.value })}
                          className="md:col-span-2 px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                        >
                          <option value="">Link to branch CafeProduct (for stock ledger update)</option>
                          {branchProducts
                            .filter((bp) => bp.cafeId === destinationCafeId)
                            .map((bp) => (
                              <option key={bp.id} value={bp.id}>
                                {bp.name} (Stock: {bp.availableQuantity})
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : (
                      <div className="border-t border-stone-200 pt-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-stone-700">
                            Branch Allocations (Sum must equal {line.orderedQuantity})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateLine(idx, {
                                branchAllocations: [
                                  ...line.branchAllocations,
                                  {
                                    cafeId: accessibleBranches[0]?.id || '',
                                    cafeProductId: '',
                                    allocatedQuantity: 1,
                                  },
                                ],
                              })
                            }
                            className="text-brand-coffee font-medium hover:underline cursor-pointer"
                          >
                            + Add Branch Split
                          </button>
                        </div>
                        {line.branchAllocations.map((alloc, aIdx) => (
                          <div key={aIdx} className="grid grid-cols-1 md:grid-cols-4 gap-2">
                            <select
                              value={alloc.cafeId}
                              onChange={(e) => {
                                const next = [...line.branchAllocations];
                                next[aIdx] = {
                                  ...next[aIdx],
                                  cafeId: e.target.value,
                                  cafeProductId: '',
                                };
                                updateLine(idx, { branchAllocations: next });
                              }}
                              className="px-2 py-1 text-xs border border-stone-300 rounded bg-white"
                            >
                              <option value="">Branch...</option>
                              {accessibleBranches.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={alloc.cafeProductId}
                              onChange={(e) => {
                                const next = [...line.branchAllocations];
                                next[aIdx] = { ...next[aIdx], cafeProductId: e.target.value };
                                updateLine(idx, { branchAllocations: next });
                              }}
                              className="md:col-span-2 px-2 py-1 text-xs border border-stone-300 rounded bg-white"
                            >
                              <option value="">Branch CafeProduct *</option>
                              {branchProducts
                                .filter((bp) => bp.cafeId === alloc.cafeId)
                                .map((bp) => (
                                  <option key={bp.id} value={bp.id}>
                                    {bp.name} (Stock: {bp.availableQuantity})
                                  </option>
                                ))}
                            </select>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={alloc.allocatedQuantity}
                                onChange={(e) => {
                                  const next = [...line.branchAllocations];
                                  next[aIdx] = {
                                    ...next[aIdx],
                                    allocatedQuantity: Number(e.target.value),
                                  };
                                  updateLine(idx, { branchAllocations: next });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono border border-stone-300 rounded bg-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateLine(idx, {
                                    branchAllocations: line.branchAllocations.filter(
                                      (_, i) => i !== aIdx
                                    ),
                                  })
                                }
                                className="text-red-600 px-1 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 border-t border-stone-200 pt-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Discount</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Tax %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={taxRatePercent}
                    onChange={(e) => setTaxRatePercent(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Shipping</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={shippingCost}
                    onChange={(e) => setShippingCost(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="flex flex-col justify-end text-right">
                  <div className="text-[11px] text-stone-500">Estimated Total (Server Verified)</div>
                  <div className="text-sm font-bold text-brand-charcoal tabular-nums">
                    {formatMoney(grandTotalPreview, selectedSupplier?.currency || 'PHP')}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">PO Notes</label>
                <textarea
                  rows={2}
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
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
                  {creating ? 'Creating...' : 'Create Draft PO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
