import { fetchApi, getStoredToken } from './api';
import type {
  AnnouncementScope,
  AttendanceCorrectionItem,
  AttendanceStatus,
  BranchChecklistRecord,
  BranchOperationalTaskRecord,
  ChecklistStatus,
  ChecklistTemplateItem,
  ChecklistType,
  HandoverStatus,
  IncidentCategory,
  IncidentReportRecord,
  IncidentSeverity,
  IncidentStatus,
  LeaveRequestStatus,
  LeaveRequestType,
  MaintenanceTaskRecord,
  MaintenanceTaskStatus,
  OperationalTaskPriority,
  OperationalTaskStatus,
  OrgMemberWorkforceItem,
  ShiftHandoverRecord,
  ShiftStatus,
  ShiftSwapItem,
  ShiftSwapPeerOption,
  ShiftSwapStatus,
  ShiftTemplateItem,
  StaffAnnouncementRecord,
  StaffAssignmentItem,
  StaffAttendanceItem,
  StaffAvailabilityItem,
  StaffDashboardSummary,
  StaffingAlertItem,
  StaffJobTitle,
  StaffLeaveRequestItem,
  StaffShiftItem,
  WorkforceAnalyticsResponse,
  WorkforceBranchOption,
} from '../types/workforce';

const ACTIVE_ORG_KEY = 'cafefinder_active_org_id';

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const q = sp.toString();
  return q ? `?${q}` : '';
}

function getOrgHeaders(organizationId?: string): Record<string, string> {
  const orgId = organizationId || (typeof window !== 'undefined' ? localStorage.getItem(ACTIVE_ORG_KEY) || undefined : undefined);
  return orgId ? { 'x-organization-id': orgId } : {};
}

async function apiData<T>(endpoint: string, options?: RequestInit, organizationId?: string): Promise<T> {
  const headers: Record<string, string> = {
    ...getOrgHeaders(organizationId),
    ...((options?.headers as Record<string, string>) || {}),
  };
  const res = await fetchApi<{ success: boolean; data: T }>(endpoint, {
    ...options,
    headers,
  });
  return res.data;
}

async function authenticatedDownload(url: string, fallbackFilename: string, organizationId?: string) {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...getOrgHeaders(organizationId),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-auth-token'] = token;
  }
  const resp = await fetch(url, { method: 'GET', headers, credentials: 'include' });
  if (!resp.ok) {
    let msg = 'Export download failed';
    try {
      const json = await resp.json();
      msg = json?.error?.message || msg;
    } catch {}
    throw new Error(msg);
  }
  const disp = resp.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blob = await resp.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export function setActiveStaffOrgId(orgId: string) {
  if (typeof window !== 'undefined' && orgId) {
    localStorage.setItem(ACTIVE_ORG_KEY, orgId);
  }
}

