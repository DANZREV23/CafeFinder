import './loadEnv.js';
console.log('[Server]: loadEnv completed');
import http from 'http';

const PORT: number = Number(process.env.PORT) || 3000;
const ENV = process.env.NODE_ENV || 'development';

async function startServer() {
  try {
    console.log(`[Server]: Starting in ${ENV} mode on port ${PORT}...`);

    let appHandler: ((req: http.IncomingMessage, res: http.ServerResponse) => void) | null = null;
    let initError: Error | null = null;
    let appReadyPromise: Promise<any>;

    const server = http.createServer((req, res) => {
      if (appHandler) {
        return appHandler(req, res);
      }

      if (req.url === '/api/health' || req.url === '/api/live') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: 'ok',
            success: true,
            data: {
              status: 'starting',
              timestamp: new Date().toISOString(),
            },
          })
        );
        return;
      }

      if (initError) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: { message: initError.message } }));
        return;
      }

      appReadyPromise
        .then(({ app }) => app(req, res))
        .catch((err) => {
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: { message: err?.message || 'Server initialization failed' } }));
          }
        });
    });

    server.on('error', (err) => {
      console.error('[Server]: HTTP server error:', err);
      process.exit(1);
    });

    appReadyPromise = (async () => {
      const [{ createApp }, dbModule, schedulerModule] = await Promise.all([
        import('./app.js'),
        import('./config/database.js'),
        import('./services/schedulerService.js'),
      ]);
      try {
        await dbModule.connectWithRetry();
      } catch (dbErr: any) {
        console.error('[Server]: Database connection error during startup:', dbErr.message || dbErr);
      }
      const app = await createApp(server);
      appHandler = app;
      return { app, dbModule, schedulerModule };
    })().catch((err) => {
      initError = err instanceof Error ? err : new Error(String(err));
      console.error('[Server]: Initialization failed:', err);
      throw err;
    });

    server.listen(PORT, '0.0.0.0', async () => {
      console.log(`[Server]: CafeFinder API is running on http://localhost:${PORT}`);
      console.log(`[Server]: Environment: ${ENV}`);

      try {
        const { dbModule, schedulerModule } = await appReadyPromise;
        const { prisma, stopLocalPostgresServer } = dbModule;
        const { schedulerService } = schedulerModule;

        // Auto-seed in background if local database was freshly initialized, then start scheduler
        void (async () => {
          try {
            const cafeCount = await prisma.cafe.count();
            if (cafeCount === 0) {
              console.log('[Server]: Empty database detected, seeding initial data in background...');
              const { seedDatabase } = await import('../prisma/seed.js');
              await seedDatabase(true);
              await prisma.curatedList.updateMany({
                where: { status: 'DRAFT' },
                data: { status: 'PUBLISHED' },
              });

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

            try {
              const open247Count = await prisma.cafe.count({ where: { isOpen247: true } });
              if (open247Count === 0) {
                const targetSlugs = ['green-coffee-marfori', 'espresso-lab-cafe'];
                for (const slug of targetSlugs) {
                  const found = await prisma.cafe.findUnique({ where: { slug } });
                  if (found) {
                    await prisma.cafe.update({
                      where: { id: found.id },
                      data: { isOpen247: true },
                    });
                    await prisma.cafeHours.updateMany({
                      where: { cafeId: found.id },
                      data: { isClosed: false, openTime: '00:00', closeTime: '23:59' },
                    });
                  }
                }
              }
            } catch (open247Err: any) {
              console.warn('[Server]: Non-fatal notice during Open 24/7 backfill check:', open247Err.message || open247Err);
            }

            try {
              const storeProductCount = await prisma.cafeProduct.count();
              if (storeProductCount === 0) {
                const { seedStore } = await import('./scripts/seed-store.js');
                await seedStore(true);
              }
            } catch (storeSeedErr: any) {
              console.warn('[Server]: Non-fatal notice during store seed check:', storeSeedErr.message || storeSeedErr);
            }
          } catch (seedErr: any) {
            console.warn('[Server]: Non-fatal notice during initial seed check:', seedErr.message || seedErr);
          } finally {
            schedulerService.start();
          }
        })();

        const shutdown = async (signal: string) => {
          console.log(`[Server]: ${signal} received. Shutting down gracefully...`);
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

          setTimeout(() => {
            console.error('[Server]: Could not close connections in time, forcefully shutting down');
            process.exit(1);
          }, 10000);
        };

        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));
      } catch (err) {
        console.error('[Server]: Fatal startup error:', err);
        process.exit(1);
      }
    });
  } catch (error) {
    console.error('[Server]: Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
