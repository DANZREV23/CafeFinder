export type ProductStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'ARCHIVED'
  | 'OUT_OF_STOCK';

export type InventoryTransactionType =
  | 'STOCK_RECEIVED'
  | 'ORDER_RESERVED'
  | 'ORDER_RELEASED'
  | 'ORDER_FULFILLED'
  | 'MANUAL_ADJUSTMENT'
  | 'RETURNED'
  | 'DAMAGED';

export type CafeOrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_CONFIRMED'
  | 'PROCESSING'
  | 'READY_FOR_PICKUP'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'FAILED';

export type FulfillmentStatus =
  | 'UNFULFILLED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'READY_FOR_DISPATCH'
  | 'OUT_FOR_DELIVERY'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'PICKED_UP'
  | 'FULFILLMENT_FAILED'
  | 'CANCELLED';

export type DeliveryTrackingEventType =
  | 'ORDER_PREPARING'
  | 'READY_FOR_PICKUP'
  | 'READY_FOR_DISPATCH'
  | 'DRIVER_ASSIGNED'
  | 'PICKED_UP_BY_DRIVER'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERY_ATTEMPTED'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RETURNED_TO_CAFE'
  | 'PICKED_UP'
  | 'CARRIER_SHIPPED'
  | 'FULFILLMENT_CANCELLED';

export type ReturnStatus =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURN_INSTRUCTIONS_SENT'
  | 'ITEM_IN_TRANSIT'
  | 'ITEM_RECEIVED'
  | 'INSPECTION_REQUIRED'
  | 'ACCEPTED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'COMPLETED'
  | 'CANCELLED';

export type ReturnReason =
  | 'DAMAGED_ITEM'
  | 'DEFECTIVE_PRODUCT'
  | 'WRONG_ITEM'
  | 'MISSING_ITEM'
  | 'INCORRECT_DESCRIPTION'
  | 'QUALITY_ISSUE'
  | 'OTHER';

export type ReturnInspectionOutcome =
  | 'PENDING'
  | 'RESTOCKABLE'
  | 'NON_RESTOCKABLE';

export type RefundStatus =
  | 'REQUESTED'
  | 'PENDING_PROVIDER'
  | 'CONFIRMED'
  | 'MANUAL_VERIFIED'
  | 'FAILED'
  | 'CANCELLED';

export type RefundType =
  | 'FULL'
  | 'PARTIAL'
  | 'ITEM_LEVEL'
  | 'DELIVERY_FEE';

export type OrderPaymentStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type OrderPaymentMethod =
  | 'GCASH_QR_MANUAL'
  | 'BANK_TRANSFER_VERIFIED'
  | 'MANUAL_OVER_THE_COUNTER'
  | 'GIFT_CARD'
  | 'PROVIDER_CHECKOUT';

export type FulfillmentMethod =
  | 'CAFE_PICKUP'
  | 'LOCAL_DELIVERY'
  | 'SHIPPING';

export interface CafeProductCategory {
  id: string;
  cafeId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  sortOrder: number;
  active: boolean;
}

export interface CafeProductImage {
  id: string;
  productId?: string;
  imageUrl: string;
  url?: string;
  isCover: boolean;
  altText?: string | null;
  sortOrder?: number;
}

export interface CafeProductVariant {
  id: string;
  productId?: string;
  name: string;
  sku?: string | null;
  price: number;
  compareAtPrice?: number | null;
  stockQuantity: number;
  inventoryQuantity?: number;
  attributes?: Record<string, any> | null;
  active?: boolean;
  sortOrder?: number;
}

export interface CafePickupWindow {
  id?: string;
  cafeId?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxOrders?: number | null;
  active: boolean;
}

export interface PickupSlot {
  slotStart: string;
  slotEnd: string;
  label: string;
  bookedCount: number;
  maxOrders: number | null;
  remainingCapacity: number | null;
  available: boolean;
}

export interface PickupSlotsResponse {
  cafeId: string;
  date: string;
  timezone: string;
  pickupEnabled: boolean;
  pickupSchedulingEnabled: boolean;
  prepMinutes?: number;
  slotDurationMinutes?: number;
  slots: PickupSlot[];
  reason?: string;
}

