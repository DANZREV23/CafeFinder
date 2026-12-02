import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { ProcurementSubnav, formatMoney } from '@/components/procurement/ProcurementSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { procurementService } from '@/services/procurementService';
import type { ProcurementReportsData } from '@/types/procurement';

export default function ProcurementReportsPage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;
  const canExport = can('EXPORT_PROCUREMENT');

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reports, setReports] = useState<ProcurementReportsData | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    if (!activeOrg || !can('VIEW_PROCUREMENT')) return;
    try {
      setLoading(true);
      const data = await procurementService.getReports(activeOrg.id, {
        cafeId: branchParam,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      setReports(data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load procurement reports');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam, fromDate, toDate, can]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExport = async (type: 'orders' | 'suppliers' | 'discrepancies') => {
    if (!activeOrg || !canExport) return;
    try {
      await procurementService.exportReportCsv(activeOrg.id, type, {
        cafeId: branchParam,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      toast.success(`Exported ${type} CSV report.`);
    } catch (err: any) {
      toast.error(err?.message || 'CSV export failed');
    }
  };

  return (
    <OrganizationShell
      title="Procurement Spend & Supplier Reports"
      subtitle="Audit branch and supplier spend grouped strictly by currency, track delivery reliability, and export discrepancy logs."
      headerActions={
        canExport ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('orders')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Orders CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('suppliers')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Suppliers CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('discrepancies')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-brand-charcoal text-white rounded-lg hover:bg-stone-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Discrepancies CSV
            </button>
          </div>
        ) : undefined
      }
    >
      <ProcurementSubnav />

      {!activeOrg || !can('VIEW_PROCUREMENT') ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
          Procurement reports require VIEW_PROCUREMENT permission.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Date Filters */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-stone-600">From</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-stone-600">To</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="text-xs text-brand-coffee hover:underline cursor-pointer"
              >
                Clear dates
              </button>
            )}
          </div>

          {loading && !reports ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-xs text-stone-500">
              Compiling procurement analytics...
            </div>
          ) : (
            <>
              {/* Spend by Branch */}
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Procurement Spend by Branch &amp; Currency
                  </h2>
                </div>
                {!reports || reports.spendByBranchAndCurrency.length === 0 ? (
                  <div className="p-6 text-xs text-stone-500">
                    No committed purchase order spend recorded in the selected window.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Branch</th>
                          <th className="px-4 py-3 font-semibold">Currency</th>
                          <th className="px-4 py-3 font-semibold text-right">Committed POs</th>
                          <th className="px-4 py-3 font-semibold text-right">Total Spend</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {reports.spendByBranchAndCurrency.map((b) => (
                          <tr key={`${b.cafeId}:${b.currency}`}>
                            <td className="px-4 py-3 font-medium text-brand-charcoal">
                              {b.branchName} {b.branchCode ? `(${b.branchCode})` : ''}
                            </td>
                            <td className="px-4 py-3 font-mono">{b.currency}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{b.orderCount}</td>
                            <td className="px-4 py-3 text-right tabular-nums font-semibold">
                              {formatMoney(b.totalSpend, b.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Spend & Reliability by Supplier */}
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Supplier Spend &amp; Delivery Reliability
                  </h2>
                </div>
                {!reports || reports.spendBySupplierAndCurrency.length === 0 ? (
                  <div className="p-6 text-xs text-stone-500">
                    No supplier spend records in the selected window.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Supplier</th>
                          <th className="px-4 py-3 font-semibold">Currency</th>
                          <th className="px-4 py-3 font-semibold text-right">Orders</th>
                          <th className="px-4 py-3 font-semibold text-right">Total Spend</th>
                          <th className="px-4 py-3 font-semibold text-right">Received / Dmg / Rej</th>
                          <th className="px-4 py-3 font-semibold text-right">On-Time Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {reports.spendBySupplierAndCurrency.map((s) => (
                          <tr key={`${s.supplierId}:${s.currency}`}>
                            <td className="px-4 py-3">
                              <Link
                                to={`/organization/procurement/suppliers/${s.supplierId}`}
                                className="font-semibold text-brand-coffee hover:underline"
                              >
                                {s.supplierName}
                              </Link>
                              <div className="text-[11px] font-mono text-stone-500">
                                {s.supplierCode}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono">{s.currency}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{s.orderCount}</td>
                            <td className="px-4 py-3 text-right tabular-nums font-semibold">
                              {formatMoney(s.totalSpend, s.currency)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {s.receivedUnits} / {s.damagedUnits} / {s.rejectedUnits}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {s.onTimeRatePercent !== null ? (
                                <span>
                                  {s.onTimeRatePercent}%
                                  {!s.hasSufficientDeliverySample && (
                                    <span className="text-[10px] text-stone-400 ml-1">(low sample)</span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-stone-400">Insufficient data</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Receipt Discrepancies Log */}
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Flagged Goods Receipt Discrepancies
                  </h2>
                </div>
                {!reports || reports.discrepancyLog.length === 0 ? (
                  <div className="p-6 text-xs text-stone-500">
                    No damaged, rejected, missing, or over-delivery discrepancies flagged.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Receipt #</th>
                          <th className="px-4 py-3 font-semibold">PO #</th>
                          <th className="px-4 py-3 font-semibold">Branch &amp; Supplier</th>
                          <th className="px-4 py-3 font-semibold text-right">
                            Dmg / Rej / Miss / Over
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {reports.discrepancyLog.map((d) => (
                          <tr key={d.id}>
                            <td className="px-4 py-3 font-mono font-medium text-brand-charcoal">
                              {d.receiptNumber}
                              <div className="text-[11px] font-sans text-stone-500">
                                {new Date(d.deliveryDate).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono">
                              <Link
                                to={`/organization/procurement/orders/${d.purchaseOrderId}`}
                                className="text-brand-coffee hover:underline"
                              >
                                {d.poNumber}
                              </Link>
                            </td>
                            <td className="px-4 py-3">
                              <div className="text-brand-charcoal">{d.branchName}</div>
                              <div className="text-[11px] text-stone-500">{d.supplierName}</div>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-amber-800 font-medium">
                              {d.damagedUnits} / {d.rejectedUnits} / {d.missingUnits} /{' '}
                              {d.overDeliveredUnits}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </OrganizationShell>
  );
}
