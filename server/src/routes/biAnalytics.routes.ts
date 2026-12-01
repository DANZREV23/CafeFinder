import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { ownerActionRateLimit } from '../config/security.js';
import { biAnalyticsController } from '../controllers/biAnalyticsController.js';

const router = Router();

router.use(requireAuth, requireRole('OWNER', 'ADMIN'));

// Report Exports (CSV, XLSX, PDF)
router.get('/reports', biAnalyticsController.listReports);
router.post('/reports/export', ownerActionRateLimit, biAnalyticsController.exportReport);
router.get('/reports/:reportId/download', biAnalyticsController.downloadReport);

// Scheduled BI Reports
router.get('/reports/schedules', biAnalyticsController.listSchedules);
router.post('/reports/schedules', ownerActionRateLimit, biAnalyticsController.createSchedule);
router.patch('/reports/schedules/:scheduleId', ownerActionRateLimit, biAnalyticsController.updateScheduleStatus);
router.delete('/reports/schedules/:scheduleId', ownerActionRateLimit, biAnalyticsController.deleteSchedule);
router.post('/reports/schedules/:scheduleId/run', ownerActionRateLimit, biAnalyticsController.triggerScheduleNow);

export default router;
