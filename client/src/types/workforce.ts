import type { OrganizationPolicy, OrganizationRole } from './organization';

export type StaffJobTitle =
  | 'BARISTA'
  | 'CASHIER'
  | 'SUPERVISOR'
  | 'BAKER'
  | 'KITCHEN_STAFF'
  | 'ROASTER'
  | 'BRANCH_MANAGER'
  | 'OTHER';

export const STAFF_JOB_TITLES: Array<{ value: StaffJobTitle; label: string }> = [
  { value: 'BRANCH_MANAGER', label: 'Branch Manager' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'BARISTA', label: 'Barista' },
  { value: 'CASHIER', label: 'Cashier' },
  { value: 'BAKER', label: 'Baker' },
  { value: 'KITCHEN_STAFF', label: 'Kitchen Staff' },
  { value: 'ROASTER', label: 'Roaster' },
  { value: 'OTHER', label: 'Other' },
];

export const DAY_OF_WEEK_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export type ShiftStatus = 'DRAFT' | 'PUBLISHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type LeaveRequestType = 'VACATION' | 'SICK' | 'PERSONAL' | 'EMERGENCY' | 'UNPAID' | 'OTHER';
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type ShiftSwapStatus = 'PENDING_PEER' | 'PENDING_MANAGER' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type AttendanceStatus =
  | 'CLOCKED_IN'
  | 'ON_BREAK'
  | 'CLOCKED_OUT'
  | 'MISSING_CHECKOUT'
  | 'CORRECTED';
export type AttendanceCorrectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type ChecklistType =
  | 'OPENING'
  | 'MID_SHIFT'
  | 'CLOSING'
  | 'FOOD_SAFETY'
  | 'SANITATION'
  | 'EQUIPMENT'
  | 'CUSTOM';
export type ChecklistStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'VERIFIED';
export type OperationalTaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type OperationalTaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type HandoverStatus = 'DRAFT' | 'SUBMITTED' | 'ACKNOWLEDGED';
export type IncidentCategory =
  | 'EQUIPMENT_FAILURE'
  | 'SAFETY_HAZARD'
  | 'CUSTOMER_INCIDENT'
  | 'INVENTORY_ISSUE'
  | 'FACILITY'
  | 'STAFFING'
  | 'SECURITY'
  | 'OTHER';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
export type MaintenanceTaskStatus = 'SCHEDULED' | 'OVERDUE' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type AnnouncementScope = 'ORGANIZATION' | 'BRANCH';

export interface WorkforceBranchOption {
  id: string;
  name: string;
  city?: string;
  branchCode?: string | null;
  timezone?: string;
}

export interface StaffAssignmentItem {
  id: string;
  organizationId: string;
  memberId: string;
  cafeId: string;
  jobTitle: StaffJobTitle;
  customTitle?: string | null;
  isPrimary: boolean;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  notes?: string | null;
  member: {
    id: string;
    role: OrganizationRole;
    status: string;
    allBranchesAccess: boolean;
    user: {
      id: string;
      name: string;
      email: string;
      avatarUrl?: string | null;
    };
  };
  cafe: {
    id: string;
    name: string;
    city?: string;
    branchCode?: string | null;
    timezone?: string;
  };
  assignedBy?: { id: string; name: string } | null;
}

export interface OrgMemberWorkforceItem {
  id: string;
  organizationId: string;
  userId: string;
  role: OrganizationRole;
  status: string;
  allBranchesAccess: boolean;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
  branchAccess: Array<{ cafeId: string }>;
  staffAssignments: Array<{
    id: string;
    cafeId: string;
    jobTitle: StaffJobTitle;
    customTitle?: string | null;
    isPrimary: boolean;
    isActive: boolean;
    cafe: { id: string; name: string; branchCode?: string | null; timezone?: string };
  }>;
}

