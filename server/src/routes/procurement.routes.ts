import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadProcurementDocument } from '../middleware/uploadMiddleware.js';
import { procurementController } from '../controllers/procurementController.js';

const router = Router();

router.use(requireAuth);

// Overview Dashboard
router.get('/dashboard', procurementController.getDashboard);

// Suppliers
router.get('/suppliers', procurementController.listSuppliers);
router.post('/suppliers/check-duplicates', procurementController.checkDuplicateSuppliers);
router.get('/suppliers/:supplierId', procurementController.getSupplierDetail);
router.post('/suppliers', procurementController.createSupplier);
router.patch('/suppliers/:supplierId', procurementController.updateSupplier);
router.patch('/suppliers/:supplierId/status', procurementController.updateSupplierStatus);
router.post('/suppliers/:supplierId/communications', procurementController.logSupplierCommunication);

// Supplier Product Catalog & Price Comparison
router.get('/supplier-products', procurementController.listSupplierProducts);
router.get('/supplier-products/compare', procurementController.compareSupplierPrices);
router.post('/supplier-products', procurementController.createSupplierProduct);
router.patch('/supplier-products/:supplierProductId', procurementController.updateSupplierProduct);

// Purchase Requests
router.get('/requests', procurementController.listPurchaseRequests);
router.get('/requests/:requestId', procurementController.getPurchaseRequestDetail);
router.post('/requests', procurementController.createPurchaseRequest);
router.patch('/requests/:requestId', procurementController.updatePurchaseRequest);
router.post('/requests/:requestId/submit', procurementController.submitPurchaseRequest);
router.post('/requests/:requestId/review', procurementController.reviewPurchaseRequest);
router.post('/requests/:requestId/approve', procurementController.approvePurchaseRequest);
router.post('/requests/:requestId/reject', procurementController.rejectPurchaseRequest);
router.post('/requests/:requestId/cancel', procurementController.cancelPurchaseRequest);
router.post('/requests/:requestId/convert-to-po', procurementController.convertPurchaseRequestToPo);

// Purchase Orders
router.get('/orders', procurementController.listPurchaseOrders);
router.get('/orders/:poId', procurementController.getPurchaseOrderDetail);
router.get('/orders/:poId/pdf', procurementController.downloadPurchaseOrderPdf);
router.post('/orders', procurementController.createPurchaseOrder);
router.patch('/orders/:poId', procurementController.updateDraftPurchaseOrder);
router.post('/orders/:poId/submit', procurementController.submitPurchaseOrder);
router.post('/orders/:poId/approve', procurementController.approvePurchaseOrder);
router.post('/orders/:poId/reject', procurementController.rejectPurchaseOrder);
router.post('/orders/:poId/mark-sent', procurementController.markPurchaseOrderSent);
router.post('/orders/:poId/cancel', procurementController.cancelPurchaseOrder);
router.post('/orders/:poId/close', procurementController.closePurchaseOrder);

// Procurement Approvals Queue & Decisions
router.get('/approvals/pending', procurementController.listPendingApprovals);
router.post('/approvals/orders/:poId/decide', procurementController.decidePoApproval);

// Goods Receiving & Delivery Documents
router.get('/receiving/eligible-orders', procurementController.getEligibleOrdersForReceiving);
router.get('/receiving/receipts', procurementController.listGoodsReceipts);
router.get('/receiving/receipts/:receiptId', procurementController.getGoodsReceiptDetail);
router.post('/receiving/receipts', procurementController.createReceivingSession);
router.patch('/receiving/receipts/:receiptId', procurementController.updateDraftGoodsReceipt);
router.post('/receiving/receipts/:receiptId/confirm', procurementController.confirmGoodsReceipt);
router.post('/receiving/receipts/:receiptId/cancel', procurementController.cancelGoodsReceipt);
router.post(
  '/receiving/documents',
  uploadProcurementDocument.single('file'),
  procurementController.uploadDeliveryDocument
);
router.get('/receiving/documents/:filename', procurementController.downloadDeliveryDocument);

// Inventory Reorder Planning & Explicit Conversion
router.get('/reorder-planning', procurementController.listReorderPlanning);
router.put('/reorder-planning/config', procurementController.upsertReorderConfig);
router.post('/reorder-planning/convert-to-request', procurementController.convertReorderToRequest);
router.post('/reorder-planning/convert-to-orders', procurementController.convertReorderToOrders);

// Procurement Reports & Exports
router.get('/reports', procurementController.getReports);
router.get('/reports/export', procurementController.exportReportCsv);

export default router;
