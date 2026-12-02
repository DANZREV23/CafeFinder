import '../loadEnv.js';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  GoodsReceiptStatus,
  InventoryTransactionType,
  InventoryTransferStatus,
  OrganizationMemberStatus,
  OrganizationRole,
  ProductStatus,
  PurchaseOrderAllocationMode,
  PurchaseOrderApprovalDecision,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  Role,
  SupplierCommunicationChannel,
  SupplierStatus,
} from '@prisma/client';
import { connectWithRetry, prisma } from '../config/database.js';
import { PROCUREMENT_DOCS_DIR } from '../config/upload.js';
import { createApp } from '../app.js';
import { generateToken, hashToken } from '../utils/auth.js';
import { organizationService } from '../services/organizationService.js';
import { organizationOperationsService } from '../services/organizationOperationsService.js';
import { procurementReceivingService } from '../services/procurement/procurementReceivingService.js';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function ensureStage53SchemaIfEmbedded() {
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "business_organizations" LIMIT 1`);
  } catch {
    const s51Path = path.resolve(
      process.cwd(),
      'prisma/migrations/20261124000000_stage51_multi_branch_organizations/migration.sql'
    );
    await prisma.$executeRawUnsafe(fs.readFileSync(s51Path, 'utf-8'));
  }

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "staff_branch_assignments" LIMIT 1`);
  } catch {
    const s52Path = path.resolve(
      process.cwd(),
      'prisma/migrations/20261125000000_stage52_workforce_operations/migration.sql'
    );
    await prisma.$executeRawUnsafe(fs.readFileSync(s52Path, 'utf-8'));
  }

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "suppliers" LIMIT 1`);
  } catch {
    console.log('[Stage53 Test] Applying Stage 53 migration SQL...');
    const s53Path = path.resolve(
      process.cwd(),
      'prisma/migrations/20261126000000_stage53_multi_branch_procurement/migration.sql'
    );
    await prisma.$executeRawUnsafe(fs.readFileSync(s53Path, 'utf-8'));
  }
}

async function createSessionToken(userId: string): Promise<string> {
  const raw = generateToken();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + 2 * 3600 * 1000),
    },
  });
  return raw;
}

// Valid minimal 1x1 PNG bytes
const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function apiJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  token: string,
  orgId?: string,
  body?: unknown
): Promise<{ status: number; json: any; text: string; buffer: Buffer; headers: Headers }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (orgId) headers['x-organization-id'] = orgId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ab = await res.arrayBuffer();
  const buffer = Buffer.from(ab);
  const text = buffer.toString('utf8');
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON payload (PDF, CSV, PNG)
  }
  return { status: res.status, json, text, buffer, headers: res.headers };
}

async function runStage53Tests() {
  console.log('===================================================================');
  console.log('   Stage 53: Multi-Branch Procurement, Suppliers & POs Suite       ');
  console.log('===================================================================');

  await connectWithRetry();
  await ensureStage53SchemaIfEmbedded();

  const ts = Date.now();
  const cleanup = {
    userIds: [] as string[],
    cafeIds: [] as string[],
    orgIds: [] as string[],
    docFilenames: [] as string[],
  };

  let httpServer: http.Server | null = null;

  try {
    const app = await createApp();
    httpServer = http.createServer(app);
    await new Promise<void>((resolve) => httpServer!.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    assert(addr && typeof addr === 'object', 'Failed to bind ephemeral HTTP test server');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // -----------------------------------------------------------------------
    // SEED ACTORS, TWO ORGANIZATIONS, BRANCHES & PRODUCTS
    // -----------------------------------------------------------------------
    const [ownerA, adminUser, financeMgr, opsMgr, branch1Mgr, staffB1, outsiderOwner] =
      await Promise.all([
        prisma.user.create({
          data: {
            email: `s53-owner-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Owner',
            role: Role.OWNER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-admin-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Platform Admin',
            role: Role.ADMIN,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-finance-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Finance Mgr',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-ops-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Ops Mgr',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-bm1-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Branch1 Mgr',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-staff1-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Branch1 Staff',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s53-outsider-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage53 Outsider Owner',
            role: Role.OWNER,
            status: 'ACTIVE',
          },
        }),
      ]);

    cleanup.userIds.push(
      ownerA.id,
      adminUser.id,
      financeMgr.id,
      opsMgr.id,
      branch1Mgr.id,
      staffB1.id,
      outsiderOwner.id
    );

    const [ownerToken, financeToken, opsToken, bm1Token, staffToken, outsiderToken] =
      await Promise.all([
        createSessionToken(ownerA.id),
        createSessionToken(financeMgr.id),
        createSessionToken(opsMgr.id),
        createSessionToken(branch1Mgr.id),
        createSessionToken(staffB1.id),
        createSessionToken(outsiderOwner.id),
      ]);

    const orgA = await organizationService.createOrganization(ownerA.id, {
      name: `Highland Roasters ${ts}`,
      legalName: 'Highland Roasters Davao Inc.',
      city: 'Davao City',
      defaultCurrency: 'PHP',
      defaultTimezone: 'Asia/Manila',
    });
    const orgB = await organizationService.createOrganization(outsiderOwner.id, {
      name: `Rival Beans Co ${ts}`,
      legalName: 'Rival Beans Co.',
      city: 'Cebu City',
      defaultCurrency: 'PHP',
      defaultTimezone: 'Asia/Manila',
    });
    cleanup.orgIds.push(orgA.id, orgB.id);

    await organizationService.adminApproveOrganization(orgA.id, adminUser.id);
    await organizationService.adminApproveOrganization(orgB.id, adminUser.id);

    const branch1 = await organizationOperationsService.createBranch(orgA.id, ownerA.id, {
      name: `Highland Poblacion ${ts}`,
      branchCode: 'DVO-01',
      address: '12 San Pedro St',
      city: 'Davao City',
      publishImmediately: true,
    });
    const branch2 = await organizationOperationsService.createBranch(orgA.id, ownerA.id, {
      name: `Highland Lanang ${ts}`,
      branchCode: 'DVO-02',
      address: '88 J.P. Laurel Ave',
      city: 'Davao City',
      publishImmediately: true,
    });
    const branchB = await organizationOperationsService.createBranch(orgB.id, outsiderOwner.id, {
      name: `Rival Cebu HQ ${ts}`,
      branchCode: 'CEB-01',
      address: '5 Osmena Blvd',
      city: 'Cebu City',
      publishImmediately: true,
    });
    cleanup.cafeIds.push(branch1.id, branch2.id, branchB.id);

    // Organization roles setup on Org A
    await Promise.all([
      prisma.organizationMember.create({
        data: {
          organizationId: orgA.id,
          userId: financeMgr.id,
          role: OrganizationRole.FINANCE_MANAGER,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: true,
        },
      }),
      prisma.organizationMember.create({
        data: {
          organizationId: orgA.id,
          userId: opsMgr.id,
          role: OrganizationRole.OPERATIONS_MANAGER,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: true,
        },
      }),
      prisma.organizationMember.create({
        data: {
          organizationId: orgA.id,
          userId: branch1Mgr.id,
          role: OrganizationRole.BRANCH_MANAGER,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: false,
          branchAccess: {
            create: {
              cafeId: branch1.id,
              canManageBranch: true,
              canManageProducts: true,
              canManageInventory: true,
              canManageOrders: true,
            },
          },
        },
      }),
      prisma.organizationMember.create({
        data: {
          organizationId: orgA.id,
          userId: staffB1.id,
          role: OrganizationRole.STAFF,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: false,
          branchAccess: {
            create: {
              cafeId: branch1.id,
              canManageBranch: false,
              canManageProducts: false,
              canManageInventory: false,
              canManageOrders: true,
            },
          },
        },
      }),
    ]);

    // Configure Org A procurement policies via HTTP PUT /api/organizations/:id/policies
    const policyRes = await apiJson(
      baseUrl,
      'PUT',
      `/api/organizations/${orgA.id}/policies`,
      ownerToken,
      orgA.id,
      {
        requirePurchaseRequestApproval: true,
        requirePurchaseOrderApproval: true,
        preventSelfApproveProcurement: true,
        allowBranchManagersApprovePo: false,
        branchManagerPoApprovalLimit: 5000,
        financeManagerPoApprovalLimit: 10000,
        operationsManagerPoApprovalLimit: 20000,
        procurementDefaultCurrency: 'PHP',
        autoFlagOverDelivery: true,
      }
    );
    assert(policyRes.status === 200, `Policy update returned 200 (got ${policyRes.status}: ${policyRes.text})`);

    // Create Org catalog item synced to both Branch 1 & Branch 2 + branch products with stock
    const catalogBean = await prisma.organizationCatalogProduct.create({
      data: {
        organizationId: orgA.id,
        name: `Mt Apo Single Origin Beans 1kg ${ts}`,
        slug: `mt-apo-beans-${ts}`,
        baseSku: `SKU-APO-${ts}`,
        defaultPrice: 890,
        defaultCurrency: 'PHP',
        isActive: true,
        defaultTrackInventory: true,
      },
    });

    const prodB1 = await prisma.cafeProduct.create({
      data: {
        cafeId: branch1.id,
        orgCatalogProductId: catalogBean.id,
        name: `Mt Apo Single Origin Beans 1kg ${ts}`,
        slug: `mt-apo-b1-${ts}`,
        sku: `B1-APO-${ts}`,
        price: 890,
        currency: 'PHP',
        status: ProductStatus.PUBLISHED,
        trackInventory: true,
        stockQuantity: 10,
      },
    });

    const prodB2 = await prisma.cafeProduct.create({
      data: {
        cafeId: branch2.id,
        orgCatalogProductId: catalogBean.id,
        name: `Mt Apo Single Origin Beans 1kg ${ts}`,
        slug: `mt-apo-b2-${ts}`,
        sku: `B2-APO-${ts}`,
        price: 920,
        currency: 'PHP',
        status: ProductStatus.PUBLISHED,
        trackInventory: true,
        stockQuantity: 5,
      },
    });

    const prodB1Milk = await prisma.cafeProduct.create({
      data: {
        cafeId: branch1.id,
        name: `Barista Oat Milk 1L ${ts}`,
        slug: `oat-milk-b1-${ts}`,
        sku: `B1-OAT-${ts}`,
        price: 210,
        currency: 'PHP',
        status: ProductStatus.PUBLISHED,
        trackInventory: true,
        stockQuantity: 4,
      },
    });

    console.log('[PASS] 0. Seeded Org A, Org B, 3 branches, RBAC roles, policies & catalog products');

    // -----------------------------------------------------------------------
    // TEST 1: Supplier CRUD, Duplicate Warning Detection, Activation & Archival
    // -----------------------------------------------------------------------
    const sup1Create = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/suppliers',
      ownerToken,
      orgA.id,
      {
        companyName: '=CMD|"/C calc"!A0 Davao Coffee Farms',
        contactPerson: 'Elena Santos',
        email: 'orders@davaocoffeefarms.ph',
        phone: '+63 917 555 0101',
        city: 'Davao City',
        country: 'Philippines',
        paymentTerms: 'NET_30',
        currency: 'PHP',
        notes: 'Primary roasted coffee partner',
      }
    );
    assert(sup1Create.status === 201, `Create supplier 1 returns 201 (got ${sup1Create.status})`);
    const sup1 = sup1Create.json.data.supplier;
    assert(sup1.status === SupplierStatus.ACTIVE, 'New supplier starts ACTIVE');

    // Duplicate warning check with different casing/formatting
    const dupCheck = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/suppliers/check-duplicates',
      ownerToken,
      orgA.id,
      {
        companyName: '=cmd|"/c calc"!a0  davao coffee farms!!!',
        email: 'ORDERS@DAVAOCOFFEEFARMS.PH',
        phone: '0917-555-0101',
      }
    );
    assert(dupCheck.status === 200 && dupCheck.json.data.hasWarnings === true, 'Duplicate check flags normalized name/email');
    assert(dupCheck.json.data.warnings[0].supplierId === sup1.id, 'Duplicate warning points to existing supplier 1');

    // Create second active supplier (USD to test multi-currency report separation) + temporary supplier for archival
    const sup2Create = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/suppliers',
      opsToken,
      orgA.id,
      {
        companyName: `Nordic Oat Import Supply ${ts}`,
        contactPerson: 'Carl Mendoza',
        email: `oat-import-${ts}@example.com`,
        phone: '+63 917 888 2200',
        city: 'Makati',
        paymentTerms: 'NET_15',
        currency: 'USD',
      }
    );
    assert(sup2Create.status === 201, 'Ops manager creates USD supplier 2');
    const sup2 = sup2Create.json.data.supplier;

    const supTempRes = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/suppliers',
      ownerToken,
      orgA.id,
      {
        companyName: `Temp Packaging Co ${ts}`,
        paymentTerms: 'COD',
        currency: 'PHP',
      }
    );
    const supTemp = supTempRes.json.data.supplier;

    // Deactivate then Archive temp supplier
    const deactivateRes = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/suppliers/${supTemp.id}/status`,
      ownerToken,
      orgA.id,
      { status: SupplierStatus.INACTIVE }
    );
    assert(deactivateRes.status === 200 && deactivateRes.json.data.status === SupplierStatus.INACTIVE, 'Supplier deactivated');

    const archiveRes = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/suppliers/${supTemp.id}/status`,
      ownerToken,
      orgA.id,
      { status: SupplierStatus.ARCHIVED }
    );
    assert(
      archiveRes.status === 200 && archiveRes.json.data.status === SupplierStatus.ARCHIVED && Boolean(archiveRes.json.data.archivedAt),
      'Supplier archived without deleting record'
    );

    const searchSupRes = await apiJson(
      baseUrl,
      'GET',
      '/api/organization/procurement/suppliers?search=Davao',
      bm1Token,
      orgA.id
    );
    assert(searchSupRes.status === 200 && searchSupRes.json.data.some((s: any) => s.id === sup1.id), 'Supplier search finds Davao Coffee Farms');
    assert(!searchSupRes.json.data.some((s: any) => s.id === supTemp.id), 'Archived supplier excluded from default active list');
    console.log('[PASS] 1. Supplier CRUD, normalized duplicate detection, search, activation & archival verified');

    // -----------------------------------------------------------------------
    // TEST 2: Supplier Product Catalog, Price History & Retail Selling Price Isolation
    // -----------------------------------------------------------------------
    const sp1Create = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/supplier-products',
      ownerToken,
      orgA.id,
      {
        supplierId: sup1.id,
        cafeProductId: prodB1.id,
        orgCatalogProductId: catalogBean.id,
        supplierProductCode: 'DCF-APO-1KG',
        supplierProductName: 'Mt Apo Roasted Beans 1kg Bag',
        unitOfMeasure: 'BAG',
        purchaseUnitPrice: 450,
        currency: 'PHP',
        minimumOrderQuantity: 5,
        leadTimeDays: 3,
      }
    );
    assert(sp1Create.status === 201, `Create supplier product 1 returns 201 (got ${sp1Create.status})`);
    const sp1 = sp1Create.json.data;

    // Second supplier offering same catalog product at higher price to test comparison
    const sup3Res = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/suppliers',
      ownerToken,
      orgA.id,
      {
        companyName: `Bukidnon Roasters ${ts}`,
        currency: 'PHP',
        paymentTerms: 'NET_30',
      }
    );
    const sup3 = sup3Res.json.data.supplier;

    const sp3Create = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/supplier-products',
      ownerToken,
      orgA.id,
      {
        supplierId: sup3.id,
        orgCatalogProductId: catalogBean.id,
        supplierProductCode: 'BUK-APO-1KG',
        supplierProductName: 'Bukidnon Highland Beans 1kg',
        unitOfMeasure: 'BAG',
        purchaseUnitPrice: 520,
        currency: 'PHP',
        minimumOrderQuantity: 2,
        leadTimeDays: 5,
      }
    );
    assert(sp3Create.status === 201, 'Second supplier product created for comparison');

    // Update sp1 purchase price from 450 -> 475 -> verify price history recorded & retail prices untouched
    const sp1Update = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/supplier-products/${sp1.id}`,
      ownerToken,
      orgA.id,
      {
        purchaseUnitPrice: 475,
        priceChangeReason: 'Harvest seasonal rate adjustment',
      }
    );
    assert(sp1Update.status === 200 && sp1Update.json.data.purchaseUnitPrice === 475, 'Supplier product purchase price updated to 475');

    const [prodB1AfterPrice, prodB2AfterPrice, catAfterPrice, histRows] = await Promise.all([
      prisma.cafeProduct.findUnique({ where: { id: prodB1.id } }),
      prisma.cafeProduct.findUnique({ where: { id: prodB2.id } }),
      prisma.organizationCatalogProduct.findUnique({ where: { id: catalogBean.id } }),
      prisma.supplierProductPriceHistory.findMany({ where: { supplierProductId: sp1.id } }),
    ]);
    assert(Number(prodB1AfterPrice!.price) === 890, 'Retail price at Branch 1 remains 890');
    assert(Number(prodB2AfterPrice!.price) === 920, 'Retail price at Branch 2 remains 920');
    assert(Number(catAfterPrice!.defaultPrice) === 890, 'Org catalog retail defaultPrice remains 890');
    assert(histRows.length >= 2, 'SupplierProductPriceHistory tracks initial + updated purchase price');

    // Compare supplier prices
    const compareRes = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/supplier-products/compare?orgCatalogProductId=${catalogBean.id}`,
      bm1Token,
      orgA.id
    );
    assert(compareRes.status === 200 && compareRes.json.data.length >= 1, 'Price comparison returns grouped catalog entries');
    const apoGroup = compareRes.json.data.find((g: any) => g.offers.length === 2);
    assert(apoGroup, 'Price comparison groups both suppliers together');
    const cheapest = apoGroup.offers.find((o: any) => o.isLowestPriceInCurrency);
    assert(cheapest && cheapest.supplierId === sup1.id && cheapest.purchaseUnitPrice === 475, 'Lowest supplier offer marked accurately');

    // USD oat milk catalog product for supplier 2
    const sp2OatRes = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/supplier-products',
      ownerToken,
      orgA.id,
      {
        supplierId: sup2.id,
        cafeProductId: prodB1Milk.id,
        supplierProductCode: 'OAT-IMPORT-CASE',
        supplierProductName: 'Barista Oat Milk Case (1L)',
        unitOfMeasure: 'CARTON',
        purchaseUnitPrice: 25,
        currency: 'USD',
        minimumOrderQuantity: 10,
        leadTimeDays: 7,
      }
    );
    assert(sp2OatRes.status === 201, 'Created USD supplier product');
    const sp2Oat = sp2OatRes.json.data;
    console.log('[PASS] 2. Supplier product catalog, price history, comparison & retail price isolation verified');

    // -----------------------------------------------------------------------
    // TEST 3: Purchase Request Workflow (Staff Create/Submit, Reject w/ Reason, Approve, Convert & No Dup Convert)
    // -----------------------------------------------------------------------
    const prRejectCreate = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/requests',
      staffToken,
      orgA.id,
      {
        cafeId: branch1.id,
        reason: 'Low bean stock ahead of weekend festival',
        submitImmediately: true,
        items: [
          {
            cafeProductId: prodB1.id,
            supplierProductId: sp1.id,
            suggestedSupplierId: sup1.id,
            requestedQuantity: 12,
          },
        ],
      }
    );
    assert(prRejectCreate.status === 201 && prRejectCreate.json.data.status === PurchaseRequestStatus.SUBMITTED, 'Staff creates and submits PR');
    const pr1 = prRejectCreate.json.data;

    // Staff cannot approve PR
    const staffApproveBlocked = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr1.id}/approve`,
      staffToken,
      orgA.id,
      {}
    );
    assert(staffApproveBlocked.status === 403, 'STAFF cannot approve purchase requests');

    // Rejection without reason must fail 400
    const rejectNoReason = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr1.id}/reject`,
      bm1Token,
      orgA.id,
      { reason: 'No' }
    );
    assert(rejectNoReason.status === 400, 'Rejecting PR requires >= 3 char reason');

    // Branch manager reviews then rejects PR1 with reason
    const reviewPr1 = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr1.id}/review`,
      bm1Token,
      orgA.id
    );
    assert(reviewPr1.status === 200 && reviewPr1.json.data.status === PurchaseRequestStatus.UNDER_REVIEW, 'Manager moves PR to UNDER_REVIEW');

    const rejectPr1 = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr1.id}/reject`,
      bm1Token,
      orgA.id,
      { reason: 'Wait for monthly consolidated roaster order' }
    );
    assert(rejectPr1.status === 200 && rejectPr1.json.data.status === PurchaseRequestStatus.REJECTED, 'Manager rejects PR with reason');

    // Create & approve PR2 -> convert to PO
    const pr2Create = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/requests',
      staffToken,
      orgA.id,
      {
        cafeId: branch1.id,
        reason: 'Weekly restock for Poblacion Espresso Bar',
        submitImmediately: true,
        items: [
          {
            cafeProductId: prodB1.id,
            supplierProductId: sp1.id,
            suggestedSupplierId: sup1.id,
            requestedQuantity: 10,
          },
        ],
      }
    );
    const pr2 = pr2Create.json.data;

    const approvePr2 = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr2.id}/approve`,
      bm1Token,
      orgA.id,
      { notes: 'Approved for Branch 1 restock' }
    );
    assert(approvePr2.status === 200 && approvePr2.json.data.status === PurchaseRequestStatus.APPROVED, 'Branch manager approves Branch 1 PR');

    // Convert PR2 to PO (10 units * 475 = 4750 PHP)
    const convertPr2 = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr2.id}/convert-to-po`,
      opsToken,
      orgA.id,
      {
        supplierId: sup1.id,
        taxRatePercent: 12,
        shippingCost: 150,
        discountAmount: 100,
      }
    );
    assert(convertPr2.status === 201 && convertPr2.json.data.status === PurchaseOrderStatus.DRAFT, 'Approved PR converts to Draft PO');
    const poFromPr = convertPr2.json.data;
    // Subtotal 4750 - 100 = 4650; Tax 12% of 4650 = 558.00; + 150 shipping = 5358.00
    assert(poFromPr.subtotal === 4750, `PR->PO subtotal is 4750 (got ${poFromPr.subtotal})`);
    assert(poFromPr.grandTotal === 5358, `PR->PO grandTotal is 5358 (got ${poFromPr.grandTotal})`);

    // Duplicate conversion blocked with 409
    const dupConvert = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/requests/${pr2.id}/convert-to-po`,
      opsToken,
      orgA.id,
      { supplierId: sup1.id }
    );
    assert(dupConvert.status === 409 && dupConvert.json.error?.code === 'PR_ALREADY_CONVERTED', 'Duplicate PR->PO conversion blocked (409)');
    console.log('[PASS] 3. Purchase Request lifecycle, rejection reason rule & atomic PR->PO conversion verified');

    // -----------------------------------------------------------------------
    // TEST 4: Manual PO, Server Price Authority, Approval Policies, Self-Approval Block, Rejection & PDF
    // -----------------------------------------------------------------------
    // Client attempts to inject fake unitPrice: 1 on linked supplierProduct -> server MUST ignore it and use 475
    const manualPoCreate = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/orders',
      opsToken,
      orgA.id,
      {
        supplierId: sup1.id,
        allocationMode: PurchaseOrderAllocationMode.SINGLE_BRANCH,
        destinationCafeId: branch1.id,
        taxRatePercent: 0,
        shippingCost: 0,
        discountAmount: 0,
        notes: 'Urgent bean refill',
        items: [
          {
            supplierProductId: sp1.id,
            cafeProductId: prodB1.id,
            orderedQuantity: 30, // 30 * 475 = 14,250 PHP (exceeds Finance limit 10,000, within Ops limit 20,000)
            unitPrice: 1, // tamper attempt!
          },
        ],
      }
    );
    assert(manualPoCreate.status === 201, `Manual PO created (got ${manualPoCreate.status})`);
    const poManual = manualPoCreate.json.data.purchaseOrder;
    assert(poManual.grandTotal === 14250, `Server ignored forged client unitPrice (grandTotal=${poManual.grandTotal})`);

    // Edit draft PO (30 -> 25 = 11,875 PHP)
    const editDraftRes = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/orders/${poManual.id}`,
      opsToken,
      orgA.id,
      {
        items: [
          {
            supplierProductId: sp1.id,
            cafeProductId: prodB1.id,
            orderedQuantity: 25,
          },
        ],
      }
    );
    assert(editDraftRes.status === 200 && editDraftRes.json.data.grandTotal === 11875, 'Draft PO edited & recalculated cleanly');

    // Submit PO -> PENDING_APPROVAL
    const submitPoRes = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/submit`,
      opsToken,
      orgA.id
    );
    assert(submitPoRes.status === 200 && submitPoRes.json.data.status === PurchaseOrderStatus.PENDING_APPROVAL, 'PO moved to PENDING_APPROVAL');

    // Editing non-draft PO is blocked
    const editSubmittedBlocked = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/orders/${poManual.id}`,
      ownerToken,
      orgA.id,
      { notes: 'Illegal post-submit edit' }
    );
    assert(editSubmittedBlocked.status === 400 && editSubmittedBlocked.json.error?.code === 'PO_NOT_EDITABLE', 'Non-draft PO cannot be edited');

    // Self-approval blocked (opsMgr created/submitted PO -> cannot approve even though ops limit is 20,000)
    const selfApproveBlocked = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/approve`,
      opsToken,
      orgA.id,
      {}
    );
    assert(
      selfApproveBlocked.status === 403 && selfApproveBlocked.json.error?.code === 'SELF_APPROVAL_PROHIBITED',
      'Self-approval prohibited by organization policy'
    );

    // Branch Manager blocked because allowBranchManagersApprovePo is false
    const bmApproveBlocked = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/approve`,
      bm1Token,
      orgA.id,
      {}
    );
    assert(
      bmApproveBlocked.status === 403 &&
        (bmApproveBlocked.json.error?.code === 'APPROVAL_ROLE_FORBIDDEN' ||
          bmApproveBlocked.json.error?.code === 'FORBIDDEN_ORG_PERMISSION'),
      'Branch manager cannot approve PO when policy allowBranchManagersApprovePo=false'
    );

    // Finance Manager blocked by monetary approval limit (11,875 > 10,000)
    const finLimitBlocked = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/approve`,
      financeToken,
      orgA.id,
      {}
    );
    assert(
      finLimitBlocked.status === 403 && finLimitBlocked.json.error?.code === 'APPROVAL_LIMIT_EXCEEDED',
      'Finance manager blocked when PO total exceeds role monetary limit'
    );

    // Owner rejects PO -> status returns to DRAFT, history & approval log preserved
    const rejectPoRes = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/reject`,
      ownerToken,
      orgA.id,
      { reason: 'Please verify supplier harvest lot before ordering' }
    );
    assert(
      rejectPoRes.status === 200 &&
        rejectPoRes.json.data.status === PurchaseOrderStatus.DRAFT &&
        rejectPoRes.json.data.approvals.some((a: any) => a.decision === PurchaseOrderApprovalDecision.REJECTED),
      'PO rejection logs REJECTED approval record and reverts PO to DRAFT'
    );

    // Re-submit & test Finance Manager approving after reducing qty below 10,000 (20 * 475 = 9,500 PHP)
    await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/orders/${poManual.id}`,
      opsToken,
      orgA.id,
      {
        items: [
          {
            supplierProductId: sp1.id,
            cafeProductId: prodB1.id,
            orderedQuantity: 20, // 9,500 PHP
          },
        ],
      }
    );
    await apiJson(baseUrl, 'POST', `/api/organization/procurement/orders/${poManual.id}/submit`, opsToken, orgA.id);

    const finApproveOk = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/approve`,
      financeToken,
      orgA.id,
      { reason: 'Within 10k finance limit' }
    );
    assert(finApproveOk.status === 200 && finApproveOk.json.data.status === PurchaseOrderStatus.APPROVED, 'Finance manager approves PO within limit');

    // Historical price freeze: even if sp1 price changes later to 600, existing PO unitPrice stays 475
    await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/procurement/supplier-products/${sp1.id}`,
      ownerToken,
      orgA.id,
      { purchaseUnitPrice: 600, priceChangeReason: 'Post-PO hike' }
    );
    const poDetailAfterHike = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/orders/${poManual.id}`,
      ownerToken,
      orgA.id
    );
    assert(poDetailAfterHike.json.data.items[0].unitPrice === 475, 'Historical PO line unitPrice preserved when catalog price rises');

    // Mark PO Sent to Supplier + Check PDF export
    const sentRes = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/mark-sent`,
      opsToken,
      orgA.id,
      { sendEmail: false, message: 'Deliver to Poblacion back entrance' }
    );
    assert(sentRes.status === 200 && sentRes.json.data.status === PurchaseOrderStatus.SENT_TO_SUPPLIER, 'PO marked SENT_TO_SUPPLIER');

    const pdfRes = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/orders/${poManual.id}/pdf`,
      ownerToken,
      orgA.id
    );
    assert(pdfRes.status === 200 && pdfRes.headers.get('content-type')?.includes('application/pdf'), 'PO PDF endpoint returns application/pdf');
    assert(pdfRes.buffer.subarray(0, 5).toString('utf8') === '%PDF-', 'PO PDF begins with %PDF- signature');
    console.log('[PASS] 4. Manual PO, server pricing, self-approval/limit enforcement, rejection history, price freeze & PDF verified');

    // -----------------------------------------------------------------------
    // TEST 5: Goods Receiving, Ledger Invariants, Damaged/Rejected Exclusion, Idempotency & Document Security
    // -----------------------------------------------------------------------
    const poItemId = poDetailAfterHike.json.data.items[0].id;
    const stockBefore = (await prisma.cafeProduct.findUnique({ where: { id: prodB1.id } }))!.stockQuantity;
    assert(stockBefore === 10, `Initial Branch 1 bean stock is 10 (got ${stockBefore})`);

    // Upload real minimal PNG delivery note via FormData
    const form = new FormData();
    form.append('file', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'delivery-slip.png');
    const uploadRes = await fetch(`${baseUrl}/api/organization/procurement/receiving/documents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bm1Token}`,
        'x-organization-id': orgA.id,
      },
      body: form,
    });
    const uploadJson = (await uploadRes.json()) as any;
    assert(uploadRes.status === 201 && uploadJson.data.filename, 'Delivery slip upload returned 201 with filename');
    cleanup.docFilenames.push(uploadJson.data.filename);

    // Download uploaded doc authorized vs outsider blocked + path traversal blocked
    const dlOk = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/receiving/documents/${uploadJson.data.filename}`,
      bm1Token,
      orgA.id
    );
    assert(dlOk.status === 200 && dlOk.buffer.equals(SAMPLE_PNG_BUFFER), 'Authorized user downloads exact delivery document');

    const dlOutsider = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/receiving/documents/${uploadJson.data.filename}`,
      outsiderToken,
      orgA.id
    );
    assert(dlOutsider.status === 403, 'Outsider blocked from downloading Org A delivery document');

    const dlTraversal = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/receiving/documents/..%2F..%2Fpackage.json`,
      ownerToken,
      orgA.id
    );
    assert(dlTraversal.status === 400 || dlTraversal.status === 403 || dlTraversal.status === 404, 'Path traversal download blocked');

    // Delivery #1 (Partial): Receive 8 accepted, 1 damaged, 1 rejected, 0 missing -> stock MUST increase by 8 ONLY (10 -> 18)
    const gr1Open = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/receiving/receipts',
      bm1Token,
      orgA.id,
      {
        purchaseOrderId: poManual.id,
        cafeId: branch1.id,
        supplierDeliveryRef: 'DR-2026-1001',
        documentUrls: [uploadJson.data.url],
        idempotencyKey: `gr1-${ts}`,
        confirmImmediately: false,
        items: [
          {
            purchaseOrderItemId: poItemId,
            receivedQuantity: 8,
            damagedQuantity: 1,
            rejectedQuantity: 1,
            missingQuantity: 0,
            batchNumber: 'LOT-APO-01',
            notes: '2 bags damaged/rejected on arrival',
          },
        ],
      }
    );
    assert(gr1Open.status === 201 && gr1Open.json.data.status === GoodsReceiptStatus.DRAFT, 'Opened DRAFT receiving session');
    const gr1Id = gr1Open.json.data.id;

    // Concurrent duplicate confirmations of gr1 -> ONLY ONE increments stock!
    const [confA, confB] = await Promise.all([
      apiJson(baseUrl, 'POST', `/api/organization/procurement/receiving/receipts/${gr1Id}/confirm`, bm1Token, orgA.id, {}),
      apiJson(baseUrl, 'POST', `/api/organization/procurement/receiving/receipts/${gr1Id}/confirm`, bm1Token, orgA.id, {}),
    ]);
    assert(confA.status === 200 && confB.status === 200, 'Concurrent receipt confirmations resolve cleanly via idempotency');

    const stockAfterGr1 = (await prisma.cafeProduct.findUnique({ where: { id: prodB1.id } }))!.stockQuantity;
    assert(stockAfterGr1 === 18, `Stock increased ONLY by received=8 (damaged/rejected excluded); got ${stockAfterGr1}`);

    const poAfterGr1 = await apiJson(baseUrl, 'GET', `/api/organization/procurement/orders/${poManual.id}`, ownerToken, orgA.id);
    assert(poAfterGr1.json.data.status === PurchaseOrderStatus.PARTIALLY_RECEIVED, 'PO status transitioned to PARTIALLY_RECEIVED');

    // Delivery #2 (Over-delivery): Remaining expected = 12, receive 14 -> flags hasOverDeliveryWarning & PO reaches FULLY_RECEIVED
    const gr2Confirm = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/receiving/receipts',
      bm1Token,
      orgA.id,
      {
        purchaseOrderId: poManual.id,
        cafeId: branch1.id,
        supplierDeliveryRef: 'DR-2026-1002',
        confirmImmediately: true,
        items: [
          {
            purchaseOrderItemId: poItemId,
            receivedQuantity: 14,
            damagedQuantity: 0,
            rejectedQuantity: 0,
            missingQuantity: 0,
            batchNumber: 'LOT-APO-02',
          },
        ],
      }
    );
    assert(
      gr2Confirm.status === 201 &&
        gr2Confirm.json.data.receipt?.status === GoodsReceiptStatus.CONFIRMED &&
        gr2Confirm.json.data.receipt?.hasOverDeliveryWarning === true,
      'Second delivery confirms & flags over-delivery warning'
    );

    const stockAfterGr2 = (await prisma.cafeProduct.findUnique({ where: { id: prodB1.id } }))!.stockQuantity;
    assert(stockAfterGr2 === 32, `Stock increased cleanly by 14 (18 -> 32); got ${stockAfterGr2}`);

    const ledgerRows = await prisma.cafeInventoryTransaction.findMany({
      where: {
        productId: prodB1.id,
        type: InventoryTransactionType.STOCK_RECEIVED,
      },
      orderBy: { createdAt: 'asc' },
    });
    assert(ledgerRows.length === 2, `Exactly 2 STOCK_RECEIVED inventory ledger entries written (got ${ledgerRows.length})`);
    assert(
      ledgerRows[0].quantity === 8 &&
        ledgerRows[0].quantityBefore === 10 &&
        ledgerRows[0].quantityAfter === 18 &&
        ledgerRows[1].quantity === 14 &&
        ledgerRows[1].quantityBefore === 18 &&
        ledgerRows[1].quantityAfter === 32,
      'Ledger quantities match confirmed received quantities'
    );

    const poAfterGr2 = await apiJson(baseUrl, 'GET', `/api/organization/procurement/orders/${poManual.id}`, ownerToken, orgA.id);
    assert(poAfterGr2.json.data.status === PurchaseOrderStatus.FULLY_RECEIVED, 'PO reached FULLY_RECEIVED');

    // Close PO
    const closePoRes = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${poManual.id}/close`,
      ownerToken,
      orgA.id,
      { reason: 'All items reconciled' }
    );
    assert(closePoRes.status === 200 && closePoRes.json.data.status === PurchaseOrderStatus.CLOSED, 'PO closed cleanly');
    console.log('[PASS] 5. Partial/over-delivery receiving, damaged/rejected stock exclusion, concurrency idempotency & ledger verified');

    // -----------------------------------------------------------------------
    // TEST 6: Multi-Branch PO Allocation & Per-Branch Receiving
    // -----------------------------------------------------------------------
    // Reject mismatched allocation sum first
    const badAllocPo = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/orders',
      ownerToken,
      orgA.id,
      {
        supplierId: sup1.id,
        allocationMode: PurchaseOrderAllocationMode.MULTI_BRANCH,
        items: [
          {
            supplierProductId: sp1.id,
            orderedQuantity: 10,
            branchAllocations: [
              { cafeId: branch1.id, cafeProductId: prodB1.id, allocatedQuantity: 4 },
              { cafeId: branch2.id, cafeProductId: prodB2.id, allocatedQuantity: 4 }, // sum 8 != 10
            ],
          },
        ],
      }
    );
    assert(badAllocPo.status === 400 && badAllocPo.json.error?.code === 'ALLOCATION_MISMATCH', 'Mismatched branch allocation sum rejected');

    const multiPoCreate = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/orders',
      ownerToken,
      orgA.id,
      {
        supplierId: sup1.id,
        allocationMode: PurchaseOrderAllocationMode.MULTI_BRANCH,
        items: [
          {
            supplierProductId: sp1.id,
            orderedQuantity: 10,
            branchAllocations: [
              { cafeId: branch1.id, cafeProductId: prodB1.id, allocatedQuantity: 4 },
              { cafeId: branch2.id, cafeProductId: prodB2.id, allocatedQuantity: 6 },
            ],
          },
        ],
      }
    );
    assert(multiPoCreate.status === 201, 'Multi-branch PO created');
    const multiPo = multiPoCreate.json.data.purchaseOrder;
    const multiItem = multiPo.items[0];
    const allocB1 = multiItem.branchAllocations.find((a: any) => a.cafeId === branch1.id);
    const allocB2 = multiItem.branchAllocations.find((a: any) => a.cafeId === branch2.id);

    // Submit (owner) -> Ops approves
    await apiJson(baseUrl, 'POST', `/api/organization/procurement/orders/${multiPo.id}/submit`, ownerToken, orgA.id);
    const multiApprove = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/procurement/orders/${multiPo.id}/approve`,
      opsToken,
      orgA.id
    );
    assert(multiApprove.status === 200, 'Ops approves owner-submitted multi-branch PO');

    // Receive Branch 1 allocation (4 units -> 32 + 4 = 36)
    await apiJson(baseUrl, 'POST', '/api/organization/procurement/receiving/receipts', bm1Token, orgA.id, {
      purchaseOrderId: multiPo.id,
      cafeId: branch1.id,
      confirmImmediately: true,
      items: [{ purchaseOrderItemId: multiItem.id, branchAllocationId: allocB1.id, receivedQuantity: 4 }],
    });
    const b1StockPostMulti = (await prisma.cafeProduct.findUnique({ where: { id: prodB1.id } }))!.stockQuantity;
    assert(b1StockPostMulti === 36, `Branch 1 stock updated by allocated 4 (32 -> 36, got ${b1StockPostMulti})`);

    // Branch 1 manager CANNOT receive Branch 2 allocation (403)
    const bm1CrossReceive = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/receiving/receipts',
      bm1Token,
      orgA.id,
      {
        purchaseOrderId: multiPo.id,
        cafeId: branch2.id,
        confirmImmediately: true,
        items: [{ purchaseOrderItemId: multiItem.id, branchAllocationId: allocB2.id, receivedQuantity: 6 }],
      }
    );
    assert(bm1CrossReceive.status === 403, 'Branch 1 manager blocked from receiving Branch 2 allocation');

    // Ops Manager receives Branch 2 allocation (6 units -> 5 + 6 = 11)
    await apiJson(baseUrl, 'POST', '/api/organization/procurement/receiving/receipts', opsToken, orgA.id, {
      purchaseOrderId: multiPo.id,
      cafeId: branch2.id,
      confirmImmediately: true,
      items: [{ purchaseOrderItemId: multiItem.id, branchAllocationId: allocB2.id, receivedQuantity: 6 }],
    });
    const b2StockPostMulti = (await prisma.cafeProduct.findUnique({ where: { id: prodB2.id } }))!.stockQuantity;
    assert(b2StockPostMulti === 11, `Branch 2 stock updated by allocated 6 (5 -> 11, got ${b2StockPostMulti})`);
    console.log('[PASS] 6. Multi-branch PO allocation validation & isolated per-branch receiving verified');

    // -----------------------------------------------------------------------
    // TEST 7: Reorder Planning Calculation (Available + Open PO + Pending Transfer) & Explicit Conversion
    // -----------------------------------------------------------------------
    // Set reorder thresholds on prodB1Milk (current stock = 4): min=5, reorderPoint=10, target=30
    const reorderCfgRes = await apiJson(
      baseUrl,
      'PUT',
      '/api/organization/procurement/reorder-planning/config',
      ownerToken,
      orgA.id,
      {
        cafeId: branch1.id,
        cafeProductId: prodB1Milk.id,
        minimumStockLevel: 5,
        reorderPoint: 10,
        targetStockLevel: 30,
        preferredSupplierId: sup2.id,
        preferredSupplierProductId: sp2Oat.id,
      }
    );
    assert(reorderCfgRes.status === 200, 'Saved BranchInventoryReorderConfig for Oat Milk');

    // Seed an active incoming InventoryTransfer of 2 units into Branch 1 for prodB1Milk
    const trf = await prisma.inventoryTransfer.create({
      data: {
        organizationId: orgA.id,
        transferNumber: `TRF-${ts}`,
        sourceCafeId: branch2.id,
        destinationCafeId: branch1.id,
        requestedById: ownerA.id,
        status: InventoryTransferStatus.IN_TRANSIT,
      },
    });
    await prisma.inventoryTransferItem.create({
      data: {
        transferId: trf.id,
        sourceProductId: prodB2.id,
        destinationProductId: prodB1Milk.id,
        productNameSnapshot: prodB1Milk.name,
        requestedQuantity: 2,
        dispatchedQuantity: 2,
      },
    });

    const reorderPlanRes = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/procurement/reorder-planning?cafeId=${branch1.id}`,
      ownerToken,
      orgA.id
    );
    assert(reorderPlanRes.status === 200, 'Fetched reorder planning');
    const oatRow = reorderPlanRes.json.data.suggestions.find((s: any) => s.cafeProductId === prodB1Milk.id);
    assert(oatRow, 'Oat Milk appears in reorder suggestions');
    assert(oatRow.availableStock === 4 && oatRow.pendingIncomingTransferQty === 2, 'Accounts for available stock + pending transfer');
    // projected = 4 + 2 = 6 <= reorderPoint(10); target(30) - 6 = 24 units needed (>= MOQ 10)
    assert(oatRow.needsReorder === true && oatRow.suggestedOrderQty === 24, `Suggested qty is 24 (got ${oatRow.suggestedOrderQty})`);

    // Explicit conversion to Draft Purchase Order (does NOT auto-submit or auto-send)
    const convertReorderPo = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/procurement/reorder-planning/convert-to-orders',
      ownerToken,
      orgA.id,
      {
        items: [
          {
            cafeId: branch1.id,
            cafeProductId: prodB1Milk.id,
            supplierId: sup2.id,
            supplierProductId: sp2Oat.id,
            quantity: 24,
          },
        ],
      }
    );
    assert(
      convertReorderPo.status === 201 &&
        convertReorderPo.json.data[0].status === PurchaseOrderStatus.DRAFT &&
        convertReorderPo.json.data[0].currency === 'USD',
      'Explicit reorder conversion generates Draft USD PO without auto-sending'
    );
    const usdPoId = convertReorderPo.json.data[0].id;
    // Approve USD PO so it enters committed multi-currency spend reports (24 * $25 = $600 USD)
    await apiJson(baseUrl, 'POST', `/api/organization/procurement/orders/${usdPoId}/submit`, ownerToken, orgA.id);
    await apiJson(baseUrl, 'POST', `/api/organization/procurement/orders/${usdPoId}/approve`, financeToken, orgA.id);
    console.log('[PASS] 7. Reorder planning (stock + pending PO + transfer) & explicit draft PO conversion verified');

    // -----------------------------------------------------------------------
    // TEST 8: Multi-Currency Spend Reports, Discrepancies, CSV Formula Sanitization & Cross-Org Isolation
    // -----------------------------------------------------------------------
    const reportRes = await apiJson(
      baseUrl,
      'GET',
      '/api/organization/procurement/reports',
      ownerToken,
      orgA.id
    );
    assert(reportRes.status === 200, 'Fetched procurement reports');
    const report = reportRes.json.data;

    // Verify PHP and USD are separated cleanly in supplier spend and branch spend
    const phpBranchRows = report.spendByBranchAndCurrency.filter((r: any) => r.currency === 'PHP');
    const usdBranchRows = report.spendByBranchAndCurrency.filter((r: any) => r.currency === 'USD');
    assert(phpBranchRows.length >= 2 && usdBranchRows.length === 1, 'Multi-branch spend strictly separates PHP vs USD');
    assert(usdBranchRows[0].totalSpend === 600, `USD spend equals $600.00 (got ${usdBranchRows[0].totalSpend})`);
    assert(report.discrepancyLog.length >= 2, 'Discrepancy log surfaces damaged/rejected + over-delivery receipts');

    // CSV export must neutralize '=CMD|"/C calc"!A0' supplier name
    const csvRes = await apiJson(
      baseUrl,
      'GET',
      '/api/organization/procurement/reports/export?reportType=suppliers',
      ownerToken,
      orgA.id
    );
    assert(csvRes.status === 200 && csvRes.headers.get('content-type')?.includes('text/csv'), 'CSV export returns text/csv');
    assert(csvRes.text.includes("'=CMD|"), 'CSV export neutralized leading = formula injection payload');

    // BRANCH_MANAGER cannot export CSV (no EXPORT_PROCUREMENT permission)
    const bmExportBlocked = await apiJson(
      baseUrl,
      'GET',
      '/api/organization/procurement/reports/export?reportType=orders',
      bm1Token,
      orgA.id
    );
    assert(bmExportBlocked.status === 403, 'BRANCH_MANAGER blocked from procurement CSV export');

    // Cross-organization IDOR checks: Outsider Org B owner cannot read Org A suppliers/POs/reports
    const [crossSup, crossPo, crossPdf, crossReports] = await Promise.all([
      apiJson(baseUrl, 'GET', `/api/organization/procurement/suppliers/${sup1.id}`, outsiderToken, orgA.id),
      apiJson(baseUrl, 'GET', `/api/organization/procurement/orders/${poManual.id}`, outsiderToken, orgA.id),
      apiJson(baseUrl, 'GET', `/api/organization/procurement/orders/${poManual.id}/pdf`, outsiderToken, orgA.id),
      apiJson(baseUrl, 'GET', '/api/organization/procurement/reports', outsiderToken, orgB.id),
    ]);
    assert(crossSup.status === 403, 'Cross-org supplier detail blocked (403)');
    assert(crossPo.status === 403, 'Cross-org PO detail blocked (403)');
    assert(crossPdf.status === 403, 'Cross-org PO PDF blocked (403)');
    assert(
      crossReports.status === 200 && crossReports.json.data.spendBySupplierAndCurrency.length === 0,
      'Org B report contains zero Org A procurement records'
    );

    // Silence unused import warnings while ensuring types exist
    void procurementReceivingService;
    void SupplierCommunicationChannel;
    console.log('[PASS] 8. Multi-currency reports, discrepancy tracking, CSV formula neutralization & cross-org isolation verified');

    console.log('===================================================================');
    console.log('   ALL STAGE 53 PROCUREMENT TESTS PASSED! (8/8 suites passed)      ');
    console.log('===================================================================');
  } finally {
    if (httpServer) {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1000);
        httpServer!.close(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    for (const file of cleanup.docFilenames) {
      const target = path.resolve(PROCUREMENT_DOCS_DIR, path.basename(file));
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore
        }
      }
    }

    if (cleanup.orgIds.length > 0) {
      await prisma.supplierCommunicationEvent.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.goodsReceiptStatusHistory.deleteMany({
        where: { goodsReceipt: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.goodsReceiptItem.deleteMany({
        where: { goodsReceipt: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.goodsReceipt.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.purchaseOrderStatusHistory.deleteMany({
        where: { purchaseOrder: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.purchaseOrderApproval.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.purchaseOrderBranchAllocation.deleteMany({
        where: { purchaseOrder: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.purchaseOrderItem.deleteMany({
        where: { purchaseOrder: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.purchaseRequest.updateMany({
        where: { organizationId: { in: cleanup.orgIds } },
        data: { convertedPurchaseOrderId: null },
      });
      await prisma.purchaseOrder.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.purchaseRequestItem.deleteMany({
        where: { purchaseRequest: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.purchaseRequest.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.branchInventoryReorderConfig.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.supplierProductPriceHistory.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.supplierProduct.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.supplier.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.inventoryTransferItem.deleteMany({
        where: { transfer: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.inventoryTransfer.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationAuditEvent.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationInvitation.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationMember.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationPolicy.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
    }

    if (cleanup.cafeIds.length > 0) {
      await prisma.cafeInventoryTransaction.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.cafeProduct.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.cafe.updateMany({
        where: { id: { in: cleanup.cafeIds } },
        data: { organizationId: null },
      });
    }

    if (cleanup.orgIds.length > 0) {
      await prisma.organizationCatalogProduct.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.businessOrganization.deleteMany({ where: { id: { in: cleanup.orgIds } } });
    }

    if (cleanup.cafeIds.length > 0) {
      await prisma.cafe.deleteMany({ where: { id: { in: cleanup.cafeIds } } });
    }

    if (cleanup.userIds.length > 0) {
      await prisma.session.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.emailJob.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.activityLog.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    }

    await prisma.$disconnect();
  }
}

runStage53Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Stage 53 Test Failure:', err);
    process.exit(1);
  });
