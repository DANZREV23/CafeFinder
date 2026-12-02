import React, { useCallback, useEffect, useState } from 'react';
import { History, Layers, Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import {
  EmptyStateBox,
  ProcurementSubnav,
  formatMoney,
} from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import { procurementService } from '@/services/procurementService';
import type { ConsolidatedInventoryItem, OrgCatalogProduct } from '@/types/organization';
import type {
  SupplierPriceComparisonGroup,
  SupplierProductItem,
  SupplierSummary,
} from '@/types/procurement';

export default function ProcurementCatalogPage() {
  const { activeOrg, can } = useOrganization();
  const canManage = can('MANAGE_SUPPLIER_CATALOG') && activeOrg?.status !== 'SUSPENDED';

  const [tab, setTab] = useState<'catalog' | 'compare'>('catalog');
  const [items, setItems] = useState<SupplierProductItem[]>([]);
  const [comparisons, setComparisons] = useState<SupplierPriceComparisonGroup[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [branchProducts, setBranchProducts] = useState<ConsolidatedInventoryItem[]>([]);
  const [orgCatalog, setOrgCatalog] = useState<OrgCatalogProduct[]>([]);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [loading, setLoading] = useState(false);

  // Create modal
  const [showAdd, setShowAdd] = useState(false);
  const [newSupplierId, setNewSupplierId] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newUom, setNewUom] = useState('KG');
  const [newPrice, setNewPrice] = useState('450');
  const [newCurrency, setNewCurrency] = useState('PHP');
  const [newMoq, setNewMoq] = useState('1');
  const [newLeadTime, setNewLeadTime] = useState('3');
  const [newCafeProductId, setNewCafeProductId] = useState('');
  const [newOrgCatalogId, setNewOrgCatalogId] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  // Price edit modal
  const [editingItem, setEditingItem] = useState<SupplierProductItem | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editMoq, setEditMoq] = useState('1');
  const [editLead, setEditLead] = useState('3');
  const [editReason, setEditReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [spList, cmpList, supList, invRes, orgCatList] = await Promise.all([
        procurementService.listSupplierProducts(activeOrg.id, {
          supplierId: supplierFilter || undefined,
          search: search.trim() || undefined,
        }),
        procurementService.compareSupplierPrices(activeOrg.id, {
          search: search.trim() || undefined,
        }),
        procurementService.listSuppliers(activeOrg.id, { includeArchived: false }),
        organizationService.getInventory(activeOrg.id),
        organizationService.listCatalog(activeOrg.id),
      ]);
      setItems(spList);
      setComparisons(cmpList);
      setSuppliers(supList);
      setBranchProducts(invRes.items);
      setOrgCatalog(orgCatList);
      if (supList.length > 0 && !newSupplierId) {
        setNewSupplierId(supList[0].id);
        setNewCurrency(supList[0].currency);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load supplier catalog');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, supplierFilter, search, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canManage) return;
    const price = Number(newPrice);
    if (Number.isNaN(price) || price < 0) {
      toast.error('Enter a valid non-negative purchase unit price.');
      return;
    }
    try {
      setSavingNew(true);
      await procurementService.createSupplierProduct(activeOrg.id, {
        supplierId: newSupplierId,
        cafeProductId: newCafeProductId || null,
        orgCatalogProductId: newOrgCatalogId || null,
        supplierProductCode: newCode.trim(),
        supplierProductName: newName.trim(),
        description: newDesc.trim() || undefined,
        unitOfMeasure: newUom.trim().toUpperCase() || 'UNIT',
        purchaseUnitPrice: price,
        currency: newCurrency.trim().toUpperCase(),
        minimumOrderQuantity: Math.max(1, parseInt(newMoq, 10) || 1),
        leadTimeDays: Math.max(0, parseInt(newLeadTime, 10) || 0),
      });
      toast.success('Supplier product added. Customer retail selling prices remain unchanged.');
      setShowAdd(false);
      setNewCode('');
      setNewName('');
      setNewDesc('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add supplier product');
    } finally {
      setSavingNew(false);
    }
  };

  const openPriceModal = (sp: SupplierProductItem) => {
    setEditingItem(sp);
    setEditPrice(String(sp.purchaseUnitPrice));
    setEditMoq(String(sp.minimumOrderQuantity));
    setEditLead(String(sp.leadTimeDays));
    setEditReason('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !editingItem || !canManage) return;
    const nextPrice = Number(editPrice);
    if (Number.isNaN(nextPrice) || nextPrice < 0) {
      toast.error('Enter a valid purchase unit price.');
      return;
    }
    try {
      setSavingEdit(true);
      await procurementService.updateSupplierProduct(activeOrg.id, editingItem.id, {
        purchaseUnitPrice: nextPrice,
        minimumOrderQuantity: Math.max(1, parseInt(editMoq, 10) || 1),
        leadTimeDays: Math.max(0, parseInt(editLead, 10) || 0),
        priceChangeReason: editReason.trim() || undefined,
      });
      toast.success('Supplier product price updated and logged in price history.');
      setEditingItem(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update supplier product');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <OrganizationShell
      title="Supplier Product Catalog & Price Comparison"
      subtitle="Manage vendor SKUs, purchase prices (isolated from retail selling prices), MOQs, lead times, and historical quotes."
      hideBranchSelector
      headerActions={
        canManage ? (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Supplier Item
          </button>
        ) : undefined
      }
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Procurement catalog access requires VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                  tab === 'catalog'
                    ? 'bg-brand-charcoal text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Supplier Catalog ({items.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('compare')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                  tab === 'compare'
                    ? 'bg-brand-charcoal text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Compare Supplier Prices ({comparisons.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU or product..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              {tab === 'catalog' && (
                <select
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">All Suppliers</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {loading && items.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Loading supplier catalog...
            </div>
          ) : tab === 'catalog' ? (
            items.length === 0 ? (
              <EmptyStateBox
                title="No supplier products configured"
                description="Link vendor SKUs, purchase unit prices, MOQs, and lead times to streamline purchase order creation."
              />
            ) : (
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Supplier Product</th>
                        <th className="px-4 py-3 font-semibold">Supplier</th>
                        <th className="px-4 py-3 font-semibold">Linked CafeFinder Product</th>
                        <th className="px-4 py-3 font-semibold text-right">Purchase Price</th>
                        <th className="px-4 py-3 font-semibold text-right">MOQ / Lead</th>
                        <th className="px-4 py-3 font-semibold">Price History</th>
                        <th className="px-4 py-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {items.map((sp) => (
                        <tr key={sp.id} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-brand-charcoal">{sp.supplierProductName}</div>
                            <div className="text-[11px] font-mono text-stone-500">
                              {sp.supplierProductCode} · {sp.unitOfMeasure}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-700">
                            {sp.supplier?.companyName || '—'}
                          </td>
                          <td className="px-4 py-3 text-stone-600">
                            {sp.cafeProduct ? (
                              <div>
                                <div>{sp.cafeProduct.name}</div>
                                <div className="text-[11px] text-stone-500">
                                  {sp.cafeProduct.cafe?.name} · Retail:{' '}
                                  {formatMoney(sp.cafeProduct.price, sp.cafeProduct.currency || 'PHP')}
                                </div>
                              </div>
                            ) : sp.orgCatalogProduct ? (
                              <div>
                                <div>{sp.orgCatalogProduct.name} (Org Catalog)</div>
                                <div className="text-[11px] text-stone-500">
                                  Default Retail:{' '}
                                  {formatMoney(
                                    sp.orgCatalogProduct.defaultPrice,
                                    sp.orgCatalogProduct.defaultCurrency || 'PHP'
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="text-stone-400">Unlinked supply item</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-brand-charcoal">
                            {formatMoney(sp.purchaseUnitPrice, sp.currency)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-stone-600">
                            MOQ {sp.minimumOrderQuantity} · {sp.leadTimeDays}d
                          </td>
                          <td className="px-4 py-3">
                            {sp.priceHistory && sp.priceHistory.length > 0 ? (
                              <div className="text-[11px] text-stone-500 flex items-center gap-1">
                                <History className="w-3 h-3 text-stone-400 shrink-0" />
                                <span>
                                  {sp.priceHistory.length} change(s) · Latest:{' '}
                                  {formatMoney(sp.priceHistory[0].newPrice, sp.priceHistory[0].currency)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-stone-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => openPriceModal(sp)}
                                className="text-xs font-medium text-brand-coffee hover:underline cursor-pointer"
                              >
                                Update Price
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : comparisons.length === 0 ? (
            <EmptyStateBox
              title="No active supplier quotes to compare"
              description="Add offers from suppliers linked to your products to compare unit purchase cost and lead times."
            />
          ) : (
            <div className="space-y-4">
              {comparisons.map((grp) => (
                <div key={grp.comparisonKey} className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-brand-coffee" />
                      <span className="text-xs font-semibold text-brand-charcoal">{grp.productLabel}</span>
                    </div>
                    {grp.retailReferencePrice !== null && (
                      <span className="text-[11px] text-stone-500 tabular-nums">
                        Reference Retail Price: {formatMoney(grp.retailReferencePrice, grp.offers[0]?.currency || 'PHP')}
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-stone-200 text-stone-500 text-[10px] uppercase">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Supplier</th>
                          <th className="px-4 py-2.5 font-semibold">Vendor SKU</th>
                          <th className="px-4 py-2.5 font-semibold">Terms</th>
                          <th className="px-4 py-2.5 font-semibold text-right">MOQ</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Lead Time</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Unit Purchase Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {grp.offers.map((o) => (
                          <tr key={o.supplierProductId}>
                            <td className="px-4 py-2.5 font-medium text-brand-charcoal">
                              {o.supplierName}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-stone-600">{o.supplierProductCode}</td>
                            <td className="px-4 py-2.5 font-mono text-stone-600">{o.paymentTerms}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{o.minimumOrderQuantity}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{o.leadTimeDays} days</td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                              <span className={o.isLowestPriceInCurrency ? 'text-emerald-700' : 'text-brand-charcoal'}>
                                {formatMoney(o.purchaseUnitPrice, o.currency)} / {o.unitOfMeasure}
                              </span>
                              {o.isLowestPriceInCurrency && (
                                <span className="ml-2 text-[10px] font-medium text-emerald-700">
                                  Lowest in {o.currency}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Supplier Product Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">Add Supplier Product</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-xs text-stone-500 hover:text-brand-charcoal cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Supplier *</label>
                  <select
                    required
                    value={newSupplierId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setNewSupplierId(id);
                      const sup = suppliers.find((s) => s.id === id);
                      if (sup) setNewCurrency(sup.currency);
                    }}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers
                      .filter((s) => s.status !== 'ARCHIVED')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.companyName} ({s.currency})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Vendor SKU Code *</label>
                  <input
                    type="text"
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SUP-BEANS-1KG"
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-stone-700 mb-1">Supplier Product Name *</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Benguet Arabica Whole Bean (1kg Bag)"
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Link Branch Product</label>
                  <select
                    value={newCafeProductId}
                    onChange={(e) => setNewCafeProductId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Optional branch product...</option>
                    {branchProducts.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.name} — {bp.cafe.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Link Org Catalog Product</label>
                  <select
                    value={newOrgCatalogId}
                    onChange={(e) => setNewOrgCatalogId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Optional org template...</option>
                    {orgCatalog.map((oc) => (
                      <option key={oc.id} value={oc.id}>
                        {oc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Purchase Unit Price *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Currency</label>
                    <input
                      type="text"
                      maxLength={3}
                      value={newCurrency}
                      onChange={(e) => setNewCurrency(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">UoM</label>
                    <input
                      type="text"
                      value={newUom}
                      onChange={(e) => setNewUom(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Minimum Order Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={newMoq}
                    onChange={(e) => setNewMoq(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min={0}
                    value={newLeadTime}
                    onChange={(e) => setNewLeadTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  {savingNew ? 'Saving...' : 'Add Supplier Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Price Update Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">
                Update Purchase Terms: {editingItem.supplierProductName}
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-xs text-stone-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-[11px] text-stone-500">
              Updating supplier purchase prices records a price history snapshot and never modifies customer retail selling prices.
            </p>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Purchase Unit Price ({editingItem.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">MOQ</label>
                  <input
                    type="number"
                    min={1}
                    value={editMoq}
                    onChange={(e) => setEditMoq(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min={0}
                    value={editLead}
                    onChange={(e) => setEditLead(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Reason for Price Change</label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Q4 green bean contract rate"
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Price'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
