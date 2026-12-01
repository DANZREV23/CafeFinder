import React, { useCallback, useEffect, useState } from 'react';
import { Layers, Lock, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type { OrgCatalogBranchConfig, OrgCatalogProduct } from '@/types/organization';
import { formatMoney } from '@/services/biAnalyticsService';

export default function OrganizationProductsPage() {
  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const [catalog, setCatalog] = useState<OrgCatalogProduct[]>([]);
  const [loading, setLoading] = useState(false);

  // Create catalog item
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [baseSku, setBaseSku] = useState('');
  const [defaultPrice, setDefaultPrice] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [shortDescription, setShortDescription] = useState('');
  const [assignBranchIds, setAssignBranchIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Catalog edit & sync
  const [editingCatalog, setEditingCatalog] = useState<OrgCatalogProduct | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editName, setEditName] = useState('');
  const [syncOnSave, setSyncOnSave] = useState(true);

  // Assign modal/inline
  const [assigningItem, setAssigningItem] = useState<OrgCatalogProduct | null>(null);
  const [targetAssignBranches, setTargetAssignBranches] = useState<string[]>([]);

  // Branch override editor
  const [overrideConfig, setOverrideConfig] = useState<OrgCatalogBranchConfig | null>(null);
  const [useCustomPrice, setUseCustomPrice] = useState(false);
  const [overridePrice, setOverridePrice] = useState('');
  const [useCustomSku, setUseCustomSku] = useState(false);
  const [overrideSku, setOverrideSku] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [lockFromCatalogSync, setLockFromCatalogSync] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);

  const loadCatalog = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const data = await organizationService.listCatalog(activeOrg.id);
      setCatalog(data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    const numPrice = Number(defaultPrice);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      toast.error('Enter a valid non-negative default price.');
      return;
    }
    try {
      setCreating(true);
      await organizationService.createCatalogProduct(activeOrg.id, {
        name: name.trim(),
        categoryName: categoryName.trim() || undefined,
        baseSku: baseSku.trim() || undefined,
        defaultPrice: numPrice,
        defaultLowStockThreshold: Math.max(0, Number(lowStockThreshold) || 5),
        shortDescription: shortDescription.trim() || undefined,
        assignToBranchIds: assignBranchIds,
      });
      toast.success(`Created catalog product "${name.trim()}".`);
      setName('');
      setCategoryName('');
      setBaseSku('');
      setDefaultPrice('');
      setShortDescription('');
      setAssignBranchIds([]);
      setShowCreate(false);
      await loadCatalog();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create catalog product');
    } finally {
      setCreating(false);
    }
  };

  const openEditCatalog = (cp: OrgCatalogProduct) => {
    setEditingCatalog(cp);
    setEditName(cp.name);
    setEditPrice(String(cp.defaultPrice));
    setSyncOnSave(true);
  };

  const handleUpdateCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !editingCatalog) return;
    try {
      await organizationService.updateCatalogProduct(activeOrg.id, editingCatalog.id, {
        name: editName.trim(),
        defaultPrice: Number(editPrice),
        syncToBranches: syncOnSave,
      });
      toast.success(
        syncOnSave
          ? 'Updated catalog and synced unlocked branch fields (overrides preserved).'
          : 'Updated catalog product.'
      );
      setEditingCatalog(null);
      await loadCatalog();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update catalog product');
    }
  };

  const openAssignBranches = (cp: OrgCatalogProduct) => {
    setAssigningItem(cp);
    const existing = cp.branchConfigs.map((b) => b.cafeId);
    setTargetAssignBranches(
      accessibleBranches
        .map((b) => b.id)
        .filter((id) => !existing.includes(id))
    );
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !assigningItem || targetAssignBranches.length === 0) return;
    try {
      await organizationService.assignCatalogToBranches(
        activeOrg.id,
        assigningItem.id,
        targetAssignBranches
      );
      toast.success(`Assigned "${assigningItem.name}" to ${targetAssignBranches.length} branch(es).`);
      setAssigningItem(null);
      await loadCatalog();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to assign product to branches');
    }
  };

  const openOverrideEditor = (cfg: OrgCatalogBranchConfig) => {
    setOverrideConfig(cfg);
    setUseCustomPrice(cfg.useCustomPrice);
    setOverridePrice(
      cfg.overridePrice !== null
        ? String(cfg.overridePrice)
        : String(cfg.cafeProduct?.price ?? '')
    );
    setUseCustomSku(cfg.useCustomSku);
    setOverrideSku(cfg.overrideSku ?? cfg.cafeProduct?.sku ?? '');
    setIsAvailable(cfg.isAvailable);
    setLockFromCatalogSync(cfg.lockFromCatalogSync);
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !overrideConfig) return;
    try {
      setSavingOverride(true);
      await organizationService.updateBranchProductOverride(
        activeOrg.id,
        overrideConfig.cafeId,
        overrideConfig.cafeProductId,
        {
          isAvailable,
          useCustomPrice,
          overridePrice: useCustomPrice ? Number(overridePrice) : null,
          useCustomSku,
          overrideSku: useCustomSku ? overrideSku.trim() : null,
          lockFromCatalogSync,
        }
      );
      toast.success(`Saved branch overrides for ${overrideConfig.cafe.name}.`);
      setOverrideConfig(null);
      await loadCatalog();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save branch overrides');
    } finally {
      setSavingOverride(false);
    }
  };

  const canManageCatalog = can('MANAGE_CATALOG');
  const canManageBranchProducts = can('MANAGE_BRANCH_PRODUCTS');

  return (
    <OrganizationShell
      title="Shared Product Catalog & Branch Overrides"
      subtitle="Define reusable organization products and assign them to branches. Branch-level prices, SKUs, and availability remain safely isolated during catalog updates."
      headerActions={
        canManageCatalog ? (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Catalog Product
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {showCreate && canManageCatalog && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Create Organization Catalog Product
            </h2>
            <form onSubmit={handleCreateProduct} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Product Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="House Espresso Blend 250g"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Category</label>
                <input
                  type="text"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="Whole Bean Coffee"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Base SKU</label>
                <input
                  type="text"
                  value={baseSku}
                  onChange={(e) => setBaseSku(e.target.value)}
                  placeholder="HRG-ESP-250"
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Default Price ({activeOrg?.defaultCurrency || 'PHP'}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={defaultPrice}
                  onChange={(e) => setDefaultPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Low Stock Threshold</label>
                <input
                  type="number"
                  min="0"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Short Description</label>
                <input
                  type="text"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Roasted weekly at flagship roastery"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>

              {accessibleBranches.length > 0 && (
                <div className="md:col-span-3 space-y-1.5">
                  <p className="text-xs font-medium text-stone-700">Assign to Branches Now</p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {accessibleBranches.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center gap-2 p-2.5 border border-stone-200 rounded-lg text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={assignBranchIds.includes(b.id)}
                          onChange={() =>
                            setAssignBranchIds((prev) =>
                              prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                            )
                          }
                          className="rounded border-stone-300"
                        />
                        <span className="truncate font-medium">{b.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  {creating ? 'Creating...' : 'Create Product'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Catalog Update + Sync Modal/Panel */}
        {editingCatalog && (
          <section className="border border-brand-coffee/40 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Edit Shared Catalog Product: {editingCatalog.name}
            </h2>
            <form onSubmit={handleUpdateCatalog} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Catalog Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Default Price</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncOnSave}
                    onChange={(e) => setSyncOnSave(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>
                    Sync unlocked fields to assigned branches (preserves branch custom prices, custom SKUs, and locked configs)
                  </span>
                </label>
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCatalog(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Save &amp; Sync
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Assign to Branches Panel */}
        {assigningItem && (
          <section className="border border-stone-300 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Assign &ldquo;{assigningItem.name}&rdquo; to Branches
            </h2>
            <form onSubmit={handleAssignSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {accessibleBranches.map((b) => {
                  const alreadyAssigned = assigningItem.branchConfigs.some((c) => c.cafeId === b.id);
                  return (
                    <label
                      key={b.id}
                      className={`flex items-center gap-2 p-2.5 border rounded-lg text-xs ${
                        alreadyAssigned
                          ? 'border-stone-200 bg-stone-50 text-stone-400 cursor-not-allowed'
                          : 'border-stone-200 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={alreadyAssigned}
                        checked={alreadyAssigned || targetAssignBranches.includes(b.id)}
                        onChange={() =>
                          setTargetAssignBranches((prev) =>
                            prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                          )
                        }
                        className="rounded border-stone-300"
                      />
                      <span className="truncate">
                        {b.name} {alreadyAssigned ? '(Assigned)' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssigningItem(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={targetAssignBranches.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee disabled:opacity-50 rounded-lg"
                >
                  Assign Selected Branches
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Branch Product Override Editor */}
        {overrideConfig && (
          <section className="border border-brand-coffee/40 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Branch Override · {overrideConfig.cafe.name}
            </h2>
            <form onSubmit={handleSaveOverride} className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2 p-3 border border-stone-200 rounded-lg">
                <label className="inline-flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomPrice}
                    onChange={(e) => setUseCustomPrice(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Override Branch Price</span>
                </label>
                {useCustomPrice && (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={overridePrice}
                    onChange={(e) => setOverridePrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                  />
                )}
              </div>

              <div className="space-y-2 p-3 border border-stone-200 rounded-lg">
                <label className="inline-flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomSku}
                    onChange={(e) => setUseCustomSku(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Override Branch SKU</span>
                </label>
                {useCustomSku && (
                  <input
                    type="text"
                    value={overrideSku}
                    onChange={(e) => setOverrideSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                  />
                )}
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center gap-6">
                <label className="inline-flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Available &amp; Published at This Branch</span>
                </label>

                <label className="inline-flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockFromCatalogSync}
                    onChange={(e) => setLockFromCatalogSync(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Lock all fields from future catalog syncs</span>
                </label>
              </div>

              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverrideConfig(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOverride}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  {savingOverride ? 'Saving...' : 'Save Branch Override'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Catalog List */}
        {loading ? (
          <div className="p-10 text-center text-sm text-stone-500 border border-stone-200 bg-white rounded-xl">
            Loading shared catalog...
          </div>
        ) : catalog.length === 0 ? (
          <div className="p-12 text-center border border-stone-200 bg-white rounded-xl space-y-3">
            <Layers className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
            <p className="text-sm text-stone-600">No shared catalog products defined yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {catalog.map((cp) => {
              const visibleConfigs =
                selectedBranchId === 'ALL'
                  ? cp.branchConfigs
                  : cp.branchConfigs.filter((bc) => bc.cafeId === selectedBranchId);

              return (
                <section key={cp.id} className="border border-stone-200 bg-white rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-charcoal">{cp.name}</h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        SKU: <span className="font-mono">{cp.baseSku || '—'}</span> · Default Price:{' '}
                        <span className="font-mono tabular-nums font-medium text-brand-charcoal">
                          {formatMoney(cp.defaultPrice, cp.defaultCurrency)}
                        </span>
                        {cp.categoryName ? ` · ${cp.categoryName}` : ''} · Assigned to{' '}
                        <span className="tabular-nums">{cp.branchConfigs.length}</span> branch(es)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canManageBranchProducts && (
                        <button
                          type="button"
                          onClick={() => openAssignBranches(cp)}
                          className="px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg hover:border-brand-coffee whitespace-nowrap"
                        >
                          Assign Branches
                        </button>
                      )}
                      {canManageCatalog && (
                        <button
                          type="button"
                          onClick={() => openEditCatalog(cp)}
                          className="px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg hover:border-brand-coffee whitespace-nowrap"
                        >
                          Edit &amp; Sync
                        </button>
                      )}
                    </div>
                  </div>

                  {visibleConfigs.length > 0 && (
                    <div className="overflow-x-auto border border-stone-200 rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                            <th className="py-2.5 px-3">Branch</th>
                            <th className="py-2.5 px-3">Effective Price</th>
                            <th className="py-2.5 px-3">Effective SKU</th>
                            <th className="py-2.5 px-3 text-right">Stock / Reserved</th>
                            <th className="py-2.5 px-3">State</th>
                            <th className="py-2.5 px-3 text-right">Override</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200">
                          {visibleConfigs.map((cfg) => (
                            <tr key={cfg.id}>
                              <td className="py-2.5 px-3 font-medium text-brand-charcoal">
                                {cfg.cafe.name}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums">
                                {formatMoney(
                                  cfg.cafeProduct?.price ?? cp.defaultPrice,
                                  cp.defaultCurrency
                                )}
                                {cfg.useCustomPrice && (
                                  <span className="text-[11px] text-brand-coffee ml-1.5">
                                    (Custom)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono">
                                {cfg.cafeProduct?.sku || cp.baseSku || '—'}
                                {cfg.useCustomSku && (
                                  <span className="text-[11px] text-brand-coffee ml-1.5">
                                    (Custom)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {cfg.cafeProduct?.stockQuantity ?? 0} /{' '}
                                {cfg.cafeProduct?.reservedQuantity ?? 0}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={
                                    cfg.isAvailable ? 'text-emerald-700 font-medium' : 'text-stone-500'
                                  }
                                >
                                  {cfg.isAvailable ? 'Available' : 'Hidden'}
                                </span>
                                {cfg.lockFromCatalogSync && (
                                  <Lock
                                    className="w-3 h-3 inline-block ml-1.5 text-stone-500"
                                    aria-label="Locked from catalog sync"
                                  />
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {canManageBranchProducts ? (
                                  <button
                                    type="button"
                                    onClick={() => openOverrideEditor(cfg)}
                                    className="inline-flex items-center gap-1 text-brand-coffee hover:underline font-medium"
                                  >
                                    <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                                    Configure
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
              );
            })}
          </div>
        )}
      </div>
    </OrganizationShell>
  );
}
