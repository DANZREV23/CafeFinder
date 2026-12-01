import crypto from 'crypto';
import {
  AdCampaignStatus,
  CafeStatus,
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  EventType,
  InquiryCategory,
  InquiryStatus,
  InventoryTransactionType,
  InventoryTransferStatus,
  LoyaltyProgramScope,
  LoyaltyProgramStatus,
  OrganizationLoyaltyScope,
  OrganizationStatus,
  Prisma,
  ProductStatus,
  TimeSensitiveStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { generateSlug } from '../utils/slug.js';
import { organizationAuthService } from './organizationAuthService.js';
import { organizationService, RequestMeta } from './organizationService.js';
import { generateCryptoCouponCode } from './marketingCampaignService.js';
import { validateTimezone } from '../utils/biDateUtils.js';

const Decimal = Prisma.Decimal;

function generateTransferNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TRF-${datePart}-${rand}`;
}

class OrganizationOperationsService {
  private async ensureUniqueCafeSlug(baseName: string): Promise<string> {
    const base = generateSlug(baseName) || 'cafe-branch';
    let candidate = base;
    let i = 1;
    while (await prisma.cafe.findUnique({ where: { slug: candidate }, select: { id: true } })) {
      candidate = `${base}-${i++}`;
    }
    return candidate;
  }

  private async ensureUniqueCatalogSlug(organizationId: string, baseName: string): Promise<string> {
    const base = generateSlug(baseName) || 'catalog-item';
    let candidate = base;
    let i = 1;
    while (
      await prisma.organizationCatalogProduct.findUnique({
        where: { organizationId_slug: { organizationId, slug: candidate } },
        select: { id: true },
      })
    ) {
      candidate = `${base}-${i++}`;
    }
    return candidate;
  }

  private async ensureUniqueBranchProductSlug(cafeId: string, baseName: string): Promise<string> {
    const base = generateSlug(baseName) || 'branch-product';
    let candidate = base;
    let i = 1;
    while (
      await prisma.cafeProduct.findUnique({
        where: { cafeId_slug: { cafeId, slug: candidate } },
        select: { id: true },
      })
    ) {
      candidate = `${base}-${i++}`;
    }
    return candidate;
  }

  // =========================================================================
  // 1. BRANCH MANAGEMENT
  // =========================================================================

  async listBranches(organizationId: string, actorUserId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      allowSuspendedOrgRead: true,
      allowArchivedOrgAdminRead: true,
    });

    const branches = await prisma.cafe.findMany({
      where: {
        organizationId,
        id: { in: ctx.accessibleBranchIds.length > 0 ? ctx.accessibleBranchIds : ['__none__'] },
      },
      include: {
        photos: { where: { isCover: true }, take: 1 },
        storeSettings: {
          select: {
            storeEnabled: true,
            allowPickup: true,
            allowLocalDelivery: true,
            allowShipping: true,
            pickupTimezone: true,
          },
        },
        hours: { orderBy: { dayOfWeek: 'asc' } },
        _count: {
          select: {
            products: true,
            orders: true,
            reviews: true,
            inquiries: true,
            events: true,
          },
        },
      },
      orderBy: [{ isFlagship: 'desc' }, { name: 'asc' }],
    });

    return {
      branches,
      canManageBranches: ctx.permissions.has('MANAGE_BRANCHES'),
      totalOrgBranches: ctx.allBranches.length,
    };
  }

  async createBranch(
    organizationId: string,
    actorUserId: string,
    input: {
      name: string;
      branchCode?: string;
      isFlagship?: boolean;
      shortDescription?: string;
      description?: string;
      address: string;
      city: string;
      state?: string;
      country?: string;
      postalCode?: string;
      phone?: string;
      email?: string;
      website?: string;
      priceRange?: number;
      isOpen247?: boolean;
      publishImmediately?: boolean;
      pickupTimezone?: string;
      timezone?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCHES',
      allowSuspendedOrgRead: false,
    });

    if (ctx.organization.status === OrganizationStatus.SUSPENDED) {
      throw new AppError('Suspended organizations cannot create new branches', 403);
    }

    const name = sanitizePlain(input.name || '').trim();
    const address = sanitizePlain(input.address || '').trim();
    const city = sanitizePlain(input.city || '').trim();
    if (!name || !address || !city) {
      throw new AppError('Branch name, address, and city are required', 400);
    }
    const resolvedTimezone = validateTimezone(input.timezone || input.pickupTimezone || ctx.organization.defaultTimezone || 'Asia/Manila');

    const slug = await this.ensureUniqueCafeSlug(name);
    const shouldPublish =
      Boolean(input.publishImmediately) &&
      (ctx.organization.status === OrganizationStatus.ACTIVE || ctx.isPlatformAdmin);

    const branch = await prisma.$transaction(async (tx) => {
      if (input.isFlagship) {
        await tx.cafe.updateMany({
          where: { organizationId, isFlagship: true },
          data: { isFlagship: false },
        });
      }

      const created = await tx.cafe.create({
        data: {
          name,
          slug,
          branchCode: input.branchCode ? sanitizePlain(input.branchCode).trim().toUpperCase() : null,
          isFlagship: Boolean(input.isFlagship),
          shortDescription: input.shortDescription ? sanitizePlain(input.shortDescription).trim() : null,
          description: input.description ? sanitizePlain(input.description).trim() : null,
          address,
          city,
          state: sanitizePlain(input.state || city).trim(),
          country: sanitizePlain(input.country || ctx.organization.country || 'Philippines').trim(),
          postalCode: sanitizePlain(input.postalCode || '1000').trim(),
          phone: input.phone ? sanitizePlain(input.phone).trim() : ctx.organization.phone,
          email: input.email?.trim() || ctx.organization.email,
          website: input.website?.trim() || ctx.organization.website,
          priceRange: input.priceRange ?? 2,
          isOpen247: Boolean(input.isOpen247),
          status: shouldPublish ? CafeStatus.PUBLISHED : CafeStatus.DRAFT,
          ownerId: ctx.organization.ownerId,
          organizationId,
          timezone: resolvedTimezone,
        },
      });

      await tx.cafeStoreSettings.create({
        data: {
          cafeId: created.id,
          storeEnabled: true,
          allowPickup: true,
          pickupTimezone: input.pickupTimezone || resolvedTimezone,
        },
      });

      return created;
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: branch.id,
        action: 'ORG_BRANCH_CREATED',
        entityType: 'Cafe',
        entityId: branch.id,
        description: `Created branch "${branch.name}" (${branch.city})`,
        details: { branchCode: branch.branchCode, isFlagship: branch.isFlagship, status: branch.status },
        ...reqMeta,
      }),
      organizationService.notifyOrganizationManagers(
        organizationId,
        `New Branch Added: ${branch.name}`,
        `Branch "${branch.name}" in ${branch.city} was added to ${ctx.organization.name}.`,
        'ORGANIZATION_BRANCH',
        actorUserId
      ),
    ]);

    return branch;
  }

  async linkExistingCafeAsBranch(
    organizationId: string,
    actorUserId: string,
    input: { cafeId: string; branchCode?: string; isFlagship?: boolean },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCHES',
      allowSuspendedOrgRead: false,
    });

    if (ctx.organization.status === OrganizationStatus.SUSPENDED) {
      throw new AppError('Suspended organizations cannot link branches', 403);
    }

    const cafe = await prisma.cafe.findUnique({
      where: { id: input.cafeId },
      select: { id: true, name: true, ownerId: true, organizationId: true, status: true },
    });
    if (!cafe) throw new AppError('Cafe not found', 404);

    if (cafe.organizationId && cafe.organizationId !== organizationId) {
      throw new AppError('This cafe already belongs to another business organization', 409);
    }
    if (cafe.organizationId === organizationId) {
      return cafe;
    }

    if (!ctx.isPlatformAdmin && cafe.ownerId !== actorUserId && cafe.ownerId !== ctx.organization.ownerId) {
      throw new AppError('You can only link cafes that you own', 403);
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.isFlagship) {
        await tx.cafe.updateMany({
          where: { organizationId, isFlagship: true },
          data: { isFlagship: false },
        });
      }
      // Preserve all existing cafe profile, hours, products, orders, loyalty data!
      return tx.cafe.update({
        where: { id: cafe.id },
        data: {
          organizationId,
          ...(input.branchCode ? { branchCode: sanitizePlain(input.branchCode).trim().toUpperCase() } : {}),
          ...(input.isFlagship !== undefined ? { isFlagship: input.isFlagship } : {}),
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: updated.id,
      action: 'ORG_BRANCH_LINKED',
      entityType: 'Cafe',
      entityId: updated.id,
      description: `Linked existing cafe "${updated.name}" as an organization branch without overwriting cafe data`,
      ...reqMeta,
    });

    return updated;
  }

  async unlinkBranch(
    organizationId: string,
    cafeId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCHES',
      requestedCafeId: cafeId,
      allowSuspendedOrgRead: false,
    });

    const inTransit = await prisma.inventoryTransfer.count({
      where: {
        organizationId,
        status: InventoryTransferStatus.IN_TRANSIT,
        OR: [{ sourceCafeId: cafeId }, { destinationCafeId: cafeId }],
      },
    });
    if (inTransit > 0) {
      throw new AppError('Cannot unlink branch while inventory transfers are in transit', 409);
    }

    const updated = await prisma.cafe.update({
      where: { id: cafeId },
      data: { organizationId: null, isFlagship: false },
    });

    await prisma.organizationMemberBranchAccess.deleteMany({
      where: { cafeId },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId,
      action: 'ORG_BRANCH_UNLINKED',
      entityType: 'Cafe',
      entityId: cafeId,
      description: `Detached branch "${updated.name}" from organization (cafe data preserved standalone)`,
      ...reqMeta,
    });

    return updated;
  }

  async updateBranchSettings(
    organizationId: string,
    cafeId: string,
    actorUserId: string,
    input: {
      name?: string;
      branchCode?: string | null;
      isFlagship?: boolean;
      status?: CafeStatus;
      branchStatusNotes?: string | null;
      address?: string;
      city?: string;
      phone?: string | null;
      email?: string | null;
      storeEnabled?: boolean;
      allowPickup?: boolean;
      allowLocalDelivery?: boolean;
      allowShipping?: boolean;
      pickupTimezone?: string;
      timezone?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requestedCafeId: cafeId,
      branchCapability: 'canManageBranch',
      allowSuspendedOrgRead: false,
    });

    if (
      !ctx.permissions.has('MANAGE_BRANCHES') &&
      !ctx.permissions.has('MANAGE_BRANCH_PRODUCTS')
    ) {
      throw new AppError('Insufficient permission to update branch settings', 403);
    }

    if (input.status === CafeStatus.PUBLISHED && ctx.organization.status !== OrganizationStatus.ACTIVE && !ctx.isPlatformAdmin) {
      throw new AppError('Branches cannot be published while the organization is pending or suspended', 403);
    }

    const validatedTimezone = input.timezone !== undefined ? validateTimezone(input.timezone) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      if (input.isFlagship) {
        await tx.cafe.updateMany({
          where: { organizationId, isFlagship: true, id: { not: cafeId } },
          data: { isFlagship: false },
        });
      }

      const cafe = await tx.cafe.update({
        where: { id: cafeId },
        data: {
          ...(input.name !== undefined ? { name: sanitizePlain(input.name).trim() } : {}),
          ...(input.branchCode !== undefined
            ? { branchCode: input.branchCode ? sanitizePlain(input.branchCode).trim().toUpperCase() : null }
            : {}),
          ...(input.isFlagship !== undefined ? { isFlagship: input.isFlagship } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.branchStatusNotes !== undefined
            ? { branchStatusNotes: input.branchStatusNotes ? sanitizePlain(input.branchStatusNotes).trim() : null }
            : {}),
          ...(input.address !== undefined ? { address: sanitizePlain(input.address).trim() } : {}),
          ...(input.city !== undefined ? { city: sanitizePlain(input.city).trim() } : {}),
          ...(input.phone !== undefined ? { phone: input.phone ? sanitizePlain(input.phone).trim() : null } : {}),
          ...(input.email !== undefined ? { email: input.email ? input.email.trim() : null } : {}),
          ...(validatedTimezone !== undefined ? { timezone: validatedTimezone } : {}),
        },
      });

      if (
        input.storeEnabled !== undefined ||
        input.allowPickup !== undefined ||
        input.allowLocalDelivery !== undefined ||
        input.allowShipping !== undefined ||
        input.pickupTimezone !== undefined
      ) {
        await tx.cafeStoreSettings.upsert({
          where: { cafeId },
          update: {
            ...(input.storeEnabled !== undefined ? { storeEnabled: input.storeEnabled } : {}),
            ...(input.allowPickup !== undefined ? { allowPickup: input.allowPickup } : {}),
            ...(input.allowLocalDelivery !== undefined ? { allowLocalDelivery: input.allowLocalDelivery } : {}),
            ...(input.allowShipping !== undefined ? { allowShipping: input.allowShipping } : {}),
            ...(input.pickupTimezone !== undefined ? { pickupTimezone: input.pickupTimezone } : {}),
          },
          create: {
            cafeId,
            storeEnabled: input.storeEnabled ?? true,
            allowPickup: input.allowPickup ?? true,
            allowLocalDelivery: input.allowLocalDelivery ?? false,
            allowShipping: input.allowShipping ?? false,
            pickupTimezone: input.pickupTimezone || ctx.organization.defaultTimezone || 'Asia/Manila',
          },
        });
      }

      return cafe;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId,
      action: 'ORG_BRANCH_UPDATED',
      entityType: 'Cafe',
      entityId: cafeId,
      description: `Updated settings for branch "${updated.name}"`,
      details: input as Record<string, any>,
      ...reqMeta,
    });

    return updated;
  }

  // =========================================================================
  // 2. SHARED ORGANIZATION PRODUCT CATALOG & BRANCH PRODUCT OVERRIDES
  // =========================================================================

  async listCatalogProducts(organizationId: string, actorUserId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      allowSuspendedOrgRead: true,
    });

    const catalogProducts = await prisma.organizationCatalogProduct.findMany({
      where: { organizationId },
      include: {
        branchConfigs: {
          where: {
            cafeId: { in: ctx.accessibleBranchIds.length > 0 ? ctx.accessibleBranchIds : ['__none__'] },
          },
          include: {
            cafe: { select: { id: true, name: true, slug: true, branchCode: true } },
            cafeProduct: {
              select: {
                id: true,
                price: true,
                sku: true,
                status: true,
                stockQuantity: true,
                reservedQuantity: true,
                requiresShipping: true,
                availableForPickup: true,
                lowStockThreshold: true,
              },
            },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
    });

    return catalogProducts.map((cp) => ({
      ...cp,
      defaultPrice: Number(cp.defaultPrice),
      defaultCompareAtPrice: cp.defaultCompareAtPrice !== null ? Number(cp.defaultCompareAtPrice) : null,
      branchConfigs: cp.branchConfigs.map((bc) => ({
        ...bc,
        overridePrice: bc.overridePrice !== null ? Number(bc.overridePrice) : null,
        overrideCompareAtPrice: bc.overrideCompareAtPrice !== null ? Number(bc.overrideCompareAtPrice) : null,
        cafeProduct: bc.cafeProduct
          ? {
              ...bc.cafeProduct,
              price: Number(bc.cafeProduct.price),
            }
          : null,
      })),
    }));
  }

  async createCatalogProduct(
    organizationId: string,
    actorUserId: string,
    input: {
      name: string;
      shortDescription?: string;
      description?: string;
      categoryName?: string;
      baseSku?: string;
      defaultPrice: number;
      defaultCompareAtPrice?: number | null;
      defaultCurrency?: string;
      defaultRequiresShipping?: boolean;
      defaultAvailableForPickup?: boolean;
      defaultTrackInventory?: boolean;
      defaultLowStockThreshold?: number;
      coverImageUrl?: string;
      imageUrls?: string[];
      attributesJson?: Record<string, any>;
      assignToBranchIds?: string[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_CATALOG',
      allowSuspendedOrgRead: false,
    });

    if (ctx.organization.policy && !ctx.organization.policy.catalogSharingEnabled) {
      throw new AppError('Organization policy currently disables shared product catalog creation', 403);
    }

    const name = sanitizePlain(input.name || '').trim();
    if (name.length < 2) throw new AppError('Product name is required', 400);
    if (!Number.isFinite(Number(input.defaultPrice)) || Number(input.defaultPrice) < 0) {
      throw new AppError('Valid non-negative defaultPrice is required', 400);
    }

    const slug = await this.ensureUniqueCatalogSlug(organizationId, name);
    const currency = (input.defaultCurrency || ctx.organization.defaultCurrency || 'PHP').toUpperCase();

    const catalogProduct = await prisma.organizationCatalogProduct.create({
      data: {
        organizationId,
        name,
        slug,
        shortDescription: input.shortDescription ? sanitizePlain(input.shortDescription).trim() : null,
        description: input.description ? sanitizePlain(input.description).trim() : null,
        categoryName: input.categoryName ? sanitizePlain(input.categoryName).trim() : null,
        baseSku: input.baseSku ? sanitizePlain(input.baseSku).trim() : null,
        defaultPrice: new Decimal(Number(input.defaultPrice).toFixed(2)),
        defaultCompareAtPrice:
          input.defaultCompareAtPrice !== undefined && input.defaultCompareAtPrice !== null
            ? new Decimal(Number(input.defaultCompareAtPrice).toFixed(2))
            : null,
        defaultCurrency: currency,
        defaultRequiresShipping: input.defaultRequiresShipping ?? true,
        defaultAvailableForPickup: input.defaultAvailableForPickup ?? true,
        defaultTrackInventory: input.defaultTrackInventory ?? true,
        defaultLowStockThreshold: Math.max(0, Number(input.defaultLowStockThreshold ?? 5)),
        coverImageUrl: input.coverImageUrl?.trim() || null,
        imageUrls: input.imageUrls || [],
        attributesJson: input.attributesJson ? (input.attributesJson as Prisma.InputJsonValue) : undefined,
        createdById: actorUserId,
      },
    });

    if (input.assignToBranchIds && input.assignToBranchIds.length > 0) {
      await this.assignCatalogProductToBranches(
        organizationId,
        catalogProduct.id,
        actorUserId,
        input.assignToBranchIds,
        reqMeta
      );
    }

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_CATALOG_PRODUCT_CREATED',
      entityType: 'OrganizationCatalogProduct',
      entityId: catalogProduct.id,
      description: `Created shared catalog product "${catalogProduct.name}"`,
      details: { defaultPrice: Number(catalogProduct.defaultPrice), assignToBranchIds: input.assignToBranchIds || [] },
      ...reqMeta,
    });

    return catalogProduct;
  }

  async updateCatalogProduct(
    organizationId: string,
    catalogProductId: string,
    actorUserId: string,
    input: {
      name?: string;
      shortDescription?: string | null;
      description?: string | null;
      categoryName?: string | null;
      baseSku?: string | null;
      defaultPrice?: number;
      defaultCompareAtPrice?: number | null;
      defaultRequiresShipping?: boolean;
      defaultAvailableForPickup?: boolean;
      defaultLowStockThreshold?: number;
      coverImageUrl?: string | null;
      isActive?: boolean;
      syncToBranches?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_CATALOG',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.organizationCatalogProduct.findFirst({
      where: { id: catalogProductId, organizationId },
    });
    if (!existing) throw new AppError('Organization catalog product not found', 404);

    if (input.defaultPrice !== undefined && (!Number.isFinite(Number(input.defaultPrice)) || Number(input.defaultPrice) < 0)) {
      throw new AppError('defaultPrice must be non-negative', 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const catalog = await tx.organizationCatalogProduct.update({
        where: { id: catalogProductId },
        data: {
          ...(input.name !== undefined ? { name: sanitizePlain(input.name).trim() } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription ? sanitizePlain(input.shortDescription).trim() : null }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description ? sanitizePlain(input.description).trim() : null }
            : {}),
          ...(input.categoryName !== undefined
            ? { categoryName: input.categoryName ? sanitizePlain(input.categoryName).trim() : null }
            : {}),
          ...(input.baseSku !== undefined
            ? { baseSku: input.baseSku ? sanitizePlain(input.baseSku).trim() : null }
            : {}),
          ...(input.defaultPrice !== undefined
            ? { defaultPrice: new Decimal(Number(input.defaultPrice).toFixed(2)) }
            : {}),
          ...(input.defaultCompareAtPrice !== undefined
            ? {
                defaultCompareAtPrice:
                  input.defaultCompareAtPrice !== null
                    ? new Decimal(Number(input.defaultCompareAtPrice).toFixed(2))
                    : null,
              }
            : {}),
          ...(input.defaultRequiresShipping !== undefined
            ? { defaultRequiresShipping: input.defaultRequiresShipping }
            : {}),
          ...(input.defaultAvailableForPickup !== undefined
            ? { defaultAvailableForPickup: input.defaultAvailableForPickup }
            : {}),
          ...(input.defaultLowStockThreshold !== undefined
            ? { defaultLowStockThreshold: Math.max(0, Number(input.defaultLowStockThreshold)) }
            : {}),
          ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl?.trim() || null } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      // Safely sync ONLY unlocked fields and NEVER overwrite branch-specific price/SKU/fulfillment overrides!
      if (input.syncToBranches !== false) {
        const linkedConfigs = await tx.branchProductConfiguration.findMany({
          where: { catalogProductId, lockFromCatalogSync: false },
          include: { cafeProduct: true },
        });

        for (const cfg of linkedConfigs) {
          const productUpdate: Prisma.CafeProductUpdateInput = {
            name: catalog.name,
            shortDescription: catalog.shortDescription,
            description: catalog.description,
            coverImageUrl: catalog.coverImageUrl,
          };

          if (!cfg.useCustomPrice) {
            productUpdate.price = catalog.defaultPrice;
            productUpdate.compareAtPrice = catalog.defaultCompareAtPrice;
          }
          if (!cfg.useCustomSku) {
            productUpdate.sku = catalog.baseSku;
          }
          if (cfg.overrideRequiresShipping === null || cfg.overrideRequiresShipping === undefined) {
            productUpdate.requiresShipping = catalog.defaultRequiresShipping;
          }
          if (cfg.overrideAvailableForPickup === null || cfg.overrideAvailableForPickup === undefined) {
            productUpdate.availableForPickup = catalog.defaultAvailableForPickup;
          }
          if (cfg.overrideLowStockThreshold === null || cfg.overrideLowStockThreshold === undefined) {
            productUpdate.lowStockThreshold = catalog.defaultLowStockThreshold;
          }

          await tx.cafeProduct.update({
            where: { id: cfg.cafeProductId },
            data: productUpdate,
          });

          await tx.branchProductConfiguration.update({
            where: { id: cfg.id },
            data: { lastSyncedAt: new Date() },
          });
        }
      }

      return catalog;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_CATALOG_PRODUCT_UPDATED',
      entityType: 'OrganizationCatalogProduct',
      entityId: catalogProductId,
      description: `Updated catalog product "${updated.name}" (preserved branch overrides)`,
      details: { syncToBranches: input.syncToBranches !== false },
      ...reqMeta,
    });

    return updated;
  }

  async assignCatalogProductToBranches(
    organizationId: string,
    catalogProductId: string,
    actorUserId: string,
    branchIds: string[],
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_PRODUCTS',
      allowSuspendedOrgRead: false,
    });

    const catalog = await prisma.organizationCatalogProduct.findFirst({
      where: { id: catalogProductId, organizationId },
    });
    if (!catalog) throw new AppError('Catalog product not found', 404);

    const uniqueBranchIds = Array.from(new Set(branchIds)).filter(Boolean);
    for (const bid of uniqueBranchIds) {
      if (!ctx.accessibleBranchIds.includes(bid)) {
        throw new AppError(`Branch "${bid}" is not accessible or does not belong to this organization`, 403);
      }
    }

    const assigned: any[] = [];
    for (const cafeId of uniqueBranchIds) {
      const existingConfig = await prisma.branchProductConfiguration.findUnique({
        where: { catalogProductId_cafeId: { catalogProductId, cafeId } },
        include: { cafeProduct: true },
      });
      if (existingConfig) {
        assigned.push(existingConfig);
        continue;
      }

      const productSlug = await this.ensureUniqueBranchProductSlug(cafeId, catalog.name);
      const createdConfig = await prisma.$transaction(async (tx) => {
        let categoryId: string | null = null;
        if (catalog.categoryName) {
          const catSlug = generateSlug(catalog.categoryName) || 'general';
          const cat = await tx.cafeProductCategory.upsert({
            where: { cafeId_slug: { cafeId, slug: catSlug } },
            update: {},
            create: {
              cafeId,
              name: catalog.categoryName,
              slug: catSlug,
              active: true,
            },
          });
          categoryId = cat.id;
        }

        const cafeProduct = await tx.cafeProduct.create({
          data: {
            cafeId,
            categoryId,
            orgCatalogProductId: catalog.id,
            name: catalog.name,
            slug: productSlug,
            shortDescription: catalog.shortDescription,
            description: catalog.description,
            sku: catalog.baseSku,
            price: catalog.defaultPrice,
            compareAtPrice: catalog.defaultCompareAtPrice,
            currency: catalog.defaultCurrency,
            status: catalog.isActive ? ProductStatus.PUBLISHED : ProductStatus.DRAFT,
            requiresShipping: catalog.defaultRequiresShipping,
            availableForPickup: catalog.defaultAvailableForPickup,
            trackInventory: catalog.defaultTrackInventory,
            lowStockThreshold: catalog.defaultLowStockThreshold,
            coverImageUrl: catalog.coverImageUrl,
            stockQuantity: 0,
            reservedQuantity: 0,
          },
        });

        return tx.branchProductConfiguration.create({
          data: {
            organizationId,
            catalogProductId: catalog.id,
            cafeId,
            cafeProductId: cafeProduct.id,
            isAvailable: true,
            lastSyncedAt: new Date(),
          },
          include: { cafeProduct: true },
        });
      });

      assigned.push(createdConfig);
    }

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_CATALOG_PRODUCT_ASSIGNED',
      entityType: 'OrganizationCatalogProduct',
      entityId: catalogProductId,
      description: `Assigned "${catalog.name}" to ${uniqueBranchIds.length} branch(es)`,
      details: { branchIds: uniqueBranchIds },
      ...reqMeta,
    });

    return assigned;
  }

  async updateBranchProductOverride(
    organizationId: string,
    cafeId: string,
    productId: string,
    actorUserId: string,
    input: {
      isAvailable?: boolean;
      useCustomPrice?: boolean;
      overridePrice?: number | null;
      useCustomSku?: boolean;
      overrideSku?: string | null;
      overrideRequiresShipping?: boolean | null;
      overrideAvailableForPickup?: boolean | null;
      overrideLowStockThreshold?: number | null;
      lockFromCatalogSync?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_PRODUCTS',
      requestedCafeId: cafeId,
      branchCapability: 'canManageProducts',
      allowSuspendedOrgRead: false,
    });

    if (
      input.useCustomPrice &&
      ctx.organization.policy &&
      !ctx.organization.policy.branchPriceOverrideAllowed
    ) {
      throw new AppError('Organization policy disables branch-level price overrides', 403);
    }

    const cafeProduct = await prisma.cafeProduct.findFirst({
      where: { id: productId, cafeId },
      include: {
        branchConfig: {
          include: { catalogProduct: true },
        },
      },
    });
    if (!cafeProduct) throw new AppError('Branch product not found', 404);

    if (input.overridePrice !== undefined && input.overridePrice !== null && input.overridePrice < 0) {
      throw new AppError('Override price cannot be negative', 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const cfg = cafeProduct.branchConfig;
      const effectivePrice =
        input.useCustomPrice && input.overridePrice !== undefined && input.overridePrice !== null
          ? new Decimal(Number(input.overridePrice).toFixed(2))
          : input.useCustomPrice === false && cfg?.catalogProduct
          ? cfg.catalogProduct.defaultPrice
          : cafeProduct.price;

      const effectiveSku =
        input.useCustomSku && input.overrideSku !== undefined
          ? input.overrideSku
            ? sanitizePlain(input.overrideSku).trim()
            : null
          : input.useCustomSku === false && cfg?.catalogProduct
          ? cfg.catalogProduct.baseSku
          : cafeProduct.sku;

      const nextStatus =
        input.isAvailable === undefined
          ? cafeProduct.status
          : input.isAvailable
          ? ProductStatus.PUBLISHED
          : ProductStatus.DRAFT;

      const updatedProd = await tx.cafeProduct.update({
        where: { id: cafeProduct.id },
        data: {
          price: effectivePrice,
          sku: effectiveSku,
          status: nextStatus,
          ...(input.overrideRequiresShipping !== undefined && input.overrideRequiresShipping !== null
            ? { requiresShipping: input.overrideRequiresShipping }
            : {}),
          ...(input.overrideAvailableForPickup !== undefined && input.overrideAvailableForPickup !== null
            ? { availableForPickup: input.overrideAvailableForPickup }
            : {}),
          ...(input.overrideLowStockThreshold !== undefined && input.overrideLowStockThreshold !== null
            ? { lowStockThreshold: Math.max(0, input.overrideLowStockThreshold) }
            : {}),
        },
      });

      let updatedConfig = null;
      if (cfg) {
        updatedConfig = await tx.branchProductConfiguration.update({
          where: { id: cfg.id },
          data: {
            ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
            ...(input.useCustomPrice !== undefined ? { useCustomPrice: input.useCustomPrice } : {}),
            ...(input.overridePrice !== undefined
              ? {
                  overridePrice:
                    input.overridePrice !== null ? new Decimal(Number(input.overridePrice).toFixed(2)) : null,
                }
              : {}),
            ...(input.useCustomSku !== undefined ? { useCustomSku: input.useCustomSku } : {}),
            ...(input.overrideSku !== undefined
              ? { overrideSku: input.overrideSku ? sanitizePlain(input.overrideSku).trim() : null }
              : {}),
            ...(input.overrideRequiresShipping !== undefined
              ? { overrideRequiresShipping: input.overrideRequiresShipping }
              : {}),
            ...(input.overrideAvailableForPickup !== undefined
              ? { overrideAvailableForPickup: input.overrideAvailableForPickup }
              : {}),
            ...(input.overrideLowStockThreshold !== undefined
              ? { overrideLowStockThreshold: input.overrideLowStockThreshold }
              : {}),
            ...(input.lockFromCatalogSync !== undefined
              ? { lockFromCatalogSync: input.lockFromCatalogSync }
              : {}),
          },
        });
      }

      return { product: updatedProd, branchConfig: updatedConfig };
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId,
      action: 'ORG_BRANCH_PRODUCT_OVERRIDDEN',
      entityType: 'CafeProduct',
      entityId: productId,
      description: `Updated branch product settings/overrides for "${cafeProduct.name}"`,
      details: input as Record<string, any>,
      ...reqMeta,
    });

    return {
      ...result,
      product: { ...result.product, price: Number(result.product.price) },
    };
  }

  // =========================================================================
  // 3. MULTI-BRANCH INVENTORY & TRANSACTIONAL STOCK TRANSFERS
  // =========================================================================

  async getConsolidatedInventory(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; lowStockOnly?: boolean; search?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_INVENTORY',
      requestedCafeId: filters?.cafeId || null,
      branchCapability: 'canManageInventory',
      allowSuspendedOrgRead: true,
    });

    const targetBranchIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;
    if (!filters?.cafeId && ctx.organization.policy && !ctx.organization.policy.consolidatedInventoryVisible && !ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess) {
      throw new AppError('Select a specific branch to view inventory', 400);
    }

    const products = await prisma.cafeProduct.findMany({
      where: {
        cafeId: { in: targetBranchIds.length > 0 ? targetBranchIds : ['__none__'] },
        ...(filters?.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { sku: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, branchCode: true } },
        branchConfig: {
          select: {
            id: true,
            catalogProductId: true,
            isAvailable: true,
            useCustomPrice: true,
            overridePrice: true,
            useCustomSku: true,
            overrideSku: true,
            lockFromCatalogSync: true,
          },
        },
        orgCatalogProduct: { select: { id: true, name: true, baseSku: true } },
      },
      orderBy: [{ cafe: { name: 'asc' } }, { name: 'asc' }],
    });

    const items = products
      .map((p) => {
        const availableQuantity = Math.max(0, p.stockQuantity - p.reservedQuantity);
        const isLowStock = p.trackInventory && availableQuantity <= p.lowStockThreshold;
        const isOutOfStock = p.trackInventory && availableQuantity <= 0;
        return {
          id: p.id,
          cafeId: p.cafeId,
          cafe: p.cafe,
          orgCatalogProductId: p.orgCatalogProductId,
          orgCatalogProduct: p.orgCatalogProduct,
          branchConfig: p.branchConfig,
          name: p.name,
          sku: p.sku,
          price: Number(p.price),
          currency: p.currency,
          status: p.status,
          trackInventory: p.trackInventory,
          stockQuantity: p.stockQuantity,
          reservedQuantity: p.reservedQuantity,
          availableQuantity,
          lowStockThreshold: p.lowStockThreshold,
          isLowStock,
          isOutOfStock,
        };
      })
      .filter((item) => (!filters?.lowStockOnly ? true : item.isLowStock));

    const recentTransactions = await prisma.cafeInventoryTransaction.findMany({
      where: {
        cafeId: { in: targetBranchIds.length > 0 ? targetBranchIds : ['__none__'] },
      },
      include: {
        cafe: { select: { id: true, name: true } },
        product: { select: { id: true, name: true, sku: true } },
        createdByUser: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    return {
      items,
      recentTransactions,
      summary: {
        totalSkuEntries: items.length,
        totalUnitsOnHand: items.reduce((sum, i) => sum + i.stockQuantity, 0),
        totalAvailableUnits: items.reduce((sum, i) => sum + i.availableQuantity, 0),
        lowStockCount: items.filter((i) => i.isLowStock).length,
        outOfStockCount: items.filter((i) => i.isOutOfStock).length,
      },
    };
  }

  async adjustBranchInventory(
    organizationId: string,
    cafeId: string,
    productId: string,
    actorUserId: string,
    input: {
      deltaQuantity: number;
      type?: InventoryTransactionType;
      reason?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_INVENTORY',
      requestedCafeId: cafeId,
      branchCapability: 'canManageInventory',
      allowSuspendedOrgRead: false,
    });

    const delta = Number(input.deltaQuantity);
    if (!Number.isInteger(delta) || delta === 0) {
      throw new AppError('deltaQuantity must be a non-zero integer', 400);
    }

    const txType =
      input.type ||
      (delta > 0 ? InventoryTransactionType.STOCK_RECEIVED : InventoryTransactionType.MANUAL_ADJUSTMENT);

    const updated = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{ id: string; stockQuantity: number; reservedQuantity: number }>
      >`SELECT "id", "stockQuantity", "reservedQuantity" FROM "cafe_products" WHERE "id" = ${productId} AND "cafeId" = ${cafeId} FOR UPDATE`;

      const row = lockedRows[0];
      if (!row) throw new AppError('Branch product not found', 404);

      const nextStock = row.stockQuantity + delta;
      if (nextStock < 0) {
        throw new AppError(
          `Insufficient stock: cannot adjust by ${delta} when current stock is ${row.stockQuantity}`,
          400,
          'NEGATIVE_STOCK_PREVENTED'
        );
      }
      if (nextStock < row.reservedQuantity) {
        throw new AppError(
          `Stock (${nextStock}) cannot drop below reserved order quantity (${row.reservedQuantity})`,
          400
        );
      }

      const prod = await tx.cafeProduct.update({
        where: { id: productId },
        data: { stockQuantity: nextStock },
      });

      const invTx = await tx.cafeInventoryTransaction.create({
        data: {
          cafeId,
          productId,
          type: txType,
          quantity: delta,
          quantityBefore: row.stockQuantity,
          quantityAfter: nextStock,
          referenceType: 'OrganizationInventoryAdjustment',
          referenceId: organizationId,
          reason: input.reason ? sanitizePlain(input.reason).trim() : 'Branch inventory adjustment',
          createdByUserId: actorUserId,
        },
      });

      return { product: prod, transaction: invTx };
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId,
      action: 'ORG_BRANCH_INVENTORY_ADJUSTED',
      entityType: 'CafeProduct',
      entityId: productId,
      description: `Adjusted "${updated.product.name}" stock by ${delta > 0 ? `+${delta}` : delta} (${updated.transaction.quantityBefore} -> ${updated.transaction.quantityAfter})`,
      ...reqMeta,
    });

    if (
      updated.product.trackInventory &&
      updated.product.stockQuantity - updated.product.reservedQuantity <= updated.product.lowStockThreshold
    ) {
      await organizationService.notifyOrganizationManagers(
        organizationId,
        `Low Stock Alert: ${updated.product.name}`,
        `Branch "${ctx.accessibleBranches.find((b) => b.id === cafeId)?.name || cafeId}" now has ${updated.product.stockQuantity - updated.product.reservedQuantity} available units of ${updated.product.name}.`,
        'ORGANIZATION_LOW_STOCK'
      );
    }

    return updated;
  }

  async listInventoryTransfers(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: InventoryTransferStatus }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_INVENTORY',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const branchScope = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    return prisma.inventoryTransfer.findMany({
      where: {
        organizationId,
        ...(filters?.status ? { status: filters.status } : {}),
        OR: [
          { sourceCafeId: { in: branchScope.length > 0 ? branchScope : ['__none__'] } },
          { destinationCafeId: { in: branchScope.length > 0 ? branchScope : ['__none__'] } },
        ],
      },
      include: {
        sourceCafe: { select: { id: true, name: true, city: true, branchCode: true } },
        destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true } },
        dispatchedBy: { select: { id: true, name: true } },
        receivedBy: { select: { id: true, name: true } },
        items: {
          include: {
            sourceProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
            destinationProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createInventoryTransfer(
    organizationId: string,
    actorUserId: string,
    input: {
      sourceCafeId: string;
      destinationCafeId: string;
      notes?: string;
      idempotencyKey?: string;
      items: Array<{
        sourceProductId: string;
        destinationProductId?: string;
        requestedQuantity: number;
        notes?: string;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_INVENTORY',
      requireActiveOrg: true,
      allowSuspendedOrgRead: false,
    });

    if (ctx.organization.policy && !ctx.organization.policy.crossBranchTransfersEnabled) {
      throw new AppError('Cross-branch inventory transfers are disabled by organization policy', 403);
    }

    if (!input.sourceCafeId || !input.destinationCafeId) {
      throw new AppError('Source and destination branches are required', 400);
    }
    if (input.sourceCafeId === input.destinationCafeId) {
      throw new AppError('Source and destination branches must be different', 400);
    }

    const orgBranchSet = new Set(ctx.allBranches.map((b) => b.id));
    if (!orgBranchSet.has(input.sourceCafeId) || !orgBranchSet.has(input.destinationCafeId)) {
      throw new AppError('Both source and destination branches must belong to this organization', 403);
    }

    if (
      !ctx.accessibleBranchIds.includes(input.sourceCafeId) &&
      !ctx.accessibleBranchIds.includes(input.destinationCafeId)
    ) {
      throw new AppError('You do not have access to either branch in this transfer', 403);
    }

    if (!input.items || input.items.length === 0) {
      throw new AppError('At least one product item is required for transfer', 400);
    }

    if (input.idempotencyKey) {
      const existing = await prisma.inventoryTransfer.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true, sourceCafe: true, destinationCafe: true },
      });
      if (existing) return existing;
    }

    const sourceProductIds = input.items.map((i) => i.sourceProductId);
    const sourceProducts = await prisma.cafeProduct.findMany({
      where: { id: { in: sourceProductIds }, cafeId: input.sourceCafeId },
    });
    const sourceById = new Map(sourceProducts.map((p) => [p.id, p]));

    for (const item of input.items) {
      if (!Number.isInteger(item.requestedQuantity) || item.requestedQuantity <= 0) {
        throw new AppError('requestedQuantity must be a positive integer', 400);
      }
      const sp = sourceById.get(item.sourceProductId);
      if (!sp) {
        throw new AppError(`Source product "${item.sourceProductId}" was not found at the source branch`, 404);
      }
      const available = sp.stockQuantity - sp.reservedQuantity;
      if (available < item.requestedQuantity) {
        throw new AppError(
          `Insufficient available stock for "${sp.name}" at source branch (available: ${available}, requested: ${item.requestedQuantity})`,
          400,
          'INSUFFICIENT_SOURCE_STOCK'
        );
      }
    }

    const autoApprove = ctx.organization.policy ? !ctx.organization.policy.requireTransferApproval : false;
    const transferNumber = generateTransferNumber();

    const transfer = await prisma.inventoryTransfer.create({
      data: {
        transferNumber,
        organizationId,
        sourceCafeId: input.sourceCafeId,
        destinationCafeId: input.destinationCafeId,
        status: autoApprove ? InventoryTransferStatus.APPROVED : InventoryTransferStatus.REQUESTED,
        approvedById: autoApprove ? actorUserId : null,
        approvedAt: autoApprove ? new Date() : null,
        idempotencyKey: input.idempotencyKey || null,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        requestedById: actorUserId,
        items: {
          create: input.items.map((item) => {
            const sp = sourceById.get(item.sourceProductId)!;
            return {
              sourceProductId: sp.id,
              destinationProductId: item.destinationProductId || null,
              productNameSnapshot: sp.name,
              skuSnapshot: sp.sku,
              requestedQuantity: item.requestedQuantity,
              notes: item.notes ? sanitizePlain(item.notes).trim() : null,
            };
          }),
        },
      },
      include: {
        sourceCafe: { select: { id: true, name: true, city: true } },
        destinationCafe: { select: { id: true, name: true, city: true } },
        items: true,
      },
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: input.sourceCafeId,
        action: 'ORG_TRANSFER_REQUESTED',
        entityType: 'InventoryTransfer',
        entityId: transfer.id,
        description: `Requested transfer ${transfer.transferNumber}: ${transfer.sourceCafe.name} -> ${transfer.destinationCafe.name}`,
        details: { status: transfer.status, itemCount: transfer.items.length },
        ...reqMeta,
      }),
      organizationService.notifyOrganizationManagers(
        organizationId,
        `Inventory Transfer ${transfer.transferNumber}`,
        `Transfer requested from ${transfer.sourceCafe.name} to ${transfer.destinationCafe.name} (${transfer.status}).`,
        'ORGANIZATION_TRANSFER',
        actorUserId
      ),
    ]);

    return transfer;
  }

  async approveInventoryTransfer(
    organizationId: string,
    transferId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_INVENTORY_TRANSFERS',
      requireActiveOrg: true,
      allowSuspendedOrgRead: false,
    });

    const transfer = await prisma.inventoryTransfer.findFirst({
      where: { id: transferId, organizationId },
    });
    if (!transfer) throw new AppError('Inventory transfer not found', 404);
    if (transfer.status !== InventoryTransferStatus.REQUESTED) {
      throw new AppError(`Only REQUESTED transfers can be approved (currently ${transfer.status})`, 400);
    }

    const updated = await prisma.inventoryTransfer.update({
      where: { id: transferId },
      data: {
        status: InventoryTransferStatus.APPROVED,
        approvedById: actorUserId,
        approvedAt: new Date(),
      },
      include: { sourceCafe: true, destinationCafe: true, items: true },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_TRANSFER_APPROVED',
      entityType: 'InventoryTransfer',
      entityId: transferId,
      description: `Approved transfer ${updated.transferNumber}`,
      ...reqMeta,
    });

    return updated;
  }

  async rejectInventoryTransfer(
    organizationId: string,
    transferId: string,
    actorUserId: string,
    reason: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_INVENTORY_TRANSFERS',
      allowSuspendedOrgRead: false,
    });

    const cleanReason = sanitizePlain(reason || '').trim() || 'Transfer rejected';
    const transfer = await prisma.inventoryTransfer.findFirst({
      where: { id: transferId, organizationId },
    });
    if (!transfer) throw new AppError('Inventory transfer not found', 404);
    if (
      transfer.status !== InventoryTransferStatus.REQUESTED &&
      transfer.status !== InventoryTransferStatus.APPROVED
    ) {
      throw new AppError(`Cannot reject transfer in status ${transfer.status}`, 400);
    }

    const updated = await prisma.inventoryTransfer.update({
      where: { id: transferId },
      data: {
        status: InventoryTransferStatus.REJECTED,
        rejectedById: actorUserId,
        rejectedAt: new Date(),
        rejectionReason: cleanReason,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_TRANSFER_REJECTED',
      entityType: 'InventoryTransfer',
      entityId: transferId,
      description: `Rejected transfer ${updated.transferNumber}: ${cleanReason}`,
      ...reqMeta,
    });

    return updated;
  }

  async dispatchInventoryTransfer(
    organizationId: string,
    transferId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_INVENTORY',
      requireActiveOrg: true,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const lockedTransfers = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT "id", "status" FROM "inventory_transfers" WHERE "id" = ${transferId} AND "organizationId" = ${organizationId} FOR UPDATE
      `;
      const lockedTransfer = lockedTransfers[0];
      if (!lockedTransfer) throw new AppError('Inventory transfer not found', 404);

      if (lockedTransfer.status !== InventoryTransferStatus.APPROVED) {
        throw new AppError(
          `Transfer must be APPROVED before dispatch (current status: ${lockedTransfer.status})`,
          400,
          'INVALID_TRANSFER_STATE'
        );
      }

      const fullTransfer = await tx.inventoryTransfer.findUnique({
        where: { id: transferId },
        include: { items: true, sourceCafe: true, destinationCafe: true },
      });
      if (!fullTransfer) throw new AppError('Transfer not found', 404);

      if (!ctx.isPlatformAdmin && !ctx.accessibleBranchIds.includes(fullTransfer.sourceCafeId)) {
        throw new AppError('You do not have access to dispatch from the source branch', 403);
      }

      // Deterministic sorted row locking prevents deadlocks across concurrent dispatches
      const sortedItems = [...fullTransfer.items].sort((a, b) =>
        a.sourceProductId.localeCompare(b.sourceProductId)
      );

      for (const item of sortedItems) {
        const prodRows = await tx.$queryRaw<
          Array<{ id: string; stockQuantity: number; reservedQuantity: number }>
        >`SELECT "id", "stockQuantity", "reservedQuantity" FROM "cafe_products" WHERE "id" = ${item.sourceProductId} FOR UPDATE`;
        const prod = prodRows[0];
        if (!prod) {
          throw new AppError(`Source product "${item.productNameSnapshot}" no longer exists`, 404);
        }
        const available = prod.stockQuantity - prod.reservedQuantity;
        if (available < item.requestedQuantity) {
          throw new AppError(
            `Insufficient stock for "${item.productNameSnapshot}" (available: ${available}, required: ${item.requestedQuantity})`,
            400,
            'INSUFFICIENT_STOCK_ON_DISPATCH'
          );
        }

        const nextStock = prod.stockQuantity - item.requestedQuantity;
        await tx.cafeProduct.update({
          where: { id: prod.id },
          data: { stockQuantity: nextStock },
        });

        await tx.cafeInventoryTransaction.create({
          data: {
            cafeId: fullTransfer.sourceCafeId,
            productId: prod.id,
            type: InventoryTransactionType.TRANSFER_OUT,
            quantity: -item.requestedQuantity,
            quantityBefore: prod.stockQuantity,
            quantityAfter: nextStock,
            referenceType: 'InventoryTransfer',
            referenceId: fullTransfer.id,
            reason: `Dispatched to ${fullTransfer.destinationCafe.name} (${fullTransfer.transferNumber})`,
            idempotencyKey: `transfer-out:${fullTransfer.id}:${item.id}`,
            createdByUserId: actorUserId,
          },
        });

        await tx.inventoryTransferItem.update({
          where: { id: item.id },
          data: { dispatchedQuantity: item.requestedQuantity },
        });
      }

      return tx.inventoryTransfer.update({
        where: { id: transferId },
        data: {
          status: InventoryTransferStatus.IN_TRANSIT,
          dispatchedById: actorUserId,
          dispatchedAt: new Date(),
        },
        include: { sourceCafe: true, destinationCafe: true, items: true },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: updated.sourceCafeId,
      action: 'ORG_TRANSFER_DISPATCHED',
      entityType: 'InventoryTransfer',
      entityId: transferId,
      description: `Dispatched transfer ${updated.transferNumber} from ${updated.sourceCafe.name} to ${updated.destinationCafe.name}`,
      ...reqMeta,
    });

    return updated;
  }

  async receiveInventoryTransfer(
    organizationId: string,
    transferId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_INVENTORY',
      requireActiveOrg: true,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const lockedTransfers = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT "id", "status" FROM "inventory_transfers" WHERE "id" = ${transferId} AND "organizationId" = ${organizationId} FOR UPDATE
      `;
      const locked = lockedTransfers[0];
      if (!locked) throw new AppError('Inventory transfer not found', 404);

      if (locked.status === InventoryTransferStatus.RECEIVED) {
        throw new AppError('This inventory transfer has already been received', 409, 'DUPLICATE_TRANSFER_RECEIPT');
      }
      if (locked.status !== InventoryTransferStatus.IN_TRANSIT) {
        throw new AppError(
          `Only IN_TRANSIT transfers can be received (current status: ${locked.status})`,
          400,
          'INVALID_TRANSFER_STATE'
        );
      }

      const fullTransfer = await tx.inventoryTransfer.findUnique({
        where: { id: transferId },
        include: {
          items: { include: { sourceProduct: true } },
          sourceCafe: true,
          destinationCafe: true,
        },
      });
      if (!fullTransfer) throw new AppError('Transfer not found', 404);

      if (!ctx.isPlatformAdmin && !ctx.accessibleBranchIds.includes(fullTransfer.destinationCafeId)) {
        throw new AppError('You do not have access to receive inventory at the destination branch', 403);
      }

      for (const item of fullTransfer.items) {
        let destProductId = item.destinationProductId;
        if (!destProductId && item.sourceProduct.orgCatalogProductId) {
          const matchingByCatalog = await tx.cafeProduct.findFirst({
            where: {
              cafeId: fullTransfer.destinationCafeId,
              orgCatalogProductId: item.sourceProduct.orgCatalogProductId,
            },
            select: { id: true },
          });
          if (matchingByCatalog) destProductId = matchingByCatalog.id;
        }
        if (!destProductId && item.sourceProduct.sku) {
          const matchingBySku = await tx.cafeProduct.findFirst({
            where: {
              cafeId: fullTransfer.destinationCafeId,
              sku: item.sourceProduct.sku,
            },
            select: { id: true },
          });
          if (matchingBySku) destProductId = matchingBySku.id;
        }

        if (!destProductId) {
          const slug = await this.ensureUniqueBranchProductSlug(
            fullTransfer.destinationCafeId,
            item.sourceProduct.name
          );
          const createdDest = await tx.cafeProduct.create({
            data: {
              cafeId: fullTransfer.destinationCafeId,
              orgCatalogProductId: item.sourceProduct.orgCatalogProductId,
              name: item.sourceProduct.name,
              slug,
              shortDescription: item.sourceProduct.shortDescription,
              description: item.sourceProduct.description,
              sku: item.sourceProduct.sku,
              price: item.sourceProduct.price,
              compareAtPrice: item.sourceProduct.compareAtPrice,
              currency: item.sourceProduct.currency,
              status: ProductStatus.PUBLISHED,
              requiresShipping: item.sourceProduct.requiresShipping,
              availableForPickup: item.sourceProduct.availableForPickup,
              trackInventory: true,
              stockQuantity: 0,
              reservedQuantity: 0,
              lowStockThreshold: item.sourceProduct.lowStockThreshold,
              coverImageUrl: item.sourceProduct.coverImageUrl,
            },
          });
          destProductId = createdDest.id;

          if (item.sourceProduct.orgCatalogProductId) {
            await tx.branchProductConfiguration.upsert({
              where: {
                catalogProductId_cafeId: {
                  catalogProductId: item.sourceProduct.orgCatalogProductId,
                  cafeId: fullTransfer.destinationCafeId,
                },
              },
              update: {},
              create: {
                organizationId,
                catalogProductId: item.sourceProduct.orgCatalogProductId,
                cafeId: fullTransfer.destinationCafeId,
                cafeProductId: createdDest.id,
                isAvailable: true,
              },
            });
          }
        }

        const destRows = await tx.$queryRaw<Array<{ id: string; stockQuantity: number }>>`
          SELECT "id", "stockQuantity" FROM "cafe_products" WHERE "id" = ${destProductId} FOR UPDATE
        `;
        const destProd = destRows[0];
        if (!destProd) throw new AppError('Destination product not found', 404);

        const qty = item.dispatchedQuantity > 0 ? item.dispatchedQuantity : item.requestedQuantity;
        const nextStock = destProd.stockQuantity + qty;

        await tx.cafeProduct.update({
          where: { id: destProd.id },
          data: { stockQuantity: nextStock },
        });

        await tx.cafeInventoryTransaction.create({
          data: {
            cafeId: fullTransfer.destinationCafeId,
            productId: destProd.id,
            type: InventoryTransactionType.TRANSFER_IN,
            quantity: qty,
            quantityBefore: destProd.stockQuantity,
            quantityAfter: nextStock,
            referenceType: 'InventoryTransfer',
            referenceId: fullTransfer.id,
            reason: `Received from ${fullTransfer.sourceCafe.name} (${fullTransfer.transferNumber})`,
            idempotencyKey: `transfer-in:${fullTransfer.id}:${item.id}`,
            createdByUserId: actorUserId,
          },
        });

        await tx.inventoryTransferItem.update({
          where: { id: item.id },
          data: {
            destinationProductId: destProd.id,
            receivedQuantity: qty,
          },
        });
      }

      return tx.inventoryTransfer.update({
        where: { id: transferId },
        data: {
          status: InventoryTransferStatus.RECEIVED,
          receivedById: actorUserId,
          receivedAt: new Date(),
        },
        include: { sourceCafe: true, destinationCafe: true, items: true },
      });
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: updated.destinationCafeId,
        action: 'ORG_TRANSFER_RECEIVED',
        entityType: 'InventoryTransfer',
        entityId: transferId,
        description: `Received transfer ${updated.transferNumber} at ${updated.destinationCafe.name}`,
        ...reqMeta,
      }),
      organizationService.notifyOrganizationManagers(
        organizationId,
        `Transfer Received: ${updated.transferNumber}`,
        `${updated.destinationCafe.name} confirmed receipt of inventory transfer ${updated.transferNumber} from ${updated.sourceCafe.name}.`,
        'ORGANIZATION_TRANSFER',
        actorUserId
      ),
    ]);

    return updated;
  }

  async cancelInventoryTransfer(
    organizationId: string,
    transferId: string,
    actorUserId: string,
    reason?: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_INVENTORY',
      allowSuspendedOrgRead: true,
    });

    const transfer = await prisma.inventoryTransfer.findFirst({
      where: { id: transferId, organizationId },
    });
    if (!transfer) throw new AppError('Transfer not found', 404);
    if (
      transfer.status === InventoryTransferStatus.IN_TRANSIT ||
      transfer.status === InventoryTransferStatus.RECEIVED
    ) {
      throw new AppError(
        `Cannot cancel a transfer that is already ${transfer.status}`,
        400
      );
    }

    const updated = await prisma.inventoryTransfer.update({
      where: { id: transferId },
      data: {
        status: InventoryTransferStatus.CANCELLED,
        cancelledById: actorUserId,
        cancelledAt: new Date(),
        cancellationReason: reason ? sanitizePlain(reason).trim() : 'Cancelled by authorized staff',
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_TRANSFER_CANCELLED',
      entityType: 'InventoryTransfer',
      entityId: transferId,
      description: `Cancelled transfer ${updated.transferNumber}`,
      ...reqMeta,
    });

    return updated;
  }

  // =========================================================================
  // 4. MULTI-BRANCH ORDERS, RESERVATIONS & EVENTS
  // =========================================================================

  async listOrganizationOrders(
    organizationId: string,
    actorUserId: string,
    filters?: {
      cafeId?: string;
      status?: string;
      paymentStatus?: string;
      fulfillmentMethod?: string;
      search?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORDERS',
      requestedCafeId: filters?.cafeId || null,
      branchCapability: 'canManageOrders',
      allowSuspendedOrgRead: true,
    });

    const targetBranches = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;
    const page = Math.max(1, Number(filters?.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(filters?.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeOrderWhereInput = {
      cafeId: { in: targetBranches.length > 0 ? targetBranches : ['__none__'] },
      ...(filters?.status ? { status: filters.status as any } : {}),
      ...(filters?.paymentStatus ? { paymentStatus: filters.paymentStatus as any } : {}),
      ...(filters?.fulfillmentMethod ? { fulfillmentMethod: filters.fulfillmentMethod as any } : {}),
      ...(filters?.from || filters?.to
        ? {
            createdAt: {
              ...(filters?.from ? { gte: new Date(filters.from) } : {}),
              ...(filters?.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
      ...(filters?.search
        ? {
            OR: [
              { orderNumber: { contains: filters.search, mode: 'insensitive' } },
              { customerName: { contains: filters.search, mode: 'insensitive' } },
              { customerEmail: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.cafeOrder.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true, branchCode: true } },
          items: { select: { id: true, productName: true, quantity: true, lineTotal: true } },
          returnRequests: { select: { id: true, returnNumber: true, status: true } },
          refunds: { select: { id: true, refundNumber: true, amount: true, status: true, currency: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeOrder.count({ where }),
    ]);

    return {
      orders: orders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        shippingFee: Number(o.shippingFee),
        deliveryFee: Number(o.deliveryFee),
        discountAmount: Number(o.discountAmount),
        promotionDiscountAmount: Number(o.promotionDiscountAmount),
        totalAmount: Number(o.totalAmount),
        totalRefundedAmount: Number(o.totalRefundedAmount),
        items: o.items.map((it) => ({ ...it, lineTotal: Number(it.lineTotal) })),
        refunds: o.refunds.map((rf) => ({ ...rf, amount: Number(rf.amount) })),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async listOrganizationReservationsAndEvents(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_RESERVATIONS_EVENTS',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const targetBranches = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;
    const cafeFilter = { in: targetBranches.length > 0 ? targetBranches : ['__none__'] };

    const [reservations, events] = await Promise.all([
      prisma.cafeInquiry.findMany({
        where: {
          cafeId: cafeFilter,
          category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
        },
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true, branchCode: true } },
          user: { select: { id: true, name: true, email: true } },
          responses: { orderBy: { createdAt: 'desc' }, take: 3 },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.cafeEvent.findMany({
        where: { cafeId: cafeFilter },
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true, branchCode: true } },
        },
        orderBy: { startAt: 'desc' },
        take: 100,
      }),
    ]);

    return {
      reservations,
      events: events.map((e) => ({
        ...e,
        price: e.price !== null ? Number(e.price) : null,
      })),
    };
  }

  async createBranchEvent(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      title: string;
      description: string;
      eventType?: EventType;
      startAt: string;
      endAt: string;
      location?: string;
      capacity?: number;
      price?: number;
      currency?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_RESERVATIONS_EVENTS',
      requestedCafeId: input.cafeId,
      branchCapability: 'canManageEvents',
      requireActiveOrg: true,
    });

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new AppError('Valid event startAt and endAt (after startAt) are required', 400);
    }

    const title = sanitizePlain(input.title || '').trim();
    if (!title) throw new AppError('Event title is required', 400);

    const slug = `${generateSlug(title) || 'event'}-${crypto.randomBytes(3).toString('hex')}`;
    const branch = ctx.accessibleBranches.find((b) => b.id === input.cafeId)!;

    const event = await prisma.cafeEvent.create({
      data: {
        cafeId: input.cafeId,
        title,
        slug,
        description: sanitizePlain(input.description || title).trim(),
        eventType: input.eventType || EventType.COMMUNITY,
        status: TimeSensitiveStatus.PUBLISHED,
        startAt,
        endAt,
        timezone: ctx.organization.defaultTimezone || 'Asia/Manila',
        location: input.location ? sanitizePlain(input.location).trim() : branch.name,
        capacity: input.capacity ?? null,
        price: input.price !== undefined && input.price !== null ? new Decimal(input.price) : null,
        currency: (input.currency || ctx.organization.defaultCurrency || 'PHP').toUpperCase(),
        createdById: actorUserId,
        publishedAt: new Date(),
      },
      include: { cafe: { select: { id: true, name: true, slug: true } } },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'ORG_BRANCH_EVENT_CREATED',
      entityType: 'CafeEvent',
      entityId: event.id,
      description: `Created event "${event.title}" for branch "${branch.name}"`,
      ...reqMeta,
    });

    return { ...event, price: event.price !== null ? Number(event.price) : null };
  }

  // =========================================================================
  // 5. ORGANIZATION MARKETING, ADVERTISING & LOYALTY
  // =========================================================================

  async listOrganizationMarketing(organizationId: string, actorUserId: string, cafeId?: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_MARKETING',
      requestedCafeId: cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const targetBranchIds = cafeId ? [cafeId] : ctx.accessibleBranchIds;
    const branchFilter = { in: targetBranches.lengthOrNone(targetBranchIds) };

    const [campaigns, adCampaigns, loyaltyPrograms] = await Promise.all([
      prisma.promotionalCampaign.findMany({
        where: {
          OR: [
            { organizationId },
            { cafeId: branchFilter },
          ],
        },
        include: {
          cafe: { select: { id: true, name: true, slug: true } },
          eligibleBranches: {
            include: { cafe: { select: { id: true, name: true, slug: true } } },
          },
          coupons: true,
          _count: { select: { redemptions: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.advertisingCampaign.findMany({
        where: {
          OR: [{ organizationId }, { cafeId: branchFilter }],
        },
        include: {
          cafe: { select: { id: true, name: true, slug: true } },
          placement: { select: { id: true, name: true, key: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.cafeLoyaltyProgram.findMany({
        where: {
          OR: [{ organizationId }, { cafeId: branchFilter }],
        },
        include: {
          cafe: { select: { id: true, name: true, slug: true } },
          eligibleBranches: {
            include: { cafe: { select: { id: true, name: true, slug: true } } },
          },
          _count: { select: { accounts: true, rewards: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      campaigns: campaigns.map((c) => ({
        ...c,
        discountValue: Number(c.discountValue),
        maxDiscountAmount: c.maxDiscountAmount !== null ? Number(c.maxDiscountAmount) : null,
        minOrderAmount: c.minOrderAmount !== null ? Number(c.minOrderAmount) : null,
        coupons: c.coupons.map((cp) => ({
          ...cp,
          discountValue: cp.discountValue !== null ? Number(cp.discountValue) : null,
          maxDiscountAmount: cp.maxDiscountAmount !== null ? Number(cp.maxDiscountAmount) : null,
          minOrderAmount: cp.minOrderAmount !== null ? Number(cp.minOrderAmount) : null,
        })),
      })),
      adCampaigns: adCampaigns.map((ad) => ({
        ...ad,
        budgetAmount: Number(ad.budgetAmount),
        spentAmount: Number(ad.spentAmount),
        unitRateSnapshot: Number(ad.unitRateSnapshot),
      })),
      loyaltyPrograms,
      loyaltyScope: ctx.organization.policy?.loyaltyScope || OrganizationLoyaltyScope.BRANCH_ONLY,
    };
  }

  async createOrganizationPromotionalCampaign(
    organizationId: string,
    actorUserId: string,
    input: {
      name: string;
      description: string;
      campaignType?: CampaignType;
      discountValueType?: DiscountValueType;
      discountValue: number;
      maxDiscountAmount?: number | null;
      minOrderAmount?: number | null;
      startAt: string;
      endAt: string;
      eligibleBranchIds: string[];
      couponCode?: string;
      activateImmediately?: boolean;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_MARKETING',
      requireActiveOrg: true,
      allowSuspendedOrgRead: false,
    });

    if (ctx.organization.policy && !ctx.organization.policy.allowOrgWidePromotions) {
      throw new AppError('Organization-level promotions are disabled by organization policy', 403);
    }

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new AppError('Valid startAt and endAt (after startAt) are required', 400);
    }

    const branchIds = Array.from(new Set(input.eligibleBranchIds || [])).filter(Boolean);
    if (branchIds.length === 0) {
      throw new AppError(
        'Explicitly select at least one eligible branch (promotions do not auto-apply to all branches silently)',
        400
      );
    }

    for (const bid of branchIds) {
      if (!ctx.accessibleBranchIds.includes(bid)) {
        throw new AppError(`Branch "${bid}" is not accessible or not in this organization`, 403);
      }
    }

    const discountType = input.discountValueType || DiscountValueType.PERCENTAGE;
    if (discountType === DiscountValueType.PERCENTAGE && (input.discountValue <= 0 || input.discountValue > 100)) {
      throw new AppError('Percentage discount must be between 0.01 and 100', 400);
    }
    if (discountType === DiscountValueType.FIXED_AMOUNT && input.discountValue <= 0) {
      throw new AppError('Fixed discount amount must be positive', 400);
    }

    const name = sanitizePlain(input.name || '').trim();
    if (!name) throw new AppError('Campaign name is required', 400);

    const slug = `${generateSlug(name) || 'org-promo'}-${crypto.randomBytes(3).toString('hex')}`;
    const rawCode = (input.couponCode || generateCryptoCouponCode('ORG'))
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (rawCode.length < 3) throw new AppError('Coupon code must be at least 3 characters', 400);
    const dupCoupon = await prisma.promotionalCoupon.findUnique({
      where: { normalizedCode: rawCode },
      select: { id: true },
    });
    if (dupCoupon) {
      throw new AppError(`Coupon code "${rawCode}" is already in use`, 409);
    }

    const now = new Date();
    const status = input.activateImmediately
      ? startAt > now
        ? CampaignStatus.SCHEDULED
        : CampaignStatus.ACTIVE
      : CampaignStatus.DRAFT;

    const campaign = await prisma.promotionalCampaign.create({
      data: {
        organizationId,
        cafeId: null,
        scope: CampaignScope.ORGANIZATION,
        name,
        slug,
        description: sanitizePlain(input.description || name).trim(),
        campaignType:
          input.campaignType ||
          (discountType === DiscountValueType.FIXED_AMOUNT
            ? CampaignType.FIXED_AMOUNT_DISCOUNT
            : CampaignType.PERCENTAGE_DISCOUNT),
        status,
        startAt,
        endAt,
        timezone: ctx.organization.defaultTimezone || 'Asia/Manila',
        discountValueType: discountType,
        discountValue: new Decimal(Number(input.discountValue).toFixed(2)),
        maxDiscountAmount:
          input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
            ? new Decimal(Number(input.maxDiscountAmount).toFixed(2))
            : null,
        minOrderAmount:
          input.minOrderAmount !== undefined && input.minOrderAmount !== null
            ? new Decimal(Number(input.minOrderAmount).toFixed(2))
            : null,
        customerEligibility: CustomerEligibilityType.ALL,
        usageLimitTotal: input.usageLimitTotal ?? null,
        usageLimitPerCustomer: input.usageLimitPerCustomer ?? null,
        appliesToAllProducts: true,
        isPublic: true,
        createdById: actorUserId,
        eligibleBranches: {
          create: branchIds.map((bid) => ({
            cafeId: bid,
            isEligible: true,
          })),
        },
        coupons: {
          create: {
            organizationId,
            cafeId: null,
            code: rawCode,
            normalizedCode: rawCode,
            status: CouponStatus.ACTIVE,
            startsAt: startAt,
            endsAt: endAt,
            usageLimitTotal: input.usageLimitTotal ?? null,
            usageLimitPerCustomer: input.usageLimitPerCustomer ?? null,
            createdById: actorUserId,
          },
        },
      },
      include: {
        eligibleBranches: { include: { cafe: { select: { id: true, name: true, slug: true } } } },
        coupons: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_CAMPAIGN_CREATED',
      entityType: 'PromotionalCampaign',
      entityId: campaign.id,
      description: `Created organization campaign "${campaign.name}" across ${branchIds.length} selected branch(es) with coupon ${rawCode}`,
      details: { eligibleBranchIds: branchIds, couponCode: rawCode, status },
      ...reqMeta,
    });

    return {
      ...campaign,
      discountValue: Number(campaign.discountValue),
      maxDiscountAmount: campaign.maxDiscountAmount !== null ? Number(campaign.maxDiscountAmount) : null,
      minOrderAmount: campaign.minOrderAmount !== null ? Number(campaign.minOrderAmount) : null,
    };
  }

  async configureOrganizationLoyalty(
    organizationId: string,
    actorUserId: string,
    input: {
      primaryCafeId: string;
      name: string;
      description?: string;
      pointsPerVisit?: number;
      minimumRedemptionPoints?: number;
      loyaltyScope: OrganizationLoyaltyScope;
      participatingBranchIds: string[];
      activateProgram?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_LOYALTY',
      requestedCafeId: input.primaryCafeId,
      requireActiveOrg: true,
    });

    const selectedBranches = Array.from(new Set(input.participatingBranchIds || [])).filter(Boolean);
    for (const bid of selectedBranches) {
      if (!ctx.accessibleBranchIds.includes(bid)) {
        throw new AppError(`Branch "${bid}" is not accessible in this organization`, 403);
      }
    }

    const programScope =
      input.loyaltyScope === OrganizationLoyaltyScope.BRANCH_ONLY
        ? LoyaltyProgramScope.CAFE
        : LoyaltyProgramScope.ORGANIZATION;

    const effectiveBranches =
      input.loyaltyScope === OrganizationLoyaltyScope.BRANCH_ONLY
        ? [input.primaryCafeId]
        : input.loyaltyScope === OrganizationLoyaltyScope.ORGANIZATION
        ? ctx.allBranches.map((b) => b.id)
        : selectedBranches.length > 0
        ? selectedBranches
        : [input.primaryCafeId];

    const program = await prisma.$transaction(async (tx) => {
      await tx.organizationPolicy.upsert({
        where: { organizationId },
        update: { loyaltyScope: input.loyaltyScope, updatedById: actorUserId },
        create: { organizationId, loyaltyScope: input.loyaltyScope, updatedById: actorUserId },
      });

      const prog = await tx.cafeLoyaltyProgram.upsert({
        where: { cafeId: input.primaryCafeId },
        update: {
          organizationId,
          scope: programScope,
          name: sanitizePlain(input.name).trim(),
          description: input.description ? sanitizePlain(input.description).trim() : undefined,
          pointsPerVisit: input.pointsPerVisit ?? 10,
          minimumRedemptionPoints: input.minimumRedemptionPoints ?? 50,
          ...(input.activateProgram ? { status: LoyaltyProgramStatus.ACTIVE } : {}),
        },
        create: {
          cafeId: input.primaryCafeId,
          organizationId,
          scope: programScope,
          name: sanitizePlain(input.name).trim(),
          description: input.description ? sanitizePlain(input.description).trim() : null,
          pointsPerVisit: input.pointsPerVisit ?? 10,
          minimumRedemptionPoints: input.minimumRedemptionPoints ?? 50,
          status: input.activateProgram ? LoyaltyProgramStatus.ACTIVE : LoyaltyProgramStatus.DRAFT,
        },
      });

      await tx.loyaltyProgramBranch.deleteMany({
        where: { programId: prog.id },
      });

      for (const bid of effectiveBranches) {
        await tx.loyaltyProgramBranch.create({
          data: {
            programId: prog.id,
            cafeId: bid,
            canEarn: true,
            canRedeem: true,
          },
        });
      }

      return tx.cafeLoyaltyProgram.findUnique({
        where: { id: prog.id },
        include: {
          eligibleBranches: { include: { cafe: { select: { id: true, name: true, slug: true } } } },
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.primaryCafeId,
      action: 'ORG_LOYALTY_CONFIGURED',
      entityType: 'CafeLoyaltyProgram',
      entityId: program?.id,
      description: `Configured ${input.loyaltyScope} loyalty scope across ${effectiveBranches.length} branch(es)`,
      details: { loyaltyScope: input.loyaltyScope, effectiveBranches },
      ...reqMeta,
    });

    return program;
  }
}

declare global {
  interface Array<T> {
    lengthOrNone?: (arr: T[]) => T[];
  }
}

const targetBranches = {
  lengthOrNone(arr: string[]): string[] {
    return arr.length > 0 ? arr : ['__none__'];
  },
};

export const organizationOperationsService = new OrganizationOperationsService();
export default organizationOperationsService;
