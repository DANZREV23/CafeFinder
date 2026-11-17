import React, { useCallback, useEffect, useState } from 'react';
import {
  FlaskConical,
  Search,
  Wallet,
  CreditCard,
  Banknote,
  Sparkles,
  CheckCircle2,
  XCircle,
  Clock,
  Coffee,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Copy,
} from 'lucide-react';
import { clsx } from 'clsx';
import { toast } from 'react-hot-toast';
import {
  adminService,
  AdminSandboxCafeSummary,
  AdminSandboxOverviewData,
  SandboxPaymentRecord,
} from '../../services/adminService';
import { CAFE_PAYMENT_MODES, getPaymentModeLabel } from '../../utils/paymentModes';
import { AdminCafeSandboxPaymentPanel } from '../../components/admin/AdminCafeSandboxPaymentPanel';

export const AdminSandboxPaymentsPage: React.FC = () => {
  const [overview, setOverview] = useState<AdminSandboxOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedCafe, setSelectedCafe] = useState<AdminSandboxCafeSummary | null>(null);
  const [generatingCafeId, setGeneratingCafeId] = useState<string | null>(null);
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getSandboxOverview({
        search: appliedSearch || undefined,
        page,
        limit: 12,
      });
      if (res.success && res.data) {
        setOverview(res.data);
        setSelectedCafe((prev) => {
          if (!res.data.cafes.length) return null;
          if (prev) {
            const match = res.data.cafes.find((c) => c.id === prev.id);
            if (match) return match;
          }
          return res.data.cafes[0];
        });
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load sandbox payments overview');
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, page]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleQuickSetupAll = async (cafe: AdminSandboxCafeSummary) => {
    setGeneratingCafeId(cafe.id);
    try {
      const res = await adminService.generateCafeSandboxConfigs(cafe.id, 'ALL', true);
      if (res.success) {
        toast.success(
          `Sandbox setups generated for ${res.data.generatedCount} enabled method(s) on ${cafe.name}`
        );
        setSelectedCafe(cafe);
        await loadOverview();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate sandbox setup');
    } finally {
      setGeneratingCafeId(null);
    }
  };

  const handleSimulateRecentStatus = async (
    payment: SandboxPaymentRecord,
    status: 'PENDING' | 'PAID' | 'FAILED'
  ) => {
    setUpdatingPaymentId(payment.id);
    try {
      const res = await adminService.updateSandboxPaymentStatus(payment.id, status);
      if (res.success) {
        toast.success(`${payment.referenceCode} updated to ${status}`);
        await loadOverview();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status');
    } finally {
      setUpdatingPaymentId(null);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider">
            <FlaskConical className="w-4 h-4" />
            <span>Payment Testing &amp; Gateway Simulation</span>
          </div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight mt-1">
            Sandbox Payment Management
          </h1>
          <p className="text-sm text-stone-500">
            Configure sandbox gateway credentials and generate simulated payments for each enabled payment method per cafe.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search cafes by name or city..."
            className="w-full pl-9 pr-20 py-2 bg-white border border-stone-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Main Split Layout: Cafe Selector List + Active Cafe Sandbox Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Cafe Directory Matrix */}
        <div className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
              Cafes ({overview?.pagination.total ?? 0})
            </span>
            <span className="text-[11px] text-stone-500">Select a cafe to manage</span>
          </div>

          {loading && !overview ? (
            <div className="p-8 flex items-center justify-center gap-2 text-stone-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
              <span>Loading cafes...</span>
            </div>
          ) : !overview || overview.cafes.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-400">
              No cafes match your filter.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {overview.cafes.map((cafe) => {
                const isSelected = selectedCafe?.id === cafe.id;
                const isGenerating = generatingCafeId === cafe.id;
                return (
                  <div
                    key={cafe.id}
                    onClick={() => setSelectedCafe(cafe)}
                    className={clsx(
                      'p-4 cursor-pointer transition space-y-2.5',
                      isSelected ? 'bg-amber-50/70 border-l-4 border-l-amber-600' : 'hover:bg-stone-50'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Coffee className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <p className="font-bold text-sm text-stone-900 truncate">{cafe.name}</p>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {cafe.city} • {cafe.configuredMethodsCount}/{cafe.enabledMethodsCount} enabled setups
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickSetupAll(cafe);
                        }}
                        disabled={isGenerating || cafe.enabledMethodsCount === 0}
                        className="px-2 py-1 rounded-md bg-amber-100 hover:bg-amber-200 disabled:opacity-40 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        title="Auto-generate sandbox setups for all enabled modes"
                      >
                        {isGenerating ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>Setup All</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {CAFE_PAYMENT_MODES.map((mode) => {
                        const cfg = cafe.configs.find((c) => c.method === mode.key);
                        const isEnabled = cfg?.isMethodEnabledOnCafe ?? false;
                        const isConfigured = cfg?.configured ?? false;
                        const Icon =
                          mode.key === 'ALL_EWALLETS'
                            ? Wallet
                            : mode.key === 'ALL_CARDS'
                            ? CreditCard
                            : Banknote;
                        return (
                          <span
                            key={mode.key}
                            className={clsx(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border',
                              !isEnabled
                                ? 'bg-stone-100 border-stone-200 text-stone-400 line-through'
                                : isConfigured
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-white border-stone-200 text-stone-600'
                            )}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{mode.shortLabel}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {overview && overview.pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-stone-600">
                Page {overview.pagination.page} of {overview.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page === overview.pagination.totalPages}
                onClick={() => setPage((p) => Math.min(overview.pagination.totalPages, p + 1))}
                className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Active Cafe Sandbox Payment Panel */}
        <div className="lg:col-span-8 bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
          {selectedCafe ? (
            <AdminCafeSandboxPaymentPanel
              key={selectedCafe.id}
              cafeId={selectedCafe.id}
              onDataChanged={loadOverview}
            />
          ) : (
            <div className="p-12 text-center text-sm text-stone-400">
              Select a cafe on the left to setup sandbox payment credentials and simulate test transactions.
            </div>
          )}
        </div>
      </div>

      {/* Platform-Wide Recent Sandbox Payments */}
      <div className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-stone-50 border-b border-stone-200">
          <h2 className="text-base font-bold text-stone-900">
            Recent Platform Sandbox Transactions
          </h2>
          <p className="text-xs text-stone-500">
            Cross-cafe log of simulated sandbox payments generated by admins.
          </p>
        </div>

        {!overview || overview.recentPayments.length === 0 ? (
          <div className="p-10 text-center text-xs text-stone-400">
            No sandbox payments generated across the platform yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70 text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Cafe</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Simulate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {overview.recentPayments.map((payment) => {
                  const isBusy = updatingPaymentId === payment.id;
                  return (
                    <tr key={payment.id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-3 font-mono font-bold text-stone-900">
                        <button
                          type="button"
                          onClick={() => handleCopy(payment.referenceCode, 'Reference code')}
                          className="inline-flex items-center gap-1 hover:text-amber-700 cursor-pointer"
                        >
                          <span>{payment.referenceCode}</span>
                          <Copy className="w-3 h-3 text-stone-400" />
                        </button>
                      </td>
                      <td className="px-5 py-3 font-semibold text-stone-800">
                        {payment.cafe?.name || payment.cafeId}
                      </td>
                      <td className="px-5 py-3">{getPaymentModeLabel(payment.method)}</td>
                      <td className="px-5 py-3 font-bold text-stone-900">
                        {payment.currency} {Number(payment.amount).toFixed(2)}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase',
                            payment.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-700'
                              : payment.status === 'FAILED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          )}
                        >
                          {payment.status === 'PAID' && <CheckCircle2 className="w-3 h-3" />}
                          {payment.status === 'FAILED' && <XCircle className="w-3 h-3" />}
                          {payment.status === 'PENDING' && <Clock className="w-3 h-3" />}
                          {payment.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-stone-500">
                        {new Date(payment.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy || payment.status === 'PAID'}
                            onClick={() => handleSimulateRecentStatus(payment, 'PAID')}
                            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Paid
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || payment.status === 'FAILED'}
                            onClick={() => handleSimulateRecentStatus(payment, 'FAILED')}
                            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Fail
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSandboxPaymentsPage;
