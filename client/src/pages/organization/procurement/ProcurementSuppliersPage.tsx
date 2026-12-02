import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Building2, Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import {
  EmptyStateBox,
  ProcurementSubnav,
  StatusLabel,
  formatMoney,
} from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type {
  DuplicateSupplierWarning,
  SupplierStatus,
  SupplierSummary,
} from '@/types/procurement';

export default function ProcurementSuppliersPage() {
  const { activeOrg, can } = useOrganization();
  const canManage = can('MANAGE_SUPPLIERS') && activeOrg?.status !== 'SUSPENDED';

  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<SupplierStatus | 'ALL'>('ALL');
  const [includeArchived, setIncludeArchived] = useState(false);

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [supplierCode, setSupplierCode] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('Philippines');
  const [taxId, setTaxId] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');
  const [currency, setCurrency] = useState('PHP');
  const [notes, setNotes] = useState('');
  const [dupWarnings, setDupWarnings] = useState<DuplicateSupplierWarning[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (activeOrg?.policy?.procurementDefaultCurrency) {
      setCurrency(activeOrg.policy.procurementDefaultCurrency);
    } else if (activeOrg?.defaultCurrency) {
      setCurrency(activeOrg.defaultCurrency);
    }
  }, [activeOrg?.id, activeOrg?.policy?.procurementDefaultCurrency, activeOrg?.defaultCurrency]);

  const loadSuppliers = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const data = await procurementService.listSuppliers(activeOrg.id, {
        search: search.trim() || undefined,
        status: statusFilter,
        includeArchived,
      });
      setSuppliers(data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, search, statusFilter, includeArchived, can]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  // Live non-blocking duplicate warning check
  useEffect(() => {
    if (!showCreateModal || !activeOrg) {
      setDupWarnings([]);
      return;
    }
    const cleanName = companyName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    if (!cleanName && !cleanEmail && !cleanPhone) {
      setDupWarnings([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await procurementService.checkDuplicateSuppliers(activeOrg.id, {
          companyName: cleanName || undefined,
          email: cleanEmail || undefined,
          phone: cleanPhone || undefined,
        });
        setDupWarnings(res.warnings);
      } catch {
        setDupWarnings([]);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [showCreateModal, activeOrg?.id, companyName, email, phone]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canManage) return;
    if (companyName.trim().length < 2) {
      toast.error('Company name must be at least 2 characters.');
      return;
    }
    try {
      setCreating(true);
      const result = await procurementService.createSupplier(activeOrg.id, {
        supplierCode: supplierCode.trim() || undefined,
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        website: website.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        region: region.trim() || undefined,
        country: country.trim() || 'Philippines',
        taxIdentificationNumber: taxId.trim() || undefined,
        paymentTerms: paymentTerms.trim() || 'NET_30',
        currency: currency.trim().toUpperCase() || 'PHP',
        notes: notes.trim() || undefined,
      });

      toast.success(
        result.duplicateWarnings.length > 0
          ? `Supplier "${result.supplier.companyName}" created (similar supplier records detected).`
          : `Supplier "${result.supplier.companyName}" added.`
      );
      setShowCreateModal(false);
      setCompanyName('');
      setSupplierCode('');
      setContactPerson('');
      setEmail('');
      setPhone('');
      setWebsite('');
      setAddress('');
      setCity('');
      setRegion('');
      setTaxId('');
      setNotes('');
      await loadSuppliers();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create supplier');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (sup: SupplierSummary, nextStatus: SupplierStatus) => {
    if (!activeOrg || !canManage) return;
    try {
      await procurementService.updateSupplierStatus(activeOrg.id, sup.id, nextStatus);
      toast.success(`Supplier "${sup.companyName}" marked as ${nextStatus}.`);
      await loadSuppliers();
    } catch (err: any) {
      toast.error(err?.message || 'Status update failed');
    }
  };

  return (
    <OrganizationShell
      title="Supplier Directory"
      subtitle="Maintain organization-approved vendors, payment terms, currencies, and historical performance."
      hideBranchSelector
      headerActions={
        canManage ? (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Supplier
          </button>
        ) : undefined
      }
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Procurement supplier access requires VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[240px] flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search supplier name, code, contact, city..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as SupplierStatus | 'ALL')}
                className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="ARCHIVED">Archived</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="rounded border-stone-300 text-brand-coffee"
                />
                Include Archived
              </label>
            </div>
            <div className="text-xs text-stone-500 tabular-nums">
              {suppliers.length} supplier{suppliers.length === 1 ? '' : 's'}
            </div>
          </div>

          {/* Directory Table */}
          {loading && suppliers.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Loading suppliers...
            </div>
          ) : suppliers.length === 0 ? (
            <EmptyStateBox
              title="No suppliers found"
              description="Add roasted bean vendors, packaging partners, and milk suppliers to start generating purchase orders."
            />
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Supplier</th>
                      <th className="px-4 py-3 font-semibold">Contact &amp; Location</th>
                      <th className="px-4 py-3 font-semibold">Terms / Currency</th>
                      <th className="px-4 py-3 font-semibold text-right">Catalog Items</th>
                      <th className="px-4 py-3 font-semibold text-right">Outstanding POs</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {suppliers.map((sup) => (
                      <tr key={sup.id} className="hover:bg-stone-50/60">
                        <td className="px-4 py-3">
                          <Link
                            to={`/organization/procurement/suppliers/${sup.id}`}
                            className="font-semibold text-brand-coffee hover:underline flex items-center gap-1.5"
                          >
                            <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{sup.companyName}</span>
                          </Link>
                          <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                            {sup.supplierCode}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-stone-600">
                          <div>{sup.contactPerson || '—'}</div>
                          <div className="text-[11px] text-stone-500">
                            {[sup.email, sup.phone, sup.city].filter(Boolean).join(' · ') || 'No contact info'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-stone-700 font-mono">
                          {sup.paymentTerms} · {sup.currency}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-stone-700">
                          {sup.activeCatalogCount}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {sup.outstandingCount > 0 ? (
                            <div>
                              <div className="font-medium text-brand-charcoal">{sup.outstandingCount} open</div>
                              {Object.entries(sup.outstandingByCurrency).map(([cur, info]) => (
                                <div key={cur} className="text-[11px] text-stone-500">
                                  {formatMoney(info.amount, cur)}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-stone-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusLabel status={sup.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          <Link
                            to={`/organization/procurement/suppliers/${sup.id}`}
                            className="text-xs font-medium text-brand-coffee hover:underline"
                          >
                            Details
                          </Link>
                          {canManage && sup.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(sup, 'INACTIVE')}
                              className="text-xs text-stone-600 hover:text-brand-charcoal cursor-pointer"
                            >
                              Deactivate
                            </button>
                          )}
                          {canManage && (sup.status === 'INACTIVE' || sup.status === 'SUSPENDED') && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(sup, 'ACTIVE')}
                              className="text-xs text-emerald-700 hover:underline cursor-pointer"
                            >
                              Activate
                            </button>
                          )}
                          {canManage && sup.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(sup, 'ARCHIVED')}
                              className="text-xs text-red-700 hover:underline cursor-pointer"
                            >
                              Archive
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

      {/* Create Supplier Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">Add Organization Supplier</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-xs text-stone-500 hover:text-brand-charcoal cursor-pointer"
              >
                Close
              </button>
            </div>

            {dupWarnings.length > 0 && (
              <div className="border border-amber-300 bg-amber-50 rounded-lg p-3 text-xs text-amber-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  Possible duplicate supplier record(s) found
                </div>
                {dupWarnings.map((w) => (
                  <div key={w.supplierId} className="text-[11px] text-amber-800">
                    {w.companyName} ({w.supplierCode}) — {w.matchReasons.join(', ')}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCreateSupplier} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Cordillera Roast Supply Co."
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Supplier Code (optional)
                  </label>
                  <input
                    type="text"
                    value={supplierCode}
                    onChange={(e) => setSupplierCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Payment Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Currency (ISO)</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Region / State</label>
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Tax Identification Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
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
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
