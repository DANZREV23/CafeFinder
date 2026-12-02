export type SupplierStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export type PurchaseRequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'CONVERTED_TO_PURCHASE_ORDER';

export type PurchaseOrderAllocationMode = 'SINGLE_BRANCH' | 'MULTI_BRANCH';

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENT_TO_SUPPLIER'
  | 'PARTIALLY_RECEIVED'
  | 'FULLY_RECEIVED'
  | 'CANCELLED'
  | 'CLOSED';

export type PurchaseOrderApprovalDecision = 'APPROVED' | 'REJECTED';

export type GoodsReceiptStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';

export type SupplierCommunicationChannel = 'EMAIL' | 'PHONE' | 'PORTAL' | 'MANUAL_LOG';

export interface DuplicateSupplierWarning {
  supplierId: string;
  supplierCode: string;
  companyName: string;
  status: SupplierStatus;
  matchReasons: string[];
}

export interface SupplierSummary {
  id: string;
  organizationId: string;
  supplierCode: string;
  companyName: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string;
  taxIdentificationNumber: string | null;
  paymentTerms: string;
  currency: string;
  notes: string | null;
  status: SupplierStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  activeCatalogCount: number;
  totalOrdersCount: number;
  outstandingCount: number;
  outstandingByCurrency: Record<string, { count: number; amount: number }>;
}

export interface SupplierProductPriceHistoryItem {
  id: string;
  previousPrice: number | null;
  newPrice: number;
  currency: string;
  reason: string | null;
  createdAt: string;
  changedBy?: { id: string; name: string } | null;
}

export interface SupplierProductItem {
  id: string;
  organizationId: string;
  supplierId: string;
  cafeProductId: string | null;
  orgCatalogProductId: string | null;
  supplierProductCode: string;
  supplierProductName: string;
  description: string | null;
  unitOfMeasure: string;
  purchaseUnitPrice: number;
  currency: string;
  minimumOrderQuantity: number;
  leadTimeDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  supplier?: {
    id: string;
    supplierCode: string;
    companyName: string;
    status?: SupplierStatus;
    paymentTerms?: string;
    currency?: string;
  };
  cafeProduct?: {
    id: string;
    name: string;
    sku: string | null;
    price: number;
    currency?: string;
    cafeId: string;
    cafe?: { id: string; name: string; branchCode: string | null };
  } | null;
  orgCatalogProduct?: {
    id: string;
    name: string;
    baseSku: string | null;
    defaultPrice: number;
    defaultCurrency?: string;
  } | null;
  priceHistory?: SupplierProductPriceHistoryItem[];
}

export interface SupplierPriceComparisonGroup {
  comparisonKey: string;
  productLabel: string;
  cafeProductId: string | null;
  orgCatalogProductId: string | null;
  retailReferencePrice: number | null;
  offers: Array<{
    supplierProductId: string;
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    paymentTerms: string;
    supplierProductCode: string;
    supplierProductName: string;
    unitOfMeasure: string;
    purchaseUnitPrice: number;
    currency: string;
    minimumOrderQuantity: number;
    leadTimeDays: number;
    isLowestPriceInCurrency: boolean;
  }>;
}

export interface SupplierCommunicationItem {
  id: string;
  channel: SupplierCommunicationChannel;
  recipientEmail: string | null;
  subject: string;
  notes: string | null;
  sentAt: string;
  sentBy?: { id: string; name: string; email?: string } | null;
  purchaseOrder?: { id: string; poNumber: string } | null;
}

