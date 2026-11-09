import React, { useState, useEffect } from 'react';
import { Gift, ShieldCheck, RefreshCw, AlertTriangle, CheckCircle2, Clock, DollarSign, Loader2 } from 'lucide-react';
import { fetchApi } from '@/services/api';
import toast from 'react-hot-toast';

export const AdminGiftCardsPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [expiring, setExpiring] = useState(false);
  const [reconcileReport, setReconcileReport] = useState<{
    auditedCount: number;
    discrepancyCount: number;
    discrepancies: Array<{ cardId: string; expectedBalance: number; actualBalance: number }>;
  } | null>(null);

  const handleRunReconciliation = async () => {
    if (!confirm('Run authoritative ledger audit on all gift card transactions and balances?')) return;
    setReconciling(true);
    try {
      const res = await fetchApi<{
        success: boolean;
        message: string;
        data: {
          auditedCount: number;
          discrepancyCount: number;
          discrepancies: Array<{ cardId: string; expectedBalance: number; actualBalance: number }>;
        };
      }>('/admin/gift-cards/reconcile', { method: 'POST' });

      if (res.success && res.data) {
        setReconcileReport(res.data);
        toast.success(res.message);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Reconciliation job failed');
    } finally {
      setReconciling(false);
    }
  };

  const handleExpireStaleCards = async () => {
    if (!confirm('Run maintenance job to expire all past-due gift cards and record expiration ledger entries?')) return;
    setExpiring(true);
    try {
      const res = await fetchApi<{ success: boolean; message: string; data: { expiredCount: number } }>(
        '/admin/gift-cards/expire',
        { method: 'POST' }
      );
      if (res.success) {
        toast.success(res.message);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Expiration job failed');
    } finally {
      setExpiring(false);
    }
  };

  return (
    <div className="space-y-8 p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider">
            <Gift className="w-4 h-4" />
            <span>Platform Governance</span>
          </div>
          <h1 className="text-2xl font-black text-stone-900 dark:text-white mt-1">
            Gift Cards & Monetary Ledger Audit
          </h1>
          <p className="text-xs text-stone-500">
            Stage 44 • Authoritative ledger verification, balance reconciliation, and card expiration jobs.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleExpireStaleCards}
            disabled={expiring}
            className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-bold transition flex items-center gap-2"
          >
            {expiring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4 text-stone-500" />}
            <span>Run Expiration Job</span>
          </button>

          <button
            onClick={handleRunReconciliation}
            disabled={reconciling}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow transition flex items-center gap-2"
          >
            {reconciling ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>Audit All Ledgers</span>
          </button>
        </div>
      </div>

      {/* Security Architecture Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-2">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-sm text-stone-900 dark:text-white">Authoritative Ledger</h3>
          <p className="text-xs text-stone-500 leading-relaxed">
            Every balance modification requires a ledger entry (<code className="text-amber-600 font-mono">CafeGiftCardTransaction</code>). Balances are never client-trusted.
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
            <DollarSign className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-sm text-stone-900 dark:text-white">Decimal(12,2) Precision</h3>
          <p className="text-xs text-stone-500 leading-relaxed">
            All financial arithmetic uses strict fixed-point precision with 0.00 floor constraints to prevent negative balances or drift.
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-2">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-sm text-stone-900 dark:text-white">Zero Fake Payments</h3>
          <p className="text-xs text-stone-500 leading-relaxed">
            Paid gift cards are only activated when verified by the cafe owner or admin via authenticated confirmation endpoints.
          </p>
        </div>
      </div>

      {/* Audit Report */}
      {reconcileReport && (
        <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-stone-900 dark:text-white text-sm">
              Ledger Audit Report
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-400">Total Cards Audited:</span>
              <div className="text-xl font-black text-stone-900 dark:text-white mt-1">
                {reconcileReport.auditedCount}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-400">Discrepancies Detected:</span>
              <div className={`text-xl font-black mt-1 ${reconcileReport.discrepancyCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                {reconcileReport.discrepancyCount}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-400">Integrity Status:</span>
              <div className="text-xs font-bold text-emerald-600 mt-2">
                {reconcileReport.discrepancyCount === 0 ? '100% Reconciled & Authoritative' : 'Discrepancies Flagged'}
              </div>
            </div>
          </div>

          {reconcileReport.discrepancies.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-red-600">Discrepancy Details:</h4>
              <div className="max-h-48 overflow-y-auto space-y-1 text-xs font-mono">
                {reconcileReport.discrepancies.map((d, i) => (
                  <div key={i} className="p-2 rounded-lg bg-red-50 text-red-900 flex justify-between">
                    <span>Card: {d.cardId}</span>
                    <span>Expected: ₱{d.expectedBalance} vs Actual: ₱{d.actualBalance}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminGiftCardsPage;