export interface ShiftTemplateItem {
  id: string;
  organizationId: string;
  cafeId?: string | null;
  name: string;
  defaultJobTitle: StaffJobTitle;
  startTimeLocal: string;
  endTimeLocal: string;
  crossesMidnight: boolean;
  defaultBreakMinutes: number;
  requiredHeadcount: number;
  isActive: boolean;
  notes?: string | null;
  cafe?: { id: string; name: string; branchCode?: string | null } | null;
}

export interface StaffShiftItem {
  id: string;
  organizationId: string;
  cafeId: string;
  memberId: string;
  templateId?: string | null;
  jobTitle: StaffJobTitle;
  status: ShiftStatus;
  shiftDateLocal: string;
  startAtUtc: string;
  endAtUtc: string;
  timezone: string;
  scheduledBreakMins: number;
  notes?: string | null;
  publishedAt?: string | null;
  cancelledReason?: string | null;
  conflictOverrideNote?: string | null;
  cafe: { id: string; name: string; city?: string; branchCode?: string | null; timezone?: string };
  member?: {
    id: string;
    role: OrganizationRole;
    user: { id: string; name: string; email: string; avatarUrl?: string | null };
  };
  template?: { id: string; name: string; requiredHeadcount?: number } | null;
  breaks?: Array<{ id: string; label: string; durationMinutes: number; isPaid: boolean }>;
  swapRequests?: Array<{ id: string; status: ShiftSwapStatus; toMemberId: string }>;
}

export interface StaffingAlertItem {
  cafeId: string;
  cafeName: string;
  shiftDateLocal: string;
  templateId: string;
  templateName: string;
  requiredHeadcount: number;
  scheduledHeadcount: number;
  shortfall: number;
}

export interface StaffAvailabilityItem {
  id: string;
  organizationId: string;
  memberId: string;
  cafeId?: string | null;
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
  isAvailable: boolean;
  notes?: string | null;
  member?: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  cafe?: { id: string; name: string; branchCode?: string | null } | null;
}

export interface StaffLeaveRequestItem {
  id: string;
  organizationId: string;
  memberId: string;
  cafeId?: string | null;
  leaveType: LeaveRequestType;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status: LeaveRequestStatus;
  reviewedAt?: string | null;
  reviewerNotes?: string | null;
  createdAt: string;
  member?: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  cafe?: { id: string; name: string; branchCode?: string | null } | null;
  reviewedBy?: { id: string; name: string } | null;
}

export interface ShiftSwapPeerOption {
  id: string;
  memberId: string;
  cafeId: string;
  jobTitle: StaffJobTitle;
  member: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  cafe: { id: string; name: string };
}

export interface ShiftSwapItem {
  id: string;
  organizationId: string;
  cafeId: string;
  shiftId: string;
  fromMemberId: string;
  toMemberId: string;
  status: ShiftSwapStatus;
  reason?: string | null;
  peerRespondedAt?: string | null;
  peerNote?: string | null;
  managerReviewedAt?: string | null;
  managerNote?: string | null;
  createdAt: string;
  cafe: { id: string; name: string; timezone?: string };
  shift: {
    id: string;
    shiftDateLocal: string;
    startAtUtc: string;
    endAtUtc: string;
    timezone: string;
    jobTitle: StaffJobTitle;
    status: ShiftStatus;
  };
  fromMember: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  toMember: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  managerReviewedBy?: { id: string; name: string } | null;
}

export interface AttendanceBreakItem {
  id: string;
  attendanceId: string;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes: number;
  breakType: string;
  notes?: string | null;
}

export interface AttendanceCorrectionItem {
  id: string;
  organizationId: string;
  attendanceId: string;
  memberId: string;
  status: AttendanceCorrectionStatus;
  originalClockInAt: string;
  originalClockOutAt?: string | null;
  proposedClockInAt: string;
  proposedClockOutAt?: string | null;
  reason: string;
  reviewerNotes?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  member?: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  reviewedBy?: { id: string; name: string } | null;
  attendance?: {
    id: string;
    clockInAt: string;
    clockOutAt?: string | null;
    cafe?: { id: string; name: string; timezone?: string };
  };
}