export interface SupplierDetail extends SupplierSummary {
  createdBy?: { id: string; name: string; email: string } | null;
  supplierProducts: SupplierProductItem[];
  purchaseOrders: Array<{
    id: string;
    poNumber: string;
    status: PurchaseOrderStatus;
    allocationMode: PurchaseOrderAllocationMode;
    orderDate: string;
    expectedDeliveryDate: string | null;
    currency: string;
    grandTotal: number;
    destinationCafe: { id: string; name: string; branchCode: string | null } | null;
    itemCount: number;
    receiptCount: number;
  }>;
  outstandingPurchaseOrders: Array<{
    id: string;
    poNumber: string;
    status: PurchaseOrderStatus;
    orderDate: string;
    expectedDeliveryDate: string | null;
    currency: string;
    grandTotal: number;
    destinationCafe: { id: string; name: string; branchCode: string | null } | null;
  }>;
  communications: SupplierCommunicationItem[];
  performanceSummary: {
    totalPurchaseOrders: number;
    outstandingOrderCount: number;
    spendByCurrency: Array<{ currency: string; totalOrders: number; totalSpend: number }>;
    totalOrderedUnits: number;
    totalReceivedUnits: number;
    totalDamagedUnits: number;
    totalRejectedUnits: number;
    totalMissingUnits: number;
    defectRatePercent: number | null;
    onTimeEligibleCount: number;
    onTimeDeliveryRatePercent: number | null;
    hasSufficientDeliverySample: boolean;
  };
}

export interface PurchaseRequestItemDTO {
  id: string;
  purchaseRequestId: string;
  cafeProductId: string | null;
  supplierProductId: string | null;
  suggestedSupplierId: string | null;
  productNameSnapshot: string;
  requestedQuantity: number;
  unitOfMeasure: string;
  estimatedUnitPrice: number;
  notes: string | null;
  cafeProduct?: {
    id: string;
    name: string;
    sku: string | null;
    price: number;
    stockQuantity?: number;
  } | null;
  supplierProduct?: {
    id: string;
    supplierId: string;
    supplierProductCode: string;
    supplierProductName: string;
    purchaseUnitPrice: number;
    currency: string;
    minimumOrderQuantity?: number;
    leadTimeDays?: number;
  } | null;
  suggestedSupplier?: {
    id: string;
    companyName: string;
    supplierCode: string;
    currency?: string;
  } | null;
}

export interface PurchaseRequestDTO {
  id: string;
  organizationId: string;
  cafeId: string;
  requestedByUserId: string;
  requestNumber: string;
  requestedDate: string;
  requiredDate: string | null;
  reason: string;
  notes: string | null;
  status: PurchaseRequestStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  rejectedByUserId: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  convertedAt: string | null;
  convertedPurchaseOrderId: string | null;
  createdAt: string;
  updatedAt: string;
  cafe: { id: string; name: string; city: string; branchCode: string | null };
  requestedBy: { id: string; name: string; email: string };
  approvedBy?: { id: string; name: string; email?: string } | null;
  rejectedBy?: { id: string; name: string; email?: string } | null;
  convertedPurchaseOrder?: {
    id: string;
    poNumber: string;
    status: PurchaseOrderStatus;
    grandTotal: number;
    currency: string;
    supplierId?: string;
  } | null;
  items: PurchaseRequestItemDTO[];
}

export interface PurchaseOrderBranchAllocationDTO {
  id: string;
  purchaseOrderId: string;
  purchaseOrderItemId: string;
  cafeId: string;
  cafeProductId: string;
  allocatedQuantity: number;
  receivedQuantity: number;
  damagedQuantity: number;
  rejectedQuantity: number;
  missingQuantity: number;
  cafe?: { id: string; name: string; city?: string; branchCode: string | null };
  cafeProduct?: { id: string; name: string; sku: string | null; stockQuantity?: number };
}

export interface PurchaseOrderItemDTO {
  id: string;
  purchaseOrderId: string;
  supplierProductId: string | null;
  cafeProductId: string | null;
  orgCatalogProductId: string | null;
  supplierProductCodeSnapshot: string;
  supplierProductNameSnapshot: string;
  descriptionSnapshot: string | null;
  unitOfMeasure: string;
  unitPrice: number;
  orderedQuantity: number;
  receivedQuantity: number;
  damagedQuantity: number;
  rejectedQuantity: number;
  missingQuantity: number;
  lineTotal: number;
  notes: string | null;
  remainingQuantity?: number;
  supplierProduct?: {
    id: string;
    supplierProductCode: string;
    minimumOrderQuantity: number;
    leadTimeDays: number;
  } | null;
  cafeProduct?: {
    id: string;
    name: string;
    sku: string | null;
    stockQuantity: number;
  } | null;
  branchAllocations?: Array<PurchaseOrderBranchAllocationDTO & { remainingQuantity?: number }>;
}

