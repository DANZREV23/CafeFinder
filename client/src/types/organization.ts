export type OrganizationStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export type OrganizationRole =
  | 'ORGANIZATION_OWNER'
  | 'ORGANIZATION_ADMIN'
  | 'OPERATIONS_MANAGER'
  | 'FINANCE_MANAGER'
  | 'MARKETING_MANAGER'
  | 'BRANCH_MANAGER'
  | 'STAFF';

export type OrganizationMemberStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
export type OrganizationInvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
export type InventoryTransferStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'IN_TRANSIT'
  | 'RECEIVED'
  | 'CANCELLED';

export type OrganizationLoyaltyScope = 'BRANCH_ONLY' | 'SELECTED_BRANCHES' | 'ORGANIZATION';

export type OrganizationPermission =
  | 'VIEW_ORG'
  | 'MANAGE_ORG_PROFILE'
  | 'MANAGE_ORG_POLICIES'
  | 'MANAGE_MEMBERS'
  | 'INVITE_MEMBERS'
  | 'TRANSFER_OWNERSHIP'
  | 'MANAGE_BRANCHES'
  | 'MANAGE_CATALOG'
  | 'MANAGE_BRANCH_PRODUCTS'
  | 'VIEW_INVENTORY'
  | 'MANAGE_INVENTORY'
  | 'APPROVE_INVENTORY_TRANSFERS'
  | 'VIEW_ORDERS'
  | 'MANAGE_ORDERS'
  | 'VIEW_RESERVATIONS_EVENTS'
  | 'MANAGE_RESERVATIONS_EVENTS'
  | 'VIEW_MARKETING'
  | 'MANAGE_MARKETING'
  | 'MANAGE_LOYALTY'
  | 'VIEW_ANALYTICS'
  | 'EXPORT_ANALYTICS'
  | 'VIEW_AUDIT_LOG'
  | 'VIEW_STAFF'
  | 'MANAGE_STAFF_ASSIGNMENTS'
  | 'VIEW_SCHEDULES'
  | 'MANAGE_SCHEDULES'
  | 'PUBLISH_SCHEDULES'
  | 'APPROVE_LEAVE'
  | 'APPROVE_SHIFT_SWAPS'
  | 'VIEW_ATTENDANCE'
  | 'APPROVE_ATTENDANCE_CORRECTIONS'
  | 'EXPORT_ATTENDANCE'
  | 'MANAGE_BRANCH_OPERATIONS'
  | 'VIEW_SENSITIVE_INCIDENTS'
  | 'VIEW_PROCUREMENT'
  | 'MANAGE_SUPPLIERS'
  | 'MANAGE_SUPPLIER_CATALOG'
  | 'CREATE_PURCHASE_REQUESTS'
  | 'APPROVE_PURCHASE_REQUESTS'
  | 'MANAGE_PURCHASE_ORDERS'
  | 'APPROVE_PURCHASE_ORDERS'
  | 'RECEIVE_GOODS'
  | 'MANAGE_REORDER_PLANNING'
  | 'EXPORT_PROCUREMENT';

export interface OrganizationPolicy {
  id: string;
  organizationId: string;
  catalogSharingEnabled: boolean;
  branchPriceOverrideAllowed: boolean;
  consolidatedInventoryVisible: boolean;
  crossBranchTransfersEnabled: boolean;
  requireTransferApproval: boolean;
  allowOrgWidePromotions: boolean;
  loyaltyScope: OrganizationLoyaltyScope;
  allowBranchManagersInvite: boolean;
  allowBranchManagersExportAnalytics: boolean;
  allowStaffViewInventory: boolean;
  defaultLowStockThreshold: number;
  allowUnscheduledAttendance?: boolean;
  lateArrivalGraceMinutes?: number;
  earlyDepartureGraceMinutes?: number;
  dailyOvertimeThresholdHours?: number | null;
  weeklyOvertimeThresholdHours?: number | null;
  geofencingEnabled?: boolean;
  requirePurchaseRequestApproval?: boolean;
  requirePurchaseOrderApproval?: boolean;
  preventSelfApproveProcurement?: boolean;
  allowBranchManagersApprovePo?: boolean;
  branchManagerPoApprovalLimit?: number | null;
  financeManagerPoApprovalLimit?: number | null;
  operationsManagerPoApprovalLimit?: number | null;
  procurementDefaultCurrency?: string;
  autoFlagOverDelivery?: boolean;
  updatedAt: string;
}

export interface OrgBranchSummary {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
  branchCode: string | null;
  isFlagship: boolean;
  ownerId?: string | null;
  timezone?: string;
}

export interface MyOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  legalName?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  defaultCurrency: string;
  defaultTimezone: string;
  status: OrganizationStatus;
  suspensionReason?: string | null;
  ownerId: string;
  myRole: OrganizationRole | 'PLATFORM_ADMIN';
  allBranchesAccess: boolean;
  policy: OrganizationPolicy | null;
  branchCount: number;
  memberCount: number;
  accessibleBranches: OrgBranchSummary[];
  permissions: OrganizationPermission[];
}