export interface StaffAttendanceItem {
  id: string;
  organizationId: string;
  cafeId: string;
  memberId: string;
  shiftId?: string | null;
  status: AttendanceStatus;
  clockInAt: string;
  clockOutAt?: string | null;
  isUnscheduled: boolean;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  totalBreakMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  clockInNotes?: string | null;
  clockOutNotes?: string | null;
  cafe: { id: string; name: string; branchCode?: string | null; timezone?: string };
  member?: {
    id: string;
    user: { id: string; name: string; email: string };
  };
  shift?: { id: string; shiftDateLocal: string; jobTitle: StaffJobTitle } | null;
  breaks: AttendanceBreakItem[];
  corrections?: AttendanceCorrectionItem[];
}

export interface ChecklistTemplateItem {
  id: string;
  organizationId: string;
  cafeId?: string | null;
  title: string;
  description?: string | null;
  checklistType: ChecklistType;
  isActive: boolean;
  cafe?: { id: string; name: string } | null;
  items: Array<{
    id: string;
    title: string;
    description?: string | null;
    sortOrder: number;
    requiresNote: boolean;
    requiresPhoto: boolean;
  }>;
}

export interface BranchChecklistRecord {
  id: string;
  organizationId: string;
  cafeId: string;
  templateId?: string | null;
  title: string;
  checklistType: ChecklistType;
  status: ChecklistStatus;
  targetDateLocal: string;
  startedAt?: string | null;
  completedAt?: string | null;
  verifiedNotes?: string | null;
  cafe: { id: string; name: string; branchCode?: string | null; timezone?: string };
  completedBy?: { id: string; name: string } | null;
  items: Array<{
    id: string;
    title: string;
    description?: string | null;
    sortOrder: number;
    requiresNote: boolean;
    requiresPhoto: boolean;
    isCompleted: boolean;
    completedAt?: string | null;
    completionNotes?: string | null;
    photoEvidenceUrl?: string | null;
  }>;
}

export interface BranchOperationalTaskRecord {
  id: string;
  organizationId: string;
  cafeId: string;
  title: string;
  description?: string | null;
  priority: OperationalTaskPriority;
  status: OperationalTaskStatus;
  dueAt?: string | null;
  completedAt?: string | null;
  completionNotes?: string | null;
  evidenceUrl?: string | null;
  assignedMemberId?: string | null;
  cafe: { id: string; name: string; branchCode?: string | null };
  assignedMember?: { id: string; user: { id: string; name: string } } | null;
  completedBy?: { id: string; name: string } | null;
}

export interface ShiftHandoverRecord {
  id: string;
  organizationId: string;
  cafeId: string;
  shiftId?: string | null;
  handoverDateLocal: string;
  shiftLabel: string;
  status: HandoverStatus;
  summary: string;
  inventoryIssues?: string | null;
  equipmentNotes?: string | null;
  customerFollowUps?: string | null;
  pendingTasksNote?: string | null;
  submittedAt?: string | null;
  acknowledgedAt?: string | null;
  acknowledgementNote?: string | null;
  createdAt: string;
  cafe: { id: string; name: string; timezone?: string };
  submittedBy: { id: string; name: string };
  acknowledgedBy?: { id: string; name: string } | null;
  items: Array<{ id: string; category: string; note: string; isResolved: boolean }>;
}

export interface IncidentReportRecord {
  id: string;
  organizationId: string;
  cafeId: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  isSensitive: boolean;
  title: string;
  description: string;
  evidenceUrls: string[];
  occurredAt: string;
  resolutionNotes?: string | null;
  resolvedAt?: string | null;
  reportedById: string;
  assignedToId?: string | null;
  cafe: { id: string; name: string; branchCode?: string | null };
  reportedBy: { id: string; name: string; email?: string };
  assignedTo?: { id: string; name: string } | null;
  resolvedBy?: { id: string; name: string } | null;
}