export interface CafeDeliveryZone {
  id: string;
  cafeId: string;
  name: string;
  cities: string[];
  barangays: string[];
  postalCodes: string[];
  fee: number;
  freeDeliveryThreshold?: number | null;
  minOrderAmount?: number | null;
  maxRadiusKm?: number | null;
  estimatedMinutes?: number | null;
  scheduleJson?: any;
  active: boolean;
  sortOrder: number;
}

export interface DeliveryValidationResult {
  supported: boolean;
  reason?: string;
  zoneId?: string;
  zoneName?: string;
  deliveryFee?: number;
  baseFee?: number;
  freeDeliveryThreshold?: number | null;
  minOrderAmount?: number | null;
  distanceKm?: number | null;
  estimatedMinutes?: number | null;
  estimatedDeliveryAt?: string | null;
  deliveryInstructions?: string | null;
}

export interface CafeStoreSettings {
  id?: string;
  cafeId: string;
  storeEnabled: boolean;
  pickupEnabled: boolean;
  shippingEnabled: boolean;
  allowPickup?: boolean;
  allowShipping?: boolean;
  allowLocalDelivery?: boolean;
  localDeliveryEnabled?: boolean;
  defaultShippingFee: number;
  shippingFee?: number;
  localDeliveryFee?: number | null;
  deliveryRadiusKm?: number | null;
  freeShippingThreshold?: number | null;
  freeDeliveryThreshold?: number | null;
  minOrderAmount?: number | null;
  minimumOrderAmount?: number | null;
  pickupInstructions?: string | null;
  pickupSchedulingEnabled?: boolean;
  pickupPrepMinutes?: number;
  pickupSlotDurationMinutes?: number;
  maxPickupsPerSlot?: number | null;
  pickupAdvanceDays?: number;
  pickupTimezone?: string;
  deliveryEstimatedMinutes?: number | null;
  deliveryInstructions?: string | null;
  deliveryProviderType?: string;
  deliveryWebhookSecret?: string | null;
  deliveryWebhookSecretConfigured?: boolean;
  returnsEnabled?: boolean;
  returnWindowDays?: number;
  returnPolicyText?: string | null;
  allowDeliveryFeeRefund?: boolean;
  deliveryZones?: CafeDeliveryZone[];
  gcashNumber?: string | null;
  paymentInstructionsGcash?: string | null;
  bankAccountDetails?: string | null;
  paymentInstructionsBank?: string | null;
}

export interface CafeProduct {
  id: string;
  cafeId: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city?: string;
    address?: string;
    rating?: number;
    reviewCount?: number;
    phone?: string;
    instagramUrl?: string;
    facebookUrl?: string;
  };
  name: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  sku?: string | null;
  categoryId?: string | null;
  category?: CafeProductCategory | null;
  price: number;
  compareAtPrice?: number | null;
  currency: string;
  stockQuantity: number;
  lowStockThreshold: number;
  trackInventory?: boolean;
  status: ProductStatus;
  featured: boolean;
  requiresShipping: boolean;
  availableForPickup: boolean;
  weight?: number | null;
  dimensions?: string | null;
  images: CafeProductImage[];
  variants: CafeProductVariant[];
  storeSettings?: CafeStoreSettings;
}

export interface CafeCartItem {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  coverImage?: string | null;
  variantId?: string | null;
  variantName?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  currency: string;
  availableStock: number;
  isAvailable: boolean;
  requiresShipping: boolean;
  availableForPickup: boolean;
}

export interface CafeCartGroup {
  cafeId: string;
  cafeName: string;
  cafeSlug: string;
  city?: string;
  items: CafeCartItem[];
  subtotal: number;
  requiresShipping: boolean;
  pickupAvailable: boolean;
  localDeliveryAvailable?: boolean;
  shippingAvailable?: boolean;
  defaultShippingFee: number;
  freeShippingThreshold: number | null;
  freeDeliveryThreshold?: number | null;
  shippingFee: number;
  estimatedTotal: number;
  storeSettings?: CafeStoreSettings;
}

export interface CafeCartData {
  cartId: string;
  totalItems: number;
  cafeGroups: CafeCartGroup[];
}

