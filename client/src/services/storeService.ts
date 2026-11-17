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
  InventoryTransactionType,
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
  // Customer Checkout & Orders
  // =========================================================================

  checkout: async (input: {
    cafeId: string;
    fulfillmentMethod: FulfillmentMethod;
    shippingAddress?: {
      recipientName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string;
      city: string;
      postalCode?: string;
      notes?: string;
    };
    paymentMethod: OrderPaymentMethod;
    giftCardCode?: string;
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

  // =========================================================================
  // Owner Store Management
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

  // =========================================================================
  // Admin Moderation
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
};
