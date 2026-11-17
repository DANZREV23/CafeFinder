import { Request, Response, NextFunction } from 'express';
import { CafeService } from '../services/cafeService.js';
import { AnalyticsService } from '../services/analyticsService.js';
import { z } from 'zod';
import { mapToPublicCafeProfile, mapToPublicCafeSummary } from '../dtos/cafeDto.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { CafeAnalyticsEventType } from '@prisma/client';
import { prisma } from '../config/database.js';
import { LoyaltyService } from '../services/loyaltyService.js';
import { normalizeAcceptedPayments } from '../utils/paymentModes.js';

const emptyToUndefined = (val: any) => (val === '' || val === null ? undefined : val);

// Validation Schemas
export const getCafesQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => {
    const parsed = v ? parseInt(v) : 1;
    return isNaN(parsed) || parsed < 1 ? 1 : parsed;
  })),
  limit: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => {
    const parsed = v ? parseInt(v) : 12;
    return isNaN(parsed) || parsed < 1 ? 12 : Math.min(parsed, 50);
  })),
  search: z.preprocess(emptyToUndefined, z.string().optional()),
  city: z.preprocess(emptyToUndefined, z.string().optional()),
  priceRange: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => {
    const parsed = v ? parseInt(v) : undefined;
    return parsed === undefined || isNaN(parsed) ? undefined : parsed;
  })),
  featured: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => (v === 'true' ? true : undefined))),
  trending: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => (v === 'true' ? true : undefined))),
  verified: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => (v === 'true' ? true : undefined))),
  isOpen247: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => (v === 'true' ? true : undefined))),
  amenities: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => v ? v.split(',') : undefined)),
  paymentModes: z.preprocess(emptyToUndefined, z.string().optional().transform((v) => {
    if (!v) return undefined;
    const normalized = normalizeAcceptedPayments(v, false);
    return normalized.length > 0 ? normalized : undefined;
  })),
  sort: z.preprocess(emptyToUndefined, z.enum(['rating', 'latest', 'name', 'popular', 'recommended']).optional()),
});

export class CafeController {
  private cafeService: CafeService;
  private analyticsService: AnalyticsService;

  constructor() {
    this.cafeService = new CafeService();
    this.analyticsService = new AnalyticsService();
  }

  getAll = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const validatedQuery = getCafesQuerySchema.parse(req.query);
      const result = await this.cafeService.getPublishedCafes({
        ...validatedQuery,
        currentUserId: req.user?.id
      });
      
      res.json({
        success: true,
        data: result.data.map(mapToPublicCafeSummary),
        pagination: result.pagination
      });
    } catch (error) {
      next(error);
    }
  };

  getBySlug = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { slug } = req.params;
      const cafe = await this.cafeService.getCafeBySlug(slug, req.user?.id);
      
      if (!cafe) {
        return res.status(404).json({
          success: false,
          error: { message: 'Cafe not found' }
        });
      }

      // Track view asynchronously
      this.analyticsService.trackEvent({
        cafeId: cafe.id,
        userId: req.user?.id,
        eventType: 'PROFILE_VIEW',
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }).catch(err => console.error('Failed to track view:', err));

      res.json({
        success: true,
        data: mapToPublicCafeProfile(cafe)
      });
    } catch (error) {
      next(error);
    }
  };

  // Stubs for mutations (requires auth in later stages)
  create = async (req: Request, res: Response) => {
    res.status(401).json({
      success: false,
      error: { message: 'Authentication required' }
    });
  };

  update = async (req: Request, res: Response) => {
    res.status(401).json({
      success: false,
      error: { message: 'Authentication required' }
    });
  };

  delete = async (req: Request, res: Response) => {
    res.status(401).json({
      success: false,
      error: { message: 'Authentication required' }
    });
  };

  trackInteraction = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id, eventType } = req.params;
      
      const rawType = (eventType || '').toUpperCase();
      const normalizedType: CafeAnalyticsEventType = 
        (rawType === 'VIEW' || rawType === 'PROFILE_VIEW') ? 'PROFILE_VIEW' : rawType as CafeAnalyticsEventType;

      const allowedEvents: CafeAnalyticsEventType[] = [
        'PROFILE_VIEW',
        'DIRECTIONS_CLICK',
        'WEBSITE_CLICK',
        'PHONE_CLICK',
        'INSTAGRAM_CLICK',
        'FACEBOOK_CLICK',
        'FAVORITE_ADDED',
        'FAVORITE_REMOVED',
        'INQUIRY_SUBMITTED',
        'LOYALTY_ENROLLED'
      ];

      if (!allowedEvents.includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          error: { message: 'Invalid interaction type' }
        });
      }

      await this.analyticsService.trackEvent({
        cafeId: id,
        userId: req.user?.id,
        eventType: normalizedType,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  };

  claimVisit = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const cafeId = req.params.id;
      const userId = req.user!.id;

      const cafe = await prisma.cafe.findFirst({
        where: { OR: [{ id: cafeId }, { slug: cafeId }] },
        include: { loyaltyProgram: true },
      });

      if (!cafe) {
        return res.status(404).json({ success: false, error: { message: 'Cafe not found' } });
      }

      const view = await prisma.userCafeView.upsert({
        where: {
          userId_cafeId: {
            userId,
            cafeId: cafe.id,
          },
        },
        update: { viewedAt: new Date() },
        create: {
          userId,
          cafeId: cafe.id,
          viewedAt: new Date(),
        },
      });

      let loyaltyMessage = '';
      let pointsAwarded = 0;
      if (cafe.loyaltyProgram && cafe.loyaltyProgram.status === 'ACTIVE') {
        try {
          await LoyaltyService.enrollInProgram(userId, cafe.id);
          await LoyaltyService.submitVisitCheckIn(userId, cafe.id, { visitNotes: 'Auto-claimed visit via cafe page' });
          pointsAwarded = cafe.loyaltyProgram.pointsPerVisit;
          loyaltyMessage = ` Earned ${pointsAwarded} loyalty points!`;
        } catch {
          // Cooldown or already submitted is fine
        }
      }

      res.json({
        success: true,
        message: `Visit to ${cafe.name} claimed successfully!${loyaltyMessage}`,
        data: {
          isVisited: true,
          visitedAt: view.viewedAt,
          pointsAwarded,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}
