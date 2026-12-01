import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type { OrgAnalyticsResponse, OrgCurrencySummary } from '@/types/organization';

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'PHP',
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency || 'PHP'} ${(amount || 0).toFixed(2)}`;
  }
}

export default function OrganizationAnalyticsPage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const [preset, setPreset] = useState<'last_7_days' | 'last_30_days' | 'last_90_days' | 'custom'>('last_30_days');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('');

  const [report, setReport] = useState<OrgAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'CSV' | 'XLSX' | 'PDF' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canView = can('VIEW_ANALYTICS');
  const canExport = can('EXPORT_ANALYTICS');

  const loadAnalytics = useCallback(async () => {
    if (!activeOrg || !canView) return;
    if (preset === 'custom' && (!fromDate || !toDate)) return;
    try {
      setLoading(true);
      setError(null);
      const data = await organizationService.getAnalytics(activeOrg.id, {
        cafeId: selectedBranchId === 'ALL' ? undefined : selectedBranchId,
        preset,
        from: preset === 'custom' ? fromDate : undefined,
        to: preset === 'custom' ? toDate : undefined,
        timezone: activeOrg.defaultTimezone,
        granularity,
      });
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load organization analytics');
    } finally {
      setLoading(false);
    }
  }, [activeOrg, canView, selectedBranchId, preset, fromDate, toDate, granularity]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const currencies = useMemo(() => {
    if (!report?.financialByCurrency?.length) {
      return [activeOrg?.defaultCurrency || 'PHP'];
    }
    return report.financialByCurrency.map((c) => c.currency);
  }, [report, activeOrg?.defaultCurrency]);

  useEffect(() => {
    if (!selectedCurrency || !currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || activeOrg?.defaultCurrency || 'PHP');
    }
  }, [currencies, selectedCurrency, activeOrg?.defaultCurrency]);

  const activeCurrencySummary: OrgCurrencySummary | null = useMemo(() => {
    if (!report?.financialByCurrency?.length) return null;
    return (
      report.financialByCurrency.find((c) => c.currency === selectedCurrency) ||
      report.financialByCurrency[0]
    );
  }, [report, selectedCurrency]);

  const trendChartData = useMemo(() => {
    if (!report?.timeSeries) return [];
    const curr = selectedCurrency || activeOrg?.defaultCurrency || 'PHP';
    return report.timeSeries.map((pt) => ({
      bucket: pt.bucket,
      orders: pt.orderCount,
      paidRevenue: Number((pt.paidByCurrency?.[curr] || 0).toFixed(2)),
    }));
  }, [report, selectedCurrency, activeOrg?.defaultCurrency]);

  const branchChartData = useMemo(() => {
    if (!report?.branchComparison) return [];
    const curr = selectedCurrency || activeOrg?.defaultCurrency || 'PHP';
    return report.branchComparison.map((b) => {
      const fin = b.financialByCurrency.find((f) => f.currency === curr);
      return {
        name: b.branchCode ? `${b.branchCode} · ${b.name}` : b.name,
        paidRevenue: Number((fin?.paidOrderValue || 0).toFixed(2)),
        netSales: Number((fin?.netSalesAmount || 0).toFixed(2)),
        orders: fin?.paidOrderCount || 0,
      };
    });
  }, [report, selectedCurrency, activeOrg?.defaultCurrency]);

  const handleExport = async (format: 'CSV' | 'XLSX' | 'PDF') => {
    if (!activeOrg || !canExport) return;
    try {
      setExporting(format);
      await organizationService.exportAnalytics(activeOrg.id, format, {
        cafeId: selectedBranchId === 'ALL' ? undefined : selectedBranchId,
        preset,
        from: preset === 'custom' ? fromDate : undefined,
        to: preset === 'custom' ? toDate : undefined,
        timezone: activeOrg.defaultTimezone,
      });
      toast.success(`Exported ${format} report.`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to export ${format}`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <OrganizationShell
      title="Multi-Branch Analytics & BI"
      subtitle="Live organization-wide and branch-filtered financial, fulfillment, loyalty, and discovery performance separated cleanly by currency."
      headerActions={
        canExport && activeOrg ? (
          <div className="flex flex-wrap items-center gap-2">
            {(['CSV', 'XLSX', 'PDF'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExport(fmt)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-brand-charcoal bg-white border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {exporting === fmt ? `Exporting...` : `Export ${fmt}`}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {!activeOrg ? (
        <div className="border border-stone-200 bg-white rounded-xl p-10 text-center text-sm text-stone-600">
          Select or create an organization in the overview tab to inspect branch analytics.
        </div>
      ) : !canView ? (
        <div className="border border-stone-200 bg-white rounded-xl p-8 text-sm text-stone-600 flex items-center gap-3">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Your role does not include permission to view organization analytics.</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Controls Strip */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  Date Window
                </label>
                <div className="inline-flex items-center border border-stone-300 rounded-lg overflow-hidden bg-white">
                  {(
                    [
                      { id: 'last_7_days', label: '7D' },
                      { id: 'last_30_days', label: '30D' },
                      { id: 'last_90_days', label: '90D' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreset(opt.id)}
                      className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        preset === opt.id
                          ? 'bg-brand-charcoal text-white'
                          : 'text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {preset === 'custom' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-500 mb-1">
                      From
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-500 mb-1">
                      To
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  Granularity
                </label>
                <select
                  value={granularity}
                  onChange={(e) => setGranularity(e.target.value as any)}
                  className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="day">Daily</option>
                  <option value="week">Weekly</option>
                  <option value="month">Monthly</option>
                </select>
              </div>

              {currencies.length > 1 && (
                <div>
                  <label className="block text-[11px] font-medium text-stone-500 mb-1">
                    Display Currency
                  </label>
                  <select
                    value={selectedCurrency}
                    onChange={(e) => setSelectedCurrency(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white font-mono"
                  >
                    {currencies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-stone-500">
              {report?.window && (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  {report.window.localStartDate} → {report.window.localEndDate} ({report.window.timezone})
                </span>
              )}
              <button
                type="button"
                onClick={loadAnalytics}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 text-red-800 rounded-xl px-4 py-3 text-xs">
              {error}
            </div>
          )}

          {/* Multi-currency notice if multiple currencies exist */}
          {report && report.financialByCurrency.length > 1 && (
            <div className="border border-stone-200 bg-stone-50 rounded-xl px-4 py-2.5 text-xs text-stone-700">
              Multi-currency activity detected ({report.financialByCurrency.map((f) => f.currency).join(', ')}). Totals are isolated per currency and never summed across currencies.
            </div>
          )}

          {/* Primary Financial KPI Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Paid Revenue ({selectedCurrency || 'PHP'})</p>
              <p className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {formatMoney(activeCurrencySummary?.paidOrderValue || 0, selectedCurrency || 'PHP')}
              </p>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                {activeCurrencySummary?.paidOrderCount || 0} paid orders
              </p>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Net Sales After Refunds</p>
              <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                {formatMoney(activeCurrencySummary?.netSalesAmount || 0, selectedCurrency || 'PHP')}
              </p>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                Refunded: {formatMoney(activeCurrencySummary?.confirmedRefundsAmount || 0, selectedCurrency || 'PHP')}
              </p>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Unpaid / Pending Orders</p>
              <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
                {formatMoney(activeCurrencySummary?.unpaidOrderValue || 0, selectedCurrency || 'PHP')}
              </p>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                {activeCurrencySummary?.unpaidOrderCount || 0} unpaid · Gross {activeCurrencySummary?.grossOrderCount || 0}
              </p>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Paid AOV & Promo Discounts</p>
              <p className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {formatMoney(activeCurrencySummary?.averageOrderValuePaid || 0, selectedCurrency || 'PHP')}
              </p>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                Discounts: {formatMoney(activeCurrencySummary?.promotionalDiscountsAmount || 0, selectedCurrency || 'PHP')}
              </p>
            </div>
          </div>

          {/* Operational Strip */}
          {report?.operations && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              <div>
                <p className="text-[11px] font-medium text-stone-500">Reservations</p>
                <p className="mt-1 text-lg font-semibold text-brand-charcoal tabular-nums">
                  {report.operations.reservationInquiriesCount}
                </p>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  {report.operations.openReservationsCount} open
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone-500">Approved Reviews</p>
                <p className="mt-1 text-lg font-semibold text-brand-charcoal tabular-nums">
                  {report.operations.approvedReviewsCount}
                </p>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  Avg {report.operations.averageReviewRating !== null ? report.operations.averageReviewRating.toFixed(2) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone-500">Organic Views</p>
                <p className="mt-1 text-lg font-semibold text-brand-charcoal tabular-nums">
                  {report.operations.organicProfileViews}
                </p>
                <p className="text-[11px] text-stone-500">Tracked profile views</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone-500">Valid Ad Events</p>
                <p className="mt-1 text-lg font-semibold text-brand-charcoal tabular-nums">
                  {report.operations.validAdImpressions} imp
                </p>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  {report.operations.validAdClicks} clicks
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone-500">Loyalty Accounts</p>
                <p className="mt-1 text-lg font-semibold text-brand-charcoal tabular-nums">
                  {report.operations.loyaltyActiveAccounts}
                </p>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  +{report.operations.loyaltyPointsIssued} / -{report.operations.loyaltyPointsRedeemed} pts
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone-500">Low-Stock SKUs</p>
                <p className="mt-1 text-lg font-semibold text-amber-700 tabular-nums">
                  {report.operations.lowStockSkuCount}
                </p>
                <p className="text-[11px] text-stone-500">Across {report.accessibleBranchCount} branches</p>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Revenue Trend ({selectedCurrency || 'PHP'})
                  </h2>
                  <p className="text-xs text-stone-500">Paid order revenue by {granularity}</p>
                </div>
                <BarChart3 className="w-4 h-4 text-stone-400" aria-hidden="true" />
              </div>
              <div className="h-64">
                {trendChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-stone-500">
                    No trend data in selected window.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#78716c' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#78716c' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="paidRevenue"
                        name={`Paid (${selectedCurrency || 'PHP'})`}
                        stroke="#6F4E37"
                        fill="#6F4E37"
                        fillOpacity={0.16}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Branch Comparison ({selectedCurrency || 'PHP'})
                  </h2>
                  <p className="text-xs text-stone-500">Paid revenue vs net sales per branch</p>
                </div>
              </div>
              <div className="h-64">
                {branchChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-stone-500">
                    No branch comparison records available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={branchChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#78716c' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#78716c' }} />
                      <Tooltip />
                      <Bar dataKey="paidRevenue" name="Paid Revenue" fill="#6F4E37" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="netSales" name="Net Sales" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Branch Comparison Table */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-brand-charcoal">Branch Performance Breakdown</h2>
                <p className="text-xs text-stone-500">
                  Real aggregated figures per branch ({report?.scope === 'BRANCH' ? 'Single branch scope' : 'Organization scope'})
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Branch</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Paid Orders</th>
                    <th className="px-4 py-3 font-semibold text-right">Paid Revenue</th>
                    <th className="px-4 py-3 font-semibold text-right">Net Sales</th>
                    <th className="px-4 py-3 font-semibold text-right">Reservations</th>
                    <th className="px-4 py-3 font-semibold text-right">Reviews</th>
                    <th className="px-4 py-3 font-semibold text-right">Low Stock</th>
                    <th className="px-4 py-3 font-semibold text-right">Ads (Imp / Clicks)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {!report?.branchComparison?.length ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-stone-500">
                        No accessible branches match the current filter.
                      </td>
                    </tr>
                  ) : (
                    report.branchComparison.map((row) => {
                      const fin =
                        row.financialByCurrency.find((f) => f.currency === selectedCurrency) ||
                        row.financialByCurrency[0];
                      return (
                        <tr key={row.cafeId} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3">
                            <div className="font-medium text-brand-charcoal">
                              {row.name}
                              {row.isFlagship ? ' · Flagship' : ''}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {row.branchCode || 'No code'} · {row.city}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-600">{row.status}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {fin?.paidOrderCount || 0}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-brand-charcoal tabular-nums">
                            {formatMoney(fin?.paidOrderValue || 0, fin?.currency || selectedCurrency || 'PHP')}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-700 font-medium tabular-nums">
                            {formatMoney(fin?.netSalesAmount || 0, fin?.currency || selectedCurrency || 'PHP')}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.reservationCount}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {row.approvedReviewsInPeriod}
                            {row.periodAverageRating !== null ? ` (${row.periodAverageRating.toFixed(1)})` : ''}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className={row.lowStockCount > 0 ? 'text-amber-700 font-semibold' : 'text-stone-600'}>
                              {row.lowStockCount} / {row.skuCount}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-stone-600">
                            {row.adImpressions} / {row.adClicks}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
