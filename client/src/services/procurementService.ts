import { fetchApi, getStoredToken } from './api';
import type {
  DuplicateSupplierWarning,
  GoodsReceiptDTO,
  GoodsReceiptStatus,
  ProcurementDashboardData,
  ProcurementReportsData,
  PurchaseOrderAllocationMode,
  PurchaseOrderApprovalDecision,
  PurchaseOrderDTO,
  PurchaseOrderStatus,
  PurchaseRequestDTO,
  PurchaseRequestStatus,
  ReorderSuggestionRow,
  SupplierCommunicationChannel,
  SupplierDetail,
  SupplierPriceComparisonGroup,
  SupplierProductItem,
  SupplierStatus,
  SupplierSummary,
} from '../types/procurement';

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

function orgHeaders(orgId: string): Record<string, string> {
  return { 'x-organization-id': orgId };
}

async function authenticatedOrgDownload(
  orgId: string,
  url: string,
  fallbackFilename: string
): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'x-organization-id': orgId };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-auth-token'] = token;
  }
  const response = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    let message = 'Download failed';
    try {
      const json = await response.json();
      message = json?.error?.message || json?.message || message;
    } catch {}
    throw new Error(message);
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export const procurementService = {
  // ---- Overview ----
  async getDashboard(orgId: string, cafeId?: string): Promise<ProcurementDashboardData> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: ProcurementDashboardData }>(
      `/organization/procurement/dashboard${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  // ---- Suppliers ----
  async listSuppliers(
    orgId: string,
    params?: { search?: string; status?: SupplierStatus | 'ALL'; includeArchived?: boolean }
  ): Promise<SupplierSummary[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: SupplierSummary[] }>(
      `/organization/procurement/suppliers${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async checkDuplicateSuppliers(
    orgId: string,
    payload: { companyName?: string; email?: string; phone?: string; excludeSupplierId?: string }
  ): Promise<{ hasWarnings: boolean; warnings: DuplicateSupplierWarning[] }> {
    const res = await fetchApi<{
      success: boolean;
      data: { hasWarnings: boolean; warnings: DuplicateSupplierWarning[] };
    }>('/organization/procurement/suppliers/check-duplicates', {
      method: 'POST',
      headers: orgHeaders(orgId),
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getSupplierDetail(orgId: string, supplierId: string): Promise<SupplierDetail> {
    const res = await fetchApi<{ success: boolean; data: SupplierDetail }>(
      `/organization/procurement/suppliers/${supplierId}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async createSupplier(
    orgId: string,
    payload: {
      supplierCode?: string;
      companyName: string;
      contactPerson?: string;
      email?: string;
      phone?: string;
      website?: string;
      address?: string;
      city?: string;
      region?: string;
      country?: string;
      taxIdentificationNumber?: string;
      paymentTerms?: string;
      currency?: string;
      notes?: string;
    }
  ): Promise<{ supplier: SupplierSummary; duplicateWarnings: DuplicateSupplierWarning[] }> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      '/organization/procurement/suppliers',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateSupplier(
    orgId: string,
    supplierId: string,
    payload: Record<string, any>
  ): Promise<{ supplier: SupplierSummary; duplicateWarnings: DuplicateSupplierWarning[] }> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/suppliers/${supplierId}`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateSupplierStatus(orgId: string, supplierId: string, status: SupplierStatus) {
    const res = await fetchApi<{ success: boolean; data: SupplierSummary }>(
      `/organization/procurement/suppliers/${supplierId}/status`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ status }),
      }
    );
    return res.data;
  },

  async logSupplierCommunication(
    orgId: string,
    supplierId: string,
    payload: {
      purchaseOrderId?: string;
      channel?: SupplierCommunicationChannel;
      recipientEmail?: string;
      subject: string;
      notes?: string;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/suppliers/${supplierId}/communications`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Supplier Catalog & Price Comparison ----
  async listSupplierProducts(
    orgId: string,
    params?: {
      supplierId?: string;
      cafeProductId?: string;
      orgCatalogProductId?: string;
      activeOnly?: boolean;
      search?: string;
    }
  ): Promise<SupplierProductItem[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: SupplierProductItem[] }>(
      `/organization/procurement/supplier-products${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async compareSupplierPrices(
    orgId: string,
    params?: { cafeProductId?: string; orgCatalogProductId?: string; search?: string }
  ): Promise<SupplierPriceComparisonGroup[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: SupplierPriceComparisonGroup[] }>(
      `/organization/procurement/supplier-products/compare${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async createSupplierProduct(
    orgId: string,
    payload: {
      supplierId: string;
      cafeProductId?: string | null;
      orgCatalogProductId?: string | null;
      supplierProductCode: string;
      supplierProductName: string;
      description?: string;
      unitOfMeasure?: string;
      purchaseUnitPrice: number;
      currency?: string;
      minimumOrderQuantity?: number;
      leadTimeDays?: number;
      isActive?: boolean;
    }
  ): Promise<SupplierProductItem> {
    const res = await fetchApi<{ success: boolean; data: SupplierProductItem }>(
      '/organization/procurement/supplier-products',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateSupplierProduct(
    orgId: string,
    supplierProductId: string,
    payload: {
      cafeProductId?: string | null;
      orgCatalogProductId?: string | null;
      supplierProductCode?: string;
      supplierProductName?: string;
      description?: string | null;
      unitOfMeasure?: string;
      purchaseUnitPrice?: number;
      currency?: string;
      minimumOrderQuantity?: number;
      leadTimeDays?: number;
      isActive?: boolean;
      priceChangeReason?: string;
    }
  ): Promise<SupplierProductItem> {
    const res = await fetchApi<{ success: boolean; data: SupplierProductItem }>(
      `/organization/procurement/supplier-products/${supplierProductId}`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Purchase Requests ----
  async listPurchaseRequests(
    orgId: string,
    params?: { cafeId?: string; status?: PurchaseRequestStatus | 'ALL'; search?: string }
  ): Promise<PurchaseRequestDTO[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO[] }>(
      `/organization/procurement/requests${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async getPurchaseRequestDetail(orgId: string, requestId: string): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async createPurchaseRequest(
    orgId: string,
    payload: {
      cafeId: string;
      requiredDate?: string | null;
      reason: string;
      notes?: string;
      submitImmediately?: boolean;
      items: Array<{
        cafeProductId?: string | null;
        supplierProductId?: string | null;
        suggestedSupplierId?: string | null;
        productName?: string;
        requestedQuantity: number;
        unitOfMeasure?: string;
        estimatedUnitPrice?: number;
        notes?: string;
      }>;
    }
  ): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      '/organization/procurement/requests',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updatePurchaseRequest(
    orgId: string,
    requestId: string,
    payload: {
      requiredDate?: string | null;
      reason?: string;
      notes?: string | null;
      items?: Array<{
        cafeProductId?: string | null;
        supplierProductId?: string | null;
        suggestedSupplierId?: string | null;
        productName?: string;
        requestedQuantity: number;
        unitOfMeasure?: string;
        estimatedUnitPrice?: number;
        notes?: string;
      }>;
    }
  ): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async submitPurchaseRequest(orgId: string, requestId: string): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}/submit`,
      { method: 'POST', headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async reviewPurchaseRequest(orgId: string, requestId: string): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}/review`,
      { method: 'POST', headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async approvePurchaseRequest(
    orgId: string,
    requestId: string,
    notes?: string
  ): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}/approve`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ notes }),
      }
    );
    return res.data;
  },

  async rejectPurchaseRequest(
    orgId: string,
    requestId: string,
    reason: string
  ): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      `/organization/procurement/requests/${requestId}/reject`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ reason }),
      }
    );
    return res.data;
  },

  async cancelPurchaseRequest(orgId: string, requestId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/requests/${requestId}/cancel`,
      { method: 'POST', headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async convertPurchaseRequestToPo(
    orgId: string,
    requestId: string,
    payload: {
      supplierId: string;
      expectedDeliveryDate?: string | null;
      paymentTerms?: string;
      discountAmount?: number;
      taxRatePercent?: number;
      shippingCost?: number;
      notes?: string;
      itemOverrides?: Array<{
        purchaseRequestItemId: string;
        supplierProductId?: string;
        orderedQuantity?: number;
        unitPrice?: number;
      }>;
    }
  ): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/requests/${requestId}/convert-to-po`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Purchase Orders & Approvals ----
  async listPurchaseOrders(
    orgId: string,
    params?: {
      cafeId?: string;
      supplierId?: string;
      status?: PurchaseOrderStatus | 'ALL';
      search?: string;
    }
  ): Promise<PurchaseOrderDTO[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO[] }>(
      `/organization/procurement/orders${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async getPurchaseOrderDetail(orgId: string, poId: string): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/orders/${poId}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async createPurchaseOrder(
    orgId: string,
    payload: {
      supplierId: string;
      allocationMode?: PurchaseOrderAllocationMode;
      destinationCafeId?: string | null;
      expectedDeliveryDate?: string | null;
      currency?: string;
      paymentTerms?: string;
      discountAmount?: number;
      taxRatePercent?: number;
      shippingCost?: number;
      notes?: string;
      items: Array<{
        supplierProductId?: string | null;
        cafeProductId?: string | null;
        orgCatalogProductId?: string | null;
        supplierProductCode?: string;
        supplierProductName?: string;
        description?: string;
        unitOfMeasure?: string;
        unitPrice?: number;
        orderedQuantity: number;
        notes?: string;
        branchAllocations?: Array<{
          cafeId: string;
          cafeProductId: string;
          allocatedQuantity: number;
        }>;
      }>;
    }
  ): Promise<PurchaseOrderDTO & { warnings?: string[] }> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      '/organization/procurement/orders',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateDraftPurchaseOrder(
    orgId: string,
    poId: string,
    payload: Record<string, any>
  ): Promise<PurchaseOrderDTO & { warnings?: string[] }> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/orders/${poId}`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async submitPurchaseOrder(orgId: string, poId: string): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/orders/${poId}/submit`,
      { method: 'POST', headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async decidePoApproval(
    orgId: string,
    poId: string,
    decision: PurchaseOrderApprovalDecision,
    reason?: string
  ): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/approvals/orders/${poId}/decide`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ decision, reason }),
      }
    );
    return res.data;
  },

  async markPurchaseOrderSent(
    orgId: string,
    poId: string,
    payload?: { sendEmail?: boolean; recipientEmail?: string; message?: string }
  ): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/orders/${poId}/mark-sent`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload || {}),
      }
    );
    return res.data;
  },

  async cancelPurchaseOrder(orgId: string, poId: string, reason?: string): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/orders/${poId}/cancel`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ reason }),
      }
    );
    return res.data;
  },

  async closePurchaseOrder(orgId: string, poId: string, reason?: string): Promise<PurchaseOrderDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO }>(
      `/organization/procurement/orders/${poId}/close`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ reason }),
      }
    );
    return res.data;
  },

  async downloadPoPdf(orgId: string, poId: string, poNumber?: string) {
    await authenticatedOrgDownload(
      orgId,
      `/api/organization/procurement/orders/${poId}/pdf`,
      `${poNumber || poId}.pdf`
    );
  },

  // ---- Goods Receiving ----
  async getEligibleOrdersForReceiving(orgId: string, cafeId?: string): Promise<PurchaseOrderDTO[]> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO[] }>(
      `/organization/procurement/receiving/eligible-orders${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async listGoodsReceipts(
    orgId: string,
    params?: { cafeId?: string; purchaseOrderId?: string; status?: GoodsReceiptStatus | 'ALL' }
  ): Promise<GoodsReceiptDTO[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: GoodsReceiptDTO[] }>(
      `/organization/procurement/receiving/receipts${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async createReceivingSession(
    orgId: string,
    payload: {
      purchaseOrderId: string;
      cafeId: string;
      supplierDeliveryRef?: string | null;
      deliveryDate?: string | null;
      notes?: string | null;
      documentUrls?: string[];
      idempotencyKey?: string;
      confirmImmediately?: boolean;
      items: Array<{
        purchaseOrderItemId: string;
        branchAllocationId?: string | null;
        receivedQuantity: number;
        damagedQuantity?: number;
        rejectedQuantity?: number;
        missingQuantity?: number;
        batchNumber?: string | null;
        expirationDate?: string | null;
        notes?: string | null;
      }>;
    }
  ): Promise<any> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      '/organization/procurement/receiving/receipts',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateDraftGoodsReceipt(
    orgId: string,
    receiptId: string,
    payload: Record<string, any>
  ): Promise<GoodsReceiptDTO> {
    const res = await fetchApi<{ success: boolean; data: GoodsReceiptDTO }>(
      `/organization/procurement/receiving/receipts/${receiptId}`,
      {
        method: 'PATCH',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async confirmGoodsReceipt(
    orgId: string,
    receiptId: string,
    idempotencyKey?: string
  ): Promise<{
    receipt: GoodsReceiptDTO;
    alreadyConfirmed: boolean;
    totalReceivedUnits: number;
    poNumber: string;
    nextPoStatus?: PurchaseOrderStatus;
  }> {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/receiving/receipts/${receiptId}/confirm`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ idempotencyKey }),
      }
    );
    return res.data;
  },

  async cancelGoodsReceipt(orgId: string, receiptId: string, reason?: string) {
    const res = await fetchApi<{ success: boolean; data: GoodsReceiptDTO }>(
      `/organization/procurement/receiving/receipts/${receiptId}/cancel`,
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify({ reason }),
      }
    );
    return res.data;
  },

  async uploadDeliveryDocument(
    orgId: string,
    file: File
  ): Promise<{ filename: string; url: string; originalName: string; mimeType: string; size: number }> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetchApi<{ success: boolean; data: any }>(
      '/organization/procurement/receiving/documents',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: fd,
      }
    );
    return res.data;
  },

  async downloadDeliveryDocument(orgId: string, docUrlOrFilename: string) {
    const filename = docUrlOrFilename.split('/').pop() || 'delivery-document';
    const url = docUrlOrFilename.startsWith('/api/')
      ? docUrlOrFilename
      : `/api/organization/procurement/receiving/documents/${encodeURIComponent(filename)}`;
    await authenticatedOrgDownload(orgId, url, filename);
  },

  // ---- Reorder Planning ----
  async listReorderPlanning(
    orgId: string,
    params?: { cafeId?: string; onlyNeedsReorder?: boolean; search?: string }
  ): Promise<{
    suggestions: ReorderSuggestionRow[];
    summary: {
      totalMonitoredSkus: number;
      needsReorderCount: number;
      belowMinimumCount: number;
      estimatedTotalByCurrency: Record<string, number>;
    };
  }> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organization/procurement/reorder-planning${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async upsertReorderConfig(
    orgId: string,
    payload: {
      cafeId: string;
      cafeProductId: string;
      minimumStockLevel: number;
      reorderPoint: number;
      targetStockLevel: number;
      preferredSupplierId?: string | null;
      preferredSupplierProductId?: string | null;
      isActive?: boolean;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      '/organization/procurement/reorder-planning/config',
      {
        method: 'PUT',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async convertReorderToRequest(
    orgId: string,
    payload: {
      cafeId: string;
      requiredDate?: string | null;
      reason?: string;
      submitImmediately?: boolean;
      items: Array<{ cafeProductId: string; quantity: number; supplierProductId?: string | null }>;
    }
  ): Promise<PurchaseRequestDTO> {
    const res = await fetchApi<{ success: boolean; data: PurchaseRequestDTO }>(
      '/organization/procurement/reorder-planning/convert-to-request',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async convertReorderToOrders(
    orgId: string,
    payload: {
      notes?: string;
      items: Array<{
        cafeId: string;
        cafeProductId: string;
        supplierId: string;
        supplierProductId?: string | null;
        quantity: number;
      }>;
    }
  ): Promise<PurchaseOrderDTO[]> {
    const res = await fetchApi<{ success: boolean; data: PurchaseOrderDTO[] }>(
      '/organization/procurement/reorder-planning/convert-to-orders',
      {
        method: 'POST',
        headers: orgHeaders(orgId),
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Reports & Exports ----
  async getReports(
    orgId: string,
    params?: { cafeId?: string; from?: string; to?: string }
  ): Promise<ProcurementReportsData> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: ProcurementReportsData }>(
      `/organization/procurement/reports${qs}`,
      { headers: orgHeaders(orgId) }
    );
    return res.data;
  },

  async exportReportCsv(
    orgId: string,
    reportType: 'orders' | 'suppliers' | 'discrepancies',
    params?: { cafeId?: string; from?: string; to?: string }
  ) {
    const qs = buildQuery({ reportType, ...(params || {}) });
    await authenticatedOrgDownload(
      orgId,
      `/api/organization/procurement/reports/export${qs}`,
      `procurement-${reportType}.csv`
    );
  },
};
