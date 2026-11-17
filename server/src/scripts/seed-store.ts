import '../loadEnv.js';
import { prisma, connectWithRetry } from '../config/database.js';
import { ProductStatus, InventoryTransactionType } from '@prisma/client';

export async function seedStore(skipConnect = false) {
  console.log('[SeedStore]: Checking cafe store merchandise...');
  if (!skipConnect) {
    await connectWithRetry();
  }

  // 1. Seed global product categories
  const defaultCategories = [
    { name: 'Coffee Beans', slug: 'coffee-beans', description: 'Whole bean and specialty single origin micro-lots', sortOrder: 1 },
    { name: 'Ground Coffee', slug: 'ground-coffee', description: 'Freshly ground roasts dialed in for drip, french press, or espresso', sortOrder: 2 },
    { name: 'Drip Coffee Bags', slug: 'drip-coffee-bags', description: 'Single-serve artisanal pour-over drip bags', sortOrder: 3 },
    { name: 'Brewing Equipment', slug: 'brewing-equipment', description: 'V60 drippers, hand grinders, aeropress, scales, and kettles', sortOrder: 4 },
    { name: 'Drinkware & Tumblers', slug: 'drinkware', description: 'Ceramic mugs, insulated tumblers, and glassware', sortOrder: 5 },
    { name: 'Cafe Merchandise', slug: 'merchandise', description: 'Branded tote bags, barista aprons, enamel pins, and apparel', sortOrder: 6 },
    { name: 'Gift Sets', slug: 'gift-sets', description: 'Curated gift boxes with coffee samplers and brewing gear', sortOrder: 7 },
    { name: 'Packaged Food', slug: 'packaged-food', description: 'Artisanal cookies, biscotti, chocolate-covered espresso beans', sortOrder: 8 },
  ];

  for (const cat of defaultCategories) {
    const existing = await prisma.cafeProductCategory.findFirst({
      where: { cafeId: null, slug: cat.slug },
    });
    if (!existing) {
      await prisma.cafeProductCategory.create({
        data: {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          sortOrder: cat.sortOrder,
          active: true,
        },
      });
    }
  }

  const existingProductsCount = await prisma.cafeProduct.count();
  if (existingProductsCount >= 10) {
    console.log(`[SeedStore]: Database already has ${existingProductsCount} store products. Skipping sample seeding.`);
    return;
  }

  // Get published cafes
  const cafes = await prisma.cafe.findMany({
    where: { status: 'PUBLISHED' },
    take: 6,
    include: { owner: true },
  });

  if (cafes.length === 0) {
    console.log('[SeedStore]: No published cafes found to seed products for.');
    return;
  }

  const beansCategory = await prisma.cafeProductCategory.findFirst({ where: { slug: 'coffee-beans' } });
  const dripCategory = await prisma.cafeProductCategory.findFirst({ where: { slug: 'drip-coffee-bags' } });
  const drinkwareCategory = await prisma.cafeProductCategory.findFirst({ where: { slug: 'drinkware' } });
  const equipmentCategory = await prisma.cafeProductCategory.findFirst({ where: { slug: 'brewing-equipment' } });
  const merchCategory = await prisma.cafeProductCategory.findFirst({ where: { slug: 'merchandise' } });

  const sampleCatalog = [
    {
      name: 'Mount Apo Highland Arabica (Medium-Dark Roast)',
      slug: 'mount-apo-highland-arabica-250g',
      shortDescription: 'Notes of brown sugar, dried fig, dark chocolate, and roasted hazelnut.',
      description: 'Hand-picked from the volcanic slopes of Mount Apo, Davao del Sur. Cultivated at 1,500 MASL by indigenous smallholder farmers. Washed processed and roasted in small micro-batches weekly. Perfect for pour-over, Aeropress, or moka pot.',
      price: 480,
      compareAtPrice: 550,
      stock: 45,
      categoryId: beansCategory?.id,
      requiresShipping: true,
      availableForPickup: true,
      featured: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=800&q=80', isCover: true, altText: 'Single Origin Whole Bean Mount Apo' },
        { imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80', isCover: false, altText: 'Roasted Beans Close Up' },
      ],
      variants: [
        { name: '250g Whole Bean', sku: 'APO-250-WB', price: 480, stock: 25 },
        { name: '500g Whole Bean', sku: 'APO-500-WB', price: 880, stock: 12 },
        { name: '250g Ground (Pour Over)', sku: 'APO-250-GR', price: 490, stock: 8 },
      ],
    },
    {
      name: 'Artisan Drip Coffee Bag Sampler (Box of 10)',
      slug: 'artisan-drip-coffee-bag-sampler-box',
      shortDescription: 'Convenient single-serve pour-over filter bags for home, office, and travel.',
      description: 'Enjoy specialty coffee anywhere without grinding or brewing gear. Just hang the drip bag over your mug and pour hot water. Includes 4x Mount Apo, 3x Sagada Typica, and 3x Benguet Catimor.',
      price: 420,
      compareAtPrice: 480,
      stock: 30,
      categoryId: dripCategory?.id,
      requiresShipping: true,
      availableForPickup: true,
      featured: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=800&q=80', isCover: true, altText: 'Drip Coffee Bags Gift Box' },
      ],
    },
    {
      name: 'Ceramic Fluted Cafe Mug 320ml (Matte Charcoal)',
      slug: 'ceramic-fluted-cafe-mug-320ml',
      shortDescription: 'Handmade heavy-bottom stoneware ceramic mug with minimalist cafe stamp.',
      description: 'Crafted by local ceramicists, each mug has unique tactile fluting and retains heat exceptionally well. Ergonomic handle and microwave / dishwasher safe.',
      price: 350,
      compareAtPrice: null,
      stock: 20,
      categoryId: drinkwareCategory?.id,
      requiresShipping: true,
      availableForPickup: true,
      featured: false,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80', isCover: true, altText: 'Matte Charcoal Ceramic Cafe Mug' },
      ],
    },
    {
      name: 'Precision Manual Burr Coffee Grinder',
      slug: 'precision-manual-burr-coffee-grinder',
      shortDescription: 'CNC stainless steel conical burr hand grinder with 36 step-click grind settings.',
      description: 'Consistent grinds from ultra-fine espresso to coarse French Press. Dual ball bearings ensure smooth, effortless cranking. Aluminum alloy body with textured grip.',
      price: 1850,
      compareAtPrice: 2200,
      stock: 12,
      categoryId: equipmentCategory?.id,
      requiresShipping: true,
      availableForPickup: true,
      featured: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80', isCover: true, altText: 'Hand Grinder with Wooden Knob' },
      ],
    },
    {
      name: 'Heavyweight Canvas Barista Tote Bag',
      slug: 'heavyweight-canvas-barista-tote-bag',
      shortDescription: '16oz organic cotton canvas tote with interior pocket and reinforced straps.',
      description: 'Built for hauling books, laptop, and bags of beans. Features minimalist screenprinted cafe artwork on natural unbleached canvas.',
      price: 280,
      compareAtPrice: null,
      stock: 35,
      categoryId: merchCategory?.id,
      requiresShipping: true,
      availableForPickup: true,
      featured: false,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=800&q=80', isCover: true, altText: 'Canvas Cafe Tote Bag' },
      ],
    },
  ];

  for (const cafe of cafes) {
    // Setup store settings for cafe
    await prisma.cafeStoreSettings.upsert({
      where: { cafeId: cafe.id },
      update: {},
      create: {
        cafeId: cafe.id,
        storeEnabled: true,
        allowPickup: true,
        allowShipping: true,
        shippingFee: 95,
        freeShippingThreshold: 1200,
        pickupInstructions: `Pick up at ${cafe.name} counter during operating hours. Please show your order number.`,
      },
    });

    const ownerId = cafe.ownerId || cafe.owner?.id;

    for (const prod of sampleCatalog) {
      const slug = `${prod.slug}-${cafe.slug.slice(0, 10)}`;
      const existing = await prisma.cafeProduct.findFirst({ where: { slug } });
      if (existing) continue;

      const created = await prisma.cafeProduct.create({
        data: {
          cafeId: cafe.id,
          name: `${prod.name}`,
          slug,
          shortDescription: prod.shortDescription,
          description: prod.description,
          price: prod.price,
          compareAtPrice: prod.compareAtPrice,
          currency: 'PHP',
          stockQuantity: prod.stock,
          lowStockThreshold: 5,
          status: ProductStatus.PUBLISHED,
          featured: prod.featured,
          requiresShipping: prod.requiresShipping,
          availableForPickup: prod.availableForPickup,
          categoryId: prod.categoryId,
          coverImageUrl: prod.images?.[0]?.imageUrl ?? null,
        },
      });

      // Images
      if (prod.images) {
        await prisma.cafeProductImage.createMany({
          data: prod.images.map((img, i) => ({
            productId: created.id,
            url: img.imageUrl,
            isCover: img.isCover,
            altText: img.altText,
            sortOrder: i,
          })),
        });
      }

      // Variants
      if (prod.variants) {
        for (const v of prod.variants) {
          await prisma.cafeProductVariant.create({
            data: {
              productId: created.id,
              name: v.name,
              sku: v.sku,
              price: v.price,
              stockQuantity: v.stock,
              active: true,
            },
          });
        }
      }

      // Initial inventory log
      if (ownerId) {
        await prisma.cafeInventoryTransaction.create({
          data: {
            cafeId: cafe.id,
            productId: created.id,
            type: InventoryTransactionType.STOCK_RECEIVED,
            quantity: prod.stock,
            quantityBefore: 0,
            quantityAfter: prod.stock,
            reason: 'Initial catalog stock intake',
            createdByUserId: ownerId,
          },
        });
      }
    }
    console.log(`[SeedStore]: Seeded catalog for ${cafe.name}`);
  }

  console.log('[SeedStore]: Successfully completed store seeding!');
}

const isDirectRun = Boolean(
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('seed-store.ts')
);

if (isDirectRun) {
  seedStore(false)
    .then(async () => {
      try {
        await prisma.$disconnect();
      } catch (_) {}
      process.exit(0);
    })
    .catch((err) => {
      console.error('[SeedStore]: Error seeding store:', err);
      process.exit(1);
    });
}
