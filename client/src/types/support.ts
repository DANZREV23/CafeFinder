export type SupportCategory =
  | 'ORDER_ISSUE'
  | 'PAYMENT_ISSUE'
  | 'REFUND_ISSUE'
  | 'RETURN_ISSUE'
  | 'DELIVERY_ISSUE'
  | 'PICKUP_ISSUE'
  | 'PRODUCT_ISSUE'
  | 'CAFE_SERVICE'
  | 'ACCOUNT_ISSUE'
  | 'LOYALTY_ISSUE'
  | 'GIFT_CARD_ISSUE'
  | 'RESERVATION_ISSUE'
  | 'OTHER';

export type SupportCaseStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'WAITING_FOR_CUSTOMER'
  | 'WAITING_FOR_CAFE'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED'
  | 'CANCELLED';

export type SupportPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type SupportMessageType =
  | 'CUSTOMER_MESSAGE'
  | 'SUPPORT_MESSAGE'
  | 'CAFE_OWNER_MESSAGE'
  | 'SYSTEM_EVENT'
  | 'INTERNAL_NOTE';

export type SupportMessageVisibility = 'PUBLIC' | 'OWNER_AND_ADMIN' | 'ADMIN_ONLY';

export type SupportResolutionOutcome =
  | 'INFORMATION_PROVIDED'
  | 'REPLACEMENT_APPROVED'
  | 'RETURN_APPROVED'
  | 'REFUND_APPROVED'
  | 'PARTIAL_REFUND_APPROVED'
  | 'CAFE_ACTION_REQUIRED'
  | 'CUSTOMER_ACTION_REQUIRED'
  | 'NO_ACTION_REQUIRED'
  | 'ESCALATED_TO_MANAGEMENT';

export const SUPPORT_CATEGORY_OPTIONS: { value: SupportCategory; label: string }[] = [
  { value: 'ORDER_ISSUE', label: 'Order Issue' },
  { value: 'PAYMENT_ISSUE', label: 'Payment Issue' },
  { value: 'REFUND_ISSUE', label: 'Refund Issue' },
  { value: 'RETURN_ISSUE', label: 'Return Issue' },
  { value: 'DELIVERY_ISSUE', label: 'Delivery Issue' },
  { value: 'PICKUP_ISSUE', label: 'Pickup Issue' },
  { value: 'PRODUCT_ISSUE', label: 'Product Quality / Item Issue' },
  { value: 'CAFE_SERVICE', label: 'Cafe Service' },
  { value: 'LOYALTY_ISSUE', label: 'Loyalty & Rewards Issue' },
  { value: 'GIFT_CARD_ISSUE', label: 'Gift Card Issue' },
  { value: 'RESERVATION_ISSUE', label: 'Reservation / Booking Inquiry' },
  { value: 'ACCOUNT_ISSUE', label: 'Account Issue' },
  { value: 'OTHER', label: 'Other' },
];

