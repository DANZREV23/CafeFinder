import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Building2,
  ChevronLeft,
  Info,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { BiDateRangeBar } from '@/components/analytics/BiDateRangeBar';
import { BiMetricCard } from '@/components/analytics/BiMetricCard';
import { BiExportAndScheduleBar } from '@/components/analytics/BiExportAndScheduleBar';
import { biAnalyticsApi, formatMoney } from '@/services/biAnalyticsService';
import type {
  BiQueryParams,
  BiReportCategory,
  OwnerBiCafeOption,
  OwnerCustomersReport,
  OwnerDiscoveryReport,
  OwnerLoyaltySupportReport,
  OwnerMarketingReport,
  OwnerOverviewReport,
  OwnerProductsReport,
  OwnerReservationsReport,
  OwnerReviewsReport,
  OwnerSalesReport,
} from '@/types/biAnalytics';

type OwnerBiTab =
  | 'overview'
  | 'sales'
  | 'products'
  | 'customers'
  | 'discovery'
  | 'reviews'
  | 'reservations'
  | 'marketing'
  | 'loyalty'
  | 'definitions';

const TABS: Array<{ id: OwnerBiTab; label: string; exportCategory: BiReportCategory }> = [
  { id: 'overview', label: 'Overview', exportCategory: 'OVERVIEW' },
  { id: 'sales', label: 'Sales & Refunds', exportCategory: 'SALES' },
  { id: 'products', label: 'Products & Stock', exportCategory: 'PRODUCTS' },
  { id: 'customers', label: 'Customers & Privacy', exportCategory: 'CUSTOMERS' },
  { id: 'discovery', label: 'Discovery & Traffic', exportCategory: 'DISCOVERY' },
  { id: 'reviews', label: 'Reviews', exportCategory: 'REVIEWS' },
  { id: 'reservations', label: 'Reservations & Events', exportCategory: 'RESERVATIONS' },
  { id: 'marketing', label: 'Marketing & Ads', exportCategory: 'MARKETING' },
  { id: 'loyalty', label: 'Loyalty & Support', exportCategory: 'LOYALTY' },
  { id: 'definitions', label: 'Metric Definitions', exportCategory: 'OVERVIEW' },
];

