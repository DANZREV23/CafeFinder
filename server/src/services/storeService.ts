import { prisma } from '../config/database.js';
import {
  ProductStatus,
  InventoryTransactionType,
  CafeOrderStatus,
  OrderPaymentStatus,
  OrderPaymentMethod,
  FulfillmentMethod,
  Role,
  Prisma,
  CafeAnalyticsEventType,
  LoyaltyProgramStatus,
  GiftCardStatus,
  GiftCardTransactionType,
} from '@prisma/client';
import { AppError } from '../utils/AppError.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { emailService } from './email/email.service.js';
import { notificationService } from './notificationService.js';
import { LoyaltyService } from './loyaltyService.js';
import { hashGiftCardCode } from '../utils/giftCardSecurity.js';
import crypto from 'crypto';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export function generateOrderNumber(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CF-ORD-${dateStr}-${rand}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export class StoreService {
  // =========================================================================
  // 1. STORE SETTINGS & CATEGORIES
  // =========================================================================

  async getStoreSettings(cafeId: string) {
    let settings = await prisma.cafeStoreSettings.findUnique({
      where: { cafeId },
    });

    if (!settings) {
      settings = await prisma.cafeStoreSettings.create({
        data: {
          cafeId,
          storeEnabled: true,
          allowPickup: true,
          allowShipping: true,
          shippingFee: new Decimal(100),
          freeShippingThreshold: new Decimal(1500),
          pickupInstructions: 'Pick up at the barista counter with your order confirmation number.',
        },
      });
    }

    return {
      ...settings,
      pickupEnabled: settings.allowPickup,
      shippingEnabled: settings.allowShipping,
      defaultShippingFee: Number(settings.shippingFee),
      freeShippingThreshold: settings.freeShippingThreshold ? Number(settings.freeShippingThreshold) : null,
      minOrderAmount: settings.minimumOrderAmount ? Number(settings.minimumOrderAmount) : null,
    };
  }

  async updateStoreSettings(
    ownerUserId: string,
    cafeId: string,
    input: {
      storeEnabled?: boolean;
      pickupEnabled?: boolean;
      shippingEnabled?: boolean;
      allowPickup?: boolean;
      allowShipping?: boolean;
      defaultShippingFee?: number;
      shippingFee?: number;
      freeShippingThreshold?: number | null;
      minOrderAmount?: number | null;
      minimumOrderAmount?: number | null;
      pickupInstructions?: string;
      gcashNumber?: string;
      paymentInstructionsGcash?: string;
      bankAccountDetails?: string;
      paymentInstructionsBank?: string;
    }
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const updateData: Prisma.CafeStoreSettingsUpdateInput = {};
    if (input.storeEnabled !== undefined) updateData.storeEnabled = input.storeEnabled;
    if (input.allowPickup !== undefined) updateData.allowPickup = input.allowPickup;
    else if (input.pickupEnabled !== undefined) updateData.allowPickup = input.pickupEnabled;

    if (input.allowShipping !== undefined) updateData.allowShipping = input.allowShipping;
    else if (input.shippingEnabled !== undefined) updateData.allowShipping = input.shippingEnabled;

    if (input.shippingFee !== undefined) updateData.shippingFee = new Decimal(input.shippingFee);
    else if (input.defaultShippingFee !== undefined) updateData.shippingFee = new Decimal(input.defaultShippingFee);

    if (input.freeShippingThreshold !== undefined) {
      updateData.freeShippingThreshold = input.freeShippingThreshold !== null ? new Decimal(input.freeShippingThreshold) : null;
    }
    if (input.minimumOrderAmount !== undefined) {
      updateData.minimumOrderAmount = input.minimumOrderAmount !== null ? new Decimal(input.minimumOrderAmount) : null;
    } else if (input.minOrderAmount !== undefined) {
      updateData.minimumOrderAmount = input.minOrderAmount !== null ? new Decimal(input.minOrderAmount) : null;
    }
    if (input.pickupInstructions !== undefined) updateData.pickupInstructions = sanitizePlainText(input.pickupInstructions);
    if (input.gcashNumber !== undefined) updateData.gcashNumber = sanitizePlain(input.gcashNumber);
    if (input.paymentInstructionsGcash !== undefined) updateData.paymentInstructionsGcash = sanitizePlainText(input.paymentInstructionsGcash);
    if (input.bankAccountDetails !== undefined) updateData.bankAccountDetails = sanitizePlainText(input.bankAccountDetails);
    if (input.paymentInstructionsBank !== undefined) updateData.paymentInstructionsBank = sanitizePlainText(input.paymentInstructionsBank);

    const updated = await prisma.cafeStoreSettings.upsert({
      where: { cafeId },
      update: updateData,
      create: {
        cafeId,
        storeEnabled: input.storeEnabled ?? true,
        allowPickup: input.allowPickup ?? input.pickupEnabled ?? true,
        allowShipping: input.allowShipping ?? input.shippingEnabled ?? true,
        shippingFee: new Decimal(input.shippingFee ?? input.defaultShippingFee ?? 100),
        freeShippingThreshold: input.freeShippingThreshold ? new Decimal(input.freeShippingThreshold) : null,
        minimumOrderAmount: input.minimumOrderAmount || input.minOrderAmount ? new Decimal(input.minimumOrderAmount || input.minOrderAmount!) : null,
        pickupInstructions: input.pickupInstructions ? sanitizePlainText(input.pickupInstructions) : undefined,
        gcashNumber: input.gcashNumber ? sanitizePlain(input.gcashNumber) : undefined,
        paymentInstructionsGcash: input.paymentInstructionsGcash ? sanitizePlainText(input.paymentInstructionsGcash) : undefined,
        bankAccountDetails: input.bankAccountDetails ? sanitizePlainText(input.bankAccountDetails) : undefined,
        paymentInstructionsBank: input.paymentInstructionsBank ? sanitizePlainText(input.paymentInstructionsBank) : undefined,
      },
    });

    return {
      ...updated,
      pickupEnabled: updated.allowPickup,
      shippingEnabled: updated.allowShipping,
      defaultShippingFee: Number(updated.shippingFee),
      freeShippingThreshold: updated.freeShippingThreshold ? Number(updated.freeShippingThreshold) : null,
      minOrderAmount: updated.minimumOrderAmount ? Number(updated.minimumOrderAmount) : null,
    };
  }

  async getCategories(cafeId?: string) {
    const where: Prisma.CafeProductCategoryWhereInput = {
      active: true,
      ...(cafeId ? { OR: [{ cafeId }, { cafeId: null }] } : {}),
    };

    return prisma.cafeProductCategory.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategory(ownerUserId: string, cafeId: string, input: { name: string; description?: string }) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const name = sanitizePlainText(input.name.trim());
    if (!name) throw new AppError('Category name is required', 400);

    const baseSlug = slugify(name);
    let slug = baseSlug;
    let counter = 1;
    while (await prisma.cafeProductCategory.findFirst({ where: { cafeId, slug } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    return prisma.cafeProductCategory.create({
      data: {
        cafeId,
        name,
        slug,
        description: input.description ? sanitizePlainText(input.description) : undefined,
      },
    });
  }

  // =========================================================================
  // 2. PRODUCT MANAGEMENT (CRUD & Catalog)
  // =========================================================================

  async verifyOwnerAccess(userId: string, cafeId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);
    if (user.role === Role.ADMIN) return true;

    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);
    if (cafe.ownerId !== userId) {
      throw new AppError('You do not have permission to manage this cafe store', 403);
    }
    return true;
  }

  async createProduct(
    ownerUserId: string,
    cafeId: string,
    input: {
      name: string;
      shortDescription?: string;
      description?: string;
      sku?: string;
      categoryId?: string;
      price: number;
      compareAtPrice?: number | null;
      featured?: boolean;
      weight?: number | null;
      dimensions?: string | null;
      requiresShipping?: boolean;
      availableForPickup?: boolean;
      trackInventory?: boolean;
      initialStock?: number;
      lowStockThreshold?: number;
      status?: ProductStatus;
      images?: Array<{ imageUrl?: string; url?: string; isCover?: boolean; altText?: string; sortOrder?: number }>;
      variants?: Array<{
        name: string;
        sku?: string;
        price: number;
        compareAtPrice?: number | null;
        inventoryQuantity?: number;
        stockQuantity?: number;
        active?: boolean;
        sortOrder?: number;
        attributes?: any;
      }>;
    }
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const name = sanitizePlainText(input.name.trim());
    if (!name) throw new AppError('Product name is required', 400);

    if (isNaN(input.price) || input.price < 0) {
      throw new AppError('Valid product price is required', 400);
    }

    const baseSlug = slugify(name);
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const normalizedVariants = (input.variants || []).filter((v) => v.name && v.name.trim());
    const initialStock =
      normalizedVariants.length > 0
        ? normalizedVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stockQuantity ?? v.inventoryQuantity ?? 0)), 0)
        : Math.max(0, Number(input.initialStock || 0));

    const price = new Decimal(Number(input.price).toFixed(2));
    const compareAtPrice =
      input.compareAtPrice !== undefined && input.compareAtPrice !== null && String(input.compareAtPrice) !== ''
        ? new Decimal(Number(input.compareAtPrice).toFixed(2))
        : null;

    const status = input.status || (initialStock > 0 ? ProductStatus.PUBLISHED : ProductStatus.OUT_OF_STOCK);

    const normalizedImages = (input.images || [])
      .map((img, idx) => ({
        url: String(img.url || img.imageUrl || '').trim(),
        isCover: Boolean(img.isCover),
        altText: img.altText ? sanitizePlainText(img.altText) : name,
        sortOrder: img.sortOrder ?? idx,
      }))
      .filter((img) => img.url.length > 0);

    if (normalizedImages.length > 0 && !normalizedImages.some((i) => i.isCover)) {
      normalizedImages[0].isCover = true;
    }
    const coverImg = normalizedImages.find((img) => img.isCover) || normalizedImages[0];

    return prisma.$transaction(async (tx) => {
      const product = await tx.cafeProduct.create({
        data: {
          cafeId,
          name,
          slug,
          shortDescription: input.shortDescription ? sanitizePlainText(input.shortDescription) : undefined,
          description: input.description ? sanitizePlainText(input.description) : undefined,
          sku: input.sku ? sanitizePlain(input.sku.toUpperCase()) : undefined,
          categoryId: input.categoryId || undefined,
          price,
          compareAtPrice,
          currency: 'PHP',
          trackInventory: input.trackInventory ?? true,
          stockQuantity: initialStock,
          lowStockThreshold: input.lowStockThreshold ?? 5,
          status,
          featured: input.featured ?? false,
          weightGrams: input.weight !== undefined && input.weight !== null ? Math.round(Number(input.weight)) : null,
          dimensions: input.dimensions ? sanitizePlain(input.dimensions) : null,
          requiresShipping: input.requiresShipping ?? true,
          availableForPickup: input.availableForPickup ?? true,
          coverImageUrl: coverImg ? coverImg.url : undefined,
        },
      });

      // Add images
      if (normalizedImages.length > 0) {
        let coverAssigned = false;
        await tx.cafeProductImage.createMany({
          data: normalizedImages.map((img, idx) => {
            const shouldBeCover = img.isCover && !coverAssigned;
            if (shouldBeCover) coverAssigned = true;
            return {
              productId: product.id,
              url: img.url,
              isCover: shouldBeCover,
              altText: img.altText || product.name,
              sortOrder: idx,
            };
          }),
        });
      }

      // Add variants if provided
      if (normalizedVariants.length > 0) {
        for (let idx = 0; idx < normalizedVariants.length; idx++) {
          const v = normalizedVariants[idx];
          const varQty = Math.max(0, Number(v.stockQuantity ?? v.inventoryQuantity ?? 0));
          const vCompare =
            v.compareAtPrice !== undefined && v.compareAtPrice !== null && String(v.compareAtPrice) !== ''
              ? new Decimal(Number(v.compareAtPrice).toFixed(2))
              : null;
          const variant = await tx.cafeProductVariant.create({
            data: {
              productId: product.id,
              name: sanitizePlainText(v.name.trim()),
              sku: v.sku ? sanitizePlain(v.sku.toUpperCase()) : undefined,
              price: new Decimal(Number(v.price).toFixed(2)),
              compareAtPrice: vCompare,
              stockQuantity: varQty,
              active: v.active ?? true,
              sortOrder: v.sortOrder ?? idx,
              attributes: v.attributes || undefined,
            },
          });

          if (varQty > 0) {
            await tx.cafeInventoryTransaction.create({
              data: {
                cafeId,
                productId: product.id,
                variantId: variant.id,
                type: InventoryTransactionType.STOCK_RECEIVED,
                quantity: varQty,
                quantityBefore: 0,
                quantityAfter: varQty,
                reason: 'Initial variant inventory intake',
                createdByUserId: ownerUserId,
              },
            });
          }
        }
      } else if (initialStock > 0) {
        // Record initial inventory transaction for base product
        await tx.cafeInventoryTransaction.create({
          data: {
            cafeId,
            productId: product.id,
            type: InventoryTransactionType.STOCK_RECEIVED,
            quantity: initialStock,
            quantityBefore: 0,
            quantityAfter: initialStock,
            reason: 'Initial product stock intake',
            createdByUserId: ownerUserId,
          },
        });
      }

      return product;
    });
  }

  async updateProduct(
    ownerUserId: string,
    productId: string,
    input: {
      name?: string;
      shortDescription?: string;
      description?: string;
      sku?: string | null;
      categoryId?: string | null;
      price?: number;
      compareAtPrice?: number | null;
      featured?: boolean;
      weight?: number | null;
      dimensions?: string | null;
      requiresShipping?: boolean;
      availableForPickup?: boolean;
      trackInventory?: boolean;
      stockQuantity?: number;
      lowStockThreshold?: number;
      status?: ProductStatus;
      images?: Array<{ id?: string; imageUrl?: string; url?: string; isCover?: boolean; altText?: string; sortOrder?: number }>;
      variants?: Array<{
        id?: string;
        name: string;
        sku?: string | null;
        price: number;
        compareAtPrice?: number | null;
        stockQuantity?: number;
        inventoryQuantity?: number;
        active?: boolean;
        sortOrder?: number;
        attributes?: any;
      }>;
    }
  ) {
    const existing = await prisma.cafeProduct.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!existing) throw new AppError('Product not found', 404);

    await this.verifyOwnerAccess(ownerUserId, existing.cafeId);

    const updateData: Prisma.CafeProductUpdateInput = {};
    if (input.name !== undefined) {
      const name = sanitizePlainText(input.name.trim());
      if (!name) throw new AppError('Product name cannot be empty', 400);
      updateData.name = name;
    }
    if (input.shortDescription !== undefined) {
      updateData.shortDescription = input.shortDescription ? sanitizePlainText(input.shortDescription) : null;
    }
    if (input.description !== undefined) {
      updateData.description = input.description ? sanitizePlainText(input.description) : null;
    }
    if (input.sku !== undefined) updateData.sku = input.sku ? sanitizePlain(input.sku.toUpperCase()) : null;
    if (input.categoryId !== undefined) {
      updateData.category = input.categoryId ? { connect: { id: input.categoryId } } : { disconnect: true };
    }
    if (input.price !== undefined) {
      if (isNaN(input.price) || input.price < 0) throw new AppError('Valid price required', 400);
      updateData.price = new Decimal(Number(input.price).toFixed(2));
    }
    if (input.compareAtPrice !== undefined) {
      updateData.compareAtPrice =
        input.compareAtPrice !== null && String(input.compareAtPrice) !== ''
          ? new Decimal(Number(input.compareAtPrice).toFixed(2))
          : null;
    }
    if (input.featured !== undefined) updateData.featured = input.featured;
    if (input.weight !== undefined) {
      updateData.weightGrams = input.weight !== null && String(input.weight) !== '' ? Math.round(Number(input.weight)) : null;
    }
    if (input.dimensions !== undefined) {
      updateData.dimensions = input.dimensions ? sanitizePlain(input.dimensions) : null;
    }
    if (input.requiresShipping !== undefined) updateData.requiresShipping = input.requiresShipping;
    if (input.availableForPickup !== undefined) updateData.availableForPickup = input.availableForPickup;
    if (input.trackInventory !== undefined) updateData.trackInventory = input.trackInventory;
    if (input.lowStockThreshold !== undefined) updateData.lowStockThreshold = Math.max(0, Number(input.lowStockThreshold));
    if (input.status !== undefined) updateData.status = input.status;

    const normalizedImages =
      input.images !== undefined
        ? input.images
            .map((img, idx) => ({
              url: String(img.url || img.imageUrl || '').trim(),
              isCover: Boolean(img.isCover),
              altText: img.altText ? sanitizePlainText(img.altText) : undefined,
              sortOrder: img.sortOrder ?? idx,
            }))
            .filter((img) => img.url.length > 0)
        : undefined;

    if (normalizedImages !== undefined) {
      if (normalizedImages.length > 0 && !normalizedImages.some((i) => i.isCover)) {
        normalizedImages[0].isCover = true;
      }
      const coverImg = normalizedImages.find((img) => img.isCover) || normalizedImages[0];
      updateData.coverImageUrl = coverImg ? coverImg.url : null;
    }

    return prisma.$transaction(async (tx) => {
      const targetName =
        typeof updateData.name === 'string' ? updateData.name : existing.name;

      // 1. Update images first if provided
      if (normalizedImages !== undefined) {
        await tx.cafeProductImage.deleteMany({ where: { productId } });
        if (normalizedImages.length > 0) {
          let coverAssigned = false;
          await tx.cafeProductImage.createMany({
            data: normalizedImages.map((img, idx) => {
              const shouldBeCover = img.isCover && !coverAssigned;
              if (shouldBeCover) coverAssigned = true;
              return {
                productId,
                url: img.url,
                isCover: shouldBeCover,
                altText: img.altText || targetName,
                sortOrder: idx,
              };
            }),
          });
        }
      }

      // 2. Sync variants if provided
      let computedVariantStock: number | null = null;
      if (input.variants !== undefined) {
        const cleanVariants = input.variants.filter((v) => v.name && v.name.trim());
        const keptIds = new Set(cleanVariants.filter((v) => v.id).map((v) => v.id!));

        // Handle removed variants safely
        for (const existingVar of existing.variants) {
          if (!keptIds.has(existingVar.id)) {
            const orderRefCount = await tx.cafeOrderItem.count({
              where: { variantId: existingVar.id },
            });
            if (orderRefCount > 0) {
              await tx.cafeProductVariant.update({
                where: { id: existingVar.id },
                data: { active: false },
              });
            } else {
              await tx.cafeCartItem.deleteMany({ where: { variantId: existingVar.id } });
              await tx.cafeProductVariant.delete({ where: { id: existingVar.id } });
            }
          }
        }

        // Create or update provided variants
        for (let idx = 0; idx < cleanVariants.length; idx++) {
          const v = cleanVariants[idx];
          const vName = sanitizePlainText(v.name.trim());
          const vSku = v.sku ? sanitizePlain(v.sku.toUpperCase()) : null;
          const vPrice = new Decimal(Number(v.price).toFixed(2));
          const vCompare =
            v.compareAtPrice !== undefined && v.compareAtPrice !== null && String(v.compareAtPrice) !== ''
              ? new Decimal(Number(v.compareAtPrice).toFixed(2))
              : null;
          const desiredQty =
            v.stockQuantity !== undefined || v.inventoryQuantity !== undefined
              ? Math.max(0, Math.round(Number(v.stockQuantity ?? v.inventoryQuantity ?? 0)))
              : undefined;

          if (v.id) {
            const prevVar = existing.variants.find((ev) => ev.id === v.id);
            if (!prevVar) continue;

            const newQty = desiredQty !== undefined ? desiredQty : prevVar.stockQuantity;
            await tx.cafeProductVariant.update({
              where: { id: v.id },
              data: {
                name: vName,
                sku: vSku,
                price: vPrice,
                compareAtPrice: vCompare,
                stockQuantity: newQty,
                active: v.active ?? prevVar.active,
                sortOrder: v.sortOrder ?? idx,
              },
            });

            const delta = newQty - prevVar.stockQuantity;
            if (delta !== 0) {
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: existing.cafeId,
                  productId,
                  variantId: v.id,
                  type: InventoryTransactionType.MANUAL_ADJUSTMENT,
                  quantity: delta,
                  quantityBefore: prevVar.stockQuantity,
                  quantityAfter: newQty,
                  reason: 'Updated variant stock via product editor',
                  createdByUserId: ownerUserId,
                },
              });
            }
          } else {
            const initQty = desiredQty ?? 0;
            const createdVar = await tx.cafeProductVariant.create({
              data: {
                productId,
                name: vName,
                sku: vSku,
                price: vPrice,
                compareAtPrice: vCompare,
                stockQuantity: initQty,
                active: v.active ?? true,
                sortOrder: v.sortOrder ?? idx,
                attributes: v.attributes || undefined,
              },
            });
            if (initQty > 0) {
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: existing.cafeId,
                  productId,
                  variantId: createdVar.id,
                  type: InventoryTransactionType.STOCK_RECEIVED,
                  quantity: initQty,
                  quantityBefore: 0,
                  quantityAfter: initQty,
                  reason: 'New variant stock intake via product editor',
                  createdByUserId: ownerUserId,
                },
              });
            }
          }
        }

        if (cleanVariants.length > 0) {
          const allCurrentVariants = await tx.cafeProductVariant.findMany({
            where: { productId, active: true },
          });
          computedVariantStock = allCurrentVariants.reduce((sum, item) => sum + item.stockQuantity, 0);
        }
      }

      // 3. Audit base stock changes if edited directly without variants
      if (computedVariantStock !== null) {
        updateData.stockQuantity = computedVariantStock;
      } else if (
        input.stockQuantity !== undefined &&
        Math.max(0, Math.round(Number(input.stockQuantity))) !== existing.stockQuantity
      ) {
        const nextStock = Math.max(0, Math.round(Number(input.stockQuantity)));
        const delta = nextStock - existing.stockQuantity;
        updateData.stockQuantity = nextStock;
        await tx.cafeInventoryTransaction.create({
          data: {
            cafeId: existing.cafeId,
            productId,
            type: InventoryTransactionType.MANUAL_ADJUSTMENT,
            quantity: delta,
            quantityBefore: existing.stockQuantity,
            quantityAfter: nextStock,
            reason: 'Updated product stock via product editor',
            createdByUserId: ownerUserId,
          },
        });
      }

      // 4. Update base product and return fresh relations
      const updated = await tx.cafeProduct.update({
        where: { id: productId },
        data: updateData,
        include: {
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { orderBy: { sortOrder: 'asc' } },
          category: true,
        },
      });

      return updated;
    });
  }

  async deleteProduct(ownerUserId: string, productId: string) {
    const existing = await prisma.cafeProduct.findUnique({
      where: { id: productId },
      include: { orderItems: { take: 1 } },
    });
    if (!existing) throw new AppError('Product not found', 404);

    await this.verifyOwnerAccess(ownerUserId, existing.cafeId);

    // If product has been ordered before, soft-delete by archiving to preserve order audit history
    if (existing.orderItems.length > 0) {
      return prisma.cafeProduct.update({
        where: { id: productId },
        data: { status: ProductStatus.ARCHIVED },
      });
    }

    return prisma.cafeProduct.delete({
      where: { id: productId },
    });
  }

  // =========================================================================
  // 3. INVENTORY MANAGEMENT (Auditable Ledger & Safety Checks)
  // =========================================================================

  async adjustInventory(
    userId: string,
    cafeId: string,
    productId: string,
    input: {
      variantId?: string;
      quantityChange: number;
      type: InventoryTransactionType;
      reason: string;
      notes?: string;
    }
  ) {
    await this.verifyOwnerAccess(userId, cafeId);

    const reason = sanitizePlainText(input.reason.trim());
    if (!reason) throw new AppError('A valid reason is required for inventory adjustments', 400);

    const change = input.quantityChange;
    if (!Number.isInteger(change) || change === 0) {
      throw new AppError('Quantity change must be a non-zero integer', 400);
    }

    return prisma.$transaction(async (tx) => {
      if (input.variantId) {
        const variant = await tx.cafeProductVariant.findUnique({
          where: { id: input.variantId },
          include: { product: true },
        });
        if (!variant || variant.productId !== productId) {
          throw new AppError('Product variant not found', 404);
        }

        const newQuantity = variant.stockQuantity + change;
        if (newQuantity < 0) {
          throw new AppError(
            `Adjustment would cause negative inventory. Current stock: ${variant.stockQuantity}, requested change: ${change}`,
            400
          );
        }

        const updatedVariant = await tx.cafeProductVariant.update({
          where: { id: input.variantId },
          data: { stockQuantity: newQuantity },
        });

        // Also recalculate base product total stock from all variants
        const allVariants = await tx.cafeProductVariant.findMany({ where: { productId } });
        const totalVariantStock = allVariants.reduce((sum, v) => sum + v.stockQuantity, 0);

        await tx.cafeProduct.update({
          where: { id: productId },
          data: {
            stockQuantity: totalVariantStock,
            status: totalVariantStock === 0 ? ProductStatus.OUT_OF_STOCK : ProductStatus.PUBLISHED,
          },
        });

        const invTx = await tx.cafeInventoryTransaction.create({
          data: {
            cafeId,
            productId,
            variantId: input.variantId,
            type: input.type || InventoryTransactionType.MANUAL_ADJUSTMENT,
            quantity: change,
            quantityBefore: variant.stockQuantity,
            quantityAfter: newQuantity,
            reason: input.notes ? `${reason} - ${sanitizePlainText(input.notes)}` : reason,
            createdByUserId: userId,
          },
        });

        return { product: variant.product, variant: updatedVariant, transaction: invTx };
      } else {
        const product = await tx.cafeProduct.findUnique({
          where: { id: productId },
        });
        if (!product || product.cafeId !== cafeId) {
          throw new AppError('Product not found', 404);
        }

        const newQuantity = product.stockQuantity + change;
        if (newQuantity < 0) {
          throw new AppError(
            `Adjustment would cause negative stock. Current stock: ${product.stockQuantity}, change: ${change}`,
            400
          );
        }

        const updatedProduct = await tx.cafeProduct.update({
          where: { id: productId },
          data: {
            stockQuantity: newQuantity,
            status: newQuantity === 0 ? ProductStatus.OUT_OF_STOCK : ProductStatus.PUBLISHED,
          },
        });

        const invTx = await tx.cafeInventoryTransaction.create({
          data: {
            cafeId,
            productId,
            type: input.type || InventoryTransactionType.MANUAL_ADJUSTMENT,
            quantity: change,
            quantityBefore: product.stockQuantity,
            quantityAfter: newQuantity,
            reason: input.notes ? `${reason} - ${sanitizePlainText(input.notes)}` : reason,
            createdByUserId: userId,
          },
        });

        return { product: updatedProduct, transaction: invTx };
      }
    });
  }

  async getInventoryTransactions(ownerUserId: string, cafeId: string, productId?: string, limit = 50) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    return prisma.cafeInventoryTransaction.findMany({
      where: {
        cafeId,
        ...(productId ? { productId } : {}),
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        variant: { select: { id: true, name: true, sku: true } },
        createdByUser: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
  }

  // =========================================================================
  // 4. PUBLIC CATALOG DISCOVERY & DETAILS
  // =========================================================================

  async getPublicProducts(filters: {
    cafeId?: string;
    categoryId?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    requiresShipping?: boolean;
    availableForPickup?: boolean;
    featured?: boolean;
    sortBy?: 'price_asc' | 'price_desc' | 'newest' | 'featured';
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(50, Math.max(1, filters.limit || 12));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeProductWhereInput = {
      status: ProductStatus.PUBLISHED,
      cafe: {
        status: 'PUBLISHED', // Only products from published cafes
      },
      ...(filters.cafeId ? { cafeId: filters.cafeId } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.featured !== undefined ? { featured: filters.featured } : {}),
      ...(filters.requiresShipping !== undefined ? { requiresShipping: filters.requiresShipping } : {}),
      ...(filters.availableForPickup !== undefined ? { availableForPickup: filters.availableForPickup } : {}),
      ...(filters.search ? {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { shortDescription: { contains: filters.search, mode: 'insensitive' } },
          { description: { contains: filters.search, mode: 'insensitive' } },
          { cafe: { name: { contains: filters.search, mode: 'insensitive' } } },
        ],
      } : {}),
      ...(filters.minPrice !== undefined || filters.maxPrice !== undefined ? {
        price: {
          ...(filters.minPrice !== undefined ? { gte: new Decimal(filters.minPrice) } : {}),
          ...(filters.maxPrice !== undefined ? { lte: new Decimal(filters.maxPrice) } : {}),
        },
      } : {}),
    };

    let orderBy: Prisma.CafeProductOrderByWithRelationInput = { createdAt: 'desc' };
    if (filters.sortBy === 'price_asc') orderBy = { price: 'asc' };
    else if (filters.sortBy === 'price_desc') orderBy = { price: 'desc' };
    else if (filters.sortBy === 'featured') orderBy = { featured: 'desc' };

    const [products, total] = await Promise.all([
      prisma.cafeProduct.findMany({
        where,
        include: {
          cafe: {
            select: {
              id: true,
              name: true,
              slug: true,
              city: true,
              address: true,
              ratingAverage: true,
              reviewCount: true,
            },
          },
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { where: { active: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.cafeProduct.count({ where }),
    ]);

    return {
      products: products.map((p) => ({
        id: p.id,
        cafeId: p.cafeId,
        cafe: p.cafe ? {
          ...p.cafe,
          rating: Number(p.cafe.ratingAverage),
        } : undefined,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        sku: p.sku,
        category: p.category,
        price: Number(p.price),
        compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
        currency: p.currency,
        stockQuantity: p.stockQuantity,
        lowStockThreshold: p.lowStockThreshold,
        status: p.status,
        featured: p.featured,
        requiresShipping: p.requiresShipping,
        availableForPickup: p.availableForPickup,
        weight: p.weightGrams ?? null,
        dimensions: p.dimensions,
        images: p.images.map((img) => ({
          id: img.id,
          imageUrl: img.url,
          url: img.url,
          isCover: img.isCover,
          altText: img.altText,
        })),
        variants: p.variants.map((v) => ({
          id: v.id,
          name: v.name,
          sku: v.sku,
          price: Number(v.price),
          stockQuantity: v.stockQuantity,
          inventoryQuantity: v.stockQuantity,
          attributes: v.attributes,
        })),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getPublicProductBySlug(slug: string, userId?: string) {
    const product = await prisma.cafeProduct.findFirst({
      where: {
        slug,
        status: { in: [ProductStatus.PUBLISHED, ProductStatus.OUT_OF_STOCK] },
        cafe: { status: 'PUBLISHED' },
      },
      include: {
        cafe: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            address: true,
            ratingAverage: true,
            reviewCount: true,
            phone: true,
            instagram: true,
            facebook: true,
          },
        },
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { where: { active: true } },
      },
    });

    if (!product) throw new AppError('Product not found', 404);

    // Record PRODUCT_VIEW analytics event
    void prisma.cafeAnalyticsEvent.create({
      data: {
        cafeId: product.cafeId,
        userId: userId || undefined,
        eventType: CafeAnalyticsEventType.PRODUCT_VIEW,
      },
    }).catch((err) => console.warn('[StoreService]: Failed to record view analytics:', err));

    const settings = await this.getStoreSettings(product.cafeId);

    return {
      id: product.id,
      cafeId: product.cafeId,
      cafe: product.cafe ? {
        ...product.cafe,
        rating: Number(product.cafe.ratingAverage),
        instagramUrl: product.cafe.instagram,
        facebookUrl: product.cafe.facebook,
      } : undefined,
      name: product.name,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      sku: product.sku,
      category: product.category,
      price: Number(product.price),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      currency: product.currency,
      stockQuantity: product.stockQuantity,
      status: product.status,
      featured: product.featured,
      requiresShipping: product.requiresShipping,
      availableForPickup: product.availableForPickup,
      weight: product.weightGrams ?? null,
      dimensions: product.dimensions,
      storeSettings: settings,
      images: product.images.map((img) => ({
        id: img.id,
        imageUrl: img.url,
        url: img.url,
        isCover: img.isCover,
        altText: img.altText,
      })),
      variants: product.variants.map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        price: Number(v.price),
        stockQuantity: v.stockQuantity,
        inventoryQuantity: v.stockQuantity,
        attributes: v.attributes,
      })),
    };
  }

  // =========================================================================
  // 5. SHOPPING CART (Server-Authoritative, Grouped by Cafe)
  // =========================================================================

  async getCart(userId: string) {
    let cart = await prisma.cafeCart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                cafe: {
                  select: { id: true, name: true, slug: true, city: true, address: true },
                },
                images: { where: { isCover: true }, take: 1 },
              },
            },
            variant: true,
          },
        },
      },
    });

    if (!cart) {
      cart = await prisma.cafeCart.create({
        data: { userId },
        include: { items: { include: { product: { include: { cafe: true, images: true } }, variant: true } } },
      });
    }

    // Server-side validation: group by cafe and check real price + availability
    const cafeGroupsMap = new Map<string, {
      cafeId: string;
      cafeName: string;
      cafeSlug: string;
      city?: string;
      items: Array<any>;
      subtotal: Decimal;
      requiresShipping: boolean;
      pickupAvailable: boolean;
      defaultShippingFee: number;
      freeShippingThreshold: number | null;
      shippingFee: number;
      estimatedTotal: number;
    }>();

    for (const item of cart.items) {
      const p = item.product;
      const v = item.variant;

      // Real server price
      const unitPrice = v ? new Decimal(v.price.toString()) : new Decimal(p.price.toString());
      const availableStock = v ? v.stockQuantity : p.stockQuantity;
      const isAvailable = p.status === ProductStatus.PUBLISHED && availableStock >= item.quantity;

      const itemTotal = unitPrice.times(item.quantity);

      if (!cafeGroupsMap.has(p.cafeId)) {
        const settings = await this.getStoreSettings(p.cafeId);
        cafeGroupsMap.set(p.cafeId, {
          cafeId: p.cafeId,
          cafeName: p.cafe.name,
          cafeSlug: p.cafe.slug,
          city: p.cafe.city || undefined,
          items: [],
          subtotal: new Decimal(0),
          requiresShipping: false,
          pickupAvailable: true,
          defaultShippingFee: settings.defaultShippingFee,
          freeShippingThreshold: settings.freeShippingThreshold,
          shippingFee: 0,
          estimatedTotal: 0,
          storeSettings: settings,
        } as any);
      }

      const group = cafeGroupsMap.get(p.cafeId)!;
      if (p.requiresShipping) group.requiresShipping = true;
      if (!p.availableForPickup) group.pickupAvailable = false;

      group.subtotal = group.subtotal.plus(itemTotal);
      group.items.push({
        id: item.id,
        productId: p.id,
        productName: p.name,
        productSlug: p.slug,
        coverImage: p.images[0]?.url || (p.images[0] as any)?.imageUrl || null,
        variantId: v ? v.id : null,
        variantName: v ? v.name : null,
        quantity: item.quantity,
        unitPrice: unitPrice.toNumber(),
        totalPrice: itemTotal.toNumber(),
        currency: p.currency,
        availableStock,
        isAvailable,
        requiresShipping: p.requiresShipping,
        availableForPickup: p.availableForPickup,
      });
    }

    // Compute shipping & grand totals for each cafe group
    const cafeGroups = Array.from(cafeGroupsMap.values()).map((g) => {
      const subtotalNum = g.subtotal.toNumber();
      let shippingFee = 0;
      if (g.requiresShipping) {
        if (g.freeShippingThreshold && subtotalNum >= g.freeShippingThreshold) {
          shippingFee = 0;
        } else {
          shippingFee = g.defaultShippingFee;
        }
      }
      return {
        ...g,
        subtotal: subtotalNum,
        shippingFee,
        estimatedTotal: subtotalNum + shippingFee,
      };
    });

    const overallTotalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);

    return {
      cartId: cart.id,
      totalItems: overallTotalItems,
      cafeGroups,
    };
  }

  async addToCart(
    userId: string,
    input: { productId: string; variantId?: string; quantity: number }
  ) {
    const qty = Math.max(1, Math.floor(input.quantity || 1));

    const product = await prisma.cafeProduct.findUnique({
      where: { id: input.productId },
      include: { variants: true },
    });

    if (!product || product.status !== ProductStatus.PUBLISHED) {
      throw new AppError('Product is not available for purchase', 400);
    }

    let availableStock = product.stockQuantity;
    if (input.variantId) {
      const variant = product.variants.find((v) => v.id === input.variantId);
      if (!variant || !variant.active) {
        throw new AppError('Selected product variant is not available', 400);
      }
      availableStock = variant.stockQuantity;
    }

    if (availableStock < qty) {
      throw new AppError(`Only ${availableStock} units available in stock`, 400);
    }

    let cart = await prisma.cafeCart.findUnique({ where: { userId } });
    if (!cart) {
      cart = await prisma.cafeCart.create({ data: { userId } });
    }

    // Check existing item
    const existingItem = await prisma.cafeCartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: input.productId,
        variantId: input.variantId || null,
      },
    });

    if (existingItem) {
      const newQty = existingItem.quantity + qty;
      if (newQty > availableStock) {
        throw new AppError(`Cannot add more than available stock (${availableStock})`, 400);
      }
      await prisma.cafeCartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    } else {
      await prisma.cafeCartItem.create({
        data: {
          cartId: cart.id,
          productId: input.productId,
          variantId: input.variantId || null,
          quantity: qty,
        },
      });
    }

    return this.getCart(userId);
  }

  async updateCartItemQuantity(userId: string, cartItemId: string, quantity: number) {
    const item = await prisma.cafeCartItem.findUnique({
      where: { id: cartItemId },
      include: {
        cart: true,
        product: true,
        variant: true,
      },
    });

    if (!item || item.cart.userId !== userId) {
      throw new AppError('Cart item not found', 404);
    }

    if (quantity <= 0) {
      await prisma.cafeCartItem.delete({ where: { id: cartItemId } });
      return this.getCart(userId);
    }

    const availableStock = item.variant ? item.variant.stockQuantity : item.product.stockQuantity;
    if (quantity > availableStock) {
      throw new AppError(`Only ${availableStock} units available in stock`, 400);
    }

    await prisma.cafeCartItem.update({
      where: { id: cartItemId },
      data: { quantity },
    });

    return this.getCart(userId);
  }

  async removeCartItem(userId: string, cartItemId: string) {
    const item = await prisma.cafeCartItem.findUnique({
      where: { id: cartItemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new AppError('Cart item not found', 404);
    }

    await prisma.cafeCartItem.delete({ where: { id: cartItemId } });
    return this.getCart(userId);
  }

  // =========================================================================
  // 6. ORDER CREATION & CHECKOUT (Atomic stock reservation)
  // =========================================================================

  async checkoutOrder(
    userId: string,
    input: {
      cafeId: string;
      fulfillmentMethod: FulfillmentMethod | string;
      shippingAddress?: {
        recipientName: string;
        phone: string;
        addressLine1: string;
        addressLine2?: string;
        city: string;
        postalCode?: string;
        notes?: string;
      };
      paymentMethod: OrderPaymentMethod | string;
      giftCardCode?: string;
      customerNotes?: string;
      idempotencyKey?: string;
    }
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const cafe = await prisma.cafe.findUnique({
      where: { id: input.cafeId },
      include: { owner: true },
    });
    if (!cafe) throw new AppError('Cafe not found', 404);

    // Normalize legacy/alias enum strings if passed
    const fulfillmentMethod: FulfillmentMethod =
      input.fulfillmentMethod === 'PICKUP'
        ? FulfillmentMethod.CAFE_PICKUP
        : input.fulfillmentMethod === 'DELIVERY'
        ? FulfillmentMethod.LOCAL_DELIVERY
        : (input.fulfillmentMethod as FulfillmentMethod);

    const paymentMethod: OrderPaymentMethod =
      input.paymentMethod === 'GCASH'
        ? OrderPaymentMethod.GCASH_QR_MANUAL
        : input.paymentMethod === 'BANK_TRANSFER'
        ? OrderPaymentMethod.BANK_TRANSFER_VERIFIED
        : input.paymentMethod === 'CASH_ON_PICKUP'
        ? OrderPaymentMethod.MANUAL_OVER_THE_COUNTER
        : input.paymentMethod === 'CARD'
        ? OrderPaymentMethod.PROVIDER_CHECKOUT
        : (input.paymentMethod as OrderPaymentMethod);

    const storeSettings = await this.getStoreSettings(input.cafeId);
    if (!storeSettings.storeEnabled) {
      throw new AppError(`The online store for ${cafe.name} is currently paused`, 400);
    }

    if (fulfillmentMethod === FulfillmentMethod.CAFE_PICKUP && !storeSettings.pickupEnabled) {
      throw new AppError('Pickup is not currently offered by this cafe', 400);
    }
    if (
      (fulfillmentMethod === FulfillmentMethod.SHIPPING || fulfillmentMethod === FulfillmentMethod.LOCAL_DELIVERY) &&
      !storeSettings.shippingEnabled
    ) {
      throw new AppError('Shipping and delivery are not currently offered by this cafe', 400);
    }

    // Validate shipping address if shipping/delivery is chosen
    if (fulfillmentMethod !== FulfillmentMethod.CAFE_PICKUP) {
      if (!input.shippingAddress?.recipientName || !input.shippingAddress?.phone || !input.shippingAddress?.addressLine1 || !input.shippingAddress?.city) {
        throw new AppError('Recipient name, phone number, address line, and city are required for delivery/shipping', 400);
      }
    }

    // Get cart items for this specific cafe
    const cart = await prisma.cafeCart.findUnique({
      where: { userId },
      include: {
        items: {
          where: { product: { cafeId: input.cafeId } },
          include: { product: true, variant: true },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new AppError('No items in your cart for this cafe', 400);
    }

    // Execute atomic checkout transaction
    return prisma.$transaction(async (tx) => {
      // 1. Check idempotency if provided
      if (input.idempotencyKey) {
        const existingOrder = await tx.cafeOrder.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: {
            items: true,
            statusHistory: { orderBy: { createdAt: 'desc' } },
            payments: true,
          },
        });
        if (existingOrder) {
          return { order: existingOrder, isDuplicate: true };
        }
      }

      // 2. Validate and lock stock for each item
      let calculatedSubtotal = new Decimal(0);
      const orderItemsToCreate: Array<{
        productId: string;
        variantId: string | null;
        productName: string;
        variantName: string | null;
        productSku: string | null;
        unitPrice: Decimal;
        quantity: number;
        lineTotal: Decimal;
        currency: string;
      }> = [];

      for (const item of cart.items) {
        if (item.variantId) {
          // Lock variant row
          const lockedVariant = await tx.cafeProductVariant.findUnique({
            where: { id: item.variantId },
            include: { product: true },
          });

          if (!lockedVariant || !lockedVariant.active) {
            throw new AppError(`Variant "${item.variant?.name || 'Selected'}" is no longer available`, 400);
          }

          if (lockedVariant.stockQuantity < item.quantity) {
            throw new AppError(
              `Insufficient stock for "${lockedVariant.product.name} (${lockedVariant.name})". Only ${lockedVariant.stockQuantity} available.`,
              400
            );
          }

          const price = new Decimal(lockedVariant.price.toString());
          const lineTotal = price.times(item.quantity);
          calculatedSubtotal = calculatedSubtotal.plus(lineTotal);

          // Deduct / reserve inventory
          const newQty = lockedVariant.stockQuantity - item.quantity;
          await tx.cafeProductVariant.update({
            where: { id: lockedVariant.id },
            data: { stockQuantity: newQty },
          });

          // Update parent product total stock
          const remainingProductStock = Math.max(0, lockedVariant.product.stockQuantity - item.quantity);
          await tx.cafeProduct.update({
            where: { id: lockedVariant.productId },
            data: {
              stockQuantity: remainingProductStock,
              status: remainingProductStock === 0 ? ProductStatus.OUT_OF_STOCK : ProductStatus.PUBLISHED,
            },
          });

          // Log inventory transaction
          await tx.cafeInventoryTransaction.create({
            data: {
              cafeId: input.cafeId,
              productId: lockedVariant.productId,
              variantId: lockedVariant.id,
              type: InventoryTransactionType.ORDER_RESERVED,
              quantity: -item.quantity,
              quantityBefore: lockedVariant.stockQuantity,
              quantityAfter: newQty,
              reason: `Stock reserved for online order checkout`,
              createdByUserId: userId,
            },
          });

          orderItemsToCreate.push({
            productId: lockedVariant.productId,
            variantId: lockedVariant.id,
            productName: lockedVariant.product.name,
            variantName: lockedVariant.name,
            productSku: lockedVariant.sku,
            unitPrice: price,
            quantity: item.quantity,
            lineTotal,
            currency: 'PHP',
          });
        } else {
          // Base product
          const lockedProduct = await tx.cafeProduct.findUnique({
            where: { id: item.productId },
          });

          if (!lockedProduct || lockedProduct.status !== ProductStatus.PUBLISHED) {
            throw new AppError(`Product "${item.product.name}" is no longer published or available`, 400);
          }

          if (lockedProduct.stockQuantity < item.quantity) {
            throw new AppError(
              `Insufficient stock for "${lockedProduct.name}". Only ${lockedProduct.stockQuantity} available.`,
              400
            );
          }

          const price = new Decimal(lockedProduct.price.toString());
          const lineTotal = price.times(item.quantity);
          calculatedSubtotal = calculatedSubtotal.plus(lineTotal);

          const newQty = lockedProduct.stockQuantity - item.quantity;
          await tx.cafeProduct.update({
            where: { id: lockedProduct.id },
            data: {
              stockQuantity: newQty,
              status: newQty === 0 ? ProductStatus.OUT_OF_STOCK : ProductStatus.PUBLISHED,
            },
          });

          await tx.cafeInventoryTransaction.create({
            data: {
              cafeId: input.cafeId,
              productId: lockedProduct.id,
              type: InventoryTransactionType.ORDER_RESERVED,
              quantity: -item.quantity,
              quantityBefore: lockedProduct.stockQuantity,
              quantityAfter: newQty,
              reason: `Stock reserved for online order checkout`,
              createdByUserId: userId,
            },
          });

          orderItemsToCreate.push({
            productId: lockedProduct.id,
            variantId: null,
            productName: lockedProduct.name,
            variantName: null,
            productSku: lockedProduct.sku,
            unitPrice: price,
            quantity: item.quantity,
            lineTotal,
            currency: 'PHP',
          });
        }
      }

      // Check min order amount if configured
      if (storeSettings.minOrderAmount && calculatedSubtotal.lessThan(storeSettings.minOrderAmount)) {
        throw new AppError(`Minimum order amount for this cafe is ₱${storeSettings.minOrderAmount.toFixed(2)}`, 400);
      }

      // 3. Compute shipping fee
      let shippingFee = new Decimal(0);
      if (fulfillmentMethod !== FulfillmentMethod.CAFE_PICKUP) {
        if (storeSettings.freeShippingThreshold && calculatedSubtotal.greaterThanOrEqualTo(storeSettings.freeShippingThreshold)) {
          shippingFee = new Decimal(0);
        } else {
          shippingFee = new Decimal(storeSettings.defaultShippingFee.toString());
        }
      }

      let discountAmount = new Decimal(0);
      let giftCardDeduction = new Decimal(0);
      let giftCardRecordId: string | null = null;

      // 4. If Gift Card redemption is requested, validate & execute deduction atomically
      if (paymentMethod === OrderPaymentMethod.GIFT_CARD && input.giftCardCode) {
        const rawCode = input.giftCardCode.trim().toUpperCase();
        const codeHash = hashGiftCardCode(rawCode);

        const card = await tx.cafeGiftCard.findUnique({
          where: { codeHash },
        });

        if (!card) throw new AppError('Gift card not found or invalid code', 404);
        if (card.cafeId !== input.cafeId) {
          throw new AppError('This gift card belongs to a different cafe', 400);
        }
        if (card.status !== GiftCardStatus.ACTIVE && card.status !== GiftCardStatus.PARTIALLY_REDEEMED) {
          throw new AppError('Gift card is not active or has already been used', 400);
        }
        if (card.expiresAt && new Date() > card.expiresAt) {
          throw new AppError('This gift card has expired', 400);
        }

        const totalPayableBeforeCard = calculatedSubtotal.plus(shippingFee);
        const cardBalance = new Decimal(card.currentBalance.toString());

        if (cardBalance.lessThan(totalPayableBeforeCard)) {
          throw new AppError(
            `Gift card balance (₱${cardBalance.toFixed(2)}) is insufficient for total amount (₱${totalPayableBeforeCard.toFixed(2)})`,
            400
          );
        }

        giftCardDeduction = totalPayableBeforeCard;
        const remainingCardBalance = cardBalance.minus(giftCardDeduction);

        await tx.cafeGiftCard.update({
          where: { id: card.id },
          data: {
            currentBalance: remainingCardBalance,
            status: remainingCardBalance.isZero() ? GiftCardStatus.FULLY_REDEEMED : GiftCardStatus.PARTIALLY_REDEEMED,
          },
        });

        giftCardRecordId = card.id;

        // Create transaction entry on gift card ledger
        await tx.cafeGiftCardTransaction.create({
          data: {
            giftCardId: card.id,
            type: GiftCardTransactionType.REDEMPTION,
            amount: giftCardDeduction.negated(),
            balanceAfter: remainingCardBalance,
            currency: 'PHP',
            referenceType: 'STORE_ONLINE_ORDER',
            description: `Online store checkout redemption for cafe ${cafe.name}`,
            createdByUserId: userId,
          },
        });
      }

      const totalAmount = calculatedSubtotal.plus(shippingFee).minus(discountAmount);

      // Determine initial order and payment status
      let initialOrderStatus: CafeOrderStatus = CafeOrderStatus.PENDING_PAYMENT;
      let initialPaymentStatus: OrderPaymentStatus = OrderPaymentStatus.PENDING;

      if (paymentMethod === OrderPaymentMethod.GIFT_CARD) {
        initialOrderStatus = CafeOrderStatus.PAYMENT_CONFIRMED;
        initialPaymentStatus = OrderPaymentStatus.PAID;
      } else if (paymentMethod === OrderPaymentMethod.MANUAL_OVER_THE_COUNTER) {
        initialOrderStatus = CafeOrderStatus.PAYMENT_CONFIRMED;
        initialPaymentStatus = OrderPaymentStatus.PENDING;
      }

      const orderNumber = generateOrderNumber();
      const formattedAddress = input.shippingAddress
        ? [input.shippingAddress.addressLine1, input.shippingAddress.addressLine2]
            .filter(Boolean)
            .map((part) => sanitizePlainText(part!))
            .join(', ')
        : null;

      // 5. Create Order
      const order = await tx.cafeOrder.create({
        data: {
          orderNumber,
          cafeId: input.cafeId,
          userId,
          status: initialOrderStatus,
          fulfillmentMethod,
          paymentStatus: initialPaymentStatus,
          paymentMethod,
          subtotal: calculatedSubtotal,
          shippingFee,
          discountAmount,
          totalAmount,
          currency: 'PHP',
          customerName: input.shippingAddress?.recipientName
            ? sanitizePlainText(input.shippingAddress.recipientName)
            : user.name,
          customerEmail: user.email,
          customerPhone: input.shippingAddress?.phone ? sanitizePlain(input.shippingAddress.phone) : null,
          shippingAddress: formattedAddress,
          shippingCity: input.shippingAddress?.city ? sanitizePlainText(input.shippingAddress.city) : null,
          shippingPostalCode: input.shippingAddress?.postalCode ? sanitizePlain(input.shippingAddress.postalCode) : null,
          customerNote: input.customerNotes ? sanitizePlainText(input.customerNotes) : null,
          paidAt: initialPaymentStatus === OrderPaymentStatus.PAID ? new Date() : null,
          idempotencyKey: input.idempotencyKey || undefined,
        },
      });

      // 6. Create Order Items
      for (const itemData of orderItemsToCreate) {
        await tx.cafeOrderItem.create({
          data: {
            orderId: order.id,
            ...itemData,
          },
        });
      }

      // 7. Initial status history
      await tx.cafeOrderStatusHistory.create({
        data: {
          orderId: order.id,
          toStatus: initialOrderStatus,
          notes: `Order created via ${paymentMethod} (${fulfillmentMethod})`,
          changedByUserId: userId,
        },
      });

      // 8. Payment record
      await tx.cafeOrderPayment.create({
        data: {
          orderId: order.id,
          amount: totalAmount,
          currency: 'PHP',
          paymentMethod,
          status: initialPaymentStatus,
          giftCardId: giftCardRecordId || undefined,
          confirmedAt: initialPaymentStatus === OrderPaymentStatus.PAID ? new Date() : null,
          customerNotes: input.customerNotes ? sanitizePlainText(input.customerNotes) : null,
        },
      });

      // 9. Remove purchased items from cart
      await tx.cafeCartItem.deleteMany({
        where: {
          cartId: cart.id,
          product: { cafeId: input.cafeId },
        },
      });

      // 10. Record Analytics Event
      await tx.cafeAnalyticsEvent.create({
        data: {
          cafeId: input.cafeId,
          userId,
          eventType: CafeAnalyticsEventType.PRODUCT_ORDERED,
        },
      });

      return { order };
    });
  }

  // =========================================================================
  // 7. ORDER FULFILLMENT & LIFECYCLE (State Machine)
  // =========================================================================

  async updateOrderStatus(
    userId: string,
    orderId: string,
    input: {
      status: CafeOrderStatus | string;
      trackingNumber?: string;
      shippingCarrier?: string;
      fulfillmentNotes?: string;
      cancelReason?: string;
    },
    options?: { skipOwnerCheck?: boolean }
  ) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: true,
        items: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });

    if (!order) throw new AppError('Order not found', 404);

    if (!options?.skipOwnerCheck) {
      await this.verifyOwnerAccess(userId, order.cafeId);
    }

    const oldStatus = order.status;
    const targetStatus: CafeOrderStatus =
      input.status === 'CONFIRMED'
        ? CafeOrderStatus.PAYMENT_CONFIRMED
        : input.status === 'PREPARING'
        ? CafeOrderStatus.PROCESSING
        : (input.status as CafeOrderStatus);

    // Validate state machine transitions
    if (oldStatus === targetStatus) return order;

    if (oldStatus === CafeOrderStatus.CANCELLED) {
      throw new AppError('Cannot update status of an already cancelled order', 400);
    }
    if (oldStatus === CafeOrderStatus.COMPLETED && targetStatus !== CafeOrderStatus.REFUNDED) {
      throw new AppError('Cannot alter status of a completed order except for refunding', 400);
    }

    return prisma.$transaction(async (tx) => {
      const updateData: Prisma.CafeOrderUpdateInput = {
        status: targetStatus,
        processedBy: { connect: { id: userId } },
        statusHistory: {
          create: {
            fromStatus: oldStatus,
            toStatus: targetStatus,
            notes: input.fulfillmentNotes ? sanitizePlainText(input.fulfillmentNotes) : undefined,
            changedByUserId: userId,
          },
        },
      };

      if (input.trackingNumber) updateData.trackingNumber = sanitizePlain(input.trackingNumber);
      if (input.shippingCarrier) updateData.carrierName = sanitizePlainText(input.shippingCarrier);
      if (input.cancelReason) updateData.cancelReason = sanitizePlainText(input.cancelReason);

      if (targetStatus === CafeOrderStatus.PAYMENT_CONFIRMED && !order.paidAt) {
        updateData.paidAt = new Date();
      }
      if (targetStatus === CafeOrderStatus.PROCESSING && !order.processedAt) {
        updateData.processedAt = new Date();
      }
      if ((targetStatus === CafeOrderStatus.READY_FOR_PICKUP || targetStatus === CafeOrderStatus.READY_TO_SHIP) && !order.readyAt) {
        updateData.readyAt = new Date();
      }
      if (targetStatus === CafeOrderStatus.SHIPPED) {
        updateData.shippedAt = new Date();
      }
      if (targetStatus === CafeOrderStatus.COMPLETED) {
        updateData.completedAt = new Date();
      }
      if (targetStatus === CafeOrderStatus.CANCELLED) {
        updateData.cancelledAt = new Date();
      }

      // If cancelling: release reserved inventory back into stock!
      if (targetStatus === CafeOrderStatus.CANCELLED) {
        for (const item of order.items) {
          if (item.variantId) {
            const v = await tx.cafeProductVariant.findUnique({ where: { id: item.variantId } });
            if (v) {
              const newQty = v.stockQuantity + item.quantity;
              await tx.cafeProductVariant.update({
                where: { id: v.id },
                data: { stockQuantity: newQty },
              });
              await tx.cafeProduct.update({
                where: { id: item.productId },
                data: { stockQuantity: { increment: item.quantity }, status: ProductStatus.PUBLISHED },
              });
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: order.cafeId,
                  productId: item.productId,
                  variantId: item.variantId,
                  type: InventoryTransactionType.ORDER_RELEASED,
                  quantity: item.quantity,
                  quantityBefore: v.stockQuantity,
                  quantityAfter: newQty,
                  reason: `Inventory released due to order cancellation (${order.orderNumber})`,
                  createdByUserId: userId,
                },
              });
            }
          } else {
            const p = await tx.cafeProduct.findUnique({ where: { id: item.productId } });
            if (p) {
              const newQty = p.stockQuantity + item.quantity;
              await tx.cafeProduct.update({
                where: { id: p.id },
                data: { stockQuantity: newQty, status: ProductStatus.PUBLISHED },
              });
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: order.cafeId,
                  productId: item.productId,
                  type: InventoryTransactionType.ORDER_RELEASED,
                  quantity: item.quantity,
                  quantityBefore: p.stockQuantity,
                  quantityAfter: newQty,
                  reason: `Inventory released due to order cancellation (${order.orderNumber})`,
                  createdByUserId: userId,
                },
              });
            }
          }
        }
      }

      // If completed: record ORDER_FULFILLED in inventory transactions
      if (targetStatus === CafeOrderStatus.COMPLETED) {
        for (const item of order.items) {
          await tx.cafeInventoryTransaction.create({
            data: {
              cafeId: order.cafeId,
              productId: item.productId,
              variantId: item.variantId,
              type: InventoryTransactionType.ORDER_FULFILLED,
              quantity: 0,
              quantityBefore: 0,
              quantityAfter: 0,
              reason: `Order ${order.orderNumber} successfully fulfilled`,
              createdByUserId: userId,
            },
          });
        }

        // Award Stage 43 Loyalty points if the cafe has an active loyalty program
        try {
          const program = await tx.cafeLoyaltyProgram.findUnique({
            where: { cafeId: order.cafeId },
          });

          if (program && program.status === LoyaltyProgramStatus.ACTIVE && order.userId) {
            // Check or create customer loyalty account
            let account = await tx.cafeLoyaltyAccount.findUnique({
              where: { programId_userId: { programId: program.id, userId: order.userId } },
            });

            if (!account) {
              account = await tx.cafeLoyaltyAccount.create({
                data: {
                  programId: program.id,
                  userId: order.userId,
                  pointsBalance: 0,
                  lifetimePointsEarned: 0,
                  lifetimePointsRedeemed: 0,
                },
              });
            }

            // Award 1 point per ₱20 of store purchase
            const pointsToAward = Math.max(1, Math.floor(Number(order.totalAmount) / 20));
            if (pointsToAward > 0) {
              await LoyaltyService.recordLedgerTransaction(
                {
                  accountId: account.id,
                  type: 'EARN',
                  points: pointsToAward,
                  description: `Earned from store order #${order.orderNumber} (₱${Number(order.totalAmount).toFixed(2)})`,
                  referenceType: 'STORE_ORDER',
                  referenceId: order.id,
                  createdByUserId: userId,
                },
                tx
              );
            }
          }
        } catch (loyaltyErr) {
          console.warn('[StoreService]: Loyalty points award notice:', loyaltyErr);
        }
      }

      const updated = await tx.cafeOrder.update({
        where: { id: orderId },
        data: updateData,
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'desc' } },
          payments: true,
        },
      });

      return updated;
    });
  }

  async verifyPaymentProof(
    ownerUserId: string,
    orderId: string,
    input: { approved: boolean; notes?: string }
  ) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) throw new AppError('Order not found', 404);

    await this.verifyOwnerAccess(ownerUserId, order.cafeId);

    const latestPayment = order.payments[0];
    if (!latestPayment) throw new AppError('No payment record found', 404);

    return prisma.$transaction(async (tx) => {
      if (input.approved) {
        await tx.cafeOrderPayment.update({
          where: { id: latestPayment.id },
          data: {
            status: OrderPaymentStatus.PAID,
            confirmedAt: new Date(),
            confirmedByUserId: ownerUserId,
          },
        });

        await tx.cafeOrder.update({
          where: { id: orderId },
          data: {
            paymentStatus: OrderPaymentStatus.PAID,
            status: CafeOrderStatus.PAYMENT_CONFIRMED,
            paidAt: new Date(),
            ownerNotes: input.notes ? sanitizePlainText(input.notes) : undefined,
            statusHistory: {
              create: {
                fromStatus: order.status,
                toStatus: CafeOrderStatus.PAYMENT_CONFIRMED,
                notes: input.notes
                  ? `Payment verified by cafe management: ${sanitizePlainText(input.notes)}`
                  : 'Payment verified and order confirmed by cafe management',
                changedByUserId: ownerUserId,
              },
            },
          },
        });
      } else {
        await tx.cafeOrderPayment.update({
          where: { id: latestPayment.id },
          data: {
            status: OrderPaymentStatus.FAILED,
            failureReason: input.notes ? sanitizePlainText(input.notes) : 'Payment proof rejected by cafe management',
          },
        });

        await tx.cafeOrder.update({
          where: { id: orderId },
          data: {
            paymentStatus: OrderPaymentStatus.FAILED,
            ownerNotes: input.notes ? sanitizePlainText(input.notes) : undefined,
            statusHistory: {
              create: {
                fromStatus: order.status,
                toStatus: order.status,
                notes: `Payment proof rejected: ${input.notes || 'Please resubmit valid proof'}`,
                changedByUserId: ownerUserId,
              },
            },
          },
        });
      }

      return tx.cafeOrder.findUnique({
        where: { id: orderId },
        include: { items: true, payments: true, statusHistory: { orderBy: { createdAt: 'desc' } } },
      });
    });
  }

  // =========================================================================
  // 8. CUSTOMER ORDERS & TRACKING
  // =========================================================================

  async getCustomerOrders(userId: string, filters?: { status?: CafeOrderStatus; page?: number; limit?: number }) {
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeOrderWhereInput = {
      userId,
      ...(filters?.status ? { status: filters.status } : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.cafeOrder.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true, phone: true } },
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeOrder.count({ where }),
    ]);

    return {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        cafe: o.cafe,
        status: o.status,
        fulfillmentMethod: o.fulfillmentMethod,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        subtotal: Number(o.subtotal),
        shippingFee: Number(o.shippingFee),
        discountAmount: Number(o.discountAmount),
        totalAmount: Number(o.totalAmount),
        currency: o.currency,
        trackingNumber: o.trackingNumber,
        shippingCarrier: o.carrierName,
        itemsCount: o.items.reduce((sum, item) => sum + item.quantity, 0),
        items: o.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          variantName: it.variantName,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          totalPrice: Number(it.lineTotal),
        })),
        createdAt: o.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getCustomerOrderDetails(userId: string, orderId: string) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            address: true,
            phone: true,
            storeSettings: { select: { pickupInstructions: true } },
          },
        },
        items: {
          include: {
            product: { select: { id: true, name: true, slug: true, images: { where: { isCover: true }, take: 1 } } },
          },
        },
        payments: { orderBy: { createdAt: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!order) throw new AppError('Order not found', 404);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (order.userId !== userId && user?.role !== Role.ADMIN) {
      throw new AppError('Not authorized to view this order', 403);
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      cafe: order.cafe ? {
        id: order.cafe.id,
        name: order.cafe.name,
        slug: order.cafe.slug,
        city: order.cafe.city,
        address: order.cafe.address,
        phone: order.cafe.phone,
      } : undefined,
      status: order.status,
      fulfillmentMethod: order.fulfillmentMethod,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      subtotal: Number(order.subtotal),
      shippingFee: Number(order.shippingFee),
      discountAmount: Number(order.discountAmount),
      totalAmount: Number(order.totalAmount),
      currency: order.currency,
      shippingRecipient: order.customerName,
      shippingPhone: order.customerPhone,
      shippingAddressLine1: order.shippingAddress,
      shippingAddressLine2: null,
      shippingCity: order.shippingCity,
      shippingPostalCode: order.shippingPostalCode,
      pickupInstructions: order.cafe?.storeSettings?.pickupInstructions || null,
      customerNotes: order.customerNote,
      trackingNumber: order.trackingNumber,
      shippingCarrier: order.carrierName,
      createdAt: order.createdAt,
      confirmedAt: order.paidAt || order.processedAt,
      shippedAt: order.shippedAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
      cancelReason: order.cancelReason,
      items: order.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        productSlug: it.product?.slug,
        coverImage: it.product?.images[0]?.url || (it.product?.images[0] as any)?.imageUrl || null,
        variantName: it.variantName,
        sku: it.productSku,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.lineTotal),
      })),
      payments: order.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        currency: p.currency,
        paymentMethod: p.paymentMethod,
        status: p.status,
        providerReference: p.providerReference,
        paymentProofUrl: p.paymentProofUrl,
        customerNotes: p.customerNotes,
        confirmedAt: p.confirmedAt,
        failureReason: p.failureReason,
        createdAt: p.createdAt,
      })),
      statusHistory: order.statusHistory.map((sh) => ({
        id: sh.id,
        status: sh.toStatus,
        notes: sh.notes,
        createdAt: sh.createdAt,
      })),
    };
  }

  async submitPaymentProof(
    userId: string,
    orderId: string,
    input: { paymentProofUrl: string; providerReference?: string; notes?: string }
  ) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });

    if (!order) throw new AppError('Order not found', 404);
    if (order.userId !== userId) throw new AppError('Not authorized', 403);

    const latestPayment = order.payments[0];
    if (!latestPayment) throw new AppError('No payment entry found', 404);

    return prisma.$transaction(async (tx) => {
      await tx.cafeOrderPayment.update({
        where: { id: latestPayment.id },
        data: {
          paymentProofUrl: input.paymentProofUrl,
          providerReference: input.providerReference ? sanitizePlain(input.providerReference) : undefined,
          customerNotes: input.notes ? sanitizePlainText(input.notes) : undefined,
          status: OrderPaymentStatus.PENDING,
        },
      });

      await tx.cafeOrder.update({
        where: { id: orderId },
        data: {
          status: CafeOrderStatus.PENDING_PAYMENT,
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: CafeOrderStatus.PENDING_PAYMENT,
              notes: 'Customer submitted payment receipt proof for verification',
              changedByUserId: userId,
            },
          },
        },
      });

      return { success: true };
    });
  }

  async cancelCustomerOrder(userId: string, orderId: string, reason?: string) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) throw new AppError('Order not found', 404);
    if (order.userId !== userId) throw new AppError('Not authorized', 403);

    // Customer can only cancel if not yet preparing or shipped
    if (order.status !== CafeOrderStatus.PENDING_PAYMENT && order.status !== CafeOrderStatus.PAYMENT_CONFIRMED) {
      throw new AppError('Cannot cancel an order that is already being prepared or has shipped', 400);
    }

    const cancelReason = reason ? sanitizePlainText(reason) : 'Cancelled by customer';

    return this.updateOrderStatus(
      userId,
      orderId,
      {
        status: CafeOrderStatus.CANCELLED,
        cancelReason,
      },
      { skipOwnerCheck: true }
    );
  }

  // =========================================================================
  // 9. OWNER STORE DASHBOARD & ANALYTICS
  // =========================================================================

  async getOwnerProducts(ownerUserId: string, cafeId: string) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const products = await prisma.cafeProduct.findMany({
      where: { cafeId, status: { not: ProductStatus.ARCHIVED } },
      include: {
        cafe: {
          select: { id: true, name: true, slug: true, city: true },
        },
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      products: products.map((p) => ({
        id: p.id,
        cafeId: p.cafeId,
        cafe: p.cafe,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        sku: p.sku,
        categoryId: p.categoryId,
        category: p.category,
        price: Number(p.price),
        compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
        currency: p.currency,
        stockQuantity: p.stockQuantity,
        lowStockThreshold: p.lowStockThreshold,
        status: p.status,
        featured: p.featured,
        requiresShipping: p.requiresShipping,
        availableForPickup: p.availableForPickup,
        weight: p.weightGrams ?? null,
        dimensions: p.dimensions,
        trackInventory: p.trackInventory,
        images: p.images.map((img) => ({
          id: img.id,
          imageUrl: img.url,
          url: img.url,
          isCover: img.isCover,
          altText: img.altText,
          sortOrder: img.sortOrder,
        })),
        variants: p.variants.map((v) => ({
          id: v.id,
          name: v.name,
          sku: v.sku,
          price: Number(v.price),
          compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
          stockQuantity: v.stockQuantity,
          inventoryQuantity: v.stockQuantity,
          attributes: v.attributes,
          active: v.active,
          sortOrder: v.sortOrder,
        })),
      })),
      total: products.length,
    };
  }

  async getOwnerOrders(
    ownerUserId: string,
    cafeId: string,
    filters?: {
      status?: CafeOrderStatus;
      paymentStatus?: OrderPaymentStatus;
      fulfillmentMethod?: FulfillmentMethod;
      search?: string;
      page?: number;
      limit?: number;
    }
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeOrderWhereInput = {
      cafeId,
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
      ...(filters?.fulfillmentMethod ? { fulfillmentMethod: filters.fulfillmentMethod } : {}),
      ...(filters?.search ? {
        OR: [
          { orderNumber: { contains: filters.search, mode: 'insensitive' } },
          { customerName: { contains: filters.search, mode: 'insensitive' } },
          { customerEmail: { contains: filters.search, mode: 'insensitive' } },
          { user: { name: { contains: filters.search, mode: 'insensitive' } } },
          { user: { email: { contains: filters.search, mode: 'insensitive' } } },
        ],
      } : {}),
    };

    const [orders, total, pendingPaymentCount, pendingFulfillmentCount] = await Promise.all([
      prisma.cafeOrder.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeOrder.count({ where }),
      prisma.cafeOrder.count({ where: { cafeId, status: CafeOrderStatus.PENDING_PAYMENT } }),
      prisma.cafeOrder.count({
        where: { cafeId, status: { in: [CafeOrderStatus.PAYMENT_CONFIRMED, CafeOrderStatus.PROCESSING] } },
      }),
    ]);

    return {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customer: o.user || {
          id: o.userId || '',
          name: o.customerName,
          email: o.customerEmail,
        },
        status: o.status,
        fulfillmentMethod: o.fulfillmentMethod,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        subtotal: Number(o.subtotal),
        shippingFee: Number(o.shippingFee),
        totalAmount: Number(o.totalAmount),
        currency: o.currency,
        shippingRecipient: o.customerName,
        shippingPhone: o.customerPhone,
        shippingAddressLine1: o.shippingAddress,
        shippingAddressLine2: null,
        shippingCity: o.shippingCity,
        shippingPostalCode: o.shippingPostalCode,
        customerNotes: o.customerNote,
        trackingNumber: o.trackingNumber,
        shippingCarrier: o.carrierName,
        itemsCount: o.items.reduce((sum, item) => sum + item.quantity, 0),
        items: o.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          variantName: it.variantName,
          sku: it.productSku,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          totalPrice: Number(it.lineTotal),
        })),
        latestPayment: o.payments[0] ? {
          id: o.payments[0].id,
          amount: Number(o.payments[0].amount),
          currency: o.payments[0].currency,
          paymentMethod: o.payments[0].paymentMethod,
          status: o.payments[0].status,
          paymentProofUrl: o.payments[0].paymentProofUrl,
          providerReference: o.payments[0].providerReference,
          customerNotes: o.payments[0].customerNotes,
          createdAt: o.payments[0].createdAt,
        } : null,
        createdAt: o.createdAt,
      })),
      total,
      pendingPaymentCount,
      pendingFulfillmentCount,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getOwnerStoreAnalytics(ownerUserId: string, cafeId: string) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const [orders, products, inventorySummary] = await Promise.all([
      prisma.cafeOrder.findMany({
        where: { cafeId },
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          fulfillmentMethod: true,
          totalAmount: true,
          subtotal: true,
          createdAt: true,
        },
      }),
      prisma.cafeProduct.findMany({
        where: { cafeId },
        select: {
          id: true,
          name: true,
          stockQuantity: true,
          lowStockThreshold: true,
          status: true,
        },
      }),
      prisma.cafeInventoryTransaction.findMany({
        where: { cafeId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          product: { select: { name: true } },
          createdByUser: { select: { name: true } },
        },
      }),
    ]);

    let totalGrossSales = new Decimal(0);
    let completedOrdersCount = 0;
    let pendingOrdersCount = 0;
    let cancelledOrdersCount = 0;
    let pickupCount = 0;
    let shippingCount = 0;

    for (const o of orders) {
      if (o.status === CafeOrderStatus.COMPLETED || o.paymentStatus === OrderPaymentStatus.PAID) {
        totalGrossSales = totalGrossSales.plus(o.totalAmount.toString());
      }
      if (o.status === CafeOrderStatus.COMPLETED) completedOrdersCount++;
      else if (o.status === CafeOrderStatus.CANCELLED) cancelledOrdersCount++;
      else pendingOrdersCount++;

      if (o.fulfillmentMethod === FulfillmentMethod.CAFE_PICKUP) pickupCount++;
      else shippingCount++;
    }

    const lowStockCount = products.filter(
      (p) => p.status === ProductStatus.PUBLISHED && p.stockQuantity <= p.lowStockThreshold && p.stockQuantity > 0
    ).length;
    const outOfStockCount = products.filter((p) => p.stockQuantity === 0).length;

    const avgOrderValue = completedOrdersCount > 0 ? totalGrossSales.toNumber() / completedOrdersCount : 0;

    return {
      currency: 'PHP',
      totalOrders: orders.length,
      completedOrdersCount,
      pendingOrdersCount,
      cancelledOrdersCount,
      totalGrossSales: totalGrossSales.toNumber(),
      averageOrderValue: Math.round(avgOrderValue * 100) / 100,
      totalProductsCount: products.length,
      lowStockCount,
      outOfStockCount,
      fulfillmentBreakdown: {
        pickup: pickupCount,
        shipping: shippingCount,
      },
      recentInventoryTransactions: inventorySummary.map((t) => ({
        id: t.id,
        productName: t.product.name,
        type: t.type,
        quantityChange: t.quantity,
        quantityAfter: t.quantityAfter,
        reason: t.reason,
        performedBy: t.createdByUser?.name || 'System',
        createdAt: t.createdAt,
      })),
    };
  }

  // =========================================================================
  // 10. ADMIN MODERATION & GOVERNANCE
  // =========================================================================

  async getAdminProducts(filters?: { status?: ProductStatus; search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeProductWhereInput = {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.search ? {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { cafe: { name: { contains: filters.search, mode: 'insensitive' } } },
        ],
      } : {}),
    };

    const [products, total] = await Promise.all([
      prisma.cafeProduct.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true } },
          category: { select: { name: true } },
          images: { where: { isCover: true }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeProduct.count({ where }),
    ]);

    return {
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        cafeName: p.cafe.name,
        categoryName: p.category?.name || 'General',
        price: Number(p.price),
        stockQuantity: p.stockQuantity,
        status: p.status,
        coverImage: p.images[0]?.url || (p.images[0] as any)?.imageUrl || null,
        createdAt: p.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async adminUpdateProductStatus(adminUserId: string, productId: string, status: ProductStatus, reason?: string) {
    const admin = await prisma.user.findUnique({ where: { id: adminUserId } });
    if (!admin || admin.role !== Role.ADMIN) {
      throw new AppError('Only administrators can moderate products', 403);
    }

    return prisma.cafeProduct.update({
      where: { id: productId },
      data: { status },
    });
  }

  // =========================================================================
  // 11. MAINTENANCE JOBS (Stale Orders & Stock Expiry)
  // =========================================================================

  async expireStalePendingOrders(hoursThreshold = 48): Promise<number> {
    const thresholdDate = new Date(Date.now() - hoursThreshold * 60 * 60 * 1000);

    const staleOrders = await prisma.cafeOrder.findMany({
      where: {
        status: CafeOrderStatus.PENDING_PAYMENT,
        paymentStatus: OrderPaymentStatus.PENDING,
        createdAt: { lte: thresholdDate },
      },
      include: { items: true },
    });

    let expiredCount = 0;
    for (const order of staleOrders) {
      try {
        await prisma.$transaction(async (tx) => {
          // 1. Release reserved stock
          for (const item of order.items) {
            if (item.variantId) {
              const v = await tx.cafeProductVariant.findUnique({ where: { id: item.variantId } });
              if (v) {
                const newQty = v.stockQuantity + item.quantity;
                await tx.cafeProductVariant.update({
                  where: { id: v.id },
                  data: { stockQuantity: newQty },
                });
                await tx.cafeProduct.update({
                  where: { id: item.productId },
                  data: { stockQuantity: { increment: item.quantity }, status: ProductStatus.PUBLISHED },
                });
                await tx.cafeInventoryTransaction.create({
                  data: {
                    cafeId: order.cafeId,
                    productId: item.productId,
                    variantId: item.variantId,
                    type: InventoryTransactionType.ORDER_RELEASED,
                    quantity: item.quantity,
                    quantityBefore: v.stockQuantity,
                    quantityAfter: newQty,
                    reason: `Maintenance job: released reserved stock from expired pending order`,
                  },
                });
              }
            } else {
              const p = await tx.cafeProduct.findUnique({ where: { id: item.productId } });
              if (p) {
                const newQty = p.stockQuantity + item.quantity;
                await tx.cafeProduct.update({
                  where: { id: p.id },
                  data: { stockQuantity: newQty, status: ProductStatus.PUBLISHED },
                });
                await tx.cafeInventoryTransaction.create({
                  data: {
                    cafeId: order.cafeId,
                    productId: item.productId,
                    type: InventoryTransactionType.ORDER_RELEASED,
                    quantity: item.quantity,
                    quantityBefore: p.stockQuantity,
                    quantityAfter: newQty,
                    reason: `Maintenance job: released reserved stock from expired pending order`,
                  },
                });
              }
            }
          }

          // 2. Mark order and payment as CANCELLED
          await tx.cafeOrder.update({
            where: { id: order.id },
            data: {
              status: CafeOrderStatus.CANCELLED,
              cancelledAt: new Date(),
              cancelReason: `Auto-cancelled after ${hoursThreshold} hours of unpaid pending status`,
                statusHistory: {
                create: {
                  fromStatus: order.status,
                  toStatus: CafeOrderStatus.CANCELLED,
                  notes: `Auto-cancelled by maintenance system due to payment inactivity (${hoursThreshold}h)`,
                },
              },
            },
          });

          await tx.cafeOrderPayment.updateMany({
            where: { orderId: order.id, status: OrderPaymentStatus.PENDING },
            data: {
              status: OrderPaymentStatus.CANCELLED,
              failureReason: 'Expired payment session',
            },
          });
        });
        expiredCount++;
      } catch (err) {
        console.error(`[StoreService]: Failed to expire order ${order.id}:`, err);
      }
    }

    return expiredCount;
  }
}

export const storeService = new StoreService();