export interface PurchaseOrderDTO {
  id: string;
  organizationId: string;
  supplierId: string;
  destinationCafeId: string | null;
  allocationMode: PurchaseOrderAllocationMode;
  poNumber: string;
  purchaseRequestId: string | null;
  orderDate: string;
  expectedDeliveryDate: string | null;
  currency: string;
  paymentTerms: string;
  subtotal: number;
  discountAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  notes: string | null;
  status: PurchaseOrderStatus;
  rejectionReason: string | null;
  createdByUserId: string;
  submittedByUserId: string | null;
  submittedAt: string | null;
  approvedByUserId: string | null;
  approvedAt: string | null;
  rejectedByUserId: string | null;
  rejectedAt: string | null;
  sentByUserId: string | null;
  sentAt: string | null;
  closedByUserId: string | null;
  closedAt: string | null;
  cancelledByUserId: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  organization?: {
    id: string;
    name: string;
    legalName?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
  };
  supplier: {
    id: string;
    supplierCode: string;
    companyName: string;
    email?: string | null;
    phone?: string | null;
    contactPerson?: string | null;
    paymentTerms?: string;
    address?: string | null;
    city?: string | null;
    country?: string | null;
  };
  destinationCafe?: {
    id: string;
    name: string;
    city?: string;
    address?: string;
    branchCode: string | null;
  } | null;
  createdBy?: { id: string; name: string; email?: string } | null;
  submittedBy?: { id: string; name: string; email?: string } | null;
  approvedBy?: { id: string; name: string; email?: string } | null;
  rejectedBy?: { id: string; name: string; email?: string } | null;
  sentBy?: { id: string; name: string; email?: string } | null;
  closedBy?: { id: string; name: string; email?: string } | null;
  cancelledBy?: { id: string; name: string; email?: string } | null;
  convertedFromRequest?: {
    id: string;
    requestNumber: string;
    status: PurchaseRequestStatus;
    requestedDate: string;
  } | null;
  _count?: { items: number; goodsReceipts: number; branchAllocations: number };
  items: PurchaseOrderItemDTO[];
  approvals?: Array<{
    id: string;
    decision: PurchaseOrderApprovalDecision;
    approverRoleSnapshot: string;
    approvalLimitSnapshot: number | null;
    poTotalSnapshot: number;
    reason: string | null;
    createdAt: string;
    approver: { id: string; name: string; email: string };
  }>;
  statusHistory?: Array<{
    id: string;
    fromStatus: PurchaseOrderStatus | null;
    toStatus: PurchaseOrderStatus;
    notes: string | null;
    createdAt: string;
    changedBy?: { id: string; name: string } | null;
  }>;
  communications?: SupplierCommunicationItem[];
  goodsReceipts?: GoodsReceiptDTO[];
}

export interface GoodsReceiptItemDTO {
  id: string;
  goodsReceiptId: string;
  purchaseOrderItemId: string;
  branchAllocationId: string | null;
  cafeProductId: string | null;
  productNameSnapshot: string;
  expectedRemainingQuantity: number;
  receivedQuantity: number;
  damagedQuantity: number;
  rejectedQuantity: number;
  missingQuantity: number;
  overDeliveryQuantity: number;
  batchNumber: string | null;
  expirationDate: string | null;
  notes: string | null;
  cafeProduct?: {
    id: string;
    name: string;
    sku: string | null;
    stockQuantity: number;
  } | null;
}