export interface CafeOrderItem {
  id: string;
  productId: string;
  productName: string;
  productSlug?: string;
  coverImage?: string | null;
  variantName?: string | null;
  sku?: string | null;
  quantity: number;
  returnedQuantity?: number;
  refundedQuantity?: number;
  remainingReturnableQuantity?: number;
  originalUnitPrice?: number;
  unitPrice: number;
  discountAmount?: number;
  totalPrice: number;
  lineTotal?: number;
}

export interface CafeOrderPayment {
  id: string;
  amount: number;
  currency: string;
  paymentMethod: OrderPaymentMethod;
  status: OrderPaymentStatus;
  providerReference?: string | null;
  paymentProofUrl?: string | null;
  customerNotes?: string | null;
  confirmedAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

export interface CafeOrderStatusHistory {
  id: string;
  status: CafeOrderStatus;
  notes?: string | null;
  createdAt: string;
}

export interface CafeOrderTrackingEvent {
  id: string;
  eventType: DeliveryTrackingEventType;
  description: string;
  location?: string | null;
  internalNotes?: string | null;
  actorName?: string | null;
  isPublic: boolean;
  createdAt: string;
}

export interface CafeReturnItem {
  id: string;
  orderItemId: string;
  productName?: string;
  variantName?: string | null;
  orderItem?: {
    id: string;
    productName: string;
    variantName?: string | null;
  };
  quantity: number;
  unitPriceSnapshot: number;
  inspectionOutcome: ReturnInspectionOutcome;
  inspectedQuantity?: number | null;
  conditionNotes?: string | null;
  nonRestockableReason?: string | null;
  restockedAt?: string | null;
}

export interface CafeReturnStatusHistory {
  id: string;
  fromStatus?: ReturnStatus | null;
  toStatus: ReturnStatus;
  notes?: string | null;
  internalOnly?: boolean;
  createdAt: string;
}

export interface CafeOrderRefundHistory {
  id: string;
  fromStatus?: RefundStatus | null;
  toStatus: RefundStatus;
  notes?: string | null;
  createdAt: string;
}

export interface CafeOrderRefund {
  id: string;
  refundNumber: string;
  orderId?: string;
  returnRequestId?: string | null;
  refundType: RefundType;
  status: RefundStatus;
  amount: number;
  deliveryFeeRefunded: number;
  currency: string;
  reason: string;
  paymentMethod?: OrderPaymentMethod;
  externalRefundRef?: string | null;
  failureReason?: string | null;
  createdAt: string;
  confirmedAt?: string | null;
  processedAt?: string | null;
  order?: {
    id: string;
    orderNumber: string;
    customerName?: string;
    totalAmount?: number;
  };
  returnRequest?: {
    id: string;
    returnNumber: string;
    status: ReturnStatus;
  } | null;
  history?: CafeOrderRefundHistory[];
}

export interface CafeReturnRequest {
  id: string;
  returnNumber: string;
  orderId: string;
  cafeId?: string;
  userId?: string;
  status: ReturnStatus;
  reason: ReturnReason;
  description: string;
  photoUrls: string[];
  returnInstructions?: string | null;
  customerTrackingInfo?: string | null;
  internalNotes?: string | null;
  adminDisputeNotes?: string | null;
  reviewedAt?: string | null;
  receivedAt?: string | null;
  inspectedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  order?: {
    id: string;
    orderNumber: string;
    totalAmount: number;
    shippingFee?: number;
    deliveryFee?: number;
    totalRefundedAmount?: number;
    paymentMethod?: OrderPaymentMethod;
    paymentStatus?: OrderPaymentStatus;
    currency?: string;
  };
  user?: {
    id: string;
    name: string;
    email: string;
  };
  items: CafeReturnItem[];
  statusHistory?: CafeReturnStatusHistory[];
  refunds?: CafeOrderRefund[];
}

export interface ReturnEligibilityInfo {
  eligible: boolean;
  returnsEnabled: boolean;
  returnWindowDays: number;
  deadline: string | null;
  returnPolicyText: string | null;
  reason: string | null;
}

export interface CafeOrder {
  id: string;
  orderNumber: string;
  cafeId?: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city?: string;
    address?: string;
    phone?: string;
  };
  customer?: {
    id: string;
    name: string;
    email: string;
  };
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string | null;
  status: CafeOrderStatus;
  fulfillmentStatus?: FulfillmentStatus;
  fulfillmentMethod: FulfillmentMethod;
  paymentStatus: OrderPaymentStatus;
  paymentMethod: OrderPaymentMethod;
  subtotal: number;
  shippingFee: number;
  deliveryFee?: number;
  discountAmount: number;
  promotionDiscountAmount?: number;
  deliveryDiscountAmount?: number;
  appliedCampaignId?: string | null;
  appliedCouponId?: string | null;
  appliedCouponCode?: string | null;
  promotionSnapshotJson?: {
    campaignId?: string;
    campaignName?: string;
    campaignSlug?: string;
    scope?: string;
    discountValueType?: string;
    couponCode?: string | null;
    productDiscountAmount?: string;
    deliveryDiscountAmount?: string;
    totalDiscountAmount?: string;
  } | null;
  totalAmount: number;
  totalRefundedAmount?: number;
  currency: string;
  shippingRecipient?: string | null;
  shippingPhone?: string | null;
  shippingAddressLine1?: string | null;
  shippingAddressLine2?: string | null;
  shippingAddress?: string | null;
  shippingCity?: string | null;
  shippingPostalCode?: string | null;
  pickupInstructions?: string | null;
  pickupSlotStart?: string | null;
  pickupSlotEnd?: string | null;
  pickupTimezone?: string | null;
  pickupInstructionsNote?: string | null;
  pickupCodeHint?: string | null;
  pickupCode?: string | null;
  pickupVerifiedAt?: string | null;
  pickupVerifiedBy?: { id: string; name: string; email: string } | null;
  deliveryZoneName?: string | null;
  deliveryAddressSnapshot?: Record<string, any> | null;
  deliveryInstructions?: string | null;
  estimatedDeliveryAt?: string | null;
  deliveryProvider?: string | null;
  deliveryProviderRef?: string | null;
  customerNotes?: string | null;
  trackingNumber?: string | null;
  shippingCarrier?: string | null;
  carrierName?: string | null;
  fulfillmentOverdueFlaggedAt?: string | null;
  canCancel?: boolean;
  createdAt: string;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  itemsCount?: number;
  items: CafeOrderItem[];
  payments: CafeOrderPayment[];
  statusHistory?: CafeOrderStatusHistory[];
  trackingEvents?: CafeOrderTrackingEvent[];
  returnRequests?: CafeReturnRequest[];
  refunds?: CafeOrderRefund[];
  returnEligibility?: ReturnEligibilityInfo;
  latestPayment?: CafeOrderPayment | null;
}