export interface PendingOrganizationInvitation {
  id: string;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    status: OrganizationStatus;
  };
  role: OrganizationRole;
  allBranchesAccess: boolean;
  branchIds: string[];
  invitedBy: { id: string; name: string; email: string } | null;
  expiresAt: string;
  createdAt: string;
}

export interface StandaloneCafeOption {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
}

export interface MyOrganizationsResponse {
  organizations: MyOrganizationSummary[];
  pendingInvitations: PendingOrganizationInvitation[];
  standaloneOwnedCafes: StandaloneCafeOption[];
}

export interface OrganizationDetail extends MyOrganizationSummary {
  publicRestrictionsNotes?: string | null;
  approvedAt?: string | null;
  suspendedAt?: string | null;
  owner?: { id: string; name: string; email: string; avatarUrl?: string | null } | null;
  _count?: {
    branches: number;
    members: number;
    invitations: number;
    catalogProducts: number;
  };
}

export interface OrgBranchDetail {
  id: string;
  name: string;
  slug: string;
  branchCode: string | null;
  isFlagship: boolean;
  branchStatusNotes?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  address: string;
  city: string;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  status: string;
  priceRange: number;
  isOpen247: boolean;
  timezone?: string;
  storeSettings?: {
    storeEnabled: boolean;
    allowPickup: boolean;
    allowLocalDelivery: boolean;
    allowShipping: boolean;
    pickupTimezone: string;
  } | null;
  _count?: {
    products: number;
    orders: number;
    reviews: number;
    inquiries: number;
    events: number;
  };
}

export interface OrgMemberBranchAccessItem {
  id: string;
  cafeId: string;
  canManageBranch: boolean;
  canManageProducts: boolean;
  canManageInventory: boolean;
  canManageOrders: boolean;
  canManageReservations: boolean;
  canManageEvents: boolean;
  canManageMarketing: boolean;
  canViewAnalytics: boolean;
  cafe: { id: string; name: string; slug: string; city: string; branchCode: string | null };
}

export interface OrganizationMemberItem {
  id: string;
  organizationId: string;
  userId: string;
  role: OrganizationRole;
  status: OrganizationMemberStatus;
  allBranchesAccess: boolean;
  joinedAt: string;
  user: { id: string; name: string; email: string; avatarUrl?: string | null; role: string };
  invitedBy?: { id: string; name: string } | null;
  branchAccess: OrgMemberBranchAccessItem[];
}