export const workforceService = {
  // =========================================================================
  // ORGANIZATION WORKFORCE & SCHEDULING (/api/organization/*)
  // =========================================================================

  async listStaffAssignments(
    organizationId: string,
    filters?: { cafeId?: string; includeInactive?: boolean }
  ) {
    return apiData<{
      assignments: StaffAssignmentItem[];
      members: OrgMemberWorkforceItem[];
      branches: WorkforceBranchOption[];
      canManageAssignments: boolean;
    }>(`/api/organization/staff${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async assignStaff(
    organizationId: string,
    payload: {
      memberId: string;
      cafeId: string;
      jobTitle: StaffJobTitle;
      customTitle?: string;
      isPrimary?: boolean;
      notes?: string;
    }
  ) {
    return apiData<StaffAssignmentItem>(
      '/api/organization/staff/assign',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async transferStaff(
    organizationId: string,
    payload: {
      memberId: string;
      fromCafeId: string;
      toCafeId: string;
      jobTitle?: StaffJobTitle;
      customTitle?: string;
      isPrimary?: boolean;
      revokeOldBranchAccess?: boolean;
      notes?: string;
    }
  ) {
    return apiData<{ previousAssignment: StaffAssignmentItem; newAssignment: StaffAssignmentItem }>(
      '/api/organization/staff/transfer',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async updateStaffAssignment(
    organizationId: string,
    assignmentId: string,
    payload: {
      jobTitle?: StaffJobTitle;
      customTitle?: string | null;
      isPrimary?: boolean;
      notes?: string | null;
      isActive?: boolean;
    }
  ) {
    return apiData<StaffAssignmentItem>(
      `/api/organization/staff/assignments/${assignmentId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async endStaffAssignment(organizationId: string, assignmentId: string) {
    return apiData<StaffAssignmentItem>(
      `/api/organization/staff/assignments/${assignmentId}`,
      { method: 'DELETE' },
      organizationId
    );
  },

  async listOrgAvailability(
    organizationId: string,
    filters?: { cafeId?: string; memberId?: string }
  ) {
    return apiData<{
      availabilities: StaffAvailabilityItem[];
      branches: WorkforceBranchOption[];
    }>(`/api/organization/staff/availability${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async listOrgLeaveRequests(
    organizationId: string,
    filters?: { cafeId?: string; status?: LeaveRequestStatus }
  ) {
    return apiData<{
      requests: StaffLeaveRequestItem[];
      canApproveLeave: boolean;
      branches: WorkforceBranchOption[];
    }>(`/api/organization/staff/leave-requests${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async reviewLeaveRequest(
    organizationId: string,
    leaveId: string,
    payload: { approve: boolean; reviewerNotes?: string }
  ) {
    return apiData<StaffLeaveRequestItem>(
      `/api/organization/staff/leave-requests/${leaveId}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async listShiftTemplates(organizationId: string, cafeId?: string) {
    return apiData<{
      templates: ShiftTemplateItem[];
      branches: WorkforceBranchOption[];
    }>(`/api/organization/shift-templates${buildQuery({ cafeId })}`, undefined, organizationId);
  },

  async createShiftTemplate(
    organizationId: string,
    payload: {
      cafeId?: string | null;
      name: string;
      defaultJobTitle?: StaffJobTitle;
      startTimeLocal: string;
      endTimeLocal: string;
      defaultBreakMinutes?: number;
      requiredHeadcount?: number;
      notes?: string;
    }
  ) {
    return apiData<ShiftTemplateItem>(
      '/api/organization/shift-templates',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async deleteShiftTemplate(organizationId: string, templateId: string) {
    return apiData<ShiftTemplateItem>(
      `/api/organization/shift-templates/${templateId}`,
      { method: 'DELETE' },
      organizationId
    );
  },

  async listOrgShifts(
    organizationId: string,
    filters?: {
      cafeId?: string;
      memberId?: string;
      fromDate?: string;
      toDate?: string;
      status?: ShiftStatus;
    }
  ) {
    return apiData<{
      shifts: StaffShiftItem[];
      staffingAlerts: StaffingAlertItem[];
      branches: WorkforceBranchOption[];
      canManageSchedules: boolean;
      canPublishSchedules: boolean;
    }>(`/api/organization/schedules${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async createShift(
    organizationId: string,
    payload: {
      cafeId: string;
      memberId: string;
      templateId?: string | null;
      jobTitle?: StaffJobTitle;
      shiftDateLocal: string;
      startTimeLocal: string;
      endTimeLocal: string;
      scheduledBreakMins?: number;
      notes?: string;
      publishImmediately?: boolean;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
    }
  ) {
    return apiData<{ shift: StaffShiftItem; warnings: string[] }>(
      '/api/organization/schedules',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async createRecurringShifts(
    organizationId: string,
    payload: {
      cafeId: string;
      memberIds: string[];
      templateId?: string | null;
      jobTitle?: StaffJobTitle;
      startDate: string;
      endDate: string;
      daysOfWeek: number[];
      startTimeLocal: string;
      endTimeLocal: string;
      scheduledBreakMins?: number;
      notes?: string;
      publishImmediately?: boolean;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
    }
  ) {
    return apiData<{
      createdCount: number;
      skippedCount: number;
      shifts: StaffShiftItem[];
      skipped: Array<{ memberId: string; shiftDateLocal: string; reason: string }>;
      warnings: string[];
    }>(
      '/api/organization/schedules/recurring',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async duplicateSchedule(
    organizationId: string,
    payload: {
      cafeId: string;
      sourceFromDate: string;
      sourceToDate: string;
      targetFromDate: string;
    }
  ) {
    return apiData<{
      createdCount: number;
      skippedCount: number;
      shifts: StaffShiftItem[];
      skipped: Array<{ shiftId: string; shiftDateLocal: string; reason: string }>;
    }>(
      '/api/organization/schedules/duplicate',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async updateShift(
    organizationId: string,
    shiftId: string,
    payload: {
      memberId?: string;
      jobTitle?: StaffJobTitle;
      shiftDateLocal?: string;
      startTimeLocal?: string;
      endTimeLocal?: string;
      scheduledBreakMins?: number;
      notes?: string | null;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
    }
  ) {
    return apiData<{ shift: StaffShiftItem; warnings: string[] }>(
      `/api/organization/schedules/${shiftId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async publishShifts(
    organizationId: string,
    payload: { shiftIds?: string[]; cafeId?: string; fromDate?: string; toDate?: string }
  ) {
    return apiData<{ publishedCount: number; shiftIds?: string[] }>(
      '/api/organization/schedules/publish',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async cancelShift(organizationId: string, shiftId: string, reason?: string) {
    return apiData<StaffShiftItem>(
      `/api/organization/schedules/${shiftId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      organizationId
    );
  },

  async listOrgSwaps(
    organizationId: string,
    filters?: { cafeId?: string; status?: ShiftSwapStatus }
  ) {
    return apiData<{
      swaps: ShiftSwapItem[];
      canApproveSwaps: boolean;
      branches: WorkforceBranchOption[];
    }>(`/api/organization/shift-swaps${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async reviewShiftSwap(
    organizationId: string,
    swapId: string,
    payload: { approve: boolean; managerNote?: string }
  ) {
    return apiData<ShiftSwapItem>(
      `/api/organization/shift-swaps/${swapId}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async listOrgAttendance(
    organizationId: string,
    filters?: {
      cafeId?: string;
      memberId?: string;
      status?: AttendanceStatus;
      from?: string;
      to?: string;
    }
  ) {
    return apiData<{
      records: StaffAttendanceItem[];
      corrections: AttendanceCorrectionItem[];
      branches: WorkforceBranchOption[];
      canApproveCorrections: boolean;
      canExportAttendance: boolean;
    }>(`/api/organization/attendance${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async reviewAttendanceCorrection(
    organizationId: string,
    correctionId: string,
    payload: { approve: boolean; reviewerNotes?: string }
  ) {
    return apiData<AttendanceCorrectionItem>(
      `/api/organization/attendance/corrections/${correctionId}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async flagMissingCheckouts(organizationId: string, payload?: { cafeId?: string; staleHours?: number }) {
    return apiData<{ flaggedCount: number }>(
      '/api/organization/attendance/flag-missing-checkouts',
      { method: 'POST', body: JSON.stringify(payload || {}) },
      organizationId
    );
  },

  async getWorkforceAnalytics(
    organizationId: string,
    filters?: { cafeId?: string; from?: string; to?: string }
  ) {
    return apiData<WorkforceAnalyticsResponse>(
      `/api/organization/attendance/analytics${buildQuery(filters || {})}`,
      undefined,
      organizationId
    );
  },

  async exportAttendanceCsv(
    organizationId: string,
    filters?: { cafeId?: string; from?: string; to?: string }
  ) {
    return authenticatedDownload(
      `/api/organization/attendance/export${buildQuery(filters || {})}`,
      'workforce-attendance.csv',
      organizationId
    );
  },

  // =========================================================================
  // ORGANIZATION OPERATIONS (/api/organization/operations/*)
  // =========================================================================

  async listChecklistTemplates(organizationId: string, cafeId?: string) {
    return apiData<{
      templates: ChecklistTemplateItem[];
      branches: WorkforceBranchOption[];
    }>(`/api/organization/operations/checklist-templates${buildQuery({ cafeId })}`, undefined, organizationId);
  },

  async seedChecklistPresets(organizationId: string, cafeId?: string) {
    return apiData<ChecklistTemplateItem[]>(
      '/api/organization/operations/checklist-templates/seed-presets',
      { method: 'POST', body: JSON.stringify({ cafeId }) },
      organizationId
    );
  },

  async createChecklistTemplate(
    organizationId: string,
    payload: {
      cafeId?: string | null;
      title: string;
      description?: string;
      checklistType: ChecklistType;
      items: Array<{
        title: string;
        description?: string;
        requiresNote?: boolean;
        requiresPhoto?: boolean;
      }>;
    }
  ) {
    return apiData<ChecklistTemplateItem>(
      '/api/organization/operations/checklist-templates',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async listOrgChecklists(
    organizationId: string,
    filters?: { cafeId?: string; status?: ChecklistStatus; targetDateLocal?: string }
  ) {
    return apiData<{
      checklists: BranchChecklistRecord[];
      branches: WorkforceBranchOption[];
      canManageOperations: boolean;
    }>(`/api/organization/operations/checklists${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async instantiateChecklist(
    organizationId: string,
    payload: {
      cafeId: string;
      templateId?: string;
      title?: string;
      checklistType?: ChecklistType;
      targetDateLocal?: string;
      items?: Array<{ title: string; description?: string; requiresNote?: boolean; requiresPhoto?: boolean }>;
    }
  ) {
    return apiData<BranchChecklistRecord>(
      '/api/organization/operations/checklists',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async deleteChecklist(organizationId: string, checklistId: string) {
    return apiData<{ deleted: boolean; id: string }>(
      `/api/organization/operations/checklists/${checklistId}`,
      { method: 'DELETE' },
      organizationId
    );
  },

  async completeChecklistItemOrg(
    organizationId: string,
    checklistId: string,
    itemId: string,
    payload: { isCompleted: boolean; completionNotes?: string; photoEvidenceUrl?: string }
  ) {
    return apiData<BranchChecklistRecord>(
      `/api/organization/operations/checklists/${checklistId}/items/${itemId}/complete`,
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async verifyChecklist(organizationId: string, checklistId: string, verifiedNotes?: string) {
    return apiData<BranchChecklistRecord>(
      `/api/organization/operations/checklists/${checklistId}/verify`,
      { method: 'POST', body: JSON.stringify({ verifiedNotes }) },
      organizationId
    );
  },

  async listOrgTasks(
    organizationId: string,
    filters?: { cafeId?: string; status?: OperationalTaskStatus; assignedMemberId?: string }
  ) {
    return apiData<{
      tasks: BranchOperationalTaskRecord[];
      branches: WorkforceBranchOption[];
      canManageOperations: boolean;
    }>(`/api/organization/operations/tasks${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async createTask(
    organizationId: string,
    payload: {
      cafeId: string;
      title: string;
      description?: string;
      priority?: OperationalTaskPriority;
      dueAt?: string | null;
      assignedMemberId?: string | null;
    }
  ) {
    return apiData<BranchOperationalTaskRecord>(
      '/api/organization/operations/tasks',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async updateTaskStatusOrg(
    organizationId: string,
    taskId: string,
    payload: { status: OperationalTaskStatus; completionNotes?: string; evidenceUrl?: string }
  ) {
    return apiData<BranchOperationalTaskRecord>(
      `/api/organization/operations/tasks/${taskId}/status`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async listOrgHandovers(
    organizationId: string,
    filters?: { cafeId?: string; status?: HandoverStatus }
  ) {
    return apiData<{
      handovers: ShiftHandoverRecord[];
      branches: WorkforceBranchOption[];
    }>(`/api/organization/operations/handovers${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async createHandoverOrg(
    organizationId: string,
    payload: {
      cafeId: string;
      shiftId?: string | null;
      handoverDateLocal?: string;
      shiftLabel: string;
      summary: string;
      inventoryIssues?: string;
      equipmentNotes?: string;
      customerFollowUps?: string;
      pendingTasksNote?: string;
      submitNow?: boolean;
      items?: Array<{ category?: string; note: string }>;
    }
  ) {
    return apiData<ShiftHandoverRecord>(
      '/api/organization/operations/handovers',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async acknowledgeHandoverOrg(organizationId: string, handoverId: string, acknowledgementNote?: string) {
    return apiData<ShiftHandoverRecord>(
      `/api/organization/operations/handovers/${handoverId}/acknowledge`,
      { method: 'POST', body: JSON.stringify({ acknowledgementNote }) },
      organizationId
    );
  },

  async listOrgIncidents(
    organizationId: string,
    filters?: { cafeId?: string; status?: IncidentStatus; severity?: IncidentSeverity }
  ) {
    return apiData<{
      incidents: IncidentReportRecord[];
      branches: WorkforceBranchOption[];
      canViewSensitive: boolean;
      canManageOperations: boolean;
    }>(`/api/organization/operations/incidents${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async createIncidentOrg(
    organizationId: string,
    payload: {
      cafeId: string;
      category: IncidentCategory;
      severity?: IncidentSeverity;
      isSensitive?: boolean;
      title: string;
      description: string;
      evidenceUrls?: string[];
      occurredAt?: string;
    }
  ) {
    return apiData<IncidentReportRecord>(
      '/api/organization/operations/incidents',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async updateIncidentStatus(
    organizationId: string,
    incidentId: string,
    payload: { status: IncidentStatus; assignedToId?: string | null; resolutionNotes?: string }
  ) {
    return apiData<IncidentReportRecord>(
      `/api/organization/operations/incidents/${incidentId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async listMaintenanceTasks(
    organizationId: string,
    filters?: { cafeId?: string; status?: MaintenanceTaskStatus }
  ) {
    return apiData<{
      tasks: MaintenanceTaskRecord[];
      branches: WorkforceBranchOption[];
      canManageOperations: boolean;
    }>(`/api/organization/operations/maintenance${buildQuery(filters || {})}`, undefined, organizationId);
  },

  async createMaintenanceTask(
    organizationId: string,
    payload: {
      cafeId: string;
      equipmentName: string;
      taskTitle: string;
      description?: string;
      frequencyLabel?: string;
      dueAt: string;
      assignedToId?: string | null;
    }
  ) {
    return apiData<MaintenanceTaskRecord>(
      '/api/organization/operations/maintenance',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async completeMaintenanceTask(organizationId: string, taskId: string, completionNotes?: string) {
    return apiData<MaintenanceTaskRecord>(
      `/api/organization/operations/maintenance/${taskId}/complete`,
      { method: 'POST', body: JSON.stringify({ completionNotes }) },
      organizationId
    );
  },

  async listOrgAnnouncements(organizationId: string, cafeId?: string) {
    return apiData<{
      announcements: StaffAnnouncementRecord[];
      branches: WorkforceBranchOption[];
      canManageOperations: boolean;
    }>(`/api/organization/operations/announcements${buildQuery({ cafeId })}`, undefined, organizationId);
  },

  async createOrgAnnouncement(
    organizationId: string,
    payload: {
      scope: AnnouncementScope;
      cafeId?: string | null;
      title: string;
      content: string;
      isPinned?: boolean;
      requiresAck?: boolean;
      expiresAt?: string | null;
    }
  ) {
    return apiData<StaffAnnouncementRecord>(
      '/api/organization/operations/announcements',
      { method: 'POST', body: JSON.stringify(payload) },
      organizationId
    );
  },

  async uploadEvidenceOrg(organizationId: string, file: File): Promise<{ filename: string; url: string }> {
    const token = getStoredToken();
    const formData = new FormData();
    formData.append('file', file);
    const headers: Record<string, string> = {
      ...getOrgHeaders(organizationId),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-auth-token'] = token;
    }
    const resp = await fetch('/api/organization/operations/evidence', {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include',
    });
    const json = await resp.json();
    if (!resp.ok || !json?.success) {
      throw new Error(json?.error?.message || 'Evidence upload failed');
    }
    return json.data;
  },

  // =========================================================================
  // STAFF SELF-SERVICE APIs (/api/staff/me/*)
  // =========================================================================

  async getMySummary(organizationId?: string) {
    return apiData<StaffDashboardSummary>(
      `/api/staff/me/summary${buildQuery({ organizationId })}`,
      undefined,
      organizationId
    );
  },

  async getMySchedule(filters?: {
    organizationId?: string;
    cafeId?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    return apiData<{
      shifts: StaffShiftItem[];
      peers: ShiftSwapPeerOption[];
      branches: WorkforceBranchOption[];
      organizationId: string;
    }>(`/api/staff/me/schedule${buildQuery(filters || {})}`, undefined, filters?.organizationId);
  },

  async getMyAvailability(organizationId?: string) {
    return apiData<{
      organizationId: string;
      memberId: string;
      availability: StaffAvailabilityItem[];
      branches: WorkforceBranchOption[];
    }>(`/api/staff/me/availability${buildQuery({ organizationId })}`, undefined, organizationId);
  },

  async replaceMyAvailability(
    slots: Array<{
      cafeId?: string | null;
      dayOfWeek: number;
      startTimeLocal: string;
      endTimeLocal: string;
      isAvailable?: boolean;
      notes?: string;
    }>,
    organizationId?: string
  ) {
    return apiData<StaffAvailabilityItem[]>(
      '/api/staff/me/availability',
      { method: 'PUT', body: JSON.stringify({ slots, organizationId }) },
      organizationId
    );
  },

  async getMyLeaveRequests(organizationId?: string) {
    return apiData<{
      requests: StaffLeaveRequestItem[];
      organizationId: string;
      branches: WorkforceBranchOption[];
    }>(`/api/staff/me/leave-requests${buildQuery({ organizationId })}`, undefined, organizationId);
  },

  async createMyLeaveRequest(
    payload: {
      cafeId?: string | null;
      leaveType: LeaveRequestType;
      startDate: string;
      endDate: string;
      reason?: string;
    },
    organizationId?: string
  ) {
    return apiData<StaffLeaveRequestItem>(
      '/api/staff/me/leave-requests',
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async cancelMyLeaveRequest(leaveId: string, organizationId?: string) {
    return apiData<StaffLeaveRequestItem>(
      `/api/staff/me/leave-requests/${leaveId}/cancel`,
      { method: 'POST', body: JSON.stringify({ organizationId }) },
      organizationId
    );
  },

  async getMyShiftSwaps(organizationId?: string) {
    return apiData<{
      swaps: ShiftSwapItem[];
      peers: ShiftSwapPeerOption[];
      myMemberId: string;
      organizationId: string;
    }>(`/api/staff/me/shift-swaps${buildQuery({ organizationId })}`, undefined, organizationId);
  },

  async createMyShiftSwap(
    payload: { shiftId: string; toMemberId: string; reason?: string },
    organizationId?: string
  ) {
    return apiData<ShiftSwapItem>(
      '/api/staff/me/shift-swaps',
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async respondPeerShiftSwap(swapId: string, accept: boolean, note?: string, organizationId?: string) {
    return apiData<ShiftSwapItem>(
      `/api/staff/me/shift-swaps/${swapId}/respond`,
      { method: 'POST', body: JSON.stringify({ accept, note, organizationId }) },
      organizationId
    );
  },

  async cancelMyShiftSwap(swapId: string, organizationId?: string) {
    return apiData<ShiftSwapItem>(
      `/api/staff/me/shift-swaps/${swapId}/cancel`,
      { method: 'POST', body: JSON.stringify({ organizationId }) },
      organizationId
    );
  },

  async getMyAttendance(organizationId?: string, limit = 50) {
    return apiData<{
      activeSession: StaffAttendanceItem | null;
      records: StaffAttendanceItem[];
      corrections: AttendanceCorrectionItem[];
      branches: WorkforceBranchOption[];
      policy: any;
      organizationId: string;
    }>(`/api/staff/me/attendance${buildQuery({ organizationId, limit })}`, undefined, organizationId);
  },

  async clockIn(
    payload: {
      cafeId: string;
      shiftId?: string;
      notes?: string;
      latitude?: number;
      longitude?: number;
      deviceInfo?: string;
    },
    organizationId?: string
  ) {
    return apiData<StaffAttendanceItem>(
      '/api/staff/me/attendance/clock-in',
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async startBreak(payload?: { attendanceId?: string; breakType?: string; notes?: string }, organizationId?: string) {
    return apiData<{ attendance: StaffAttendanceItem; activeBreak: any }>(
      '/api/staff/me/attendance/break-start',
      { method: 'POST', body: JSON.stringify({ ...(payload || {}), organizationId }) },
      organizationId
    );
  },

  async endBreak(attendanceId?: string, organizationId?: string) {
    return apiData<StaffAttendanceItem>(
      '/api/staff/me/attendance/break-end',
      { method: 'POST', body: JSON.stringify({ attendanceId, organizationId }) },
      organizationId
    );
  },

  async clockOut(
    payload?: { attendanceId?: string; notes?: string; latitude?: number; longitude?: number },
    organizationId?: string
  ) {
    return apiData<StaffAttendanceItem>(
      '/api/staff/me/attendance/clock-out',
      { method: 'POST', body: JSON.stringify({ ...(payload || {}), organizationId }) },
      organizationId
    );
  },

  async requestAttendanceCorrection(
    attendanceId: string,
    payload: { proposedClockInAt: string; proposedClockOutAt?: string | null; reason: string },
    organizationId?: string
  ) {
    return apiData<AttendanceCorrectionItem>(
      `/api/staff/me/attendance/${attendanceId}/corrections`,
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async getMyTasksAndChecklists(cafeId?: string, organizationId?: string) {
    return apiData<{
      checklists: BranchChecklistRecord[];
      tasks: BranchOperationalTaskRecord[];
      branches: WorkforceBranchOption[];
      organizationId: string;
    }>(`/api/staff/me/tasks${buildQuery({ cafeId, organizationId })}`, undefined, organizationId);
  },

  async completeChecklistItemStaff(
    checklistId: string,
    itemId: string,
    payload: { isCompleted: boolean; completionNotes?: string; photoEvidenceUrl?: string },
    organizationId?: string
  ) {
    return apiData<BranchChecklistRecord>(
      `/api/staff/me/checklists/${checklistId}/items/${itemId}/complete`,
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async updateTaskStatusStaff(
    taskId: string,
    payload: { status: OperationalTaskStatus; completionNotes?: string; evidenceUrl?: string },
    organizationId?: string
  ) {
    return apiData<BranchOperationalTaskRecord>(
      `/api/staff/me/tasks/${taskId}/status`,
      { method: 'PATCH', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async getMyHandovers(cafeId?: string, organizationId?: string) {
    return apiData<{
      handovers: ShiftHandoverRecord[];
      branches: WorkforceBranchOption[];
      organizationId: string;
    }>(`/api/staff/me/handovers${buildQuery({ cafeId, organizationId })}`, undefined, organizationId);
  },

  async createHandoverStaff(
    payload: {
      cafeId: string;
      shiftId?: string | null;
      handoverDateLocal?: string;
      shiftLabel: string;
      summary: string;
      inventoryIssues?: string;
      equipmentNotes?: string;
      customerFollowUps?: string;
      pendingTasksNote?: string;
      submitNow?: boolean;
      items?: Array<{ category?: string; note: string }>;
    },
    organizationId?: string
  ) {
    return apiData<ShiftHandoverRecord>(
      '/api/staff/me/handovers',
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async acknowledgeHandoverStaff(handoverId: string, acknowledgementNote?: string, organizationId?: string) {
    return apiData<ShiftHandoverRecord>(
      `/api/staff/me/handovers/${handoverId}/acknowledge`,
      { method: 'POST', body: JSON.stringify({ acknowledgementNote, organizationId }) },
      organizationId
    );
  },

  async getMyIncidents(cafeId?: string, organizationId?: string) {
    return apiData<{
      incidents: IncidentReportRecord[];
      branches: WorkforceBranchOption[];
      organizationId: string;
    }>(`/api/staff/me/incidents${buildQuery({ cafeId, organizationId })}`, undefined, organizationId);
  },

  async createIncidentStaff(
    payload: {
      cafeId: string;
      category: IncidentCategory;
      severity?: IncidentSeverity;
      isSensitive?: boolean;
      title: string;
      description: string;
      evidenceUrls?: string[];
      occurredAt?: string;
    },
    organizationId?: string
  ) {
    return apiData<IncidentReportRecord>(
      '/api/staff/me/incidents',
      { method: 'POST', body: JSON.stringify({ ...payload, organizationId }) },
      organizationId
    );
  },

  async uploadEvidencePhotoStaff(
    file: File,
    organizationId?: string
  ): Promise<{ filename: string; url: string }> {
    const token = getStoredToken();
    const formData = new FormData();
    formData.append('file', file);
    const headers: Record<string, string> = {
      ...getOrgHeaders(organizationId),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-auth-token'] = token;
    }
    const resp = await fetch(`/api/staff/me/evidence${buildQuery({ organizationId })}`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include',
    });
    const json = await resp.json();
    if (!resp.ok || !json?.success) {
      throw new Error(json?.error?.message || 'Evidence upload failed');
    }
    return json.data;
  },

  async getMyAnnouncements(organizationId?: string) {
    return apiData<{
      announcements: StaffAnnouncementRecord[];
      organizationId: string;
    }>(`/api/staff/me/announcements${buildQuery({ organizationId })}`, undefined, organizationId);
  },

  async markAnnouncementReadStaff(announcementId: string, acknowledge: boolean, organizationId?: string) {
    return apiData<any>(
      `/api/staff/me/announcements/${announcementId}/read`,
      { method: 'POST', body: JSON.stringify({ acknowledge, organizationId }) },
      organizationId
    );
  },
};

export default workforceService;
