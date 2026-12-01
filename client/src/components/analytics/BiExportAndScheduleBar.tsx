import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Download,
  FileSpreadsheet,
  FileText,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { biAnalyticsApi } from '@/services/biAnalyticsService';
import type {
  AnalyticsReportScheduleItem,
  BiExportFormat,
  BiQueryParams,
  BiReportCategory,
  BiReportScope,
  BiScheduleFrequency,
  StoredAnalyticsReport,
} from '@/types/biAnalytics';

interface BiExportAndScheduleBarProps {
  scope: BiReportScope;
  category: BiReportCategory;
  cafeId?: string | null;
  query: BiQueryParams;
  darkSurface?: boolean;
}

export const BiExportAndScheduleBar: React.FC<BiExportAndScheduleBarProps> = ({
  scope,
  category,
  cafeId,
  query,
  darkSurface = false,
}) => {
  const [exportingFormat, setExportingFormat] = useState<BiExportFormat | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedules' | 'history'>('schedules');
  const [reports, setReports] = useState<StoredAnalyticsReport[]>([]);
  const [schedules, setSchedules] = useState<AnalyticsReportScheduleItem[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState(false);

  // Create schedule form
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleFormat, setScheduleFormat] = useState<BiExportFormat>('CSV');
  const [scheduleFreq, setScheduleFreq] = useState<BiScheduleFrequency>('WEEKLY');
  const [respectPreferences, setRespectPreferences] = useState(true);
  const [includeComparison, setIncludeComparison] = useState(true);
  const [submittingSchedule, setSubmittingSchedule] = useState(false);

  const loadDrawerData = async () => {
    if (scope === 'CAFE' && !cafeId) return;
    setLoadingDrawer(true);
    try {
      const [repList, schedList] = await Promise.all([
        biAnalyticsApi.listReports(scope === 'CAFE' ? cafeId || undefined : undefined),
        biAnalyticsApi.listSchedules(scope === 'CAFE' ? cafeId || undefined : undefined),
      ]);
      setReports(repList);
      setSchedules(schedList);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load reports & schedules');
    } finally {
      setLoadingDrawer(false);
    }
  };

  useEffect(() => {
    if (drawerOpen) {
      loadDrawerData();
    }
  }, [drawerOpen, cafeId, scope]);

  const handleExport = async (format: BiExportFormat) => {
    if (scope === 'CAFE' && !cafeId) {
      toast.error('Select a cafe first to export');
      return;
    }
    setExportingFormat(format);
    try {
      await biAnalyticsApi.exportAndDownloadReport({
        scope,
        category,
        format,
        cafeId: scope === 'CAFE' ? cafeId : null,
        preset: query.preset,
        from: query.from,
        to: query.to,
        timezone: query.timezone,
        compareMode: query.compareMode,
      });
      toast.success(`${format} report exported`);
      if (drawerOpen) loadDrawerData();
    } catch (err: any) {
      toast.error(err?.message || `Failed to export ${format}`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleName.trim()) {
      toast.error('Please enter a schedule name');
      return;
    }
    if (scope === 'CAFE' && !cafeId) {
      toast.error('Cafe selection required');
      return;
    }
    setSubmittingSchedule(true);
    try {
      await biAnalyticsApi.createSchedule({
        scope,
        category,
        format: scheduleFormat,
        frequency: scheduleFreq,
        cafeId: scope === 'CAFE' ? cafeId : null,
        name: scheduleName.trim(),
        timezone: query.timezone,
        respectPreferences,
        includeComparison,
      });
      toast.success('Scheduled report created');
      setScheduleName('');
      await loadDrawerData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create schedule');
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const handleToggleSchedule = async (item: AnalyticsReportScheduleItem) => {
    try {
      const nextStatus = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
      await biAnalyticsApi.updateScheduleStatus(item.id, nextStatus);
      toast.success(`Schedule ${nextStatus.toLowerCase()}`);
      await loadDrawerData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update schedule');
    }
  };

  const handleRunScheduleNow = async (item: AnalyticsReportScheduleItem) => {
    try {
      const res = await biAnalyticsApi.runScheduleNow(item.id);
      if (res?.executed) {
        toast.success(`Report generated (${res.recipientsNotified} notified)`);
      } else {
        toast(res?.reason === 'ALREADY_SENT_FOR_PERIOD'
          ? `Already sent for period ${res.periodKey}`
          : `Skipped (${res?.reason || 'inactive'})`);
      }
      await loadDrawerData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to run schedule');
    }
  };

  const handleDeleteSchedule = async (item: AnalyticsReportScheduleItem) => {
    try {
      await biAnalyticsApi.deleteSchedule(item.id);
      toast.success('Schedule deleted');
      await loadDrawerData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete schedule');
    }
  };

  const btnClass = darkSurface
    ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-stone-100 border border-stone-700 transition-colors disabled:opacity-50 cursor-pointer'
    : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-stone-50 text-brand-charcoal border border-brand-border transition-colors disabled:opacity-50 cursor-pointer';

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleExport('CSV')}
          disabled={exportingFormat !== null}
          className={btnClass}
        >
          <Download className="w-3.5 h-3.5" />
          {exportingFormat === 'CSV' ? 'Exporting CSV...' : 'Export CSV'}
        </button>
        <button
          type="button"
          onClick={() => handleExport('XLSX')}
          disabled={exportingFormat !== null}
          className={btnClass}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          {exportingFormat === 'XLSX' ? 'Exporting XLSX...' : 'Export XLSX'}
        </button>
        <button
          type="button"
          onClick={() => handleExport('PDF')}
          disabled={exportingFormat !== null}
          className={btnClass}
        >
          <FileText className="w-3.5 h-3.5" />
          {exportingFormat === 'PDF' ? 'Exporting PDF...' : 'Export PDF'}
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className={
            darkSurface
              ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#ea580c] hover:bg-[#f97316] text-white transition-colors cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-charcoal hover:bg-brand-charcoal/90 text-white transition-colors cursor-pointer'
          }
        >
          <CalendarClock className="w-3.5 h-3.5" />
          Scheduled Reports &amp; Exports
        </button>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-xl bg-white text-brand-charcoal h-full flex flex-col border-l border-brand-border shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                  Exports &amp; Scheduled Reports
                </h2>
                <p className="text-xs text-brand-muted">
                  Scope: {scope === 'PLATFORM' ? 'Platform Executive' : 'Selected Cafe'} · Category: {category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg hover:bg-stone-100 text-brand-muted cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-brand-border flex gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('schedules')}
                className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'schedules'
                    ? 'border-brand-coffee text-brand-charcoal'
                    : 'border-transparent text-brand-muted hover:text-brand-charcoal'
                }`}
              >
                Scheduled Deliveries ({schedules.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'history'
                    ? 'border-brand-coffee text-brand-charcoal'
                    : 'border-transparent text-brand-muted hover:text-brand-charcoal'
                }`}
              >
                Generated Exports ({reports.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {activeTab === 'schedules' ? (
                <>
                  <form
                    onSubmit={handleCreateSchedule}
                    className="border border-brand-border rounded-xl p-4 space-y-3 bg-stone-50/70"
                  >
                    <h3 className="text-sm font-bold text-brand-charcoal flex items-center gap-1.5">
                      <Plus className="w-4 h-4" />
                      Schedule Recurring Report
                    </h3>
                    <div>
                      <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                        Schedule Name
                      </label>
                      <input
                        type="text"
                        value={scheduleName}
                        onChange={(e) => setScheduleName(e.target.value)}
                        placeholder={`e.g. Weekly ${category.toLowerCase()} summary`}
                        className="w-full px-3 py-2 text-sm bg-white border border-brand-border rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                          Frequency
                        </label>
                        <select
                          value={scheduleFreq}
                          onChange={(e) => setScheduleFreq(e.target.value as BiScheduleFrequency)}
                          className="w-full px-3 py-2 text-sm bg-white border border-brand-border rounded-lg"
                        >
                          <option value="DAILY">Daily</option>
                          <option value="WEEKLY">Weekly</option>
                          <option value="MONTHLY">Monthly</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                          Format
                        </label>
                        <select
                          value={scheduleFormat}
                          onChange={(e) => setScheduleFormat(e.target.value as BiExportFormat)}
                          className="w-full px-3 py-2 text-sm bg-white border border-brand-border rounded-lg"
                        >
                          <option value="CSV">CSV</option>
                          <option value="XLSX">Excel (XLSX)</option>
                          <option value="PDF">PDF Summary</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-brand-charcoal pt-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeComparison}
                          onChange={(e) => setIncludeComparison(e.target.checked)}
                        />
                        Include period comparison
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={respectPreferences}
                          onChange={(e) => setRespectPreferences(e.target.checked)}
                        />
                        Respect unsubscribe preferences
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={submittingSchedule}
                      className="w-full py-2.5 rounded-lg text-xs font-bold bg-brand-charcoal text-white hover:bg-brand-charcoal/90 disabled:opacity-50 cursor-pointer"
                    >
                      {submittingSchedule ? 'Creating Schedule...' : 'Create Scheduled Report'}
                    </button>
                  </form>

                  <div className="space-y-3">
                    {loadingDrawer ? (
                      <p className="text-xs text-brand-muted">Loading schedules...</p>
                    ) : schedules.length === 0 ? (
                      <p className="text-xs text-brand-muted py-4 text-center border border-dashed border-brand-border rounded-xl">
                        No scheduled reports configured yet.
                      </p>
                    ) : (
                      schedules.map((s) => (
                        <div
                          key={s.id}
                          className="border border-brand-border rounded-xl p-4 space-y-2 bg-white"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-brand-charcoal">{s.name}</h4>
                              <p className="text-[11px] text-brand-muted tabular-nums">
                                {s.frequency} · {s.format} · {s.category} · {s.timezone}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                                s.status === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-stone-100 text-stone-600 border-stone-200'
                              }`}
                            >
                              {s.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-brand-muted tabular-nums flex flex-wrap gap-3">
                            <span>Next run: {new Date(s.nextRunAt).toLocaleDateString()}</span>
                            {s.lastRunAt && (
                              <span>Last run: {new Date(s.lastRunAt).toLocaleDateString()}</span>
                            )}
                          </div>
                          {s.lastError && (
                            <p className="text-[11px] text-rose-600">{s.lastError}</p>
                          )}
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleRunScheduleNow(s)}
                              className="px-2.5 py-1.5 rounded border border-brand-border text-[11px] font-semibold hover:bg-stone-50 cursor-pointer"
                            >
                              Run Now
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleSchedule(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-brand-border text-[11px] font-semibold hover:bg-stone-50 cursor-pointer"
                            >
                              {s.status === 'ACTIVE' ? (
                                <>
                                  <Pause className="w-3 h-3" /> Pause
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" /> Resume
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSchedule(s)}
                              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-200 text-rose-600 text-[11px] font-semibold hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {loadingDrawer ? (
                    <p className="text-xs text-brand-muted">Loading export history...</p>
                  ) : reports.length === 0 ? (
                    <p className="text-xs text-brand-muted py-6 text-center border border-dashed border-brand-border rounded-xl">
                      No exported reports recorded yet.
                    </p>
                  ) : (
                    reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="border border-brand-border rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-brand-charcoal truncate">
                            {rep.filename}
                          </p>
                          <p className="text-[11px] text-brand-muted tabular-nums">
                            {rep.format} · {rep.category} · {rep.rowCount} rows ·{' '}
                            {(rep.fileSizeBytes / 1024).toFixed(1)} KB
                          </p>
                          <p className="text-[10px] text-brand-muted tabular-nums">
                            Created {new Date(rep.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => biAnalyticsApi.downloadStoredReport(rep.id, rep.filename)}
                          className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold hover:bg-stone-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
