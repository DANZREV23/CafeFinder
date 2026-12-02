import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  Printer,
  Send,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { ProcurementSubnav, StatusLabel, formatMoney } from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type { PurchaseOrderDTO } from '@/types/procurement';

export default function ProcurementOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeOrg, can } = useOrganization();

  const canManageOrders = can('MANAGE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';
  const canApproveOrders = can('APPROVE_PURCHASE_ORDERS') && activeOrg?.status !== 'SUSPENDED';
  const canReceive = can('RECEIVE_GOODS') && activeOrg?.status !== 'SUSPENDED';

  const [po, setPo] = useState<PurchaseOrderDTO | null>(null);
  const [loading, setLoading] = useState(false);

  // Edit Draft Modal
  const [showEditDraft, setShowEditDraft] = useState(false);
  const [draftDiscount, setDraftDiscount] = useState('0');
  const [draftTaxRate, setDraftTaxRate] = useState('0');
  const [draftShipping, setDraftShipping] = useState('0');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftDeliveryDate, setDraftDeliveryDate] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  // Reject Modal
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Mark Sent Modal
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendEmailFlag, setSendEmailFlag] = useState(true);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendMessage, setSendMessage] = useState('');

  const loadPo = useCallback(async () => {
    if (!activeOrg || !id || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const data = await procurementService.getPurchaseOrderDetail(activeOrg.id, id);
      setPo(data);
      setDraftDiscount(String(data.discountAmount));
      setDraftTaxRate(String(data.taxRatePercent));
      setDraftShipping(String(data.shippingCost));
      setDraftNotes(data.notes || '');
      setDraftDeliveryDate(
        data.expectedDeliveryDate ? data.expectedDeliveryDate.slice(0, 10) : ''
      );
      setRecipientEmail(data.supplier.email || '');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load purchase order');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, id, can]);

  useEffect(() => {
    loadPo();
  }, [loadPo]);

  const runAction = async (fn: () => Promise<any>, message: string) => {
    try {
      await fn();
      toast.success(message);
      await loadPo();
    } catch (err: any) {
      toast.error(err?.message || 'Operation failed');
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !po) return;
    try {
      setSavingDraft(true);
      await procurementService.updateDraftPurchaseOrder(activeOrg.id, po.id, {
        expectedDeliveryDate: draftDeliveryDate || null,
        discountAmount: Number(draftDiscount) || 0,
        taxRatePercent: Number(draftTaxRate) || 0,
        shippingCost: Number(draftShipping) || 0,
        notes: draftNotes.trim() || undefined,
      });
      toast.success('Draft purchase order updated.');
      setShowEditDraft(false);
      await loadPo();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update draft PO');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !po) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Rejection reason is required.');
      return;
    }
    try {
      await procurementService.decidePoApproval(activeOrg.id, po.id, 'REJECTED', rejectReason.trim());
      toast.success('PO rejected and returned to DRAFT with rejection reason logged.');
      setShowReject(false);
      setRejectReason('');
      await loadPo();
    } catch (err: any) {
      toast.error(err?.message || 'Rejection failed');
    }
  };

  const handleMarkSent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !po) return;
    try {
      await procurementService.markPurchaseOrderSent(activeOrg.id, po.id, {
        sendEmail: sendEmailFlag,
        recipientEmail: recipientEmail.trim() || undefined,
        message: sendMessage.trim() || undefined,
      });
      toast.success('Purchase order marked as SENT TO SUPPLIER.');
      setShowSendModal(false);
      await loadPo();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to mark sent');
    }
  };

  return (
    <OrganizationShell
      title={po ? `Purchase Order ${po.poNumber}` : 'Purchase Order Detail'}
      subtitle={po ? `${po.supplier.companyName} · ${po.paymentTerms} · ${po.currency}` : undefined}
      hideBranchSelector
      headerActions={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Link
            to="/organization/procurement/orders"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All POs
          </Link>
          {po && activeOrg && (
            <>
              <button
                type="button"
                onClick={() => procurementService.downloadPoPdf(activeOrg.id, po.id, po.poNumber)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="print:hidden">
        <ProcurementSubnav />
      </div>

      {loading && !po ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Loading purchase order...
        </div>
      ) : !po ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
          Purchase order not found.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Workflow Header Card */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg font-bold font-mono text-brand-charcoal">{po.poNumber}</span>
                  <StatusLabel status={po.status} />
                </div>
                <div className="text-xs text-stone-600">
                  Supplier: <span className="font-medium">{po.supplier.companyName}</span> ·{' '}
                  {po.allocationMode === 'MULTI_BRANCH'
                    ? 'Multi-Branch Allocation'
                    : `Destination: ${po.destinationCafe?.name || '—'}`}
                </div>
                {po.convertedFromRequest && (
                  <div className="text-xs text-stone-500">
                    Converted from Purchase Request{' '}
                    <Link
                      to={`/organization/procurement/requests/${po.convertedFromRequest.id}`}
                      className="text-brand-coffee font-mono hover:underline"
                    >
                      {po.convertedFromRequest.requestNumber}
                    </Link>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {canManageOrders && po.status === 'DRAFT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowEditDraft(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Draft
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => procurementService.submitPurchaseOrder(activeOrg!.id, po.id),
                          `${po.poNumber} submitted for approval.`
                        )
                      }
                      className="px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
                    >
                      Submit for Approval
                    </button>
                  </>
                )}
                {canApproveOrders && po.status === 'PENDING_APPROVAL' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => procurementService.decidePoApproval(activeOrg!.id, po.id, 'APPROVED'),
                          `${po.poNumber} approved.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve PO
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReject(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}
                {canManageOrders && po.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => setShowSendModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Mark Sent to Supplier
                  </button>
                )}
                {canReceive &&
                  ['APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED'].includes(po.status) && (
                    <Link
                      to={`/organization/procurement/receiving?poId=${po.id}`}
                      className="px-3.5 py-2 text-xs font-medium bg-brand-charcoal text-white rounded-lg hover:bg-stone-800"
                    >
                      Receive Goods
                    </Link>
                  )}
                {canManageOrders &&
                  ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED'].includes(po.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => procurementService.closePurchaseOrder(activeOrg!.id, po.id),
                          `${po.poNumber} closed.`
                        )
                      }
                      className="px-3 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                    >
                      Close PO
                    </button>
                  )}
                {canManageOrders &&
                  ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_SUPPLIER'].includes(po.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => procurementService.cancelPurchaseOrder(activeOrg!.id, po.id),
                          `${po.poNumber} cancelled.`
                        )
                      }
                      className="px-3 py-2 text-xs font-medium border border-red-300 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      Cancel PO
                    </button>
                  )}
              </div>
            </div>

            {po.rejectionReason && (
              <div className="border border-red-200 bg-red-50 rounded-lg p-3 text-xs text-red-900">
                <span className="font-semibold">Latest Rejection Reason:</span> {po.rejectionReason}
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-stone-500">Order Date</div>
                <div className="font-medium text-brand-charcoal">
                  {new Date(po.orderDate).toLocaleDateString()}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Expected Delivery</div>
                <div className="font-medium text-brand-charcoal">
                  {po.expectedDeliveryDate
                    ? new Date(po.expectedDeliveryDate).toLocaleDateString()
                    : 'Not specified'}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Created By</div>
                <div className="font-medium text-brand-charcoal">{po.createdBy?.name || '—'}</div>
              </div>
              <div>
                <div className="text-stone-500">Approved By</div>
                <div className="font-medium text-brand-charcoal">{po.approvedBy?.name || 'Pending'}</div>
              </div>
            </div>
            {po.notes && <div className="text-xs text-stone-600 pt-1">Notes: {po.notes}</div>}
          </div>

          {/* Line Items & Financial Totals */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Purchase Order Items ({po.items.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">SKU &amp; Item</th>
                    <th className="px-4 py-3 font-semibold text-right">Ordered</th>
                    <th className="px-4 py-3 font-semibold text-right">Received</th>
                    <th className="px-4 py-3 font-semibold text-right">Dmg / Rej / Miss</th>
                    <th className="px-4 py-3 font-semibold text-right">Unit Price</th>
                    <th className="px-4 py-3 font-semibold text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {po.items.map((item) => (
                    <React.Fragment key={item.id}>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-brand-charcoal">
                            {item.supplierProductNameSnapshot}
                          </div>
                          <div className="text-[11px] font-mono text-stone-500">
                            {item.supplierProductCodeSnapshot} · {item.unitOfMeasure}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{item.orderedQuantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-emerald-700">
                          {item.receivedQuantity}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-stone-500">
                          {item.damagedQuantity} / {item.rejectedQuantity} / {item.missingQuantity}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMoney(item.unitPrice, po.currency)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold">
                          {formatMoney(item.lineTotal, po.currency)}
                        </td>
                      </tr>
                      {item.branchAllocations && item.branchAllocations.length > 0 && (
                        <tr className="bg-stone-50/70">
                          <td colSpan={6} className="px-6 py-2">
                            <div className="text-[11px] font-medium text-stone-600 mb-1">
                              Branch Allocations:
                            </div>
                            <div className="flex flex-wrap gap-4 text-[11px] text-stone-600 tabular-nums">
                              {item.branchAllocations.map((a) => (
                                <span key={a.id}>
                                  <span className="font-semibold text-brand-charcoal">
                                    {a.cafe?.name || a.cafeId}
                                  </span>{' '}
                                  ({a.cafeProduct?.name || 'SKU'}): {a.receivedQuantity}/{a.allocatedQuantity} received
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-stone-200 bg-stone-50 px-6 py-4 flex justify-end">
              <div className="w-full max-w-xs space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-600">Subtotal</span>
                  <span className="tabular-nums font-medium">{formatMoney(po.subtotal, po.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Discount</span>
                  <span className="tabular-nums">-{formatMoney(po.discountAmount, po.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Tax ({po.taxRatePercent}%)</span>
                  <span className="tabular-nums">{formatMoney(po.taxAmount, po.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Shipping</span>
                  <span className="tabular-nums">{formatMoney(po.shippingCost, po.currency)}</span>
                </div>
                <div className="flex justify-between border-t border-stone-300 pt-2 text-sm font-bold text-brand-charcoal">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatMoney(po.grandTotal, po.currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Approval Decisions, Status History & Goods Receipts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">Approval &amp; Status History</h2>
              <div className="divide-y divide-stone-200 text-xs">
                {(po.approvals || []).map((a) => (
                  <div key={a.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`font-semibold ${
                          a.decision === 'APPROVED' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {a.decision}
                      </span>{' '}
                      by {a.approver.name} ({a.approverRoleSnapshot.replace(/_/g, ' ')})
                      {a.reason && <div className="text-stone-600 mt-0.5">Reason: {a.reason}</div>}
                    </div>
                    <div className="text-[11px] text-stone-500 whitespace-nowrap">
                      {new Date(a.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
                {(po.statusHistory || []).map((h) => (
                  <div key={h.id} className="py-2 flex items-start justify-between gap-2 text-stone-600">
                    <div>
                      <span className="font-medium text-brand-charcoal">
                        {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                      </span>
                      {h.changedBy && ` · ${h.changedBy.name}`}
                      {h.notes && <div className="text-[11px] text-stone-500">{h.notes}</div>}
                    </div>
                    <div className="text-[11px] text-stone-400 whitespace-nowrap">
                      {new Date(h.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Linked Goods Receipts ({po.goodsReceipts?.length || 0})
              </h2>
              {!po.goodsReceipts || po.goodsReceipts.length === 0 ? (
                <div className="text-xs text-stone-500">No goods receipts recorded yet.</div>
              ) : (
                <div className="divide-y divide-stone-200 text-xs">
                  {po.goodsReceipts.map((gr) => (
                    <div key={gr.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-semibold text-brand-charcoal">
                          {gr.receiptNumber}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {gr.cafe?.name} · {new Date(gr.deliveryDate).toLocaleDateString()} · Ref:{' '}
                          {gr.supplierDeliveryRef || '—'}
                        </div>
                      </div>
                      <StatusLabel status={gr.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Draft Modal */}
      {showEditDraft && po && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Edit Draft PO {po.poNumber}
            </h2>
            <form onSubmit={handleSaveDraft} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  value={draftDeliveryDate}
                  onChange={(e) => setDraftDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Discount</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={draftDiscount}
                    onChange={(e) => setDraftDiscount(e.target.value)}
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
                    value={draftTaxRate}
                    onChange={(e) => setDraftTaxRate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Shipping</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={draftShipping}
                    onChange={(e) => setDraftShipping(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditDraft(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDraft}
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg cursor-pointer"
                >
                  {savingDraft ? 'Saving...' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showReject && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">Reject Purchase Order</h2>
            <form onSubmit={handleReject} className="space-y-3">
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this purchase order..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReject(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Sent Modal */}
      {showSendModal && po && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Send Purchase Order {po.poNumber}
            </h2>
            <form onSubmit={handleMarkSent} className="space-y-3">
              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmailFlag}
                  onChange={(e) => setSendEmailFlag(e.target.checked)}
                  className="rounded border-stone-300 text-brand-coffee"
                />
                Queue email notification to supplier
              </label>
              {sendEmailFlag && (
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Supplier Recipient Email
                  </label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="orders@supplier.com"
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Dispatch / Communication Note
                </label>
                <textarea
                  rows={2}
                  value={sendMessage}
                  onChange={(e) => setSendMessage(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSendModal(false)}
                  className="px-4 py-2 text-xs border border-stone-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg cursor-pointer"
                >
                  Mark Sent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
