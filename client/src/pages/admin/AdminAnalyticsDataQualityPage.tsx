import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { biAnalyticsApi } from '@/services/biAnalyticsService';
import type {
  BiDataQualityIssue,
  BiDataQualitySeverity,
  BiDataQualityStatus,
} from '@/types/biAnalytics';

export default function AdminAnalyticsDataQualityPage() {
  const [issues, setIssues] = useState<BiDataQualityIssue[]>([]);
  const [summary, setSummary] = useState<
    Array<{ status: BiDataQualityStatus; severity: BiDataQualitySeverity; count: number }>
  >([]);
  const [statusFilter, setStatusFilter] = useState<string>('OPEN');
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [repairingAction, setRepairingAction] = useState<string | null>(null);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await biAnalyticsApi.listDataQualityIssues({
        status: (statusFilter || undefined) as BiDataQualityStatus | undefined,
        severity: (severityFilter || undefined) as BiDataQualitySeverity | undefined,
        limit: 50,
      });
      setIssues(res.issues);
      setSummary(res.summary);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load data quality diagnostics');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const handleRunScan = async () => {
    setScanning(true);
    try {
      const res = await biAnalyticsApi.runDataQualityScan();
      toast.success(`Scan complete: ${res.detectedCount} active issues flagged`);
      await loadIssues();
    } catch (err: any) {
      toast.error(err?.message || 'Data quality scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleRepair = async (
    actionType:
      | 'RECOMPUTE_CAFE_RATINGS'
      | 'GENERATE_MISSING_SNAPSHOTS'
      | 'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
    label: string
  ) => {
    if (
      !window.confirm(
        `Execute audited repair "${label}"? Note: Financial orders, payments, and refund records are never automatically altered.`
      )
    ) {
      return;
    }
    setRepairingAction(actionType);
    try {
      await biAnalyticsApi.executeDataQualityRepair(actionType);
      toast.success(`Repair "${label}" completed`);
      await loadIssues();
    } catch (err: any) {
      toast.error(err?.message || 'Repair action failed');
    } finally {
      setRepairingAction(null);
    }
  };

  const handleStatusChange = async (issueId: string, nextStatus: BiDataQualityStatus) => {
    try {
      await biAnalyticsApi.updateDataQualityIssue(issueId, nextStatus);
      toast.success(`Issue marked ${nextStatus}`);
      await loadIssues();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update issue status');
    }
  };

  const openTotal = summary
    .filter((s) => s.status === 'OPEN' || s.status === 'ACKNOWLEDGED')
    .reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            to="/admin/analytics/executive"
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-900 mb-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Executive Analytics
          </Link>
          <h1 className="text-3xl font-bold text-stone-900 tracking-tight">
            BI Data Quality &amp; Integrity Diagnostics
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Audit currency consistency, negative/over-refunded ledgers, rating cache drift, duplicate events, and missing daily snapshots.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunScan}
          disabled={scanning}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#ea580c] hover:bg-[#f97316] text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning Database...' : 'Run Diagnostics Scan'}
        </button>
      </div>

      {/* Explicit Safe Repair Controls */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-stone-600" />
            Audited Safe Repair Actions
          </h2>
          <span className="text-xs font-semibold text-stone-500 tabular-nums">
            {openTotal} active/acknowledged anomalies
          </span>
        </div>
        <p className="text-xs text-stone-500">
          Automated repairs only target derived caches and deduplicated tracking rows. Financial anomalies always require manual accounting review.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            disabled={repairingAction !== null}
            onClick={() => handleRepair('RECOMPUTE_CAFE_RATINGS', 'Recompute Cafe Ratings')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-900 cursor-pointer disabled:opacity-50"
          >
            Recompute Cafe Rating Caches
          </button>
          <button
            type="button"
            disabled={repairingAction !== null}
            onClick={() => handleRepair('GENERATE_MISSING_SNAPSHOTS', 'Generate Missing Daily Snapshots')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-900 cursor-pointer disabled:opacity-50"
          >
            Generate Yesterday&apos;s BI Snapshots
          </button>
          <button
            type="button"
            disabled={repairingAction !== null}
            onClick={() =>
              handleRepair(
                'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
                'Deduplicate Hourly Profile View Events'
              )
            }
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-900 cursor-pointer disabled:opacity-50"
          >
            Deduplicate Hourly Profile Views
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
          <option value="DISMISSED">Dismissed</option>
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
      </div>

      {/* Issue Table / List */}
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-stone-500">Loading diagnostics...</div>
        ) : issues.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-stone-900">No Matching Data Quality Issues</p>
            <p className="text-xs text-stone-500">
              Run a diagnostics scan at any time to re-verify ledgers, caches, and snapshots.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {issues.map((issue) => (
              <div key={issue.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                        issue.severity === 'CRITICAL' || issue.severity === 'HIGH'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : issue.severity === 'MEDIUM'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {issue.severity}
                    </span>
                    <span className="text-[11px] font-mono text-stone-500">{issue.issueCode}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                      {issue.status}
                    </span>
                    {issue.cafe && (
                      <span className="text-xs font-semibold text-stone-700">
                        · {issue.cafe.name}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-stone-900">{issue.title}</h3>
                  <p className="text-xs text-stone-600">{issue.description}</p>
                  <p className="text-[11px] text-stone-400 tabular-nums">
                    Entity: {issue.entityType} ({issue.entityId}) · Last seen{' '}
                    {new Date(issue.lastSeenAt).toLocaleString()}
                  </p>
                  {issue.resolutionNotes && (
                    <p className="text-xs text-emerald-700 flex items-center gap-1 pt-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {issue.resolutionNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  {issue.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(issue.id, 'ACKNOWLEDGED')}
                      className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50 cursor-pointer"
                    >
                      Acknowledge
                    </button>
                  )}
                  {(issue.status === 'OPEN' || issue.status === 'ACKNOWLEDGED') && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(issue.id, 'DISMISSED')}
                      className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                  {issue.status !== 'RESOLVED' && issue.recommendedAction === 'MANUAL_LEDGER_REVIEW' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                      <AlertTriangle className="w-3 h-3" /> Manual Audit
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
