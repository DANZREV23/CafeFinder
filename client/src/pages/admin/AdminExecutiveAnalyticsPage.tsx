import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BookOpen, Database, ShieldAlert } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { BiDateRangeBar } from '@/components/analytics/BiDateRangeBar';
import { BiMetricCard } from '@/components/analytics/BiMetricCard';
import { BiExportAndScheduleBar } from '@/components/analytics/BiExportAndScheduleBar';
import { biAnalyticsApi, formatMoney } from '@/services/biAnalyticsService';
import type {
  AdminExecutiveReport,
  AdminPlatformOperationsReport,
  BiQueryParams,
} from '@/types/biAnalytics';

export default function AdminExecutiveAnalyticsPage() {
  const [query, setQuery] = useState<BiQueryParams>({
    preset: 'last_30_days',
    compareMode: 'previous_period',
    granularity: 'day',
    timezone: 'UTC',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exec, setExec] = useState<AdminExecutiveReport | null>(null);
  const [ops, setOps] = useState<AdminPlatformOperationsReport | null>(null);
  const [generatingSnap, setGeneratingSnap] = useState(false);

  const loadData = useCallback(async () => {
    if (query.preset === 'custom' && (!query.from || !query.to)) return;
    setLoading(true);
    setError(null);
    try {
      const [execRes, opsRes] = await Promise.all([
        biAnalyticsApi.getAdminExecutive(query),
        biAnalyticsApi.getAdminPlatformOperations(query),
      ]);
      setExec(execRes);
      setOps(opsRes);
    } catch (err: any) {
      const msg = err?.message || 'Failed to load executive analytics';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerateSnapshot = async () => {
    setGeneratingSnap(true);
    try {
      const res = await biAnalyticsApi.generateDailySnapshots();
      toast.success(
        `Snapshots updated for ${res.periodKey} (${res.cafeSnapshotsGenerated} cafes + platform)`
      );
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Snapshot generation failed');
    } finally {
      setGeneratingSnap(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#ea580c]">
            Executive Business Intelligence
          </p>
          <h1 className="text-3xl font-bold text-stone-900 tracking-tight mt-1">
            Platform Executive Overview
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Verified marketplace revenue, directory growth, support disputes, promotions, and ad monetization across CafeFinder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateSnapshot}
            disabled={generatingSnap}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            {generatingSnap ? 'Snapshotting...' : 'Refresh Daily Snapshot'}
          </button>
          <Link
            to="/admin/analytics/data-quality"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-800 hover:bg-stone-50"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
            Data Quality Diagnostics
          </Link>
        </div>
      </div>

      <BiDateRangeBar
        query={query}
        onChange={setQuery}
        resolvedTimezone={exec?.window.timezone}
        localStartDate={exec?.window.localStartDate}
        localEndDate={exec?.window.localEndDate}
        comparisonWindow={exec?.window.comparison || null}
        loading={loading}
        onRefresh={loadData}
      />

      <div className="flex justify-end">
        <BiExportAndScheduleBar scope="PLATFORM" category="EXECUTIVE" query={query} />
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {exec && (
        <>
          {/* Footprint + Activity KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <BiMetricCard
              label="Total Registered Users"
              value={exec.platformFootprint.totalUsers.toLocaleString()}
              delta={exec.periodActivity.newUsers}
              sublabel={`${exec.platformFootprint.activeUsers.toLocaleString()} active accounts · +${exec.periodActivity.newUsers.current} new`}
              loading={loading}
            />
            <BiMetricCard
              label="Published Cafes"
              value={exec.platformFootprint.publishedCafes.toLocaleString()}
              sublabel={`${exec.platformFootprint.totalCafes} total · ${exec.periodActivity.newCafeSubmissions} submissions · ${exec.periodActivity.approvedOwnerClaims} claims approved`}
              loading={loading}
            />
            <BiMetricCard
              label="Approved Reviews"
              value={exec.periodActivity.approvedReviews.current.toLocaleString()}
              delta={exec.periodActivity.approvedReviews}
              sublabel={`${exec.periodActivity.reservationInquiries.current} reservation inquiries (non-spam)`}
              loading={loading}
            />
            <BiMetricCard
              label="Open Support / Disputes"
              value={exec.platformFootprint.openSupportCases.toLocaleString()}
              sublabel={`${exec.platformFootprint.escalatedDisputes} escalated · ${exec.platformFootprint.activeAdvertisingCampaigns} active ads`}
              loading={loading}
            />
          </div>

          {/* Multi-Currency Financial Summary */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-stone-900">
                Platform Store &amp; Gift Card Financials (Separated by Currency)
              </h2>
              <span className="text-xs text-stone-500">
                No automatic cross-currency blending applied
              </span>
            </div>
            {exec.financialByCurrency.length === 0 ? (
              <p className="text-xs text-stone-500 py-4">No store or gift card activity in this window.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                      <th className="py-2 pr-4">Currency</th>
                      <th className="py-2 px-3 text-right">Placed Value</th>
                      <th className="py-2 px-3 text-right">Paid Orders</th>
                      <th className="py-2 px-3 text-right">Paid Revenue</th>
                      <th className="py-2 px-3 text-right">Confirmed Refunds</th>
                      <th className="py-2 px-3 text-right">Net Sales</th>
                      <th className="py-2 px-3 text-right">Promo Discounts</th>
                      <th className="py-2 px-3 text-right">Gift Card Sales</th>
                      <th className="py-2 pl-3 text-right">Verified Ad Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {exec.financialByCurrency.map((f) => (
                      <tr key={f.currency} className="hover:bg-stone-50">
                        <td className="py-3 pr-4 font-bold text-stone-900">{f.currency}</td>
                        <td className="py-3 px-3 text-right">{formatMoney(f.grossOrderValue, f.currency)}</td>
                        <td className="py-3 px-3 text-right">{f.paidOrderCount}</td>
                        <td className="py-3 px-3 text-right font-semibold">{formatMoney(f.paidOrderValue, f.currency)}</td>
                        <td className="py-3 px-3 text-right text-rose-600">-{formatMoney(f.confirmedRefundsAmount, f.currency)}</td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatMoney(f.netSalesAmount, f.currency)}</td>
                        <td className="py-3 px-3 text-right">{formatMoney(f.promotionalDiscountsAmount, f.currency)}</td>
                        <td className="py-3 px-3 text-right">{formatMoney(f.giftCardSalesAmount, f.currency)}</td>
                        <td className="py-3 pl-3 text-right font-semibold text-[#ea580c]">
                          {formatMoney(exec.advertisingRevenueByCurrency[f.currency] || 0, f.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Trend Chart & Top Cafes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-stone-900">
                User Growth &amp; Paid Order Volume
              </h2>
              <div className="h-[280px]">
                <ResponsiveContainer>
                  <AreaChart data={exec.timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="newUsers"
                      name="New Users"
                      stroke="#ea580c"
                      fill="#ea580c"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="paidOrders"
                      name="Paid Orders"
                      stroke="#059669"
                      fill="#059669"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-bold text-stone-900">Top Cafes by Paid Orders</h2>
              <div className="divide-y divide-stone-100 text-xs tabular-nums">
                {exec.topCafesByPaidOrders.length === 0 ? (
                  <p className="text-stone-500 py-6">No paid orders in this window.</p>
                ) : (
                  exec.topCafesByPaidOrders.map((row) => (
                    <div key={`${row.cafeId}-${row.currency}`} className="py-2.5 flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-stone-900 truncate">{row.cafeName}</p>
                        <p className="text-[11px] text-stone-500">
                          {row.city} · {row.paidOrderCount} paid orders
                        </p>
                      </div>
                      <span className="font-bold text-stone-900 shrink-0">
                        {formatMoney(row.paidOrderValue, row.currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Operations Breakdown */}
          {ops && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs tabular-nums">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold text-stone-900">Fulfillment Operations</h3>
                {ops.fulfillmentBreakdown.length === 0 ? (
                  <p className="text-stone-500">No fulfillment activity.</p>
                ) : (
                  ops.fulfillmentBreakdown.map((f, i) => (
                    <div key={i} className="flex justify-between py-1.5 border-b border-stone-100">
                      <span>
                        {f.method} · {f.status}
                      </span>
                      <span className="font-bold">{f.count}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold text-stone-900">Promotions &amp; Advertising Events</h3>
                {ops.promotionalEvents.map((p) => (
                  <div key={p.eventType} className="flex justify-between py-1.5 border-b border-stone-100">
                    <span>Promo: {p.eventType}</span>
                    <span className="font-bold">{p.count}</span>
                  </div>
                ))}
                {ops.advertisingEvents.map((a, i) => (
                  <div key={i} className="flex justify-between py-1.5 border-b border-stone-100">
                    <span>
                      Ad: {a.eventType} {a.isSuspicious ? '(Suspicious)' : '(Verified)'}
                    </span>
                    <span className="font-bold">{a.count}</span>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold text-stone-900">Top Audited System Actions</h3>
                {ops.topSystemActivityActions.length === 0 ? (
                  <p className="text-stone-500">No audit events recorded.</p>
                ) : (
                  ops.topSystemActivityActions.slice(0, 8).map((a) => (
                    <div key={a.action} className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="font-mono text-[11px] truncate pr-2">{a.action}</span>
                      <span className="font-bold">{a.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Metric Definitions */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#ea580c]" />
              <h2 className="text-sm font-bold text-stone-900">Executive Metric Definitions</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {exec.metricDefinitions.map((def) => (
                <div key={def.key} className="p-3 rounded-xl bg-stone-50 border border-stone-200/70">
                  <p className="font-bold text-stone-900">{def.label}</p>
                  <p className="text-stone-600 mt-1">{def.formula}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
