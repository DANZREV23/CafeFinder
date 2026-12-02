import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { ProcurementSubnav, StatusLabel, formatMoney } from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type { SupplierCommunicationChannel, SupplierDetail, SupplierStatus } from '@/types/procurement';

export default function ProcurementSupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeOrg, can } = useOrganization();
  const canManage = can('MANAGE_SUPPLIERS') && activeOrg?.status !== 'SUSPENDED';
  const canManageOrders = can('MANAGE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';

  const [detail, setDetail] = useState<SupplierDetail | null>(null);
  const [loading, setLoading] = useState(false);

  // Edit profile
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');
  const [currency, setCurrency] = useState('PHP');
  const [taxId, setTaxId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Communication log
  const [commChannel, setCommChannel] = useState<SupplierCommunicationChannel>('MANUAL_LOG');
  const [commSubject, setCommSubject] = useState('');
  const [commNotes, setCommNotes] = useState('');
  const [loggingComm, setLoggingComm] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!activeOrg || !id || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const data = await procurementService.getSupplierDetail(activeOrg.id, id);
      setDetail(data);
      setCompanyName(data.companyName);
      setContactPerson(data.contactPerson || '');
      setEmail(data.email || '');
      setPhone(data.phone || '');
      setAddress(data.address || '');
      setCity(data.city || '');
      setPaymentTerms(data.paymentTerms);
      setCurrency(data.currency);
      setTaxId(data.taxIdentificationNumber || '');
      setNotes(data.notes || '');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load supplier profile');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, id, can]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !id || !canManage) return;
    try {
      setSaving(true);
      const res = await procurementService.updateSupplier(activeOrg.id, id, {
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim() || null,
        email: email.trim() || '',
        phone: phone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        paymentTerms: paymentTerms.trim() || 'NET_30',
        currency: currency.trim().toUpperCase(),
        taxIdentificationNumber: taxId.trim() || null,
        notes: notes.trim() || null,
      });
      toast.success(
        res.duplicateWarnings.length > 0
          ? 'Supplier saved (note: possible duplicate matches another supplier).'
          : 'Supplier profile updated.'
      );
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (status: SupplierStatus) => {
    if (!activeOrg || !id || !canManage) return;
    try {
      await procurementService.updateSupplierStatus(activeOrg.id, id, status);
      toast.success(`Supplier marked as ${status}.`);
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Status update failed');
    }
  };

  const handleLogCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !id || !canManageOrders) return;
    if (commSubject.trim().length < 2) {
      toast.error('Enter a communication subject.');
      return;
    }
    try {
      setLoggingComm(true);
      await procurementService.logSupplierCommunication(activeOrg.id, id, {
        channel: commChannel,
        subject: commSubject.trim(),
        notes: commNotes.trim() || undefined,
      });
      toast.success('Communication event logged.');
      setCommSubject('');
      setCommNotes('');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to log communication');
    } finally {
      setLoggingComm(false);
    }
  };

  return (
    <OrganizationShell
      title={detail ? detail.companyName : 'Supplier Detail'}
      subtitle={detail ? `${detail.supplierCode} · ${detail.paymentTerms} · ${detail.currency}` : undefined}
      hideBranchSelector
      headerActions={
        <Link
          to="/organization/procurement/suppliers"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Suppliers
        </Link>
      }
    >
      <ProcurementSubnav />

      {loading && !detail ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Loading supplier history...
        </div>
      ) : !detail ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Supplier not found.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Performance Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Status</div>
              <div className="mt-1">
                <StatusLabel status={detail.status} />
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Total POs</div>
              <div className="text-xl font-bold text-brand-charcoal tabular-nums mt-1">
                {detail.performanceSummary.totalPurchaseOrders}
              </div>
              <div className="text-[11px] text-stone-500 tabular-nums">
                {detail.performanceSummary.outstandingOrderCount} outstanding
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Units Received</div>
              <div className="text-xl font-bold text-brand-charcoal tabular-nums mt-1">
                {detail.performanceSummary.totalReceivedUnits}
              </div>
              <div className="text-[11px] text-stone-500 tabular-nums">
                of {detail.performanceSummary.totalOrderedUnits} ordered
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">Defect Rate</div>
              <div className="text-xl font-bold text-brand-charcoal tabular-nums mt-1">
                {detail.performanceSummary.defectRatePercent !== null
                  ? `${detail.performanceSummary.defectRatePercent}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-stone-500 tabular-nums">
                {detail.performanceSummary.totalDamagedUnits} dmg · {detail.performanceSummary.totalRejectedUnits} rej
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-[11px] text-stone-500 uppercase">On-Time Delivery</div>
              <div className="text-xl font-bold text-brand-charcoal tabular-nums mt-1">
                {detail.performanceSummary.onTimeDeliveryRatePercent !== null
                  ? `${detail.performanceSummary.onTimeDeliveryRatePercent}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-stone-500">
                {detail.performanceSummary.hasSufficientDeliverySample
                  ? `${detail.performanceSummary.onTimeEligibleCount} deliveries tracked`
                  : 'Insufficient delivery sample'}
              </div>
            </div>
          </div>

          {/* Spend Summary by Currency */}
          {detail.performanceSummary.spendByCurrency.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap gap-6">
              {detail.performanceSummary.spendByCurrency.map((s) => (
                <div key={s.currency}>
                  <div className="text-[11px] text-stone-500 font-mono">
                    Committed Spend ({s.currency} · {s.totalOrders} orders)
                  </div>
                  <div className="text-base font-bold text-brand-charcoal tabular-nums">
                    {formatMoney(s.totalSpend, s.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Profile Form */}
          <form onSubmit={handleSave} className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">Supplier Profile &amp; Terms</h2>
              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  {detail.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleStatus('ACTIVE')}
                      className="px-3 py-1.5 text-xs font-medium border border-emerald-300 text-emerald-700 rounded-lg hover:bg-emerald-50 cursor-pointer"
                    >
                      Activate
                    </button>
                  )}
                  {detail.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleStatus('INACTIVE')}
                      className="px-3 py-1.5 text-xs font-medium border border-stone-300 text-stone-700 rounded-lg hover:bg-stone-50 cursor-pointer"
                    >
                      Deactivate
                    </button>
                  )}
                  {detail.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => handleStatus('ARCHIVED')}
                      className="px-3 py-1.5 text-xs font-medium border border-red-300 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      Archive
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  disabled={!canManage}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Contact Person</label>
                <input
                  type="text"
                  value={contactPerson}
                  disabled={!canManage}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  disabled={!canManage}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  disabled={!canManage}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  disabled={!canManage}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  disabled={!canManage}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Payment Terms</label>
                <input
                  type="text"
                  value={paymentTerms}
                  disabled={!canManage}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Currency</label>
                <input
                  type="text"
                  maxLength={3}
                  value={currency}
                  disabled={!canManage}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Tax ID</label>
                <input
                  type="text"
                  value={taxId}
                  disabled={!canManage}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-stone-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  disabled={!canManage}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
            </div>
          </form>

          {/* Supplier Catalog & Purchase Order History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Catalog Products Supplied ({detail.supplierProducts.length})
                </h2>
                <Link
                  to="/organization/procurement/catalog"
                  className="text-xs text-brand-coffee font-medium hover:underline"
                >
                  Manage Catalog
                </Link>
              </div>
              {detail.supplierProducts.length === 0 ? (
                <div className="p-6 text-xs text-stone-500">No supplier catalog items linked yet.</div>
              ) : (
                <div className="divide-y divide-stone-200">
                  {detail.supplierProducts.map((sp) => (
                    <div key={sp.id} className="px-5 py-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-brand-charcoal">
                          {sp.supplierProductName}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono">
                          {sp.supplierProductCode} · MOQ {sp.minimumOrderQuantity} · Lead {sp.leadTimeDays}d
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-semibold tabular-nums text-brand-charcoal">
                          {formatMoney(sp.purchaseUnitPrice, sp.currency)} / {sp.unitOfMeasure}
                        </div>
                        {!sp.isActive && (
                          <div className="text-[11px] text-stone-400">Inactive</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Purchase History ({detail.purchaseOrders.length})
                </h2>
                <Link
                  to="/organization/procurement/orders"
                  className="text-xs text-brand-coffee font-medium hover:underline"
                >
                  All POs
                </Link>
              </div>
              {detail.purchaseOrders.length === 0 ? (
                <div className="p-6 text-xs text-stone-500">No purchase orders placed with this supplier yet.</div>
              ) : (
                <div className="divide-y divide-stone-200">
                  {detail.purchaseOrders.map((po) => (
                    <Link
                      key={po.id}
                      to={`/organization/procurement/orders/${po.id}`}
                      className="px-5 py-3 flex items-center justify-between hover:bg-stone-50"
                    >
                      <div>
                        <div className="text-xs font-semibold font-mono text-brand-coffee">
                          {po.poNumber}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {new Date(po.orderDate).toLocaleDateString()} ·{' '}
                          {po.destinationCafe?.name || 'Multi-Branch'} · {po.itemCount} item(s)
                        </div>
                      </div>
                      <div className="text-right space-y-0.5">
                        <div className="text-xs font-semibold tabular-nums text-brand-charcoal">
                          {formatMoney(po.grandTotal, po.currency)}
                        </div>
                        <StatusLabel status={po.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Supplier Communications */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-brand-coffee" />
              <h2 className="text-sm font-semibold text-brand-charcoal">Supplier Communication Log</h2>
            </div>

            {canManageOrders && (
              <form onSubmit={handleLogCommunication} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-stone-50 border border-stone-200 rounded-lg p-3">
                <select
                  value={commChannel}
                  onChange={(e) => setCommChannel(e.target.value as SupplierCommunicationChannel)}
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="MANUAL_LOG">Manual Log</option>
                  <option value="PHONE">Phone Call</option>
                  <option value="EMAIL">Email</option>
                  <option value="PORTAL">Supplier Portal</option>
                </select>
                <input
                  type="text"
                  placeholder="Subject (e.g. Confirmed delivery ETA)"
                  value={commSubject}
                  onChange={(e) => setCommSubject(e.target.value)}
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                />
                <input
                  type="text"
                  placeholder="Notes..."
                  value={commNotes}
                  onChange={(e) => setCommNotes(e.target.value)}
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                />
                <button
                  type="submit"
                  disabled={loggingComm}
                  className="px-3 py-2 text-xs font-medium bg-brand-charcoal text-white rounded-lg hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                >
                  {loggingComm ? 'Logging...' : 'Log Communication'}
                </button>
              </form>
            )}

            {detail.communications.length === 0 ? (
              <div className="text-xs text-stone-500">No supplier communications logged yet.</div>
            ) : (
              <div className="divide-y divide-stone-200">
                {detail.communications.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-brand-charcoal">
                        [{c.channel}] {c.subject}
                        {c.purchaseOrder ? ` · PO ${c.purchaseOrder.poNumber}` : ''}
                      </div>
                      {c.notes && <div className="text-stone-600 mt-0.5">{c.notes}</div>}
                    </div>
                    <div className="text-right text-[11px] text-stone-500 whitespace-nowrap">
                      <div>{new Date(c.sentAt).toLocaleString()}</div>
                      {c.sentBy && <div>by {c.sentBy.name}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
