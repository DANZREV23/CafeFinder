import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileText, Search, Settings2, ShoppingCart } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import {
  EmptyStateBox,
  ProcurementSubnav,
  formatMoney,
} from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type {
  ReorderSuggestionRow,
  SupplierProductItem,
  SupplierSummary,
} from '@/types/procurement';

export default function ProcurementReorderPlanningPage() {
  const navigate = useNavigate();
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const canConfigure = can('MANAGE_REORDER_PLANNING') && activeOrg?.status !== 'SUSPENDED';
  const canCreatePr = can('CREATE_PURCHASE_REQUESTS') && activeOrg?.status !== 'SUSPENDED';
  const canManageOrders = can('MANAGE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';

  const [rows, setRows] = useState<ReorderSuggestionRow[]>([]);
  const [summary, setSummary] = useState({
    totalMonitoredSkus: 0,
    needsReorderCount: 0,
    belowMinimumCount: 0,
    estimatedTotalByCurrency: {} as Record<string, number>,
  });
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [supplierProducts, setSupplierProducts] = useState<SupplierProductItem[]>([]);
  const [onlyNeedsReorder, setOnlyNeedsReorder] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Selected items for explicit conversion
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [overrideQtys, setOverrideQtys] = useState<Record<string, number>>({});
  const [converting, setConverting] = useState(false);

  // Threshold Config Modal
  const [configTarget, setConfigTarget] = useState<ReorderSuggestionRow | null>(null);
  const [minStock, setMinStock] = useState('5');
  const [reorderPt, setReorderPt] = useState('10');
  const [targetStock, setTargetStock] = useState('30');
  const [prefSupplierId, setPrefSupplierId] = useState('');
  const [prefSpId, setPrefSpId] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [planRes, supList, spList] = await Promise.all([
        procurementService.listReorderPlanning(activeOrg.id, {
          cafeId: branchParam,
          onlyNeedsReorder,
          search: search.trim() || undefined,
        }),
        procurementService.listSuppliers(activeOrg.id, { status: 'ACTIVE' }),
        procurementService.listSupplierProducts(activeOrg.id, { activeOnly: true }),
      ]);
      setRows(planRes.suggestions);
      setSummary(planRes.summary);
      setSuppliers(supList);
      setSupplierProducts(spList);

      const qtyDefaults: Record<string, number> = {};
      for (const r of planRes.suggestions) {
        qtyDefaults[r.cafeProductId] = r.suggestedOrderQty > 0 ? r.suggestedOrderQty : 10;
      }
      setOverrideQtys((prev) => ({ ...qtyDefaults, ...prev }));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load reorder planning');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, onlyNeedsReorder, search, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openConfigModal = (row: ReorderSuggestionRow) => {
    setConfigTarget(row);
    setMinStock(String(row.minimumStockLevel));
    setReorderPt(String(row.reorderPoint));
    setTargetStock(String(row.targetStockLevel));
    setPrefSupplierId(row.preferredSupplier?.id || '');
    setPrefSpId(row.preferredSupplierProduct?.id || '');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !configTarget || !canConfigure) return;
    try {
      setSavingConfig(true);
      await procurementService.upsertReorderConfig(activeOrg.id, {
        cafeId: configTarget.cafeId,
        cafeProductId: configTarget.cafeProductId,
        minimumStockLevel: Number(minStock),
        reorderPoint: Number(reorderPt),
        targetStockLevel: Number(targetStock),
        preferredSupplierId: prefSupplierId || null,
        preferredSupplierProductId: prefSpId || null,
      });
      toast.success(`Saved reorder thresholds for ${configTarget.productName}.`);
      setConfigTarget(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save reorder config');
    } finally {
      setSavingConfig(false);
    }
  };

  const selectedRows = rows.filter((r) => selectedIds[r.cafeProductId]);

  const handleConvertToRequest = async () => {
    if (!activeOrg || selectedRows.length === 0) return;
    const distinctBranches = Array.from(new Set(selectedRows.map((r) => r.cafeId)));
    if (distinctBranches.length > 1) {
      toast.error('Select products from a single branch to create a Purchase Request (or convert to Draft POs directly).');
      return;
    }
    try {
      setConverting(true);
      const pr = await procurementService.convertReorderToRequest(activeOrg.id, {
        cafeId: distinctBranches[0],
        submitImmediately: false,
        items: selectedRows.map((r) => ({
          cafeProductId: r.cafeProductId,
          quantity: Math.max(1, overrideQtys[r.cafeProductId] || r.suggestedOrderQty || 1),
          supplierProductId: r.preferredSupplierProduct?.id || null,
        })),
      });
      toast.success(`Created draft Purchase Request ${pr.requestNumber}.`);
      navigate(`/organization/procurement/requests/${pr.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to convert to Purchase Request');
    } finally {
      setConverting(false);
    }
  };

  const handleConvertToDraftPos = async () => {
    if (!activeOrg || selectedRows.length === 0) return;
    const missingSupplier = selectedRows.find((r) => !r.preferredSupplier?.id);
    if (missingSupplier) {
      toast.error(
        `Configure a preferred supplier for "${missingSupplier.productName}" before converting directly to Draft POs.`
      );
      return;
    }
    try {
      setConverting(true);
      const pos = await procurementService.convertReorderToOrders(activeOrg.id, {
        items: selectedRows.map((r) => ({
          cafeId: r.cafeId,
          cafeProductId: r.cafeProductId,
          supplierId: r.preferredSupplier!.id,
          supplierProductId: r.preferredSupplierProduct?.id || null,
          quantity: Math.max(1, overrideQtys[r.cafeProductId] || r.suggestedOrderQty || 1),
        })),
      });
      toast.success(`Created ${pos.length} draft Purchase Order(s) grouped by supplier.`);
      navigate(
        pos.length === 1
          ? `/organization/procurement/orders/${pos[0].id}`
          : '/organization/procurement/orders'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to convert to Draft POs');
    } finally {
      setConverting(false);
    }
  };

  return (
    <OrganizationShell
      title="Inventory Reordering & Procurement Planning"
      subtitle="Live replenishment suggestions factoring available branch stock, open incoming POs, pending transfers, and supplier MOQs/lead times."
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Reorder planning access requires VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Monitored Branch SKUs</div>
              <div className="text-xl font-bold text-brand-charcoal tabular-nums mt-1">
                {summary.totalMonitoredSkus}
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Needs Reorder</div>
              <div className="text-xl font-bold text-amber-800 tabular-nums mt-1">
                {summary.needsReorderCount}
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Below Minimum Stock</div>
              <div className="text-xl font-bold text-red-700 tabular-nums mt-1">
                {summary.belowMinimumCount}
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Est. Replenishment Cost</div>
              <div className="mt-1 space-y-0.5">
                {Object.keys(summary.estimatedTotalByCurrency).length === 0 ? (
                  <div className="text-sm font-semibold text-stone-400">—</div>
                ) : (
                  Object.entries(summary.estimatedTotalByCurrency).map(([cur, amt]) => (
                    <div key={cur} className="text-sm font-bold text-brand-charcoal tabular-nums">
                      {formatMoney(amt, cur)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Filter & Explicit Conversion Bar */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product or SKU..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyNeedsReorder}
                  onChange={(e) => setOnlyNeedsReorder(e.target.checked)}
                  className="rounded border-stone-300 text-brand-coffee"
                />
                Show only items needing reorder
              </label>
            </div>

            {selectedRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-stone-600 tabular-nums">
                  {selectedRows.length} selected
                </span>
                {canCreatePr && (
                  <button
                    type="button"
                    disabled={converting}
                    onClick={handleConvertToRequest}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Convert to Draft PR
                  </button>
                )}
                {canManageOrders && (
                  <button
                    type="button"
                    disabled={converting}
                    onClick={handleConvertToDraftPos}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    Convert to Draft PO(s)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Grid */}
          {loading && rows.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Calculating live stock and incoming replenishment...
            </div>
          ) : rows.length === 0 ? (
            <EmptyStateBox
              title="No matching inventory products"
              description="Adjust filters or uncheck 'needs reorder only' to configure thresholds for branch products."
            />
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-3 py-3 w-8">Sel</th>
                      <th className="px-3 py-3 font-semibold">Branch &amp; Product</th>
                      <th className="px-3 py-3 font-semibold text-right">Available</th>
                      <th className="px-3 py-3 font-semibold text-right">Min / Reorder / Target</th>
                      <th className="px-3 py-3 font-semibold text-right">Incoming (PO + Trf)</th>
                      <th className="px-3 py-3 font-semibold text-right">Order Qty</th>
                      <th className="px-3 py-3 font-semibold">Preferred Supplier</th>
                      <th className="px-3 py-3 font-semibold text-right">Est. Cost</th>
                      <th className="px-3 py-3 font-semibold text-right">Config</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {rows.map((r) => (
                      <tr
                        key={r.cafeProductId}
                        className={r.needsReorder ? 'bg-amber-50/40' : 'hover:bg-stone-50/60'}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedIds[r.cafeProductId])}
                            onChange={(e) =>
                              setSelectedIds((prev) => ({
                                ...prev,
                                [r.cafeProductId]: e.target.checked,
                              }))
                            }
                            className="rounded border-stone-300 text-brand-coffee"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-brand-charcoal flex items-center gap-1.5">
                            {r.isBelowMinimum && (
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            )}
                            <span>{r.productName}</span>
                          </div>
                          <div className="text-[11px] text-stone-500">
                            {r.branchName} {r.sku ? `· ${r.sku}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          <span className={r.isBelowMinimum ? 'text-red-700' : 'text-brand-charcoal'}>
                            {r.availableStock}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                          {r.minimumStockLevel} / {r.reorderPoint} / {r.targetStockLevel}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                          {r.pendingIncomingQty} ({r.pendingIncomingPoQty} + {r.pendingIncomingTransferQty})
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            min={1}
                            value={overrideQtys[r.cafeProductId] ?? r.suggestedOrderQty}
                            onChange={(e) =>
                              setOverrideQtys((prev) => ({
                                ...prev,
                                [r.cafeProductId]: Number(e.target.value),
                              }))
                            }
                            className="w-16 px-2 py-1 text-xs font-mono text-right border border-stone-300 rounded bg-white"
                          />
                          {r.needsReorder && (
                            <div className="text-[10px] text-amber-800">
                              Suggest +{r.suggestedOrderQty}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {r.preferredSupplier ? (
                            <div>
                              <div className="font-medium text-brand-charcoal">
                                {r.preferredSupplier.companyName}
                              </div>
                              {r.preferredSupplierProduct && (
                                <div className="text-[11px] text-stone-500">
                                  Lead {r.preferredSupplierProduct.leadTimeDays}d · MOQ{' '}
                                  {r.preferredSupplierProduct.minimumOrderQuantity}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-stone-400">Not set</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                          {r.estimatedCost !== null && r.estimatedCurrency
                            ? formatMoney(r.estimatedCost, r.estimatedCurrency)
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canConfigure && (
                            <button
                              type="button"
                              onClick={() => openConfigModal(r)}
                              className="inline-flex items-center gap-1 text-xs text-brand-coffee hover:underline cursor-pointer"
                            >
                              <Settings2 className="w-3.5 h-3.5" />
                              Thresholds
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reorder Threshold Configuration Modal */}
      {configTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Reorder Settings: {configTarget.productName} ({configTarget.branchName})
            </h2>
            <form onSubmit={handleSaveConfig} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Min Stock</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Reorder Pt</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={reorderPt}
                    onChange={(e) => setReorderPt(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Target Stock</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetStock}
                    onChange={(e) => setTargetStock(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Preferred Supplier
                </label>
                <select
                  value={prefSupplierId}
                  onChange={(e) => {
                    setPrefSupplierId(e.target.value);
                    setPrefSpId('');
                  }}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Auto-select lowest cost supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Preferred Supplier Product
                </label>
                <select
                  value={prefSpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPrefSpId(id);
                    const sp = supplierProducts.find((x) => x.id === id);
                    if (sp) setPrefSupplierId(sp.supplierId);
                  }}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Optional specific vendor SKU...</option>
                  {supplierProducts
                    .filter((sp) => !prefSupplierId || sp.supplierId === prefSupplierId)
                    .map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.supplierProductName} ({sp.supplier?.companyName}) — {sp.currency}{' '}
                        {sp.purchaseUnitPrice}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setConfigTarget(null)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg cursor-pointer"
                >
                  {savingConfig ? 'Saving...' : 'Save Thresholds'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