export interface CafeInventoryTransaction {
  id: string;
  productName: string;
  type: InventoryTransactionType;
  quantityChange: number;
  quantityAfter: number;
  reason?: string | null;
  performedBy: string;
  createdAt: string;
  product?: { id: string; name: string; sku?: string };
  variant?: { id: string; name: string; sku?: string };
  createdByUser?: { id: string; name: string; email: string };
}

export interface FulfillmentAnalyticsSummary {
  ordersByFulfillmentMethod: {
    CUSTOMER_PICKUP: number;
    LOCAL_DELIVERY: number;
    SHIPPING: number;
  };
  pickupCompletionRate: number;
  deliveryCompletionRate: number;
  failedDeliveriesCount: number;
  averageFulfillmentHours: number;
  returnsCount: number;
  returnApprovalRate: number;
  returnRejectionRate: number;
  grossSalesByCurrency: Record<string, number>;
  refundTotalsByCurrency: Record<string, number>;
  restockedQuantities: number;
  nonRestockableQuantities: number;
}

export interface CafeStoreAnalytics {
  currency: string;
  totalOrders: number;
  completedOrdersCount: number;
  pendingOrdersCount: number;
  cancelledOrdersCount: number;
  totalGrossSales: number;
  averageOrderValue: number;
  totalProductsCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  fulfillmentBreakdown: {
    pickup: number;
    shipping: number;
  };
  fulfillmentAndReturns?: FulfillmentAnalyticsSummary;
  recentInventoryTransactions: CafeInventoryTransaction[];
}

