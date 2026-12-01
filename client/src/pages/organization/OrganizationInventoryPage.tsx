import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Package, Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type {
  ConsolidatedInventoryItem,
  InventoryTransactionItem,
  InventoryTransferItem,
} from '@/types/organization';

export default function OrganizationInventoryPage() {
  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const [tab, setTab] = useState<'stock' | 'transfers' | 'ledger'>('stock');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [items, setItems] = useState<ConsolidatedInventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransactionItem[]>([]);
  const [summary, setSummary] = useState({
    totalSkuEntries: 0,
    totalUnitsOnHand: 0,
    totalAvailableUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  });
  const [transfers, setTransfers] = useState<InventoryTransferItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Stock adjustment
  const [adjustItem, setAdjustItem] = useState<ConsolidatedInventoryItem | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('10');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Create Transfer form
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [sourceCafeId, setSourceCafeId] = useState('');
  const [destCafeId, setDestCafeId] = useState('');
  const [transferProductId, setTransferProductId] = useState('');
  const [transferQty, setTransferQty] = useState('5');
  const [transferNotes, setTransferNotes] = useState('');
  const [creatingTransfer, setCreatingTransfer] = useState(false);

  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const [invRes, trfRes] = await Promise.all([
        organizationService.getInventory(activeOrg.id, {
          cafeId: branchParam,
          lowStockOnly,
          search: search.trim() || undefined,
        }),
        organizationService.listTransfers(activeOrg.id, { cafeId: branchParam }),
      ]);
      setItems(invRes.items);
      setTransactions(invRes.recentTransactions);
      setSummary(invRes.summary);
      setTransfers(trfRes);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load inventory data');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, lowStockOnly, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (accessibleBranches.length >= 2 && !sourceCafeId) {
      setSourceCafeId(accessibleBranches[0].id);
      setDestCafeId(accessibleBranches[1].id);
    }
  }, [accessibleBranches, sourceCafeId]);

  const sourceProducts = items.filter((i) => i.cafeId === sourceCafeId && i.availableQuantity > 0);

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !adjustItem) return;
    const delta = parseInt(adjustDelta, 10);
    if (!Number.isInteger(delta) || delta === 0) {
      toast.error('Enter a non-zero integer adjustment.');
      return;
    }
    try {
      setAdjusting(true);
      await organizationService.adjustInventory(activeOrg.id, adjustItem.cafeId, adjustItem.id, {
        deltaQuantity: delta,
        reason: adjustReason.trim() || undefined,
      });
      toast.success(`Adjusted ${adjustItem.name} (${adjustItem.cafe.name}) by ${delta > 0 ? `+${delta}` : delta}.`);
      setAdjustItem(null);
      setAdjustReason('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Inventory adjustment failed');
    } finally {
      setAdjusting(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    const qty = parseInt(transferQty, 10);
    if (!sourceCafeId || !destCafeId || sourceCafeId === destCafeId) {
      toast.error('Select distinct source and destination branches.');
      return;
    }
    if (!transferProductId || !Number.isInteger(qty) || qty <= 0) {
      toast.error('Select a source product and positive transfer quantity.');
      return;
    }
    try {
      setCreatingTransfer(true);
      await organizationService.createTransfer(activeOrg.id, {
        sourceCafeId,
        destinationCafeId: destCafeId,
        notes: transferNotes.trim() || undefined,
        items: [{ sourceProductId: transferProductId, requestedQuantity: qty }],
      });
      toast.success('Inventory transfer created.');
      setShowTransferForm(false);
      setTransferNotes('');
      setTab('transfers');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create transfer');
    } finally {
      setCreatingTransfer(false);
    }
  };

  const runTransferAction = async (
    transferId: string,
    action: 'approve' | 'reject' | 'dispatch' | 'receive' | 'cancel'
  ) => {
    if (!activeOrg) return;
    try {
      if (action === 'approve') await organizationService.approveTransfer(activeOrg.id, transferId);
      else if (action === 'reject')
        await organizationService.rejectTransfer(activeOrg.id, transferId, 'Rejected by manager');
      else if (action === 'dispatch') await organizationService.dispatchTransfer(activeOrg.id, transferId);
      else if (action === 'receive') await organizationService.receiveTransfer(activeOrg.id, transferId);
      else await organizationService.cancelTransfer(activeOrg.id, transferId);
      toast.success(`Transfer ${action} completed.`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || `Transfer ${action} failed`);
    }
  };

  const canManageInv = can('MANAGE_INVENTORY');
  const canApproveTrf = can('APPROVE_INVENTORY_TRANSFERS');

  return (
    <OrganizationShell
      title="Consolidated Inventory & Stock Transfers"
      subtitle="Monitor branch stock levels, prevent negative balances, and execute atomic inter-branch inventory transfers."
      headerActions={
        canManageInv && accessibleBranches.length >= 2 ? (
          <button
            type="button"
            onClick={() => {
              setShowTransferForm((v) => !v);
              setTab('transfers');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg whitespace-nowrap shrink-0"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
            New Stock Transfer
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="border border-stone-200 bg-white rounded-xl p-4">
            <p className="text-xs text-stone-500">Branch SKUs</p>
            <p className="text-xl font-bold text-brand-charcoal mt-1 tabular-nums">
              {summary.totalSkuEntries}
            </p>
          </div>
          <div className="border border-stone-200 bg-white rounded-xl p-4">
            <p className="text-xs text-stone-500">Units On Hand</p>
            <p className="text-xl font-bold text-brand-charcoal mt-1 tabular-nums">
              {summary.totalUnitsOnHand}
            </p>
          </div>
          <div className="border border-stone-200 bg-white rounded-xl p-4">
            <p className="text-xs text-stone-500">Available to Sell</p>
            <p className="text-xl font-bold text-brand-charcoal mt-1 tabular-nums">
              {summary.totalAvailableUnits}
            </p>
          </div>
          <div className="border border-stone-200 bg-white rounded-xl p-4">
            <p className="text-xs text-stone-500">Low-Stock Alerts</p>
            <p className="text-xl font-bold text-amber-700 mt-1 tabular-nums">
              {summary.lowStockCount}
            </p>
          </div>
          <div className="border border-stone-200 bg-white rounded-xl p-4">
            <p className="text-xs text-stone-500">Out of Stock</p>
            <p className="text-xl font-bold text-red-700 mt-1 tabular-nums">
              {summary.outOfStockCount}
            </p>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('stock')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'stock' ? 'bg-white text-brand-charcoal shadow-xs' : 'text-stone-600'
              }`}
            >
              Stock Levels
            </button>
            <button
              type="button"
              onClick={() => setTab('transfers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'transfers' ? 'bg-white text-brand-charcoal shadow-xs' : 'text-stone-600'
              }`}
            >
              Transfers ({transfers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'ledger' ? 'bg-white text-brand-charcoal shadow-xs' : 'text-stone-600'
              }`}
            >
              Movement Ledger
            </button>
          </div>

          {tab === 'stock' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter product or SKU..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                  className="rounded border-stone-300"
                />
                <span>Low stock only</span>
              </label>
            </div>
          )}
        </div>

        {/* Stock Adjustment Panel */}
        {adjustItem && canManageInv && (
          <section className="border border-brand-coffee/40 bg-white rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-brand-charcoal">
              Adjust Stock: {adjustItem.name} · {adjustItem.cafe.name} (Current: {adjustItem.stockQuantity})
            </h2>
            <form onSubmit={handleAdjustStock} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Quantity Delta (+ add, - deduct)
                </label>
                <input
                  type="number"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Reason</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Weekly roast delivery or cycle count"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustItem(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  {adjusting ? 'Saving...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Create Transfer Form */}
        {showTransferForm && canManageInv && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Request Inter-Branch Stock Transfer
            </h2>
            <form onSubmit={handleCreateTransfer} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Source Branch *</label>
                <select
                  value={sourceCafeId}
                  onChange={(e) => {
                    setSourceCafeId(e.target.value);
                    setTransferProductId('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Destination Branch *</label>
                <select
                  value={destCafeId}
                  onChange={(e) => setDestCafeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Product at Source *</label>
                <select
                  required
                  value={transferProductId}
                  onChange={(e) => setTransferProductId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Select source product with available stock...</option>
                  {sourceProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Available: {p.availableQuantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Quantity *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-stone-700">Transfer Notes</label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Optional dispatch instructions"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTransferForm(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTransfer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {creatingTransfer ? 'Submitting...' : 'Submit Transfer Request'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Tab View */}
        {loading ? (
          <div className="p-10 text-center text-sm text-stone-500 border border-stone-200 bg-white rounded-xl">
            Loading inventory workspace...
          </div>
        ) : tab === 'stock' ? (
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {items.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Package className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p className="text-sm text-stone-600">No inventory SKUs match your current scope.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4 text-right">On Hand</th>
                      <th className="py-3 px-4 text-right">Reserved</th>
                      <th className="py-3 px-4 text-right">Available</th>
                      <th className="py-3 px-4">Alert State</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4 font-medium text-brand-charcoal">
                          {item.cafe.name}
                        </td>
                        <td className="py-3 px-4 font-medium text-stone-800">{item.name}</td>
                        <td className="py-3 px-4 font-mono text-stone-600">{item.sku || '—'}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {item.stockQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-stone-500">
                          {item.reservedQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {item.availableQuantity}
                        </td>
                        <td className="py-3 px-4">
                          {item.isOutOfStock ? (
                            <span className="text-red-700 font-semibold">Out of Stock</span>
                          ) : item.isLowStock ? (
                            <span className="text-amber-700 font-semibold">
                              Low Stock (&le; {item.lowStockThreshold})
                            </span>
                          ) : (
                            <span className="text-emerald-700">Nominal</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canManageInv ? (
                            <button
                              type="button"
                              onClick={() => setAdjustItem(item)}
                              className="text-brand-coffee hover:underline font-medium whitespace-nowrap"
                            >
                              Adjust Stock
                            </button>
                          ) : (
                            <span className="text-stone-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : tab === 'transfers' ? (
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {transfers.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <ArrowRightLeft className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p className="text-sm text-stone-600">No inter-branch inventory transfers recorded yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                      <th className="py-3 px-4">Transfer #</th>
                      <th className="py-3 px-4">Route</th>
                      <th className="py-3 px-4">Items</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {transfers.map((trf) => (
                      <tr key={trf.id}>
                        <td className="py-3.5 px-4 font-mono font-semibold text-brand-charcoal">
                          {trf.transferNumber}
                          <div className="text-[11px] font-sans font-normal text-stone-500">
                            {new Date(trf.requestedAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-medium text-brand-charcoal">
                            {trf.sourceCafe.name}
                          </span>{' '}
                          &rarr;{' '}
                          <span className="font-medium text-brand-charcoal">
                            {trf.destinationCafe.name}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          {trf.items
                            .map((i) => `${i.productNameSnapshot} × ${i.requestedQuantity}`)
                            .join(', ')}
                        </td>
                        <td className="py-3.5 px-4 font-semibold">
                          <span
                            className={
                              trf.status === 'RECEIVED'
                                ? 'text-emerald-700'
                                : trf.status === 'IN_TRANSIT'
                                ? 'text-brand-coffee'
                                : trf.status === 'REJECTED' || trf.status === 'CANCELLED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }
                          >
                            {trf.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            {trf.status === 'REQUESTED' && canApproveTrf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => runTransferAction(trf.id, 'approve')}
                                  className="px-2.5 py-1 bg-brand-coffee text-white rounded font-medium"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => runTransferAction(trf.id, 'reject')}
                                  className="px-2.5 py-1 border border-red-300 text-red-700 rounded font-medium"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {trf.status === 'APPROVED' && canManageInv && (
                              <button
                                type="button"
                                onClick={() => runTransferAction(trf.id, 'dispatch')}
                                className="px-2.5 py-1 bg-brand-charcoal text-white rounded font-medium"
                              >
                                Dispatch Stock
                              </button>
                            )}
                            {trf.status === 'IN_TRANSIT' && canManageInv && (
                              <button
                                type="button"
                                onClick={() => runTransferAction(trf.id, 'receive')}
                                className="px-2.5 py-1 bg-emerald-700 text-white rounded font-medium"
                              >
                                Confirm Receipt
                              </button>
                            )}
                            {(trf.status === 'REQUESTED' || trf.status === 'APPROVED') &&
                              canManageInv && (
                                <button
                                  type="button"
                                  onClick={() => runTransferAction(trf.id, 'cancel')}
                                  className="px-2.5 py-1 border border-stone-300 text-stone-700 rounded font-medium"
                                >
                                  Cancel
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Branch</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Delta</th>
                    <th className="py-3 px-4 text-right">Before &rarr; After</th>
                    <th className="py-3 px-4">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-4 tabular-nums text-stone-500">
                        {new Date(tx.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-brand-charcoal">{tx.cafe.name}</td>
                      <td className="py-2.5 px-4">{tx.product.name}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px]">{tx.type}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          tx.quantity > 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {tx.quantity > 0 ? `+${tx.quantity}` : tx.quantity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {tx.quantityBefore} &rarr; {tx.quantityAfter}
                      </td>
                      <td className="py-2.5 px-4 text-stone-600">{tx.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </OrganizationShell>
  );
}