export interface OrganizationInvitationItem {
  id: string;
  organizationId: string;
  email: string;
  role: OrganizationRole;
  allBranchesAccess: boolean;
  branchIds: string[];
  status: OrganizationInvitationStatus;
  expiresAt: string;
  invitedBy?: { id: string; name: string; email: string } | null;
  acceptedBy?: { id: string; name: string; email: string } | null;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface OrgCatalogBranchConfig {
  id: string;
  organizationId: string;
  catalogProductId: string;
  cafeId: string;
  cafeProductId: string;
  isAvailable: boolean;
  useCustomPrice: boolean;
  overridePrice: number | null;
  useCustomSku: boolean;
  overrideSku: string | null;
  overrideRequiresShipping: boolean | null;
  overrideAvailableForPickup: boolean | null;
  overrideLowStockThreshold: number | null;
  lockFromCatalogSync: boolean;
  lastSyncedAt?: string | null;
  cafe: { id: string; name: string; slug: string; branchCode: string | null };
  cafeProduct: {
    id: string;
    price: number;
    sku: string | null;
    status: string;
    stockQuantity: number;
    reservedQuantity: number;
    requiresShipping: boolean;
    availableForPickup: boolean;
    lowStockThreshold: number;
  } | null;
}

export interface OrgCatalogProduct {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  categoryName?: string | null;
  baseSku?: string | null;
  defaultPrice: number;
  defaultCompareAtPrice: number | null;
  defaultCurrency: string;
  defaultRequiresShipping: boolean;
  defaultAvailableForPickup: boolean;
  defaultTrackInventory: boolean;
  defaultLowStockThreshold: number;
  coverImageUrl?: string | null;
  isActive: boolean;
  branchConfigs: OrgCatalogBranchConfig[];
}

export interface ConsolidatedInventoryItem {
  id: string;
  cafeId: string;
  cafe: { id: string; name: string; slug: string; city: string; branchCode: string | null };
  orgCatalogProductId?: string | null;
  orgCatalogProduct?: { id: string; name: string; baseSku: string | null } | null;
  branchConfig?: {
    id: string;
    catalogProductId: string;
    isAvailable: boolean;
    useCustomPrice: boolean;
    overridePrice: number | null;
    useCustomSku: boolean;
    overrideSku: string | null;
    lockFromCatalogSync: boolean;
  } | null;
  name: string;
  sku: string | null;
  price: number;
  currency: string;
  status: string;
  trackInventory: boolean;
  stockQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
}

export interface InventoryTransactionItem {
  id: string;
  cafeId: string;
  productId: string;
  type: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  reason?: string | null;
  createdAt: string;
  cafe: { id: string; name: string };
  product: { id: string; name: string; sku: string | null };
  createdByUser?: { id: string; name: string } | null;
}

export interface InventoryTransferItem {
  id: string;
  transferNumber: string;
  organizationId: string;
  sourceCafeId: string;
  destinationCafeId: string;
  status: InventoryTransferStatus;
  notes?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  requestedAt: string;
  approvedAt?: string | null;
  dispatchedAt?: string | null;
  receivedAt?: string | null;
  sourceCafe: { id: string; name: string; city: string; branchCode?: string | null };
  destinationCafe: { id: string; name: string; city: string; branchCode?: string | null };
  requestedBy?: { id: string; name: string; email?: string } | null;
  approvedBy?: { id: string; name: string } | null;
  dispatchedBy?: { id: string; name: string } | null;
  receivedBy?: { id: string; name: string } | null;
  items: Array<{
    id: string;
    sourceProductId: string;
    destinationProductId?: string | null;
    productNameSnapshot: string;
    skuSnapshot?: string | null;
    requestedQuantity: number;
    dispatchedQuantity: number;
    receivedQuantity: number;
    sourceProduct?: { id: string; name: string; sku?: string | null; stockQuantity: number };
    destinationProduct?: { id: string; name: string; sku?: string | null; stockQuantity: number } | null;
  }>;
}

export interface OrgOrderItem {
  id: string;
  orderNumber: string;
  cafeId: string;
  status: string;
  fulfillmentStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  fulfillmentMethod: string;
  subtotal: number;
  shippingFee: number;
  deliveryFee: number;
  discountAmount: number;
  promotionDiscountAmount: number;
  totalAmount: number;
  totalRefundedAmount: number;
  currency: string;
  customerName: string;
  customerEmail: string;
  appliedCouponCode?: string | null;
  createdAt: string;
  cafe: { id: string; name: string; slug: string; city: string; branchCode: string | null };
  items: Array<{ id: string; productName: string; quantity: number; lineTotal: number }>;
  returnRequests: Array<{ id: string; returnNumber: string; status: string }>;
  refunds: Array<{ id: string; refundNumber: string; amount: number; status: string; currency: string }>;
}

export interface OrgCurrencySummary {
  currency: string;
  grossOrderCount: number;
  grossOrderValue: number;
  unpaidOrderCount: number;
  unpaidOrderValue: number;
  paidOrderCount: number;
  paidOrderValue: number;
  confirmedRefundsCount: number;
  confirmedRefundsAmount: number;
  netSalesAmount: number;
  averageOrderValuePaid: number;
  promotionalDiscountsAmount: number;
}

export interface OrgBranchComparisonRow {
  cafeId: string;
  name: string;
  slug: string;
  city: string;
  branchCode: string | null;
  isFlagship: boolean;
  status: string;
  financialByCurrency: OrgCurrencySummary[];
  reservationCount: number;
  approvedReviewsInPeriod: number;
  periodAverageRating: number | null;
  skuCount: number;
  lowStockCount: number;
  adImpressions: number;
  adClicks: number;
}

export interface OrgAnalyticsResponse {
  organization: {
    id: string;
    name: string;
    defaultCurrency: string;
    status: OrganizationStatus;
  };
  window: {
    preset: string;
    timezone: string;
    localStartDate: string;
    localEndDate: string;
    granularity: string;
  };
  scope: 'BRANCH' | 'ORGANIZATION';
  selectedBranchId: string | null;
  accessibleBranchCount: number;
  financialByCurrency: OrgCurrencySummary[];
  operations: {
    reservationInquiriesCount: number;
    openReservationsCount: number;
    approvedReviewsCount: number;
    averageReviewRating: number | null;
    organicProfileViews: number;
    validAdImpressions: number;
    validAdClicks: number;
    loyaltyActiveAccounts: number;
    loyaltyPointsIssued: number;
    loyaltyPointsRedeemed: number;
    lowStockSkuCount: number;
  };
  branchComparison: OrgBranchComparisonRow[];
  timeSeries: Array<{
    bucket: string;
    orderCount: number;
    paidByCurrency: Record<string, number>;
  }>;
}

export interface OrganizationAuditEventItem {
  id: string;
  organizationId: string;
  cafeId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  description?: string | null;
  createdAt: string;
  actorUser?: { id: string; name: string; email: string } | null;
  cafe?: { id: string; name: string; slug: string } | null;
}

export interface AdminOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  city?: string | null;
  country: string;
  defaultCurrency: string;
  status: OrganizationStatus;
  suspensionReason?: string | null;
  createdAt: string;
  owner: { id: string; name: string; email: string } | null;
  _count: {
    branches: number;
    members: number;
    catalogProducts: number;
    transfers: number;
  };
}
