import { fetchApi } from './api';
import {
  CafeProduct,
  CafeProductCategory,
  CafeStoreSettings,
  CafeCartData,
  CafeOrder,
  CafeStoreAnalytics,
  CafeInventoryTransaction,
  ProductStatus,
  CafeOrderStatus,
  OrderPaymentStatus,
  OrderPaymentMethod,
  FulfillmentMethod,
  FulfillmentStatus,
  DeliveryTrackingEventType,
  ReturnStatus,
  ReturnReason,
  ReturnInspectionOutcome,
  RefundType,
  InventoryTransactionType,
  PickupSlotsResponse,
  CafePickupWindow,
  CafeDeliveryZone,
  DeliveryValidationResult,
  CafeReturnRequest,
  CafeOrderRefund,
  CafeOrderTrackingEvent,
  FulfillmentAnalyticsSummary,
} from '../types/store';

export const storeService = {
  // =========================================================================
  // Public Catalog & Discovery
  // =========================================================================

  getProducts: async (filters?: {
    cafeId?: string;
    categoryId?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    requiresShipping?: boolean;
    availableForPickup?: boolean;
    featured?: boolean;
    sortBy?: 'price_asc' | 'price_desc' | 'newest' | 'featured';
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.cafeId) params.append('cafeId', filters.cafeId);
    if (filters?.categoryId) params.append('categoryId', filters.categoryId);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.minPrice !== undefined) params.append('minPrice', filters.minPrice.toString());
    if (filters?.maxPrice !== undefined) params.append('maxPrice', filters.maxPrice.toString());
    if (filters?.requiresShipping !== undefined) params.append('requiresShipping', filters.requiresShipping.toString());
    if (filters?.availableForPickup !== undefined) params.append('availableForPickup', filters.availableForPickup.toString());
    if (filters?.featured !== undefined) params.append('featured', filters.featured.toString());
    if (filters?.sortBy) params.append('sortBy', filters.sortBy);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchApi<{
      success: boolean;
      data: {
        products: CafeProduct[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/store/products${query}`);
  },

  getProductBySlug: async (slug: string) => {
    return fetchApi<{ success: boolean; data: CafeProduct }>(`/store/products/${slug}`);
  },

  getCategories: async (cafeId?: string) => {
    const query = cafeId ? `?cafeId=${cafeId}` : '';
    return fetchApi<{ success: boolean; data: CafeProductCategory[] }>(`/store/categories${query}`);
  },

  getStoreSettings: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeStoreSettings }>(`/store/cafes/${cafeId}/settings`);
  },

  getPickupSlots: async (cafeId: string, date: string) => {
    return fetchApi<{ success: boolean; data: PickupSlotsResponse }>(
      `/store/cafes/${cafeId}/pickup-slots?date=${encodeURIComponent(date)}`
    );
  },

  validateDeliveryAddress: async (
    cafeId: string,
    input: {
      city?: string;
      barangay?: string;
      postalCode?: string;
      latitude?: number;
      longitude?: number;
      subtotal?: number;
    }
  ) => {
    return fetchApi<{ success: boolean; data: DeliveryValidationResult }>(
      `/store/cafes/${cafeId}/delivery/validate`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  // =========================================================================
  // Customer Shopping Cart
  // =========================================================================

  getCart: async () => {
    return fetchApi<{ success: boolean; data: CafeCartData }>('/store/cart');
  },

  addToCart: async (input: { productId: string; variantId?: string; quantity?: number }) => {
    return fetchApi<{ success: boolean; data: CafeCartData }>('/store/cart/items', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCartItem: async (cartItemId: string, quantity: number) => {
    return fetchApi<{ success: boolean; data: CafeCartData }>(`/store/cart/items/${cartItemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
  },

  removeCartItem: async (cartItemId: string) => {
    return fetchApi<{ success: boolean; data: CafeCartData }>(`/store/cart/items/${cartItemId}`, {
      method: 'DELETE',
    });
  },

  // =========================================================================
  // Customer Checkout, Orders & Returns
  // =========================================================================

  checkout: async (input: {
    cafeId: string;
    fulfillmentMethod: FulfillmentMethod;
    pickupSlotStart?: string;
    pickupSlotEnd?: string;
    pickupInstructionsNote?: string;
    shippingAddress?: {
      recipientName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string;
      city: string;
      barangay?: string;
      postalCode?: string;
      latitude?: number;
      longitude?: number;
      notes?: string;
    };
    paymentMethod: OrderPaymentMethod;
    giftCardCode?: string;
    couponCode?: string;
    campaignId?: string;
    customerNotes?: string;
    idempotencyKey?: string;
  }) => {
    return fetchApi<{
      success: boolean;
      data: { order: CafeOrder; isDuplicate?: boolean };
    }>('/store/checkout', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getCustomerOrders: async (filters?: { status?: CafeOrderStatus; page?: number; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        orders: CafeOrder[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/store/orders${query}`);
  },

  getCustomerOrderDetails: async (orderId: string) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(`/store/orders/${orderId}`);
  },

  submitPaymentProof: async (
    orderId: string,
    input: { paymentProofUrl: string; providerReference?: string; notes?: string }
  ) => {
    return fetchApi<{ success: boolean; message?: string }>(`/store/orders/${orderId}/payment-proof`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  cancelCustomerOrder: async (orderId: string, reason?: string) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(`/store/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  uploadReturnPhoto: async (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return fetchApi<{ success: boolean; data: { url: string; filename: string } }>(
      '/store/returns/upload-photo',
      {
        method: 'POST',
        body: formData,
      }
    );
  },

  createReturnRequest: async (
    orderId: string,
    input: {
      reason: ReturnReason;
      description: string;
      items: Array<{ orderItemId: string; quantity: number }>;
      photoUrls?: string[];
      idempotencyKey?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeReturnRequest }>(`/store/orders/${orderId}/returns`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  cancelCustomerReturn: async (returnId: string, reason?: string) => {
    return fetchApi<{ success: boolean; data: CafeReturnRequest }>(`/store/returns/${returnId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  submitCustomerReturnTracking: async (returnId: string, trackingInfo: string) => {
    return fetchApi<{ success: boolean; data: CafeReturnRequest }>(`/store/returns/${returnId}/tracking`, {
      method: 'POST',
      body: JSON.stringify({ trackingInfo }),
    });
  },

  // =========================================================================
  // Owner Store Management (Stage 45 + Stage 46)
  // =========================================================================

  getOwnerProducts: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: { products: CafeProduct[]; total: number } }>(
      `/owner/store/cafes/${cafeId}/products`
    );
  },

  createProduct: async (cafeId: string, input: any) => {
    return fetchApi<{ success: boolean; data: CafeProduct }>(`/owner/store/cafes/${cafeId}/products`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateProduct: async (productId: string, input: any) => {
    return fetchApi<{ success: boolean; data: CafeProduct }>(`/owner/store/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteProduct: async (productId: string) => {
    return fetchApi<{ success: boolean; data: any }>(`/owner/store/products/${productId}`, {
      method: 'DELETE',
    });
  },

  uploadProductImage: async (cafeId: string, file: File, altText?: string) => {
    const formData = new FormData();
    formData.append('image', file);
    if (altText?.trim()) {
      formData.append('altText', altText.trim());
    }
    return fetchApi<{
      success: boolean;
      data: {
        id: string;
        url: string;
        imageUrl: string;
        altText: string;
        width?: number;
        height?: number;
      };
    }>(`/owner/store/cafes/${cafeId}/products/images/upload`, {
      method: 'POST',
      body: formData,
    });
  },

  adjustInventory: async (
    cafeId: string,
    productId: string,
    input: {
      variantId?: string;
      quantityChange: number;
      type: InventoryTransactionType;
      reason: string;
      notes?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: any }>(
      `/owner/store/cafes/${cafeId}/products/${productId}/inventory`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  getInventoryTransactions: async (cafeId: string, productId?: string) => {
    const query = productId ? `?productId=${productId}` : '';
    return fetchApi<{ success: boolean; data: CafeInventoryTransaction[] }>(
      `/owner/store/cafes/${cafeId}/inventory${query}`
    );
  },

  getOwnerOrders: async (
    cafeId: string,
    filters?: {
      status?: CafeOrderStatus;
      paymentStatus?: OrderPaymentStatus;
      fulfillmentMethod?: FulfillmentMethod;
      search?: string;
      page?: number;
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.paymentStatus) params.append('paymentStatus', filters.paymentStatus);
    if (filters?.fulfillmentMethod) params.append('fulfillmentMethod', filters.fulfillmentMethod);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        orders: CafeOrder[];
        total: number;
        pendingPaymentCount: number;
        pendingFulfillmentCount: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/owner/store/cafes/${cafeId}/orders${query}`);
  },

  updateOrderStatus: async (
    orderId: string,
    input: {
      status: CafeOrderStatus;
      trackingNumber?: string;
      shippingCarrier?: string;
      fulfillmentNotes?: string;
      cancelReason?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(`/owner/store/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  verifyOrderPayment: async (orderId: string, input: { approved: boolean; notes?: string }) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(`/owner/store/orders/${orderId}/verify-payment`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getOwnerSettings: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeStoreSettings }>(`/owner/store/cafes/${cafeId}/settings`);
  },

  updateOwnerSettings: async (cafeId: string, input: Partial<CafeStoreSettings>) => {
    return fetchApi<{ success: boolean; data: CafeStoreSettings }>(`/owner/store/cafes/${cafeId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  getOwnerAnalytics: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeStoreAnalytics }>(`/owner/store/cafes/${cafeId}/analytics`);
  },

  createCategory: async (cafeId: string, input: { name: string; description?: string }) => {
    return fetchApi<{ success: boolean; data: CafeProductCategory }>(`/owner/store/cafes/${cafeId}/categories`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Stage 46 Owner Pickup Windows, Delivery Zones & Fulfillment Queue
  getPickupWindows: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafePickupWindow[] }>(
      `/owner/store/cafes/${cafeId}/pickup-windows`
    );
  },

  replacePickupWindows: async (
    cafeId: string,
    windows: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      maxOrders?: number | null;
      active?: boolean;
    }>
  ) => {
    return fetchApi<{ success: boolean; data: CafePickupWindow[] }>(
      `/owner/store/cafes/${cafeId}/pickup-windows`,
      {
        method: 'PUT',
        body: JSON.stringify({ windows }),
      }
    );
  },

  getDeliveryZones: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeDeliveryZone[] }>(
      `/owner/store/cafes/${cafeId}/delivery-zones`
    );
  },

  createDeliveryZone: async (
    cafeId: string,
    input: {
      name: string;
      cities?: string[];
      barangays?: string[];
      postalCodes?: string[];
      fee: number;
      freeDeliveryThreshold?: number | null;
      minOrderAmount?: number | null;
      maxRadiusKm?: number | null;
      estimatedMinutes?: number | null;
      active?: boolean;
      sortOrder?: number;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeDeliveryZone }>(
      `/owner/store/cafes/${cafeId}/delivery-zones`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  updateDeliveryZone: async (zoneId: string, input: Partial<CafeDeliveryZone>) => {
    return fetchApi<{ success: boolean; data: CafeDeliveryZone }>(
      `/owner/store/delivery-zones/${zoneId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  deleteDeliveryZone: async (zoneId: string) => {
    return fetchApi<{ success: boolean; data: { deleted: boolean; zoneId: string } }>(
      `/owner/store/delivery-zones/${zoneId}`,
      {
        method: 'DELETE',
      }
    );
  },

  getFulfillmentQueue: async (
    cafeId: string,
    filters?: {
      queue?:
        | 'ALL'
        | 'NEW_ORDERS'
        | 'PREPARING'
        | 'PICKUP_READY'
        | 'DELIVERY_DISPATCH'
        | 'IN_TRANSIT'
        | 'COMPLETED'
        | 'FAILED';
      fulfillmentStatus?: FulfillmentStatus;
      fulfillmentMethod?: FulfillmentMethod;
      search?: string;
      page?: number;
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.queue) params.append('queue', filters.queue);
    if (filters?.fulfillmentStatus) params.append('fulfillmentStatus', filters.fulfillmentStatus);
    if (filters?.fulfillmentMethod) params.append('fulfillmentMethod', filters.fulfillmentMethod);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        orders: CafeOrder[];
        counts: {
          newOrders: number;
          preparing: number;
          pickupReady: number;
          awaitingDispatch: number;
          inTransit: number;
          failed: number;
          openReturns: number;
          pendingRefunds: number;
        };
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/owner/store/cafes/${cafeId}/fulfillment/queue${query}`);
  },

  transitionFulfillmentStatus: async (
    orderId: string,
    input: {
      fulfillmentStatus: FulfillmentStatus;
      description?: string;
      location?: string;
      internalNotes?: string;
      trackingNumber?: string;
      carrierName?: string;
      cancelReason?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(
      `/owner/store/orders/${orderId}/fulfillment/transition`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  verifyPickupCode: async (orderId: string, input: { code: string; note?: string }) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(
      `/owner/store/orders/${orderId}/pickup/verify`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  addTrackingEvent: async (
    orderId: string,
    input: {
      eventType: DeliveryTrackingEventType;
      description: string;
      location?: string;
      internalNotes?: string;
      isPublic?: boolean;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrderTrackingEvent }>(
      `/owner/store/orders/${orderId}/tracking-events`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  // Stage 46 Owner Returns & Refunds
  getOwnerReturns: async (
    cafeId: string,
    filters?: {
      status?: ReturnStatus;
      reason?: ReturnReason;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.reason) params.append('reason', filters.reason);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters?.dateTo) params.append('dateTo', filters.dateTo);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        returns: CafeReturnRequest[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/owner/store/cafes/${cafeId}/returns${query}`);
  },

  updateReturnStatus: async (
    returnId: string,
    input: {
      status: ReturnStatus;
      returnInstructions?: string;
      internalNotes?: string;
      publicNotes?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeReturnRequest }>(
      `/owner/store/returns/${returnId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  inspectAndRestockReturn: async (
    returnId: string,
    input: {
      itemInspections: Array<{
        returnItemId: string;
        outcome: ReturnInspectionOutcome;
        inspectedQuantity?: number;
        conditionNotes?: string;
        nonRestockableReason?: string;
      }>;
      internalNotes?: string;
      acceptReturn?: boolean;
    }
  ) => {
    return fetchApi<{
      success: boolean;
      data: {
        returnRequest: CafeReturnRequest;
        restockedCount: number;
        nonRestockableCount: number;
      };
    }>(`/owner/store/returns/${returnId}/inspect`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  initiateRefund: async (
    orderId: string,
    input: {
      returnRequestId?: string;
      refundType: RefundType;
      amount: number;
      deliveryFeeRefunded?: number;
      reason: string;
      externalRefundRef?: string;
      markAsManualVerified?: boolean;
      idempotencyKey?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrderRefund }>(
      `/owner/store/orders/${orderId}/refunds`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  confirmManualRefund: async (
    refundId: string,
    input: { externalRefundRef?: string; notes?: string; markFailed?: boolean }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrderRefund }>(
      `/owner/store/refunds/${refundId}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  getOwnerRefunds: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeOrderRefund[] }>(
      `/owner/store/cafes/${cafeId}/refunds`
    );
  },

  // =========================================================================
  // Admin Moderation & Stage 46 Oversight
  // =========================================================================

  getAdminProducts: async (filters?: { status?: ProductStatus; search?: string; page?: number; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        products: Array<{
          id: string;
          name: string;
          cafeName: string;
          categoryName: string;
          price: number;
          stockQuantity: number;
          status: ProductStatus;
          coverImage: string | null;
          createdAt: string;
        }>;
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/admin/store/products${query}`);
  },

  adminUpdateProductStatus: async (productId: string, status: ProductStatus, reason?: string) => {
    return fetchApi<{ success: boolean; data: any }>(`/admin/store/products/${productId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  },

  getAdminOrders: async (filters?: {
    search?: string;
    fulfillmentStatus?: FulfillmentStatus;
    fulfillmentMethod?: FulfillmentMethod;
    paymentStatus?: OrderPaymentStatus;
    hasReturn?: boolean;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.fulfillmentStatus) params.append('fulfillmentStatus', filters.fulfillmentStatus);
    if (filters?.fulfillmentMethod) params.append('fulfillmentMethod', filters.fulfillmentMethod);
    if (filters?.paymentStatus) params.append('paymentStatus', filters.paymentStatus);
    if (filters?.hasReturn) params.append('hasReturn', 'true');
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        orders: CafeOrder[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/admin/orders${query}`);
  },

  getAdminOrderDetail: async (orderId: string) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(`/admin/orders/${orderId}`);
  },

  getAdminFulfillmentAnalytics: async (cafeId?: string) => {
    const query = cafeId ? `?cafeId=${encodeURIComponent(cafeId)}` : '';
    return fetchApi<{ success: boolean; data: FulfillmentAnalyticsSummary }>(
      `/admin/orders/analytics/summary${query}`
    );
  },

  adminTransitionFulfillment: async (
    orderId: string,
    input: {
      fulfillmentStatus: FulfillmentStatus;
      description?: string;
      location?: string;
      internalNotes?: string;
      trackingNumber?: string;
      carrierName?: string;
      cancelReason?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrder }>(
      `/admin/orders/${orderId}/fulfillment/transition`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  adminOverrideReturnDispute: async (
    returnId: string,
    input: {
      status: ReturnStatus;
      returnInstructions?: string;
      internalNotes?: string;
      publicNotes?: string;
      adminDisputeNotes?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeReturnRequest }>(
      `/admin/returns/${returnId}/dispute`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  adminInitiateRefund: async (
    orderId: string,
    input: {
      returnRequestId?: string;
      refundType: RefundType;
      amount: number;
      deliveryFeeRefunded?: number;
      reason: string;
      externalRefundRef?: string;
      markAsManualVerified?: boolean;
      idempotencyKey?: string;
    }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrderRefund }>(
      `/admin/orders/${orderId}/refunds`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  adminConfirmManualRefund: async (
    refundId: string,
    input: { externalRefundRef?: string; notes?: string; markFailed?: boolean }
  ) => {
    return fetchApi<{ success: boolean; data: CafeOrderRefund }>(
      `/admin/refunds/${refundId}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
};

