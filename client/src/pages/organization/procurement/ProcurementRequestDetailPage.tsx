import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileOutput, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { ProcurementSubnav, StatusLabel, formatMoney } from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type { PurchaseRequestDTO, SupplierSummary } from '@/types/procurement';

export default function ProcurementRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeOrg, can } = useOrganization();

  const canCreate = can('CREATE_PURCHASE_REQUESTS') && activeOrg?.status !== 'SUSPENDED';
  const canApprove = can('APPROVE_PURCHASE_REQUESTS') && activeOrg?.status !== 'SUSPENDED';
  const canManageOrders = can('MANAGE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';

  const [pr, setPr] = useState<PurchaseRequestDTO | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(false);

  // Reject Modal
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Convert to PO Modal
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertSupplierId, setConvertSupplierId] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxRatePercent, setTaxRatePercent] = useState('0');
  const [shippingCost, setShippingCost] = useState('0');
  const [convertNotes, setConvertNotes] = useState('');
  const [converting, setConverting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!activeOrg || !id || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [detail, supList] = await Promise.all([
        procurementService.getPurchaseRequestDetail(activeOrg.id, id),
        procurementService.listSuppliers(activeOrg.id, { status: 'ACTIVE' }),
      ]);
      setPr(detail);
      setSuppliers(supList);
      const suggestedSup =
        detail.items.find((i) => i.suggestedSupplierId)?.suggestedSupplierId ||
        supList[0]?.id ||
        '';
      setConvertSupplierId((prev) => prev || suggestedSup);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load purchase request');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, id, can]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSubmit = async () => {
    if (!activeOrg || !pr) return;
    try {
      await procurementService.submitPurchaseRequest(activeOrg.id, pr.id);
      toast.success('Purchase request submitted for review.');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Submit failed');
    }
  };

  const handleReview = async () => {
    if (!activeOrg || !pr) return;
    try {
      await procurementService.reviewPurchaseRequest(activeOrg.id, pr.id);
      toast.success('Marked purchase request as Under Review.');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleApprove = async () => {
    if (!activeOrg || !pr) return;
    try {
      await procurementService.approvePurchaseRequest(activeOrg.id, pr.id);
      toast.success('Purchase request approved.');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Approval failed');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !pr) return;
    try {
      await procurementService.rejectPurchaseRequest(activeOrg.id, pr.id, rejectReason.trim());
      toast.success('Purchase request rejected.');
      setShowRejectModal(false);
      setRejectReason('');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Rejection failed');
    }
  };

  const handleCancel = async () => {
    if (!activeOrg || !pr) return;
    try {
      await procurementService.cancelPurchaseRequest(activeOrg.id, pr.id);
      toast.success('Purchase request cancelled.');
      await loadDetail();
    } catch (err: any) {
      toast.error(err?.message || 'Cancel failed');
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !pr) return;
    if (!convertSupplierId) {
      toast.error('Select a supplier for the purchase order.');
      return;
    }
    try {
      setConverting(true);
      const po = await procurementService.convertPurchaseRequestToPo(activeOrg.id, pr.id, {
        supplierId: convertSupplierId,
        expectedDeliveryDate: expectedDeliveryDate || null,
        discountAmount: Number(discountAmount) || 0,
        taxRatePercent: Number(taxRatePercent) || 0,
        shippingCost: Number(shippingCost) || 0,
        notes: convertNotes.trim() || undefined,
      });
      toast.success(`Converted into draft Purchase Order ${po.poNumber}.`);
      setShowConvertModal(false);
      navigate(`/organization/procurement/orders/${po.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to convert purchase request');
    } finally {
      setConverting(false);
    }
  };

  return (
    <OrganizationShell
      title={pr ? `Purchase Request ${pr.requestNumber}` : 'Purchase Request Detail'}
      subtitle={pr ? `${pr.cafe.name} · Requested by ${pr.requestedBy.name}` : undefined}
      hideBranchSelector
      headerActions={
        <Link
          to="/organization/procurement/requests"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Requests
        </Link>
      }
    >
      <ProcurementSubnav />

      {loading && !pr ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Loading purchase request...
        </div>
      ) : !pr ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Purchase request not found.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card & Actions */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg font-bold font-mono text-brand-charcoal">
                    {pr.requestNumber}
                  </span>
                  <StatusLabel status={pr.status} />
                </div>
                <p className="text-xs text-stone-600">{pr.reason}</p>
                {pr.notes && <p className="text-xs text-stone-500">Notes: {pr.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canCreate && pr.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
                  >
                    Submit for Approval
                  </button>
                )}
                {canApprove && pr.status === 'SUBMITTED' && (
                  <button
                    type="button"
                    onClick={handleReview}
                    className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-brand-charcoal rounded-lg hover:bg-stone-50 cursor-pointer"
                  >
                    Mark Under Review
                  </button>
                )}
                {canApprove && (pr.status === 'SUBMITTED' || pr.status === 'UNDER_REVIEW') && (
                  <>
                    <button
                      type="button"
                      onClick={handleApprove}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Request
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRejectModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}
                {canManageOrders && pr.status === 'APPROVED' && !pr.convertedPurchaseOrderId && (
                  <button
                    type="button"
                    onClick={() => setShowConvertModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
                  >
                    <FileOutput className="w-3.5 h-3.5" />
                    Convert to Purchase Order
                  </button>
                )}
                {canCreate &&
                  ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(pr.status) && (
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="px-3 py-2 text-xs font-medium border border-stone-300 text-stone-700 rounded-lg hover:bg-stone-50 cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  )}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-stone-500">Branch</div>
                <div className="font-medium text-brand-charcoal">{pr.cafe.name}</div>
              </div>
              <div>
                <div className="text-stone-500">Requested Date</div>
                <div className="font-medium text-brand-charcoal">
                  {new Date(pr.requestedDate).toLocaleDateString()}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Required By</div>
                <div className="font-medium text-brand-charcoal">
                  {pr.requiredDate ? new Date(pr.requiredDate).toLocaleDateString() : 'Flexible'}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Decision / Conversion</div>
                <div className="font-medium text-brand-charcoal">
                  {pr.convertedPurchaseOrder ? (
                    <Link
                      to={`/organization/procurement/orders/${pr.convertedPurchaseOrder.id}`}
                      className="text-brand-coffee font-mono hover:underline"
                    >
                      {pr.convertedPurchaseOrder.poNumber}
                    </Link>
                  ) : pr.approvedBy ? (
                    `Approved by ${pr.approvedBy.name}`
                  ) : pr.rejectedBy ? (
                    `Rejected by ${pr.rejectedBy.name}`
                  ) : (
                    'Pending'
                  )}
                </div>
              </div>
            </div>

            {pr.rejectionReason && (
              <div className="border border-red-200 bg-red-50 rounded-lg p-3 text-xs text-red-900">
                <span className="font-semibold">Rejection Reason:</span> {pr.rejectionReason}
              </div>
            )}
          </div>

          {/* Line Items */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Requested Items ({pr.items.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Item</th>
                    <th className="px-4 py-3 font-semibold">Suggested Supplier</th>
                    <th className="px-4 py-3 font-semibold text-right">Qty</th>
                    <th className="px-4 py-3 font-semibold text-right">Est. Unit Price</th>
                    <th className="px-4 py-3 font-semibold text-right">Est. Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {pr.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-brand-charcoal">
                          {item.productNameSnapshot}
                        </div>
                        {item.cafeProduct && (
                          <div className="text-[11px] text-stone-500">
                            Branch SKU: {item.cafeProduct.sku || item.cafeProduct.id}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-stone-600">
                        {item.suggestedSupplier?.companyName || '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {item.requestedQuantity} {item.unitOfMeasure}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatMoney(item.estimatedUnitPrice, activeOrg?.defaultCurrency || 'PHP')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">
                        {formatMoney(
                          item.requestedQuantity * item.estimatedUnitPrice,
                          activeOrg?.defaultCurrency || 'PHP'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">Reject Purchase Request</h2>
            <form onSubmit={handleReject} className="space-y-3">
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRejectModal(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert to PO Modal */}
      {showConvertModal && pr && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-semibold text-brand-charcoal">
                Convert {pr.requestNumber} to Purchase Order
              </h2>
              <button
                type="button"
                onClick={() => setShowConvertModal(false)}
                className="text-xs text-stone-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleConvert} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Supplier *</label>
                <select
                  required
                  value={convertSupplierId}
                  onChange={(e) => setConvertSupplierId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Select active supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName} ({s.currency} · {s.paymentTerms})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Discount</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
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
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Shipping Cost</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={shippingCost}
                    onChange={(e) => setShippingCost(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">PO Notes</label>
                <textarea
                  rows={2}
                  value={convertNotes}
                  onChange={(e) => setConvertNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowConvertModal(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  {converting ? 'Converting...' : 'Create Draft PO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