export const SUPPORT_STATUS_OPTIONS: { value: SupportCaseStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'WAITING_FOR_CUSTOMER', label: 'Waiting for Customer' },
  { value: 'WAITING_FOR_CAFE', label: 'Waiting for Cafe' },
  { value: 'ESCALATED', label: 'Escalated' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'REOPENED', label: 'Reopened' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export const SUPPORT_PRIORITY_OPTIONS: { value: SupportPriority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export const SUPPORT_RESOLUTION_OUTCOMES: { value: SupportResolutionOutcome; label: string }[] = [
  { value: 'INFORMATION_PROVIDED', label: 'Information Provided' },
  { value: 'REPLACEMENT_APPROVED', label: 'Replacement Approved' },
  { value: 'RETURN_APPROVED', label: 'Return Approved' },
  { value: 'REFUND_APPROVED', label: 'Full Refund Approved' },
  { value: 'PARTIAL_REFUND_APPROVED', label: 'Partial Refund Approved' },
  { value: 'CAFE_ACTION_REQUIRED', label: 'Cafe Action Required' },
  { value: 'CUSTOMER_ACTION_REQUIRED', label: 'Customer Action Required' },
  { value: 'NO_ACTION_REQUIRED', label: 'No Action Required' },
  { value: 'ESCALATED_TO_MANAGEMENT', label: 'Escalated to Management' },
];

export interface SupportCaseAttachment {
  id: string;
  caseId: string;
  messageId?: string | null;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  visibilityScope: SupportMessageVisibility;
  uploadedByUserId?: string | null;
  downloadUrl: string;
  createdAt: string;
}

export interface SupportCaseMessage {
  id: string;
  caseId: string;
  authorRole: string;
  authorName: string;
  messageType: SupportMessageType;
  visibilityScope: SupportMessageVisibility;
  body: string;
  isEditable: boolean;
  createdAt: string;
  updatedAt: string;
  attachments?: SupportCaseAttachment[];
}

export interface SupportCaseResolution {
  id: string;
  caseId: string;
  outcome: SupportResolutionOutcome;
  summary: string;
  investigationNotes?: string | null;
  customerVisibleNotes?: string | null;
  recommendedRefundAmount?: number | null;
  approvedRefundAmount?: number | null;
  linkedOrderId?: string | null;
  linkedReturnId?: string | null;
  linkedRefundId?: string | null;
  resolvedAt: string;
  updatedAt: string;
}

export interface SupportCaseSlaFlags {
  firstResponseOverdue: boolean;
  resolutionOverdue: boolean;
  isSlaOverdue: boolean;
  firstResponseMet: boolean | null;
  resolutionMet: boolean | null;
  elapsedMinutes: number;
}

export interface SupportCase {
  id: string;
  caseNumber: string;
  customerId: string;
  cafeId?: string | null;
  orderId?: string | null;
  returnRequestId?: string | null;
  refundId?: string | null;
  inquiryId?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  category: SupportCategory;
  subject: string;
  description: string;
  status: SupportCaseStatus;
  priority: SupportPriority;
  resolutionSummary?: string | null;
  firstResponseAt?: string | null;
  firstResponseDueAt?: string | null;
  resolutionDueAt?: string | null;
  escalatedAt?: string | null;
  escalationReason?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  reopenedAt?: string | null;
  reopenCount: number;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  sla?: SupportCaseSlaFlags;
  assignedSupportLabel?: string | null;
  assignedAdminId?: string | null;
  assignedOwnerId?: string | null;
  canCustomerReopen?: boolean;
  canCustomerClose?: boolean;
  canCustomerCancel?: boolean;
  customer?: { id: string; name: string; email: string } | null;
  assignedAdmin?: { id: string; name: string; email: string } | null;
  assignedOwner?: { id: string; name: string } | null;
  cafe?: { id: string; name: string; slug: string; city: string } | null;
  order?: {
    id: string;
    orderNumber: string;
    status: string;
    fulfillmentStatus?: string;
    fulfillmentMethod?: string;
    paymentStatus?: string;
    paymentMethod?: string;
    totalAmount: number;
    totalRefundedAmount?: number;
    createdAt: string;
  } | null;
  returnRequest?: {
    id: string;
    returnNumber: string;
    status: string;
    reason: string;
    createdAt: string;
  } | null;
  refund?: {
    id: string;
    refundNumber: string;
    status: string;
    refundType: string;
    amount: number;
    createdAt: string;
  } | null;
  inquiry?: {
    id: string;
    subject: string;
    category: string;
    status: string;
  } | null;
  messages: SupportCaseMessage[];
  attachments: SupportCaseAttachment[];
  resolution?: SupportCaseResolution | null;
  statusHistory?: {
    id: string;
    fromStatus: SupportCaseStatus | null;
    toStatus: SupportCaseStatus;
    reason?: string | null;
    changedByRole?: string | null;
    createdAt: string;
  }[];
  assignments?: {
    id: string;
    assigneeType: string;
    notes?: string | null;
    createdAt: string;
    assignedTo?: { id: string; name: string; email?: string; role: string } | null;
    assignedBy?: { id: string; name: string; role: string } | null;
  }[];
  orderInvestigationSnapshot?: any;
}

export interface SupportAnalytics {
  totalCases: number;
  openCount: number;
  unassignedCount: number;
  urgentCount: number;
  awaitingCustomerCount: number;
  awaitingCafeCount: number;
  escalatedCount: number;
  recentlyResolvedCount: number;
  overdueCasesCount: number;
  avgFirstResponseMinutes: number | null;
  avgResolutionMinutes: number | null;
  resolvedSampleCount: number;
  firstResponseSampleCount: number;
  byCategory: Record<string, number>;
}

export interface SupportSlaConfiguration {
  id: string;
  priority: SupportPriority;
  firstResponseTargetMinutes: number;
  resolutionTargetMinutes: number;
  isBusinessHoursTarget: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessTimezone: string;
}

export interface CustomerLinkableRecords {
  orders: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    cafeId: string;
    createdAt: string;
    cafe?: { id: string; name: string } | null;
  }[];
  returns: {
    id: string;
    returnNumber: string;
    orderId: string;
    cafeId: string;
    status: string;
    reason: string;
    createdAt: string;
  }[];
  refunds: {
    id: string;
    refundNumber: string;
    orderId: string;
    cafeId: string;
    returnRequestId?: string | null;
    amount: number;
    status: string;
    createdAt: string;
  }[];
  inquiries: {
    id: string;
    subject: string;
    category: string;
    cafeId: string;
    cafe?: { id: string; name: string } | null;
  }[];
  cafes: { id: string; name: string; city: string }[];
}
