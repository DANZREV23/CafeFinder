import { fetchApi } from './api';
import { 
  CafeGiftCardProduct, 
  CafeGiftCard, 
  PurchaseGiftCardInput, 
  GiftCardValidationResult, 
  OwnerGiftCardAnalytics,
  GiftCardStatus,
  IssueOverTheCounterInput,
  IssueOverTheCounterResult
} from '../types/giftCard';

export const giftCardService = {
  // Public & Customer
  getPublicProducts: async (filters?: { cafeSlug?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.cafeSlug) params.append('cafeSlug', filters.cafeSlug);
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchApi<{ success: boolean; data: CafeGiftCardProduct[] }>(`/gift-cards/products${query}`);
  },

  getCafeProducts: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeGiftCardProduct[] }>(`/gift-cards/cafes/${cafeId}/products`);
  },

  purchaseGiftCard: async (input: PurchaseGiftCardInput) => {
    return fetchApi<{
      success: boolean;
      message: string;
      data: {
        giftCardId: string;
        amount: number;
        currency: string;
        status: GiftCardStatus;
        codeHint: string;
        claimToken?: string;
        payment: {
          paymentId: string;
          status: string;
          instructions: string;
          providerReference?: string;
          qrDataUrl?: string;
          accountDetails?: {
            accountName: string;
            accountNumber: string;
            bankOrProvider: string;
          };
        };
      };
    }>('/gift-cards/purchase', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getMyGiftCards: async () => {
    return fetchApi<{
      success: boolean;
      data: {
        receivedCards: CafeGiftCard[];
        purchasedCards: CafeGiftCard[];
      };
    }>('/gift-cards/my-cards');
  },

  getCardDetails: async (cardId: string) => {
    return fetchApi<{ success: boolean; data: CafeGiftCard }>(`/gift-cards/${cardId}`);
  },

  revealCode: async (cardId: string) => {
    return fetchApi<{
      success: boolean;
      data: {
        cardId: string;
        code: string;
        codeHint: string;
        currentBalance: number;
        cafeName: string;
        status: GiftCardStatus;
      };
    }>(`/gift-cards/${cardId}/reveal`, {
      method: 'POST',
    });
  },

  claimByToken: async (cardId: string, token: string) => {
    return fetchApi<{
      success: boolean;
      message: string;
      data: CafeGiftCard & { code?: string; isClaimed: boolean };
    }>('/gift-cards/claim', {
      method: 'POST',
      body: JSON.stringify({ cardId, token }),
    });
  },

  submitPaymentProof: async (paymentId: string, proofUrl: string, notes?: string) => {
    return fetchApi<{ success: boolean; message: string; data: any }>(
      `/gift-cards/payments/${paymentId}/proof`,
      {
        method: 'POST',
        body: JSON.stringify({ proofUrl, notes }),
      }
    );
  },

  // Owner Management
  getOwnerProducts: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: CafeGiftCardProduct[] }>(
      `/owner/gift-cards/cafes/${cafeId}/products`
    );
  },

  createProduct: async (cafeId: string, data: Partial<CafeGiftCardProduct>) => {
    return fetchApi<{ success: boolean; message: string; data: CafeGiftCardProduct }>(
      `/owner/gift-cards/cafes/${cafeId}/products`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  },

  updateProduct: async (productId: string, data: Partial<CafeGiftCardProduct>) => {
    return fetchApi<{ success: boolean; message: string; data: CafeGiftCardProduct }>(
      `/owner/gift-cards/products/${productId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    );
  },

  getOwnerGiftCards: async (
    cafeId: string,
    filters?: { status?: string; search?: string; page?: number; limit?: number }
  ) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        cards: CafeGiftCard[];
        total: number;
        page: number;
        totalPages: number;
        pendingCount?: number;
      };
    }>(`/owner/gift-cards/cafes/${cafeId}/cards${query}`);
  },

  issueOverTheCounter: async (cafeId: string, payload: IssueOverTheCounterInput) => {
    return fetchApi<{
      success: boolean;
      message: string;
      data: IssueOverTheCounterResult;
    }>(`/owner/gift-cards/cafes/${cafeId}/issue-otc`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  validateCode: async (cafeId: string, code: string) => {
    return fetchApi<{ success: boolean; data: GiftCardValidationResult }>(
      `/owner/gift-cards/cafes/${cafeId}/validate`,
      {
        method: 'POST',
        body: JSON.stringify({ code }),
      }
    );
  },

  redeemGiftCard: async (
    cafeId: string,
    payload: {
      code: string;
      amount: number;
      receiptReference?: string;
      notes?: string;
      idempotencyKey?: string;
    }
  ) => {
    return fetchApi<{
      success: boolean;
      message: string;
      data: {
        success: boolean;
        redeemedAmount: number;
        remainingBalance: number;
        status: GiftCardStatus;
        transactionId: string;
        cafeName: string;
        recipientName: string;
      };
    }>(`/owner/gift-cards/cafes/${cafeId}/redeem`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  confirmPayment: async (paymentId: string, note?: string) => {
    return fetchApi<{ success: boolean; message: string; data: CafeGiftCard }>(
      `/owner/gift-cards/payments/${paymentId}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ note }),
      }
    );
  },

  cancelPendingCard: async (cardId: string, reason?: string) => {
    return fetchApi<{ success: boolean; message: string; data: any }>(
      `/owner/gift-cards/${cardId}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },

  suspendCard: async (cardId: string, reason: string) => {
    return fetchApi<{ success: boolean; message: string; data: CafeGiftCard }>(
      `/owner/gift-cards/${cardId}/suspend`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },

  reinstateCard: async (cardId: string) => {
    return fetchApi<{ success: boolean; message: string; data: CafeGiftCard }>(
      `/owner/gift-cards/${cardId}/reinstate`,
      {
        method: 'POST',
      }
    );
  },

  getOwnerAnalytics: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: OwnerGiftCardAnalytics }>(
      `/owner/gift-cards/cafes/${cafeId}/analytics`
    );
  },
};