export interface GoodsReceiptDTO {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  cafeId: string;
  receiptNumber: string;
  supplierDeliveryRef: string | null;
  deliveryDate: string;
  receivedByUserId: string;
  confirmedByUserId: string | null;
  status: GoodsReceiptStatus;
  notes: string | null;
  documentUrls: string[];
  hasOverDeliveryWarning: boolean;
  hasDiscrepancy: boolean;
  confirmedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  cafe?: { id: string; name: string; city?: string; branchCode: string | null };
  purchaseOrder?: {
    id: string;
    poNumber: string;
    status: PurchaseOrderStatus;
    supplier?: { id: string; companyName: string; supplierCode: string };
  };
  receivedBy?: { id: string; name: string; email?: string };
  confirmedBy?: { id: string; name: string; email?: string } | null;
  items: GoodsReceiptItemDTO[];
  statusHistory?: Array<{
    id: string;
    fromStatus: GoodsReceiptStatus | null;
    toStatus: GoodsReceiptStatus;
    reason: string | null;
    notes: string | null;
    createdAt: string;
    changedBy?: { id: string; name: string } | null;
  }>;
}

export interface ReorderSuggestionRow {
  cafeProductId: string;
  cafeId: string;
  branchName: string;
  branchCode: string | null;
  productName: string;
  sku: string | null;
  orgCatalogProductId: string | null;
  trackInventory: boolean;
  stockQuantity: number;
  reservedQuantity: number;
  availableStock: number;
  minimumStockLevel: number;
  reorderPoint: number;
  targetStockLevel: number;
  pendingIncomingPoQty: number;
  pendingIncomingTransferQty: number;
  pendingIncomingQty: number;
  projectedStock: number;
  needsReorder: boolean;
  isBelowMinimum: boolean;
  suggestedOrderQty: number;
  preferredSupplier: {
    id: string;
    supplierCode: string;
    companyName: string;
    currency: string;
  } | null;
  preferredSupplierProduct: {
    id: string;
    supplierProductCode: string;
    supplierProductName: string;
    unitOfMeasure: string;
    purchaseUnitPrice: number;
    currency: string;
    minimumOrderQuantity: number;
    leadTimeDays: number;
  } | null;
  estimatedCost: number | null;
  estimatedCurrency: string | null;
  hasCustomConfig: boolean;
}

export interface ProcurementDashboardData {
  activeSuppliersCount: number;
  pendingRequestsCount: number;
  pendingApprovalPosCount: number;
  awaitingDeliveryPosCount: number;
  confirmedReceiptsCount: number;
  discrepancyReceiptsCount: number;
  reorderAlertsCount: number;
  belowMinimumCount: number;
  openSpendByCurrency: Record<string, number>;
  thirtyDaySpendByCurrency: Record<string, number>;
}

export interface ProcurementReportsData {
  spendByBranchAndCurrency: Array<{
    cafeId: string;
    branchName: string;
    branchCode: string | null;
    currency: string;
    orderCount: number;
    totalSpend: number;
  }>;
  spendBySupplierAndCurrency: Array<{
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    currency: string;
    orderCount: number;
    totalSpend: number;
    receivedUnits: number;
    damagedUnits: number;
    rejectedUnits: number;
    missingUnits: number;
    onTimeEligibleCount: number;
    onTimeMetCount: number;
    defectRatePercent: number | null;
    onTimeRatePercent: number | null;
    hasSufficientDeliverySample: boolean;
  }>;
  discrepancyLog: Array<{
    id: string;
    receiptNumber: string;
    deliveryDate: string;
    poNumber: string;
    purchaseOrderId: string;
    supplierName: string;
    branchName: string;
    hasOverDeliveryWarning: boolean;
    hasDiscrepancy: boolean;
    damagedUnits: number;
    rejectedUnits: number;
    missingUnits: number;
    overDeliveredUnits: number;
  }>;
  reorderSummary: {
    totalMonitoredSkus: number;
    needsReorderCount: number;
    belowMinimumCount: number;
    estimatedTotalByCurrency: Record<string, number>;
  };
}
