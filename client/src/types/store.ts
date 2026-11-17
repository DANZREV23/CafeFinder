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

export interface CafeStoreSettings {
  id?: string;
  cafeId: string;
  storeEnabled: boolean;
  pickupEnabled: boolean;
  shippingEnabled: boolean;
  allowPickup?: boolean;
  allowShipping?: boolean;
  defaultShippingFee: number;
  shippingFee?: number;
  freeShippingThreshold?: number | null;
  minOrderAmount?: number | null;
  pickupInstructions?: string | null;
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
  defaultShippingFee: number;
  freeShippingThreshold: number | null;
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
  unitPrice: number;
  totalPrice: number;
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
  status: CafeOrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  paymentStatus: OrderPaymentStatus;
  paymentMethod: OrderPaymentMethod;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  shippingRecipient?: string | null;
  shippingPhone?: string | null;
  shippingAddressLine1?: string | null;
  shippingAddressLine2?: string | null;
  shippingCity?: string | null;
  shippingPostalCode?: string | null;
  pickupInstructions?: string | null;
  customerNotes?: string | null;
  trackingNumber?: string | null;
  shippingCarrier?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  itemsCount?: number;
  items: CafeOrderItem[];
  payments: CafeOrderPayment[];
  statusHistory?: CafeOrderStatusHistory[];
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
  recentInventoryTransactions: CafeInventoryTransaction[];
}