export interface MaintenanceTaskRecord {
  id: string;
  organizationId: string;
  cafeId: string;
  equipmentName: string;
  taskTitle: string;
  description?: string | null;
  frequencyLabel?: string | null;
  status: MaintenanceTaskStatus;
  dueAt: string;
  completedAt?: string | null;
  completionNotes?: string | null;
  cafe: { id: string; name: string; branchCode?: string | null };
  assignedTo?: { id: string; name: string } | null;
  completedBy?: { id: string; name: string } | null;
}

export interface StaffAnnouncementRecord {
  id: string;
  organizationId: string;
  cafeId?: string | null;
  scope: AnnouncementScope;
  title: string;
  content: string;
  isPinned: boolean;
  requiresAck: boolean;
  expiresAt?: string | null;
  createdAt: string;
  cafe?: { id: string; name: string; branchCode?: string | null } | null;
  createdBy: { id: string; name: string };
  reads?: Array<{
    id: string;
    userId: string;
    readAt: string;
    acknowledgedAt?: string | null;
    user?: { id: string; name: string };
  }>;
  myRead?: {
    id: string;
    readAt: string;
    acknowledgedAt?: string | null;
  } | null;
}

export interface WorkforceAnalyticsResponse {
  period: { from: string; to: string };
  totals: {
    scheduledShiftsCount: number;
    scheduledHours: number;
    attendanceRecordsCount: number;
    workedHours: number;
    overtimeHours: number;
    lateArrivalsCount: number;
    missingCheckoutsCount: number;
    checklistCompletionPercent: number;
    openIncidentsCount: number;
    overdueMaintenanceCount: number;
    pendingLeaveRequestsCount: number;
    pendingManagerSwapsCount: number;
  };
  byBranch: Array<{
    cafeId: string;
    cafeName: string;
    branchCode?: string | null;
    timezone: string;
    scheduledShiftsCount: number;
    scheduledHours: number;
    attendanceCount: number;
    workedHours: number;
    overtimeHours: number;
    lateArrivalsCount: number;
    checklistCompletionPercent: number;
    openIncidentsCount: number;
  }>;
}

export interface StaffDashboardSummary {
  actor: { id: string; name: string; email: string; avatarUrl?: string | null };
  memberships: Array<{
    organizationId: string;
    organizationName: string;
    role: OrganizationRole;
  }>;
  organization: {
    id: string;
    name: string;
    slug: string;
    defaultTimezone: string;
    policy: OrganizationPolicy | null;
  };
  myRole: OrganizationRole;
  myMemberId: string;
  assignments: StaffAssignmentItem[];
  accessibleBranches: WorkforceBranchOption[];
  activeAttendance: StaffAttendanceItem | null;
  upcomingShifts: StaffShiftItem[];
  openTasksCount: number;
  pendingLeaveCount: number;
  pendingIncomingSwapsCount: number;
  unacknowledgedAnnouncementsCount: number;
  recentAnnouncements: StaffAnnouncementRecord[];
  recentHandovers: ShiftHandoverRecord[];
}

export function formatShiftTimeLocal(isoUtc: string, timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone || 'Asia/Manila',
    }).format(new Date(isoUtc));
  } catch {
    return new Date(isoUtc).toISOString().slice(11, 16);
  }
}

export function formatShiftWindowLocal(startIso: string, endIso: string, timezone?: string): string {
  return `${formatShiftTimeLocal(startIso, timezone)} – ${formatShiftTimeLocal(endIso, timezone)}`;
}

export function formatLocalDateTime(iso: string | null | undefined, timezone?: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function jobTitleLabel(title: StaffJobTitle | string, customTitle?: string | null): string {
  if (customTitle && customTitle.trim()) return customTitle.trim();
  const match = STAFF_JOB_TITLES.find((t) => t.value === title);
  return match ? match.label : String(title).replace(/_/g, ' ');
}
