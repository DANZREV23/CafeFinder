import './loadEnv.js';
console.log('[Server]: loadEnv completed');
import path from 'path';
// Initialize prisma config (this will set process.env.PRISMA_DATABASE_URL if needed)
console.log('[Server]: Importing database...');
import { prisma, connectWithRetry, stopLocalPostgresServer } from './config/database.js';
console.log('[Server]: Importing app...');
import { createApp } from './app.js';
console.log('[Server]: Importing scheduler...');
import { schedulerService } from './services/schedulerService.js';

const PORT: number = process.env.NODE_ENV === 'production' ? (Number(process.env.PORT) || 3030) : 3030;
const ENV = process.env.NODE_ENV || 'development';

async function startServer() {
  try {
    console.log(`[Server]: Starting in ${ENV} mode on port ${PORT}...`);
    
    const app = await createApp();
    const server = app.listen(PORT, '0.0.0.0', async () => {
      console.log(`[Server]: CafeFinder API is running on http://localhost:${PORT}`);
      console.log(`[Server]: Environment: ${ENV}`);
      
      try {
        await connectWithRetry();
      } catch (dbErr: any) {
        console.error('[Server]: Database connection error during startup:', dbErr.message || dbErr);
      }
      
      // Auto-seed in background if local database was freshly initialized, then start scheduler
      void (async () => {
        try {
          const cafeCount = await prisma.cafe.count();
          if (cafeCount === 0) {
            console.log('[Server]: Empty database detected, seeding initial data in background...');
            const { seedDatabase } = await import('../prisma/seed.js');
            await seedDatabase(true);
            // Ensure curated lists are published
            await prisma.curatedList.updateMany({
              where: { status: 'DRAFT' },
              data: { status: 'PUBLISHED' },
            });

            // Ensure sample gift card products exist
            try {
              const productCount = await prisma.cafeGiftCardProduct.count();
              if (productCount === 0) {
                console.log('[Server]: No gift card products found, seeding sample gift card products...');
                const publishedCafes = await prisma.cafe.findMany({
                  where: { status: 'PUBLISHED' },
                  take: 3,
                });
                if (publishedCafes.length > 0) {
                  const primaryCafe = publishedCafes[0];
                  const secondaryCafe = publishedCafes[1] || primaryCafe;
                  await prisma.cafeGiftCardProduct.createMany({
                    data: [
                      {
                        cafeId: primaryCafe.id,
                        name: `${primaryCafe.name} Coffee Lovers Voucher`,
                        description: `Enjoy handcrafted espresso beverages, pour-overs, and specialty cold brews at ${primaryCafe.name}.`,
                        imageUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&q=80&w=800',
                        currency: 'PHP',
                        isCustomAmount: false,
                        fixedAmount: 500,
                        status: 'ACTIVE',
                        termsAndConditions: 'Valid for in-store purchases of all beverages and pastries. Non-refundable and cannot be exchanged for cash.',
                        validityDays: 180,
                      },
                      {
                        cafeId: primaryCafe.id,
                        name: `${primaryCafe.name} Brunch & Bakery Gift Card`,
                        description: `Treat a friend to an artisanal breakfast, fresh croissants, and signature drinks.`,
                        imageUrl: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&q=80&w=800',
                        currency: 'PHP',
                        isCustomAmount: true,
                        minimumAmount: 300,
                        maximumAmount: 3000,
                        status: 'ACTIVE',
                        termsAndConditions: 'Usable for any food, drink, and beans at the counter. Valid for 1 year from activation.',
                        validityDays: 365,
                      },
                      {
                        cafeId: secondaryCafe.id,
                        name: `${secondaryCafe.name} Digital Celebration Gift Card`,
                        description: `A thoughtful gift for coworkers, friends, or family to savor cozy cafe vibes.`,
                        imageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&q=80&w=800',
                        currency: 'PHP',
                        isCustomAmount: false,
                        fixedAmount: 1000,
                        status: 'ACTIVE',
                        termsAndConditions: 'Valid on all menu items during regular business hours.',
                        validityDays: 180,
                      },
                    ],
                    skipDuplicates: true,
                  });
                  console.log('[Server]: Seeded sample gift card products successfully.');
                }
              }
            } catch (gcSeedErr: any) {
              console.warn('[Server]: Non-fatal notice during gift card product seed check:', gcSeedErr.message || gcSeedErr);
            }
          }
        } catch (seedErr: any) {
          console.warn('[Server]: Non-fatal notice during initial seed check:', seedErr.message || seedErr);
        } finally {
          schedulerService.start();
        }
      })();
    });

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      console.log(`[Server]: ${signal} received. Shutting down gracefully...`);
      
      // Stop background jobs
      schedulerService.stop();
      
      server.close(async () => {
        console.log('[Server]: HTTP server closed.');
        try {
          await prisma.$disconnect();
          await stopLocalPostgresServer();
          console.log('[Server]: Database connections closed.');
          process.exit(0);
        } catch (err) {
          console.error('[Server]: Error during database disconnection:', err);
          process.exit(1);
        }
      });
      
      // Force close after 10s
      setTimeout(() => {
        console.error('[Server]: Could not close connections in time, forcefully shutting down');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    console.error('[Server]: Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
