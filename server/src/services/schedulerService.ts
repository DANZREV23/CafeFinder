import { logger } from '../utils/logger.js';
import { jobRunnerService } from './jobRunnerService.js';
import { CleanupService } from './cleanupService.js';

export class SchedulerService {
  private intervals: NodeJS.Timeout[] = [];
  private cleanupService = new CleanupService();

  start() {
    console.log('[Scheduler]: Starting scheduled background tasks...');
    const cleanupInterval = setInterval(async () => {
      try {
        await jobRunnerService.runJob('daily-cleanup', async () => {
          await this.cleanupService.cleanupExpiredSessions();
          await this.cleanupService.cleanupOldActivityLogs();
          await this.cleanupService.cleanupStaleEmailJobs();
          try {
            const { storeService } = await import('./storeService.js');
            await storeService.expireStalePendingOrders(48);
          } catch (_) {}
          try {
            const { returnsRefundsService } = await import('./returnsRefundsService.js');
            await returnsRefundsService.runMaintenanceJobs();
          } catch (_) {}
          try {
            const { supportService } = await import('./supportService.js');
            await supportService.runMaintenanceJobs();
          } catch (_) {}
          try {
            const { marketingCampaignService } = await import('./marketingCampaignService.js');
            await marketingCampaignService.runPromotionMaintenanceJobs();
          } catch (_) {}
          return { processedCount: 1, successCount: 1, failureCount: 0 };
        });
      } catch (err) {
        logger.error('[Scheduler]: Failed to run scheduled cleanup', err);
      }
    }, 24 * 60 * 60 * 1000);
    this.intervals.push(cleanupInterval);
  }

  stop() {
    console.log('[Scheduler]: Stopping scheduled background tasks...');
    this.intervals.forEach((i) => clearInterval(i));
    this.intervals = [];
  }
}

export const schedulerService = new SchedulerService();