export default function OwnerBusinessAnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCafeId = searchParams.get('cafeId') || '';

  const [cafes, setCafes] = useState<OwnerBiCafeOption[]>([]);
  const [cafesLoading, setCafesLoading] = useState(true);
  const [selectedCafeId, setSelectedCafeId] = useState(initialCafeId);
  const [activeTab, setActiveTab] = useState<OwnerBiTab>('overview');

  const [query, setQuery] = useState<BiQueryParams>({
    preset: 'last_30_days',
    compareMode: 'previous_period',
    granularity: 'day',
  });

  // Product table search/sort/pagination
  const [productSearch, setProductSearch] = useState('');
  const [productSort, setProductSort] = useState('paidRevenue');
  const [productPage, setProductPage] = useState(1);

  // Per-tab data states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<OwnerOverviewReport | null>(null);
  const [sales, setSales] = useState<OwnerSalesReport | null>(null);
  const [products, setProducts] = useState<OwnerProductsReport | null>(null);
  const [customers, setCustomers] = useState<OwnerCustomersReport | null>(null);
  const [discovery, setDiscovery] = useState<OwnerDiscoveryReport | null>(null);
  const [reviews, setReviews] = useState<OwnerReviewsReport | null>(null);
  const [reservations, setReservations] = useState<OwnerReservationsReport | null>(null);
  const [marketing, setMarketing] = useState<OwnerMarketingReport | null>(null);
  const [loyalty, setLoyalty] = useState<OwnerLoyaltySupportReport | null>(null);

  useEffect(() => {
    setCafesLoading(true);
    biAnalyticsApi
      .getOwnerCafes()
      .then((list) => {
        setCafes(list);
        if (list.length > 0) {
          const validInitial = list.find((c) => c.id === initialCafeId);
          const nextId = validInitial ? validInitial.id : list[0].id;
          setSelectedCafeId(nextId);
          setQuery((prev) => ({
            ...prev,
            timezone: prev.timezone || (validInitial || list[0]).timezone,
          }));
        }
      })
      .catch((err) => {
        setError(err?.message || 'Failed to load owned cafes');
      })
      .finally(() => setCafesLoading(false));
  }, []);

  const selectedCafe = useMemo(
    () => cafes.find((c) => c.id === selectedCafeId) || null,
    [cafes, selectedCafeId]
  );

  const loadActiveTab = useCallback(async () => {
    if (!selectedCafeId) return;
    if (query.preset === 'custom' && (!query.from || !query.to)) return;

    setLoading(true);
    setError(null);
    try {
      const effectiveQuery = {
        ...query,
        timezone: query.timezone || selectedCafe?.timezone,
      };
      if (activeTab === 'overview' || activeTab === 'definitions') {
        const res = await biAnalyticsApi.getOwnerOverview(selectedCafeId, effectiveQuery);
        setOverview(res);
      } else if (activeTab === 'sales') {
        const res = await biAnalyticsApi.getOwnerSales(selectedCafeId, effectiveQuery);
        setSales(res);
      } else if (activeTab === 'products') {
        const res = await biAnalyticsApi.getOwnerProducts(selectedCafeId, {
          ...effectiveQuery,
          page: productPage,
          limit: 20,
          search: productSearch || undefined,
          sortBy: productSort,
        });
        setProducts(res);
      } else if (activeTab === 'customers') {
        const res = await biAnalyticsApi.getOwnerCustomers(selectedCafeId, effectiveQuery);
        setCustomers(res);
      } else if (activeTab === 'discovery') {
        const res = await biAnalyticsApi.getOwnerDiscovery(selectedCafeId, effectiveQuery);
        setDiscovery(res);
      } else if (activeTab === 'reviews') {
        const res = await biAnalyticsApi.getOwnerReviews(selectedCafeId, effectiveQuery);
        setReviews(res);
      } else if (activeTab === 'reservations') {
        const res = await biAnalyticsApi.getOwnerReservations(selectedCafeId, effectiveQuery);
        setReservations(res);
      } else if (activeTab === 'marketing') {
        const res = await biAnalyticsApi.getOwnerMarketing(selectedCafeId, effectiveQuery);
        setMarketing(res);
      } else if (activeTab === 'loyalty') {
        const res = await biAnalyticsApi.getOwnerLoyaltyAndSupport(selectedCafeId, effectiveQuery);
        setLoyalty(res);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to load business intelligence metrics';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedCafeId, selectedCafe?.timezone, activeTab, query, productPage, productSearch, productSort]);

  useEffect(() => {
    loadActiveTab();
  }, [loadActiveTab]);

  const handleSelectCafe = (id: string) => {
    setSelectedCafeId(id);
    const found = cafes.find((c) => c.id === id);
    setQuery((prev) => ({ ...prev, timezone: found?.timezone }));
    setSearchParams({ cafeId: id });
  };

  const activeWindow =
    overview?.window ||
    sales?.window ||
    products?.window ||
    customers?.window ||
    discovery?.window ||
    reviews?.window ||
    reservations?.window ||
    marketing?.window ||
    loyalty?.window;

  const activeExportCategory =
    TABS.find((t) => t.id === activeTab)?.exportCategory || 'OVERVIEW';

  if (cafesLoading) {
    return (
      <MainLayout>
        <PageContainer className="py-12">
          <div className="h-48 rounded-2xl bg-stone-100 animate-pulse" />
        </PageContainer>
      </MainLayout>
    );
  }

  if (cafes.length === 0) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-xl mx-auto bg-white border border-brand-border rounded-2xl p-8 text-center space-y-4">
            <Building2 className="w-10 h-10 text-brand-coffee mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">
              No Claimed Cafes Found
            </h1>
            <p className="text-sm text-brand-muted">
              Claim or submit a cafe to unlock sales, customer cohort, marketing, and operational Business Intelligence reporting.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                to="/owner/claims"
                className="px-4 py-2 rounded-lg bg-brand-charcoal text-white text-xs font-bold"
              >
                Manage Cafe Claims
              </Link>
              <Link
                to="/owner"
                className="px-4 py-2 rounded-lg border border-brand-border text-xs font-bold text-brand-charcoal"
              >
                Back to Owner Dashboard
              </Link>
            </div>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageContainer className="py-8 md:py-12 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <Link
              to="/owner"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-muted hover:text-brand-coffee"
            >
              <ChevronLeft className="w-4 h-4" />
              Owner Workspace
            </Link>
            <h1 className="text-3xl font-serif font-bold text-brand-charcoal tracking-tight">
              Business Intelligence &amp; Analytics
            </h1>
            <p className="text-sm text-brand-muted">
              Verified store financials, customer engagement, discovery traffic, campaigns, and operations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col gap-1 min-w-[220px]">
              <label className="text-[11px] font-semibold text-brand-muted">Cafe Property</label>
              <select
                value={selectedCafeId}
                onChange={(e) => handleSelectCafe(e.target.value)}
                className="bg-white border border-brand-border text-brand-charcoal rounded-lg px-3 py-2 text-xs font-bold"
                aria-label="Select cafe"
              >
                {cafes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </select>
            </div>
            {selectedCafeId && (
              <Link
                to={`/owner/cafes/${selectedCafeId}/analytics`}
                className="self-end px-3 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-muted hover:text-brand-charcoal bg-white"
              >
                Classic Traffic View
              </Link>
            )}
          </div>
        </div>

        {/* Date Controls & Export Bar */}
        <BiDateRangeBar
          query={query}
          onChange={setQuery}
          resolvedTimezone={activeWindow?.timezone || selectedCafe?.timezone}
          localStartDate={activeWindow?.localStartDate}
          localEndDate={activeWindow?.localEndDate}
          comparisonWindow={activeWindow?.comparison || null}
          loading={loading}
          onRefresh={loadActiveTab}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 bg-stone-100 p-1 rounded-xl border border-brand-border">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-white text-brand-charcoal shadow-xs border border-brand-border/70'
                    : 'text-brand-muted hover:text-brand-charcoal'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <BiExportAndScheduleBar
            scope="CAFE"
            category={activeExportCategory}
            cafeId={selectedCafeId}
            query={query}
          />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            {/* Financial Summary by Currency */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-serif font-bold text-brand-charcoal">
                  Revenue &amp; Financial Ledger Summary
                </h2>
                <span className="text-xs text-brand-muted">{overview.primaryCurrencyNote}</span>
              </div>

              {overview.financialByCurrency.length === 0 ? (
                <div className="bg-white border border-brand-border rounded-2xl p-6 text-xs text-brand-muted">
                  No merchandise orders, gift card purchases, or refunds recorded in this period.
                </div>
              ) : (
                overview.financialByCurrency.map((fin) => {
                  const cmp = overview.financialComparisonByCurrency.find(
                    (c) => c.currency === fin.currency
                  );
                  return (
                    <div key={fin.currency} className="space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-brand-coffee">
                        Currency Bucket: {fin.currency}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <BiMetricCard
                          label={`Paid Revenue (${fin.currency})`}
                          value={formatMoney(fin.paidOrderValue, fin.currency)}
                          delta={cmp?.paidOrderValue}
                          sublabel={`${fin.paidOrderCount} paid orders · AOV ${formatMoney(fin.averageOrderValuePaid, fin.currency)}`}
                          loading={loading}
                        />
                        <BiMetricCard
                          label={`Net Sales (${fin.currency})`}
                          value={formatMoney(fin.netSalesAmount, fin.currency)}
                          delta={cmp?.netSalesAmount}
                          sublabel={`After ${formatMoney(fin.confirmedRefundsAmount, fin.currency)} confirmed refunds`}
                          loading={loading}
                        />
                        <BiMetricCard
                          label={`Gross Placed (${fin.currency})`}
                          value={formatMoney(fin.grossOrderValue, fin.currency)}
                          delta={cmp?.grossOrderValue}
                          sublabel={`${fin.unpaidOrderCount} unpaid/pending (${formatMoney(fin.unpaidOrderValue, fin.currency)})`}
                          loading={loading}
                        />
                        <BiMetricCard
                          label={`Gift Card Sales (${fin.currency})`}
                          value={formatMoney(fin.giftCardSalesAmount, fin.currency)}
                          delta={cmp?.giftCardSalesAmount}
                          sublabel={`Prepaid liability · ${formatMoney(fin.giftCardRedeemedAmount, fin.currency)} redeemed`}
                          loading={loading}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Operational KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <BiMetricCard
                label="Organic Profile Views"
                value={overview.operationalKpis.organicProfileViews.current.toLocaleString()}
                delta={overview.operationalKpis.organicProfileViews}
                sublabel="24h deduplicated visits"
                loading={loading}
              />
              <BiMetricCard
                label="Approved Reviews"
                value={overview.operationalKpis.approvedReviews.current.toLocaleString()}
                delta={overview.operationalKpis.approvedReviews}
                sublabel={`Avg ${overview.operationalKpis.periodApprovedAvgRating.toFixed(2)} ★ · ${overview.operationalKpis.pendingModerationReviewsCount} pending`}
                loading={loading}
              />
              <BiMetricCard
                label="Reservation Inquiries"
                value={overview.operationalKpis.reservationInquiries.current.toLocaleString()}
                delta={overview.operationalKpis.reservationInquiries}
                sublabel={`${overview.operationalKpis.totalNonSpamInquiries} total non-spam inquiries`}
                loading={loading}
              />
              <BiMetricCard
                label="Verified Ad Traffic"
                value={`${overview.operationalKpis.verifiedAdClicks.toLocaleString()} clicks`}
                sublabel={`${overview.operationalKpis.verifiedAdImpressions.toLocaleString()} impressions · ${overview.operationalKpis.openSupportCasesCount} open support`}
                loading={loading}
              />
            </div>

            {/* Time Series Chart */}
            <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-serif font-bold text-brand-charcoal">
                  Daily Orders &amp; Organic Discovery Trend
                </h3>
                <span className="text-xs text-brand-muted tabular-nums">
                  {overview.timeSeries.length} intervals ({overview.window.granularity})
                </span>
              </div>
              {overview.timeSeries.length === 0 ? (
                <p className="text-xs text-brand-muted py-12 text-center">No series data available.</p>
              ) : (
                <div className="h-[280px] w-full">
                  <ResponsiveContainer>
                    <AreaChart data={overview.timeSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece7e1" />
                      <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#6b635b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#6b635b' }} />
                      <Tooltip />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="profileViews"
                        name="Profile Views"
                        stroke="#8b5e3c"
                        fill="#8b5e3c"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="paidOrders"
                        name="Paid Orders"
                        stroke="#059669"
                        fill="#059669"
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: SALES & REFUNDS */}
        {activeTab === 'sales' && sales && (
          <div className="space-y-6">
            <div className="bg-white border border-brand-border rounded-2xl p-5 overflow-x-auto">
              <h2 className="text-base font-serif font-bold text-brand-charcoal mb-4">
                Multi-Currency Financial Ledger Breakdown
              </h2>
              {sales.financialByCurrency.length === 0 ? (
                <p className="text-xs text-brand-muted py-4">No financial records in selected period.</p>
              ) : (
                <table className="w-full text-xs text-left tabular-nums">
                  <thead>
                    <tr className="border-b border-brand-border text-brand-muted uppercase text-[10px]">
                      <th className="py-2 pr-4">Currency</th>
                      <th className="py-2 px-3 text-right">Placed Orders</th>
                      <th className="py-2 px-3 text-right">Gross Placed</th>
                      <th className="py-2 px-3 text-right">Paid Orders</th>
                      <th className="py-2 px-3 text-right">Paid Revenue</th>
                      <th className="py-2 px-3 text-right">Refunds</th>
                      <th className="py-2 px-3 text-right">Net Sales</th>
                      <th className="py-2 px-3 text-right">Promo Discounts</th>
                      <th className="py-2 pl-3 text-right">Gift Card Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {sales.financialByCurrency.map((f) => (
                      <tr key={f.currency} className="hover:bg-stone-50">
                        <td className="py-3 pr-4 font-bold text-brand-charcoal">{f.currency}</td>
                        <td className="py-3 px-3 text-right">{f.grossOrderCount}</td>
                        <td className="py-3 px-3 text-right">{formatMoney(f.grossOrderValue, f.currency)}</td>
                        <td className="py-3 px-3 text-right">{f.paidOrderCount}</td>
                        <td className="py-3 px-3 text-right font-semibold">{formatMoney(f.paidOrderValue, f.currency)}</td>
                        <td className="py-3 px-3 text-right text-rose-600">-{formatMoney(f.confirmedRefundsAmount, f.currency)}</td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatMoney(f.netSalesAmount, f.currency)}</td>
                        <td className="py-3 px-3 text-right">{formatMoney(f.promotionalDiscountsAmount, f.currency)}</td>
                        <td className="py-3 pl-3 text-right">{formatMoney(f.giftCardSalesAmount, f.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-brand-border rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">Fulfillment Method Mix</h3>
                <div className="space-y-2 text-xs tabular-nums">
                  {Object.entries(sales.fulfillmentMethodBreakdown).length === 0 ? (
                    <p className="text-brand-muted">No orders in window.</p>
                  ) : (
                    Object.entries(sales.fulfillmentMethodBreakdown).map(([method, info]) => (
                      <div key={method} className="flex items-center justify-between py-2 border-b border-stone-100 last:border-0">
                        <div>
                          <p className="font-semibold text-brand-charcoal">{method.replace(/_/g, ' ')}</p>
                          <p className="text-[11px] text-brand-muted">
                            {info.paidCount} paid / {info.count} total placed
                          </p>
                        </div>
                        <div className="text-right font-semibold">
                          {Object.entries(info.byCurrency)
                            .map(([cur, val]) => formatMoney(val, cur))
                            .join(' · ') || '—'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-brand-border rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">
                  Returns &amp; Refunds ({sales.returns.totalReturnRequests} requests)
                </h3>
                <div className="space-y-2 text-xs tabular-nums">
                  {Object.entries(sales.returns.byStatus).map(([status, count]) => (
                    <div key={status} className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="font-medium text-brand-charcoal">{status.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{count}</span>
                    </div>
                  ))}
                  {Object.entries(sales.refundsByStatus).map(([status, info]) => (
                    <div key={status} className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="text-brand-muted">Refund: {status}</span>
                      <span className="font-semibold">
                        {info.count} (
                        {Object.entries(info.byCurrency)
                          .map(([c, v]) => formatMoney(v, c))
                          .join(', ')}
                        )
                      </span>
                    </div>
                  ))}
                  {sales.returns.totalReturnRequests === 0 && Object.keys(sales.refundsByStatus).length === 0 && (
                    <p className="text-brand-muted">No return requests or refunds in this period.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-brand-charcoal">Order Volume Trend</h3>
              <div className="h-[260px]">
                <ResponsiveContainer>
                  <BarChart data={sales.trendSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece7e1" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="paidOrders" name="Paid Orders" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cancelledOrFailedOrders" name="Cancelled / Failed" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* TAB: PRODUCTS & INVENTORY */}
        {activeTab === 'products' && products && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <BiMetricCard label="Catalog Products" value={products.inventorySummary.totalProducts} />
              <BiMetricCard label="Published Items" value={products.inventorySummary.publishedCount} />
              <BiMetricCard label="Low Stock Alerts" value={products.inventorySummary.lowStockCount} />
              <BiMetricCard label="Out of Stock" value={products.inventorySummary.outOfStockCount} />
            </div>

            <div className="bg-white border border-brand-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-brand-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setProductPage(1);
                    }}
                    placeholder="Search product name, SKU, or category..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-brand-border rounded-lg"
                  />
                </div>
                <select
                  value={productSort}
                  onChange={(e) => setProductSort(e.target.value)}
                  className="border border-brand-border rounded-lg px-3 py-2 text-xs font-semibold"
                >
                  <option value="paidRevenue">Sort: Paid Revenue</option>
                  <option value="unitsPaid">Sort: Units Sold (Paid)</option>
                  <option value="returnRate">Sort: Return Rate %</option>
                  <option value="stockQuantity">Sort: Lowest Stock First</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead>
                    <tr className="border-b border-brand-border text-brand-muted uppercase text-[10px]">
                      <th className="py-2 pr-4">Product</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Stock</th>
                      <th className="py-2 px-3 text-right">Units Paid</th>
                      <th className="py-2 px-3 text-right">Returned</th>
                      <th className="py-2 px-3 text-right">Return Rate</th>
                      <th className="py-2 pl-3 text-right">Paid Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {products.products.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-brand-muted">
                          No matching products found.
                        </td>
                      </tr>
                    ) : (
                      products.products.map((p) => (
                        <tr key={p.productId} className="hover:bg-stone-50">
                          <td className="py-3 pr-4">
                            <p className="font-bold text-brand-charcoal">{p.name}</p>
                            <p className="text-[11px] text-brand-muted">
                              {p.sku || 'No SKU'} · {p.status}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-brand-muted">{p.categoryName}</td>
                          <td className="py-3 px-3 text-right">
                            <span
                              className={
                                p.isOutOfStock
                                  ? 'text-rose-600 font-bold'
                                  : p.isLowStock
                                  ? 'text-amber-600 font-bold'
                                  : 'text-brand-charcoal'
                              }
                            >
                              {p.stockQuantity}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold">{p.unitsPaid}</td>
                          <td className="py-3 px-3 text-right">{p.unitsReturned}</td>
                          <td className="py-3 px-3 text-right">{p.returnRatePercent}%</td>
                          <td className="py-3 pl-3 text-right font-bold">
                            {formatMoney(p.paidRevenue, p.currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {products.pagination.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-brand-muted">
                  <span>
                    Page {products.pagination.page} of {products.pagination.totalPages} ({products.pagination.total} items)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={productPage <= 1}
                      onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-brand-border disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={productPage >= products.pagination.totalPages}
                      onClick={() => setProductPage((p) => p + 1)}
                      className="px-3 py-1 rounded border border-brand-border disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: CUSTOMERS & PRIVACY */}
        {activeTab === 'customers' && customers && (
          <div className="space-y-6">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Privacy-Preserving Cohort Reporting</p>
                <p className="mt-0.5">{customers.privacyNotice}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <BiMetricCard
                label="Unique Registered Buyers"
                value={customers.summary.uniqueRegisteredOrderingCustomers.toLocaleString()}
                sublabel={`${customers.summary.newRegisteredOrderingCustomers} new · ${customers.summary.returningRegisteredOrderingCustomers} returning`}
              />
              <BiMetricCard
                label="Repeat Customer Rate"
                value={`${customers.summary.repeatCustomerRatePercent}%`}
                sublabel={`${customers.summary.guestCheckoutOrdersCount} anonymous guest checkout orders`}
              />
              <BiMetricCard
                label="Active Loyalty Members"
                value={customers.summary.activeLoyaltyMembers.toLocaleString()}
                sublabel={`${customers.summary.loyaltyPointsOutstandingBalance.toLocaleString()} points outstanding (non-cash)`}
              />
              <BiMetricCard
                label="Lifetime Favorites"
                value={customers.summary.lifetimeFavorites.toLocaleString()}
              />
              <BiMetricCard
                label="Lifetime Followers"
                value={customers.summary.lifetimeFollowers.toLocaleString()}
              />
            </div>
          </div>
        )}

        {/* TAB: DISCOVERY & TRAFFIC */}
        {activeTab === 'discovery' && discovery && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-serif font-bold text-brand-charcoal">
                  Organic Discovery &amp; Engagement Events
                </h2>
                <p className="text-xs text-brand-muted">
                  Direct user exploration actions on your cafe listing (separate from paid ads).
                </p>
              </div>
              <div className="divide-y divide-stone-100 text-xs tabular-nums">
                {[
                  ['Profile Views (24h deduped)', discovery.organicDiscovery.profileViews],
                  ['Product Views', discovery.organicDiscovery.productViews],
                  ['Directions Clicks', discovery.organicDiscovery.directionsClicks],
                  ['Website Clicks', discovery.organicDiscovery.websiteClicks],
                  ['Phone Clicks', discovery.organicDiscovery.phoneClicks],
                  ['Instagram Clicks', discovery.organicDiscovery.instagramClicks],
                  ['Facebook Clicks', discovery.organicDiscovery.facebookClicks],
                  ['Favorites Added', discovery.organicDiscovery.favoritesAdded],
                  ['Inquiries Submitted', discovery.organicDiscovery.inquiriesSubmitted],
                  ['Tracked Product Orders', discovery.organicDiscovery.productOrdersTracked],
                ].map(([label, val]) => (
                  <div key={String(label)} className="flex justify-between py-2.5">
                    <span className="text-brand-charcoal font-medium">{label}</span>
                    <span className="font-bold">{Number(val).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-serif font-bold text-brand-charcoal">
                  Verified Paid Advertising Traffic
                </h2>
                <p className="text-xs text-brand-muted">
                  Only validated, non-duplicate, non-suspicious advertising events are counted.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                <div className="p-3 rounded-xl bg-stone-50 border border-brand-border">
                  <p className="text-[10px] uppercase text-brand-muted font-bold">Impressions</p>
                  <p className="text-lg font-bold text-brand-charcoal mt-1">
                    {discovery.paidAdvertisingTraffic.totalVerifiedImpressions.toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 border border-brand-border">
                  <p className="text-[10px] uppercase text-brand-muted font-bold">Clicks</p>
                  <p className="text-lg font-bold text-brand-charcoal mt-1">
                    {discovery.paidAdvertisingTraffic.totalVerifiedClicks.toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 border border-brand-border">
                  <p className="text-[10px] uppercase text-brand-muted font-bold">CTR</p>
                  <p className="text-lg font-bold text-brand-coffee mt-1">
                    {discovery.paidAdvertisingTraffic.ctrPercent}%
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs tabular-nums">
                <h3 className="font-bold text-brand-charcoal">By Placement Slot</h3>
                {Object.entries(discovery.paidAdvertisingTraffic.byPlacement).length === 0 ? (
                  <p className="text-brand-muted">No verified ad traffic in this window.</p>
                ) : (
                  Object.entries(discovery.paidAdvertisingTraffic.byPlacement).map(([slot, m]) => (
                    <div key={slot} className="flex justify-between py-2 border-b border-stone-100">
                      <span className="font-medium">{slot.replace(/_/g, ' ')}</span>
                      <span>
                        {m.impressions} imp · {m.clicks} clicks ({m.ctrPercent}% CTR)
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: REVIEWS */}
        {activeTab === 'reviews' && reviews && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <BiMetricCard
                label="Period Approved Rating"
                value={`${reviews.periodApprovedAverageRating.toFixed(2)} ★`}
                sublabel={`${reviews.periodApprovedCount} approved reviews in period`}
              />
              <BiMetricCard
                label="Lifetime Approved Avg"
                value={`${reviews.cafe.lifetimeApprovedAverage.toFixed(2)} ★`}
                sublabel={`${reviews.cafe.lifetimeApprovedCount} total approved reviews`}
              />
              <BiMetricCard
                label="Owner Response Rate"
                value={`${reviews.responseRatePercent}%`}
                sublabel={`${reviews.ownerResponsesCount} approved owner responses`}
              />
              <BiMetricCard
                label="Sub-Ratings (Period)"
                value={
                  reviews.subRatingsAverage.coffee !== null
                    ? `${reviews.subRatingsAverage.coffee} / ${reviews.subRatingsAverage.ambiance ?? '-'} / ${reviews.subRatingsAverage.service ?? '-'}`
                    : 'N/A'
                }
                sublabel="Coffee / Ambiance / Service"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">
                  Approved Rating Distribution (Period)
                </h3>
                {[5, 4, 3, 2, 1].map((star) => {
                  const cnt = reviews.approvedRatingDistribution[star] || 0;
                  const pct =
                    reviews.periodApprovedCount > 0
                      ? (cnt / reviews.periodApprovedCount) * 100
                      : 0;
                  return (
                    <div key={star} className="space-y-1 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="font-semibold">{star} Stars</span>
                        <span className="text-brand-muted">{cnt}</span>
                      </div>
                      <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-coffee rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">
                  Review Moderation Statuses (Period)
                </h3>
                <div className="divide-y divide-stone-100 text-xs tabular-nums">
                  {Object.entries(reviews.moderationStatusBreakdown).length === 0 ? (
                    <p className="text-brand-muted">No reviews submitted in this period.</p>
                  ) : (
                    Object.entries(reviews.moderationStatusBreakdown).map(([st, cnt]) => (
                      <div key={st} className="flex justify-between py-2">
                        <span className="font-medium">{st}</span>
                        <span className="font-bold">{cnt}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: RESERVATIONS & EVENTS */}
        {activeTab === 'reservations' && reservations && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <BiMetricCard
                label="Reservation Inquiries"
                value={reservations.reservations.totalNonSpamRequests}
                sublabel="Non-spam RESERVATION & PRIVATE_EVENT"
              />
              <BiMetricCard
                label="Open / Pending"
                value={reservations.reservations.openOrPendingRequests}
                sublabel="Awaiting cafe response"
              />
              <BiMetricCard
                label="Responded / Closed"
                value={reservations.reservations.respondedOrClosedRequests}
              />
              <BiMetricCard
                label="Events & Specials"
                value={reservations.events.totalCreated + reservations.specials.totalCreated}
                sublabel={`${reservations.publishedAnnouncementsCount} published announcements`}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs tabular-nums">
              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">
                  Reservation Inquiry Status Breakdown
                </h3>
                {Object.entries(reservations.reservations.byStatus).length === 0 ? (
                  <p className="text-brand-muted">No reservation requests in this period.</p>
                ) : (
                  Object.entries(reservations.reservations.byStatus).map(([st, cnt]) => (
                    <div key={st} className="flex justify-between py-2 border-b border-stone-100">
                      <span>{st.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{cnt}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">All Customer Inquiries by Category</h3>
                {Object.entries(reservations.allInquiriesByCategory).length === 0 ? (
                  <p className="text-brand-muted">No inquiries recorded in this period.</p>
                ) : (
                  Object.entries(reservations.allInquiriesByCategory).map(([cat, cnt]) => (
                    <div key={cat} className="flex justify-between py-2 border-b border-stone-100">
                      <span>{cat.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{cnt}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: MARKETING & ADS */}
        {activeTab === 'marketing' && marketing && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <BiMetricCard
                label="Promo Campaigns"
                value={marketing.promotions.activeCampaigns}
                sublabel={`${marketing.promotions.totalCampaigns} total campaigns · ${marketing.promotions.redeemedCount} redemptions`}
              />
              <BiMetricCard
                label="Promo Discounts Given"
                value={
                  Object.entries(marketing.promotions.discountsGivenByCurrency)
                    .map(([c, v]) => formatMoney(v, c))
                    .join(' · ') || formatMoney(0)
                }
                sublabel="Verified REDEEMED totals"
              />
              <BiMetricCard
                label="Verified Ad Clicks"
                value={marketing.advertising.verifiedClicksInPeriod.toLocaleString()}
                sublabel={`${marketing.advertising.verifiedImpressionsInPeriod.toLocaleString()} impressions · ${marketing.advertising.ctrPercent}% CTR`}
              />
              <BiMetricCard
                label="Paid Ad Conversions"
                value={marketing.advertising.paidOrderConversionsInPeriod.toLocaleString()}
                sublabel={`${marketing.advertising.suspiciousFilteredEventsInPeriod} suspicious events filtered`}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">Top Coupon Redemptions</h3>
                <div className="divide-y divide-stone-100 text-xs tabular-nums">
                  {marketing.promotions.topCoupons.length === 0 ? (
                    <p className="text-brand-muted py-4">No coupon redemptions in this period.</p>
                  ) : (
                    marketing.promotions.topCoupons.map((cp) => (
                      <div key={cp.code} className="flex justify-between py-2">
                        <span className="font-mono font-bold text-brand-charcoal">{cp.code}</span>
                        <span>
                          {cp.count} uses ·{' '}
                          {Object.entries(cp.byCurrency)
                            .map(([c, v]) => formatMoney(v, c))
                            .join(', ')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-brand-charcoal">Advertising Campaigns</h3>
                <div className="divide-y divide-stone-100 text-xs tabular-nums">
                  {marketing.advertising.campaigns.length === 0 ? (
                    <p className="text-brand-muted py-4">No advertising campaigns found.</p>
                  ) : (
                    marketing.advertising.campaigns.map((ad) => (
                      <div key={ad.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-brand-charcoal">{ad.name}</p>
                          <p className="text-[11px] text-brand-muted">
                            {ad.status} · {ad.placementType} · {ad.pricingModel}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">
                            {formatMoney(ad.spentAmount, ad.currency)} /{' '}
                            {formatMoney(ad.budgetAmount, ad.currency)}
                          </p>
                          <p className="text-[11px] text-brand-muted">
                            {ad.impressions} imp · {ad.clicks} clicks · {ad.conversions} conv
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: LOYALTY & SUPPORT */}
        {activeTab === 'loyalty' && loyalty && (
          <div className="space-y-6">
            <div className="bg-stone-50 border border-brand-border rounded-xl p-4 flex items-start gap-2.5 text-xs text-brand-charcoal">
              <Info className="w-4 h-4 text-brand-coffee shrink-0 mt-0.5" />
              <span>{loyalty.loyalty.note}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <BiMetricCard
                label="Loyalty Points Issued"
                value={loyalty.loyalty.pointsIssuedNonCash.toLocaleString()}
                sublabel="Non-cash engagement points"
              />
              <BiMetricCard
                label="Loyalty Points Redeemed"
                value={loyalty.loyalty.pointsRedeemedNonCash.toLocaleString()}
              />
              <BiMetricCard
                label="Support Cases (Period)"
                value={loyalty.support.totalCasesInPeriod}
                sublabel={
                  loyalty.support.avgFirstResponseHours !== null
                    ? `Avg 1st response: ${loyalty.support.avgFirstResponseHours}h`
                    : 'No response SLA data yet'
                }
              />
              <BiMetricCard
                label="Active Gift Card Liability"
                value={
                  Object.entries(loyalty.giftCards.activeLiabilityByCurrency)
                    .map(([cur, d]) => formatMoney(d.unredeemedBalance, cur))
                    .join(' · ') || formatMoney(0)
                }
                sublabel="Unredeemed active balances"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs tabular-nums">
              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-2">
                <h3 className="text-sm font-bold text-brand-charcoal">Support Cases by Status</h3>
                {Object.entries(loyalty.support.byStatus).length === 0 ? (
                  <p className="text-brand-muted">No support cases in this window.</p>
                ) : (
                  Object.entries(loyalty.support.byStatus).map(([st, cnt]) => (
                    <div key={st} className="flex justify-between py-2 border-b border-stone-100">
                      <span>{st.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{cnt}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-2">
                <h3 className="text-sm font-bold text-brand-charcoal">Support Cases by Category</h3>
                {Object.entries(loyalty.support.byCategory).length === 0 ? (
                  <p className="text-brand-muted">No support cases in this window.</p>
                ) : (
                  Object.entries(loyalty.support.byCategory).map(([cat, cnt]) => (
                    <div key={cat} className="flex justify-between py-2 border-b border-stone-100">
                      <span>{cat.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{cnt}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: METRIC DEFINITIONS */}
        {activeTab === 'definitions' && overview && (
          <div className="bg-white border border-brand-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-brand-coffee" />
              <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                Business Intelligence Metric Definitions &amp; Formulas
              </h2>
            </div>
            <div className="divide-y divide-stone-100">
              {overview.metricDefinitions.map((def) => (
                <div key={def.key} className="py-3 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-coffee">
                      {def.category}
                    </span>
                    <p className="font-bold text-brand-charcoal">{def.label}</p>
                  </div>
                  <p className="md:col-span-2 text-brand-muted leading-relaxed">{def.formula}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </PageContainer>
    </MainLayout>
  );
}
