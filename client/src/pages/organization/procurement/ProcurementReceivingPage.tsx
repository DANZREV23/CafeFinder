import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileText, PackageCheck, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import {
  EmptyStateBox,
  ProcurementSubnav,
  StatusLabel,
} from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type { GoodsReceiptDTO, PurchaseOrderDTO } from '@/types/procurement';

interface ReceiptLineForm {
  purchaseOrderItemId: string;
  branchAllocationId: string | null;
  productName: string;
  remainingQty: number;
  receivedQuantity: number;
  damagedQuantity: number;
  rejectedQuantity: number;
  missingQuantity: number;
  batchNumber: string;
  expirationDate: string;
}

export default function ProcurementReceivingPage() {
  const [searchParams] = useSearchParams();
  const initialPoId = searchParams.get('poId') || '';

  const { activeOrg, accessibleBranches, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;
  const canReceive = can('RECEIVE_GOODS') && activeOrg?.status !== 'SUSPENDED';

  const [eligibleOrders, setEligibleOrders] = useState<PurchaseOrderDTO[]>([]);
  const [receipts, setReceipts] = useState<GoodsReceiptDTO[]>([]);
  const [loading, setLoading] = useState(false);

  // Active receiving session form
  const [selectedPoId, setSelectedPoId] = useState(initialPoId);
  const [receivingBranchId, setReceivingBranchId] = useState('');
  const [supplierDeliveryRef, setSupplierDeliveryRef] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [documentUrls, setDocumentUrls] = useState<string[]>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [lineForms, setLineForms] = useState<ReceiptLineForm[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const [eligible, list] = await Promise.all([
        procurementService.getEligibleOrdersForReceiving(activeOrg.id, branchParam),
        procurementService.listGoodsReceipts(activeOrg.id, { cafeId: branchParam }),
      ]);
      setEligibleOrders(eligible);
      setReceipts(list);
      if (initialPoId && eligible.some((o) => o.id === initialPoId)) {
        setSelectedPoId(initialPoId);
      } else if (!selectedPoId && eligible.length > 0) {
        setSelectedPoId(eligible[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load receiving workspace');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, initialPoId, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedPo = eligibleOrders.find((o) => o.id === selectedPoId) || null;

  // Populate receiving branch and line items when PO or branch changes
  useEffect(() => {
    if (!selectedPo) {
      setLineForms([]);
      return;
    }

    if (selectedPo.allocationMode === 'SINGLE_BRANCH') {
      const targetBranch = selectedPo.destinationCafeId || accessibleBranches[0]?.id || '';
      setReceivingBranchId(targetBranch);
      setLineForms(
        selectedPo.items.map((item) => {
          const rem = Math.max(0, item.orderedQuantity - item.receivedQuantity);
          return {
            purchaseOrderItemId: item.id,
            branchAllocationId: null,
            productName: item.supplierProductNameSnapshot,
            remainingQty: rem,
            receivedQuantity: rem,
            damagedQuantity: 0,
            rejectedQuantity: 0,
            missingQuantity: 0,
            batchNumber: '',
            expirationDate: '',
          };
        })
      );
    } else {
      const poBranches = Array.from(
        new Set(
          selectedPo.items.flatMap((i) => (i.branchAllocations || []).map((a) => a.cafeId))
        )
      ).filter((bid) => accessibleBranches.some((b) => b.id === bid));

      const targetBranch =
        branchParam && poBranches.includes(branchParam)
          ? branchParam
          : poBranches.includes(receivingBranchId)
          ? receivingBranchId
          : poBranches[0] || '';

      if (targetBranch !== receivingBranchId) {
        setReceivingBranchId(targetBranch);
      }

      const nextLines: ReceiptLineForm[] = [];
      for (const item of selectedPo.items) {
        const alloc = (item.branchAllocations || []).find((a) => a.cafeId === targetBranch);
        if (!alloc) continue;
        const rem = Math.max(0, alloc.allocatedQuantity - alloc.receivedQuantity);
        nextLines.push({
          purchaseOrderItemId: item.id,
          branchAllocationId: alloc.id,
          productName: `${item.supplierProductNameSnapshot} (${alloc.cafeProduct?.name || ''})`,
          remainingQty: rem,
          receivedQuantity: rem,
          damagedQuantity: 0,
          rejectedQuantity: 0,
          missingQuantity: 0,
          batchNumber: '',
          expirationDate: '',
        });
      }
      setLineForms(nextLines);
    }
  }, [selectedPo, receivingBranchId, branchParam, accessibleBranches]);

  const updateLine = (idx: number, patch: Partial<ReceiptLineForm>) => {
    setLineForms((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const hasOverDelivery = lineForms.some(
    (l) => l.receivedQuantity + l.damagedQuantity + l.rejectedQuantity > l.remainingQty
  );

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeOrg || !canReceive) return;
    try {
      setUploadingDoc(true);
      const uploaded = await procurementService.uploadDeliveryDocument(activeOrg.id, file);
      setDocumentUrls((prev) => [...prev, uploaded.url]);
      toast.success(`Uploaded ${uploaded.originalName}`);
    } catch (err: any) {
      toast.error(err?.message || 'Document upload failed');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const submitSession = async (confirmImmediately: boolean) => {
    if (!activeOrg || !selectedPo || !receivingBranchId || !canReceive) return;
    if (lineForms.length === 0) {
      toast.error('No receivable lines available for this branch.');
      return;
    }
    try {
      setSubmitting(true);
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? `gr_${crypto.randomUUID()}`
          : `gr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      await procurementService.createReceivingSession(activeOrg.id, {
        purchaseOrderId: selectedPo.id,
        cafeId: receivingBranchId,
        supplierDeliveryRef: supplierDeliveryRef.trim() || null,
        deliveryDate: deliveryDate || null,
        notes: notes.trim() || null,
        documentUrls,
        idempotencyKey,
        confirmImmediately,
        items: lineForms.map((l) => ({
          purchaseOrderItemId: l.purchaseOrderItemId,
          branchAllocationId: l.branchAllocationId,
          receivedQuantity: Math.max(0, Number(l.receivedQuantity) || 0),
          damagedQuantity: Math.max(0, Number(l.damagedQuantity) || 0),
          rejectedQuantity: Math.max(0, Number(l.rejectedQuantity) || 0),
          missingQuantity: Math.max(0, Number(l.missingQuantity) || 0),
          batchNumber: l.batchNumber.trim() || null,
          expirationDate: l.expirationDate || null,
        })),
      });

      toast.success(
        confirmImmediately
          ? 'Goods receipt confirmed and branch inventory updated via ledger.'
          : 'Draft receiving session opened.'
      );
      setSupplierDeliveryRef('');
      setNotes('');
      setDocumentUrls([]);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Receiving submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDraft = async (receiptId: string) => {
    if (!activeOrg || !canReceive) return;
    try {
      const res = await procurementService.confirmGoodsReceipt(activeOrg.id, receiptId);
      toast.success(
        res.alreadyConfirmed
          ? `Receipt ${res.receipt.receiptNumber} was already confirmed.`
          : `Confirmed ${res.receipt.receiptNumber} (+${res.totalReceivedUnits} unit(s) into inventory).`
      );
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to confirm receipt');
    }
  };

  return (
    <OrganizationShell
      title="Goods Receiving & Delivery Verification"
      subtitle="Inspect deliveries against approved purchase orders, log damaged/rejected/missing quantities, attach proofs, and commit usable stock through the ledger."
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Receiving access requires VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Receiving Session Creator */}
          {canReceive && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-brand-coffee" />
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Record Delivery Verification
                  </h2>
                </div>
                <span className="text-[11px] text-stone-500">
                  Only confirmed good received units increase branch stock; damaged/rejected items never enter sellable inventory.
                </span>
              </div>

              {eligibleOrders.length === 0 ? (
                <div className="text-xs text-stone-500 py-3">
                  No approved, sent, or partially received purchase orders are currently waiting for delivery.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Eligible Purchase Order *
                      </label>
                      <select
                        value={selectedPoId}
                        onChange={(e) => setSelectedPoId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                      >
                        {eligibleOrders.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.poNumber} — {o.supplier.companyName} ({o.status})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Receiving Branch *
                      </label>
                      <select
                        value={receivingBranchId}
                        disabled={selectedPo?.allocationMode === 'SINGLE_BRANCH'}
                        onChange={(e) => setReceivingBranchId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white disabled:bg-stone-50"
                      >
                        {accessibleBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Supplier Delivery / DR #
                      </label>
                      <input
                        type="text"
                        value={supplierDeliveryRef}
                        onChange={(e) => setSupplierDeliveryRef(e.target.value)}
                        placeholder="e.g. DR-2026-0891"
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Delivery Date
                      </label>
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {hasOverDelivery && (
                    <div className="border border-amber-300 bg-amber-50 rounded-lg p-3 text-xs text-amber-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Over-delivery warning: One or more items exceed the remaining ordered quantity and will be flagged for review.
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto border border-stone-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Item</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Remaining</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Received (Good)</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Damaged</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Rejected</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Missing</th>
                          <th className="px-3 py-2.5 font-semibold">Batch #</th>
                          <th className="px-3 py-2.5 font-semibold">Expiry Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {lineForms.map((line, idx) => (
                          <tr key={`${line.purchaseOrderItemId}-${line.branchAllocationId || 'single'}`}>
                            <td className="px-3 py-2 font-medium text-brand-charcoal">
                              {line.productName}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-stone-600">
                              {line.remainingQty}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={line.receivedQuantity}
                                onChange={(e) =>
                                  updateLine(idx, { receivedQuantity: Number(e.target.value) })
                                }
                                className="w-16 px-2 py-1 text-xs font-mono text-right border border-stone-300 rounded"
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={line.damagedQuantity}
                                onChange={(e) =>
                                  updateLine(idx, { damagedQuantity: Number(e.target.value) })
                                }
                                className="w-16 px-2 py-1 text-xs font-mono text-right border border-stone-300 rounded"
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={line.rejectedQuantity}
                                onChange={(e) =>
                                  updateLine(idx, { rejectedQuantity: Number(e.target.value) })
                                }
                                className="w-16 px-2 py-1 text-xs font-mono text-right border border-stone-300 rounded"
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={line.missingQuantity}
                                onChange={(e) =>
                                  updateLine(idx, { missingQuantity: Number(e.target.value) })
                                }
                                className="w-16 px-2 py-1 text-xs font-mono text-right border border-stone-300 rounded"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                placeholder="Batch..."
                                value={line.batchNumber}
                                onChange={(e) => updateLine(idx, { batchNumber: e.target.value })}
                                className="w-24 px-2 py-1 text-xs font-mono border border-stone-300 rounded"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="date"
                                value={line.expirationDate}
                                onChange={(e) =>
                                  updateLine(idx, { expirationDate: e.target.value })
                                }
                                className="px-2 py-1 text-xs border border-stone-300 rounded"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Receiving Notes
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Condition checks, seal integrity, missing box details..."
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-stone-700">
                        Delivery Receipts / Proof Photos (JPG, PNG, WEBP, PDF)
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingDoc ? 'Uploading...' : 'Attach Delivery Document'}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          onChange={handleUploadDoc}
                          disabled={uploadingDoc}
                          className="hidden"
                        />
                      </label>
                      {documentUrls.length > 0 && (
                        <div className="text-[11px] text-stone-600 space-y-1">
                          {documentUrls.map((u, i) => (
                            <div key={i} className="flex items-center gap-1.5">
                              <FileText className="w-3 h-3 text-brand-coffee" />
                              <span className="truncate">{u.split('/').pop()}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-stone-200">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitSession(false)}
                      className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                    >
                      Save Draft Session
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitSession(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-brand-coffee text-white rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {submitting ? 'Confirming...' : 'Confirm Receipt & Update Stock'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Receipts History Table */}
          {loading && receipts.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Loading goods receipts...
            </div>
          ) : receipts.length === 0 ? (
            <EmptyStateBox
              title="No goods receipts recorded yet"
              description="Open a receiving session against an approved or sent purchase order above."
            />
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Goods Receipt History ({receipts.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Receipt #</th>
                      <th className="px-4 py-3 font-semibold">PO &amp; Supplier</th>
                      <th className="px-4 py-3 font-semibold">Branch</th>
                      <th className="px-4 py-3 font-semibold text-right">Good / Dmg / Rej / Miss</th>
                      <th className="px-4 py-3 font-semibold">Status &amp; Flags</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {receipts.map((gr) => {
                      const goodSum = gr.items.reduce((s, i) => s + i.receivedQuantity, 0);
                      const dmgSum = gr.items.reduce((s, i) => s + i.damagedQuantity, 0);
                      const rejSum = gr.items.reduce((s, i) => s + i.rejectedQuantity, 0);
                      const missSum = gr.items.reduce((s, i) => s + i.missingQuantity, 0);
                      return (
                        <tr key={gr.id} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3">
                            <div className="font-mono font-semibold text-brand-charcoal">
                              {gr.receiptNumber}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {new Date(gr.deliveryDate).toLocaleDateString()}
                              {gr.supplierDeliveryRef ? ` · ${gr.supplierDeliveryRef}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {gr.purchaseOrder ? (
                              <Link
                                to={`/organization/procurement/orders/${gr.purchaseOrder.id}`}
                                className="font-mono font-medium text-brand-coffee hover:underline"
                              >
                                {gr.purchaseOrder.poNumber}
                              </Link>
                            ) : (
                              '—'
                            )}
                            <div className="text-[11px] text-stone-500">
                              {gr.purchaseOrder?.supplier?.companyName || ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-700">{gr.cafe?.name || '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className="font-semibold text-emerald-700">{goodSum}</span> / {dmgSum} /{' '}
                            {rejSum} / {missSum}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusLabel status={gr.status} />
                            </div>
                            {(gr.hasDiscrepancy || gr.hasOverDeliveryWarning) && (
                              <div className="text-[11px] text-amber-800 font-medium">
                                {gr.hasOverDeliveryWarning ? 'Over-delivery flagged' : 'Discrepancy flagged'}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            {gr.documentUrls.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  procurementService.downloadDeliveryDocument(activeOrg.id, url)
                                }
                                className="text-[11px] text-brand-coffee hover:underline cursor-pointer"
                              >
                                Doc {idx + 1}
                              </button>
                            ))}
                            {canReceive && gr.status === 'DRAFT' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDraft(gr.id)}
                                  className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                                >
                                  Confirm Stock
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await procurementService.cancelGoodsReceipt(activeOrg.id, gr.id);
                                    toast.success('Draft receipt cancelled.');
                                    await loadData();
                                  }}
                                  className="text-xs text-red-700 hover:underline cursor-pointer"
                                >
                                  Cancel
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
    </OrganizationShell>
  );
}
