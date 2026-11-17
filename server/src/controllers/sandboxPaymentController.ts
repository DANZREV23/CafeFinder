import { Response } from 'express';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { sandboxPaymentService } from '../services/sandboxPaymentService.js';

export class SandboxPaymentController {
  listOverview = async (req: AuthRequest, res: Response) => {
    try {
      const data = await sandboxPaymentService.listAdminOverview({
        search: req.query.search as string | undefined,
        city: req.query.city as string | undefined,
        status: req.query.status as string | undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 15,
      });
      res.json({ success: true, data });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to load sandbox payment overview' },
      });
    }
  };

  getCafeOverview = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const data = await sandboxPaymentService.getCafeSandboxOverview(id);
      res.json({ success: true, data });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to load cafe sandbox overview' },
      });
    }
  };

  upsertConfig = async (req: AuthRequest, res: Response) => {
    try {
      const { id, method } = req.params;
      const config = await sandboxPaymentService.upsertMethodConfig(
        id,
        req.user!.id,
        method,
        req.body || {}
      );
      res.json({
        success: true,
        message: 'Sandbox payment configuration saved',
        data: config,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to save sandbox configuration' },
      });
    }
  };

  generateConfigs = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { method, overwriteExisting } = req.body || {};
      const result = await sandboxPaymentService.generateMethodConfigs(
        id,
        req.user!.id,
        method,
        overwriteExisting !== false
      );
      res.json({
        success: true,
        message: `Sandbox setup generated for ${result.generatedCount} enabled method(s)`,
        data: result,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to generate sandbox setup' },
      });
    }
  };

  deleteConfig = async (req: AuthRequest, res: Response) => {
    try {
      const { id, method } = req.params;
      const result = await sandboxPaymentService.deleteMethodConfig(id, req.user!.id, method);
      res.json({
        success: true,
        message: 'Sandbox configuration removed',
        data: result,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to remove sandbox configuration' },
      });
    }
  };

  generatePayment = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const result = await sandboxPaymentService.generateSandboxPayment(
        id,
        req.user!.id,
        req.body || {}
      );
      res.status(201).json({
        success: true,
        message: `Sandbox payment ${result.payment.referenceCode} generated`,
        data: result,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to generate sandbox payment' },
      });
    }
  };

  updatePaymentStatus = async (req: AuthRequest, res: Response) => {
    try {
      const { paymentId } = req.params;
      const { status, failureReason } = req.body || {};
      const payment = await sandboxPaymentService.updateSandboxPaymentStatus(
        paymentId,
        req.user!.id,
        status,
        failureReason
      );
      res.json({
        success: true,
        message: `Sandbox payment updated to ${payment.status}`,
        data: payment,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        error: { message: error.message || 'Failed to update sandbox payment status' },
      });
    }
  };
}

export const sandboxPaymentController = new SandboxPaymentController();
export default sandboxPaymentController;
