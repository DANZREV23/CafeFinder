import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ActivityLogService } from './activityLogService.js';
import {
  CAFE_PAYMENT_MODE_KEYS,
  CafePaymentMode,
  normalizeAcceptedPayments,
} from '../utils/paymentModes.js';

export type SandboxPaymentStatus = 'PENDING' | 'PAID' | 'FAILED';

const ALLOWED_STATUSES: SandboxPaymentStatus[] = ['PENDING', 'PAID', 'FAILED'];

let tablesEnsuredPromise: Promise<void> | null = null;

async function ensureSandboxTablesReady(): Promise<void> {
  if (!tablesEnsuredPromise) {
    tablesEnsuredPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "cafe_sandbox_payment_configs" (
            "id" TEXT NOT NULL,
            "cafeId" TEXT NOT NULL,
            "method" VARCHAR(40) NOT NULL,
            "enabled" BOOLEAN NOT NULL DEFAULT true,
            "providerName" VARCHAR(120) NOT NULL,
            "merchantId" VARCHAR(120) NOT NULL,
            "publicKey" VARCHAR(255) NOT NULL,
            "secretKey" VARCHAR(255) NOT NULL,
            "accountLabel" VARCHAR(150) NOT NULL,
            "accountNumber" VARCHAR(150) NOT NULL,
            "webhookSecret" VARCHAR(255),
            "callbackUrl" TEXT,
            "instructions" TEXT,
            "autoApproveTestPayments" BOOLEAN NOT NULL DEFAULT false,
            "updatedByUserId" TEXT,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "cafe_sandbox_payment_configs_pkey" PRIMARY KEY ("id")
          );
        `);
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "cafe_sandbox_payments" (
            "id" TEXT NOT NULL,
            "cafeId" TEXT NOT NULL,
            "configId" TEXT,
            "method" VARCHAR(40) NOT NULL,
            "referenceCode" VARCHAR(64) NOT NULL,
            "checkoutToken" VARCHAR(120) NOT NULL,
            "qrOrAuthPayload" TEXT,
            "amount" DECIMAL(12, 2) NOT NULL,
            "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
            "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
            "customerName" VARCHAR(120),
            "customerEmail" VARCHAR(191),
            "description" TEXT,
            "failureReason" TEXT,
            "simulatedByUserId" TEXT,
            "paidAt" TIMESTAMP(3),
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "cafe_sandbox_payments_pkey" PRIMARY KEY ("id")
          );
        `);
        await prisma.$executeRawUnsafe(
          `CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_cafeId_method_key" ON "cafe_sandbox_payment_configs"("cafeId", "method");`
        );
        await prisma.$executeRawUnsafe(
          `CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payments_referenceCode_key" ON "cafe_sandbox_payments"("referenceCode");`
        );
      } catch (err) {
        tablesEnsuredPromise = null;
        throw err;
      }
    })();
  }
  return tablesEnsuredPromise;
}

function assertValidMethod(method: string): CafePaymentMode {
  const upper = String(method || '').trim().toUpperCase();
  if (!CAFE_PAYMENT_MODE_KEYS.includes(upper as CafePaymentMode)) {
    throw new AppError(
      `Invalid payment method "${method}". Must be one of: ${CAFE_PAYMENT_MODE_KEYS.join(', ')}`,
      400
    );
  }
  return upper as CafePaymentMode;
}

function getMethodDisplayLabel(method: CafePaymentMode): string {
  switch (method) {
    case 'ALL_EWALLETS':
      return 'All E-Wallets';
    case 'ALL_CARDS':
      return 'All Cards';
    case 'OVER_THE_COUNTER':
      return 'Over the Counter';
  }
}

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function buildGeneratedConfigDefaults(
  cafe: { id: string; name: string; slug: string },
  method: CafePaymentMode
) {
  const slugShort =
    cafe.slug
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 8)
      .toLowerCase() || 'cafe';
  const suffix4 = crypto.randomInt(1000, 9999).toString();
  const suffix4b = crypto.randomInt(1000, 9999).toString();

  if (method === 'ALL_EWALLETS') {
    return {
      providerName: 'Sandbox QRPh & E-Wallet Gateway',
      merchantId: `sbx_ew_${slugShort}_${suffix4}`,
      publicKey: `pk_test_ew_${randomHex(8)}`,
      secretKey: `sk_test_ew_${randomHex(12)}`,
      accountLabel: `${cafe.name} E-Wallet Sandbox`,
      accountNumber: `0917-${suffix4}-${suffix4b}`,
      webhookSecret: `whsec_ew_${randomHex(8)}`,
      callbackUrl: `https://sandbox.cafefinder.local/webhooks/ewallets/${cafe.slug}`,
      instructions:
        'Scan QRPh or open sandbox GCash / Maya / GrabPay / ShopeePay wallet. Use test OTP 123456 to approve.',
      enabled: true,
      autoApproveTestPayments: false,
    };
  }

  if (method === 'ALL_CARDS') {
    return {
      providerName: 'Sandbox Card Acquirer (Visa / MC / JCB)',
      merchantId: `sbx_cd_${slugShort}_${suffix4}`,
      publicKey: `pk_test_cd_${randomHex(8)}`,
      secretKey: `sk_test_cd_${randomHex(12)}`,
      accountLabel: `${cafe.name} Card Terminal`,
      accountNumber: `4242 •••• •••• 4242 (MID ${suffix4})`,
      webhookSecret: `whsec_cd_${randomHex(8)}`,
      callbackUrl: `https://sandbox.cafefinder.local/webhooks/cards/${cafe.slug}`,
      instructions:
        'Use test Visa 4242 4242 4242 4242 or Mastercard 5555 5555 5555 4444 with any future expiry and 3-digit CVC.',
      enabled: true,
      autoApproveTestPayments: false,
    };
  }

  return {
    providerName: 'Sandbox POS & Cash Counter',
    merchantId: `sbx_otc_${slugShort}_${suffix4}`,
    publicKey: `pk_test_otc_${randomHex(8)}`,
    secretKey: `sk_test_otc_${randomHex(12)}`,
    accountLabel: `${cafe.name} Counter Register`,
    accountNumber: `POS-${slugShort.toUpperCase()}-${suffix4}`,
    webhookSecret: `whsec_otc_${randomHex(8)}`,
    callbackUrl: `https://sandbox.cafefinder.local/webhooks/otc/${cafe.slug}`,
    instructions:
      'Present generated over-the-counter reference code at the sandbox POS counter to simulate cash payment.',
    enabled: true,
    autoApproveTestPayments: false,
  };
}

function buildPaymentPayload(
  method: CafePaymentMode,
  cafe: { name: string; slug: string },
  merchantId: string,
  referenceCode: string,
  amountFormatted: string,
  currency: string
): string {
  if (method === 'ALL_EWALLETS') {
    return `qrph://sandbox.cafefinder.local/pay?merchant=${encodeURIComponent(
      merchantId
    )}&ref=${encodeURIComponent(referenceCode)}&amount=${amountFormatted}&currency=${currency}`;
  }
  if (method === 'ALL_CARDS') {
    return `card_intent://3ds-sandbox.cafefinder.local/auth?merchant=${encodeURIComponent(
      merchantId
    )}&ref=${encodeURIComponent(referenceCode)}&amount=${amountFormatted}&currency=${currency}`;
  }
  return `otc_slip://counter.cafefinder.local/collect?cafe=${encodeURIComponent(
    cafe.slug
  )}&ref=${encodeURIComponent(referenceCode)}&amount=${amountFormatted}&currency=${currency}`;
}

function serializeConfig(config: any) {
  return {
    id: config.id,
    cafeId: config.cafeId,
    method: config.method,
    enabled: Boolean(config.enabled),
    providerName: config.providerName,
    merchantId: config.merchantId,
    publicKey: config.publicKey,
    secretKey: config.secretKey,
    accountLabel: config.accountLabel,
    accountNumber: config.accountNumber,
    webhookSecret: config.webhookSecret || '',
    callbackUrl: config.callbackUrl || '',
    instructions: config.instructions || '',
    autoApproveTestPayments: Boolean(config.autoApproveTestPayments),
    updatedByUserId: config.updatedByUserId || null,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
  };
}

function serializePayment(payment: any) {
  return {
    id: payment.id,
    cafeId: payment.cafeId,
    configId: payment.configId || null,
    method: payment.method,
    referenceCode: payment.referenceCode,
    checkoutToken: payment.checkoutToken,
    qrOrAuthPayload: payment.qrOrAuthPayload || '',
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    customerName: payment.customerName || null,
    customerEmail: payment.customerEmail || null,
    description: payment.description || null,
    failureReason: payment.failureReason || null,
    simulatedByUserId: payment.simulatedByUserId || null,
    paidAt: payment.paidAt || null,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    cafe: payment.cafe
      ? {
          id: payment.cafe.id,
          name: payment.cafe.name,
          slug: payment.cafe.slug,
          city: payment.cafe.city,
        }
      : undefined,
  };
}

export class SandboxPaymentService {
  private activityLogService = new ActivityLogService();

  async listAdminOverview(params: {
    search?: string;
    city?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    await ensureSandboxTablesReady();

    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(params.limit) || 15));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.city) where.city = { equals: params.city, mode: 'insensitive' };
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, cafes, recentPayments] = await Promise.all([
      prisma.cafe.count({ where }),
      prisma.cafe.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          status: true,
          acceptedPayments: true,
          sandboxPaymentConfigs: {
            select: {
              id: true,
              method: true,
              enabled: true,
              merchantId: true,
              providerName: true,
              autoApproveTestPayments: true,
              updatedAt: true,
            },
          },
          _count: {
            select: {
              sandboxPayments: true,
            },
          },
        },
      }),
      prisma.cafeSandboxPayment.findMany({
        take: 15,
        orderBy: { createdAt: 'desc' },
        include: {
          cafe: {
            select: { id: true, name: true, slug: true, city: true },
          },
        },
      }),
    ]);

    return {
      cafes: cafes.map((c) => {
        const enabledModes = normalizeAcceptedPayments(c.acceptedPayments, true);
        const configsByMethod = new Map(
          c.sandboxPaymentConfigs.map((cfg) => [cfg.method, cfg])
        );
        const configuredEnabledCount = enabledModes.filter((m) =>
          configsByMethod.has(m)
        ).length;

        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          city: c.city,
          status: c.status,
          acceptedPayments: enabledModes,
          configuredMethodsCount: configuredEnabledCount,
          enabledMethodsCount: enabledModes.length,
          sandboxPaymentsCount: c._count.sandboxPayments,
          configs: CAFE_PAYMENT_MODE_KEYS.map((method) => {
            const cfg = configsByMethod.get(method);
            return {
              method,
              isMethodEnabledOnCafe: enabledModes.includes(method),
              configured: Boolean(cfg),
              enabled: cfg ? cfg.enabled : false,
              merchantId: cfg?.merchantId || null,
              providerName: cfg?.providerName || null,
              autoApproveTestPayments: cfg?.autoApproveTestPayments || false,
              updatedAt: cfg?.updatedAt || null,
            };
          }),
        };
      }),
      recentPayments: recentPayments.map(serializePayment),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getCafeSandboxOverview(cafeId: string) {
    await ensureSandboxTablesReady();

    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        status: true,
        acceptedPayments: true,
      },
    });

    if (!cafe) {
      throw new AppError('Cafe not found', 404);
    }

    const acceptedPayments = normalizeAcceptedPayments(cafe.acceptedPayments, true);

    const [configs, payments] = await Promise.all([
      prisma.cafeSandboxPaymentConfig.findMany({
        where: { cafeId },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.cafeSandboxPayment.findMany({
        where: { cafeId },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    const configMap = new Map(configs.map((c) => [c.method, c]));

    const methods = CAFE_PAYMENT_MODE_KEYS.map((method) => {
      const cfg = configMap.get(method);
      return {
        method,
        label: getMethodDisplayLabel(method),
        isMethodEnabledOnCafe: acceptedPayments.includes(method),
        configured: Boolean(cfg),
        config: cfg ? serializeConfig(cfg) : null,
      };
    });

    return {
      cafe: {
        id: cafe.id,
        name: cafe.name,
        slug: cafe.slug,
        city: cafe.city,
        status: cafe.status,
        acceptedPayments,
      },
      methods,
      payments: payments.map(serializePayment),
    };
  }

  async upsertMethodConfig(
    cafeId: string,
    adminId: string,
    rawMethod: string,
    input: {
      enabled?: boolean;
      providerName?: string;
      merchantId?: string;
      publicKey?: string;
      secretKey?: string;
      accountLabel?: string;
      accountNumber?: string;
      webhookSecret?: string;
      callbackUrl?: string;
      instructions?: string;
      autoApproveTestPayments?: boolean;
    }
  ) {
    await ensureSandboxTablesReady();

    const method = assertValidMethod(rawMethod);
    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: { id: true, name: true, slug: true, acceptedPayments: true },
    });

    if (!cafe) {
      throw new AppError('Cafe not found', 404);
    }

    const acceptedPayments = normalizeAcceptedPayments(cafe.acceptedPayments, true);
    if (!acceptedPayments.includes(method)) {
      throw new AppError(
        `Payment method "${getMethodDisplayLabel(method)}" is disabled for ${cafe.name}. Enable it on the cafe's accepted payment modes before configuring sandbox settings.`,
        400
      );
    }

    const defaults = buildGeneratedConfigDefaults(cafe, method);

    const providerName = (input.providerName ?? '').trim() || defaults.providerName;
    const merchantId = (input.merchantId ?? '').trim() || defaults.merchantId;
    const publicKey = (input.publicKey ?? '').trim() || defaults.publicKey;
    const secretKey = (input.secretKey ?? '').trim() || defaults.secretKey;
    const accountLabel = (input.accountLabel ?? '').trim() || defaults.accountLabel;
    const accountNumber = (input.accountNumber ?? '').trim() || defaults.accountNumber;
    const webhookSecret =
      input.webhookSecret !== undefined ? input.webhookSecret.trim() : defaults.webhookSecret;
    const callbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : defaults.callbackUrl;
    const instructions =
      input.instructions !== undefined ? input.instructions.trim() : defaults.instructions;

    const saved = await prisma.cafeSandboxPaymentConfig.upsert({
      where: {
        cafeId_method: {
          cafeId,
          method,
        },
      },
      create: {
        cafeId,
        method,
        enabled: input.enabled ?? true,
        providerName,
        merchantId,
        publicKey,
        secretKey,
        accountLabel,
        accountNumber,
        webhookSecret: webhookSecret || null,
        callbackUrl: callbackUrl || null,
        instructions: instructions || null,
        autoApproveTestPayments: input.autoApproveTestPayments ?? false,
        updatedByUserId: adminId,
      },
      update: {
        enabled: input.enabled ?? true,
        providerName,
        merchantId,
        publicKey,
        secretKey,
        accountLabel,
        accountNumber,
        webhookSecret: webhookSecret || null,
        callbackUrl: callbackUrl || null,
        instructions: instructions || null,
        autoApproveTestPayments: input.autoApproveTestPayments ?? false,
        updatedByUserId: adminId,
      },
    });

    await this.activityLogService.logAction({
      userId: adminId,
      action: 'ADMIN_SAVED_SANDBOX_PAYMENT_CONFIG',
      entityType: 'CafeSandboxPaymentConfig',
      entityId: saved.id,
      description: `Saved sandbox payment configuration for ${cafe.name} (${method})`,
    });

    return serializeConfig(saved);
  }

  async generateMethodConfigs(
    cafeId: string,
    adminId: string,
    rawMethod?: string,
    overwriteExisting: boolean = true
  ) {
    await ensureSandboxTablesReady();

    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: { id: true, name: true, slug: true, acceptedPayments: true },
    });

    if (!cafe) {
      throw new AppError('Cafe not found', 404);
    }

    const acceptedPayments = normalizeAcceptedPayments(cafe.acceptedPayments, true);
    if (acceptedPayments.length === 0) {
      throw new AppError(
        `${cafe.name} has no enabled payment methods. Enable at least one payment method first.`,
        400
      );
    }

    let targetMethods: CafePaymentMode[];
    if (rawMethod && rawMethod.toUpperCase() !== 'ALL') {
      const specific = assertValidMethod(rawMethod);
      if (!acceptedPayments.includes(specific)) {
        throw new AppError(
          `Cannot setup sandbox for disabled payment method "${getMethodDisplayLabel(specific)}". Enable it for ${cafe.name} first.`,
          400
        );
      }
      targetMethods = [specific];
    } else {
      targetMethods = acceptedPayments;
    }

    const generatedConfigs = [];
    for (const method of targetMethods) {
      const existing = await prisma.cafeSandboxPaymentConfig.findUnique({
        where: { cafeId_method: { cafeId, method } },
      });

      if (existing && !overwriteExisting) {
        generatedConfigs.push(serializeConfig(existing));
        continue;
      }

      const defaults = buildGeneratedConfigDefaults(cafe, method);
      const saved = await prisma.cafeSandboxPaymentConfig.upsert({
        where: { cafeId_method: { cafeId, method } },
        create: {
          cafeId,
          method,
          enabled: defaults.enabled,
          providerName: defaults.providerName,
          merchantId: defaults.merchantId,
          publicKey: defaults.publicKey,
          secretKey: defaults.secretKey,
          accountLabel: defaults.accountLabel,
          accountNumber: defaults.accountNumber,
          webhookSecret: defaults.webhookSecret,
          callbackUrl: defaults.callbackUrl,
          instructions: defaults.instructions,
          autoApproveTestPayments: existing?.autoApproveTestPayments ?? false,
          updatedByUserId: adminId,
        },
        update: {
          enabled: true,
          providerName: defaults.providerName,
          merchantId: defaults.merchantId,
          publicKey: defaults.publicKey,
          secretKey: defaults.secretKey,
          accountLabel: defaults.accountLabel,
          accountNumber: defaults.accountNumber,
          webhookSecret: defaults.webhookSecret,
          callbackUrl: defaults.callbackUrl,
          instructions: defaults.instructions,
          updatedByUserId: adminId,
        },
      });
      generatedConfigs.push(serializeConfig(saved));
    }

    await this.activityLogService.logAction({
      userId: adminId,
      action: 'ADMIN_GENERATED_SANDBOX_PAYMENT_CONFIGS',
      entityType: 'Cafe',
      entityId: cafe.id,
      description: `Auto-generated sandbox payment setup for ${cafe.name}: ${targetMethods.join(', ')}`,
    });

    return {
      generatedCount: generatedConfigs.length,
      methods: targetMethods,
      configs: generatedConfigs,
    };
  }

  async deleteMethodConfig(cafeId: string, adminId: string, rawMethod: string) {
    await ensureSandboxTablesReady();

    const method = assertValidMethod(rawMethod);
    const existing = await prisma.cafeSandboxPaymentConfig.findUnique({
      where: { cafeId_method: { cafeId, method } },
    });

    if (!existing) {
      throw new AppError('Sandbox configuration not found for this method', 404);
    }

    await prisma.cafeSandboxPaymentConfig.delete({
      where: { id: existing.id },
    });

    await this.activityLogService.logAction({
      userId: adminId,
      action: 'ADMIN_DELETED_SANDBOX_PAYMENT_CONFIG',
      entityType: 'CafeSandboxPaymentConfig',
      entityId: existing.id,
      description: `Removed sandbox configuration for cafe ${cafeId} (${method})`,
    });

    return { deleted: true, method };
  }

  async generateSandboxPayment(
    cafeId: string,
    adminId: string,
    input: {
      method: string;
      amount: number;
      currency?: string;
      customerName?: string;
      customerEmail?: string;
      description?: string;
      simulateStatus?: string;
    }
  ) {
    await ensureSandboxTablesReady();

    const method = assertValidMethod(input.method);

    const parsedAmount = Number(input.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 500000) {
      throw new AppError('Amount must be a valid positive number up to 500,000', 400);
    }

    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        acceptedPayments: true,
      },
    });

    if (!cafe) {
      throw new AppError('Cafe not found', 404);
    }

    const acceptedPayments = normalizeAcceptedPayments(cafe.acceptedPayments, true);
    if (!acceptedPayments.includes(method)) {
      throw new AppError(
        `Cannot generate sandbox payment: "${getMethodDisplayLabel(method)}" is disabled for ${cafe.name}. Enable it first.`,
        400
      );
    }

    // Ensure a sandbox config exists (or respect if explicitly disabled in sandbox setup)
    let config = await prisma.cafeSandboxPaymentConfig.findUnique({
      where: { cafeId_method: { cafeId, method } },
    });

    if (config && !config.enabled) {
      throw new AppError(
        `Sandbox configuration for "${getMethodDisplayLabel(method)}" is paused/disabled for ${cafe.name}. Turn on "Sandbox Active" in its setup first.`,
        400
      );
    }

    if (!config) {
      const defaults = buildGeneratedConfigDefaults(cafe, method);
      config = await prisma.cafeSandboxPaymentConfig.create({
        data: {
          cafeId,
          method,
          enabled: true,
          providerName: defaults.providerName,
          merchantId: defaults.merchantId,
          publicKey: defaults.publicKey,
          secretKey: defaults.secretKey,
          accountLabel: defaults.accountLabel,
          accountNumber: defaults.accountNumber,
          webhookSecret: defaults.webhookSecret,
          callbackUrl: defaults.callbackUrl,
          instructions: defaults.instructions,
          autoApproveTestPayments: false,
          updatedByUserId: adminId,
        },
      });
    }

    let status: SandboxPaymentStatus = config.autoApproveTestPayments ? 'PAID' : 'PENDING';
    if (input.simulateStatus) {
      const candidate = String(input.simulateStatus).trim().toUpperCase();
      if (!ALLOWED_STATUSES.includes(candidate as SandboxPaymentStatus)) {
        throw new AppError('Invalid status. Must be PENDING, PAID, or FAILED.', 400);
      }
      status = candidate as SandboxPaymentStatus;
    }

    const methodPrefix =
      method === 'ALL_EWALLETS' ? 'EW' : method === 'ALL_CARDS' ? 'CD' : 'OTC';
    const referenceCode = `SBX-${methodPrefix}-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;
    const checkoutToken = `chk_sbx_${randomHex(12)}`;
    const currency = (input.currency || 'PHP').trim().toUpperCase().slice(0, 3) || 'PHP';
    const amountFormatted = parsedAmount.toFixed(2);

    const qrOrAuthPayload = buildPaymentPayload(
      method,
      cafe,
      config.merchantId,
      referenceCode,
      amountFormatted,
      currency
    );

    const created = await prisma.cafeSandboxPayment.create({
      data: {
        cafeId,
        configId: config.id,
        method,
        referenceCode,
        checkoutToken,
        qrOrAuthPayload,
        amount: amountFormatted,
        currency,
        status,
        customerName: input.customerName?.trim() || 'Sandbox Test Customer',
        customerEmail: input.customerEmail?.trim() || 'sandbox@cafefinder.local',
        description:
          input.description?.trim() ||
          `Sandbox ${getMethodDisplayLabel(method)} payment for ${cafe.name}`,
        failureReason: status === 'FAILED' ? 'Simulated sandbox decline / timeout' : null,
        simulatedByUserId: adminId,
        paidAt: status === 'PAID' ? new Date() : null,
      },
      include: {
        cafe: {
          select: { id: true, name: true, slug: true, city: true },
        },
      },
    });

    await this.activityLogService.logAction({
      userId: adminId,
      action: 'ADMIN_GENERATED_SANDBOX_PAYMENT',
      entityType: 'CafeSandboxPayment',
      entityId: created.id,
      description: `Generated ${status} sandbox ${method} payment (${referenceCode}, ${currency} ${amountFormatted}) for ${cafe.name}`,
    });

    return {
      payment: serializePayment(created),
      config: serializeConfig(config),
    };
  }

  async updateSandboxPaymentStatus(
    paymentId: string,
    adminId: string,
    rawStatus: string,
    failureReason?: string
  ) {
    await ensureSandboxTablesReady();

    const status = String(rawStatus || '').trim().toUpperCase() as SandboxPaymentStatus;
    if (!ALLOWED_STATUSES.includes(status)) {
      throw new AppError('Invalid status. Must be PENDING, PAID, or FAILED.', 400);
    }

    const existing = await prisma.cafeSandboxPayment.findUnique({
      where: { id: paymentId },
      include: {
        cafe: {
          select: { id: true, name: true, slug: true, city: true },
        },
      },
    });

    if (!existing) {
      throw new AppError('Sandbox payment record not found', 404);
    }

    const updated = await prisma.cafeSandboxPayment.update({
      where: { id: paymentId },
      data: {
        status,
        paidAt: status === 'PAID' ? new Date() : null,
        failureReason:
          status === 'FAILED'
            ? failureReason?.trim() || 'Simulated failed payment by admin'
            : null,
        simulatedByUserId: adminId,
      },
      include: {
        cafe: {
          select: { id: true, name: true, slug: true, city: true },
        },
      },
    });

    await this.activityLogService.logAction({
      userId: adminId,
      action: 'ADMIN_UPDATED_SANDBOX_PAYMENT_STATUS',
      entityType: 'CafeSandboxPayment',
      entityId: updated.id,
      description: `Simulated sandbox payment ${updated.referenceCode} status -> ${status}`,
    });

    return serializePayment(updated);
  }
}

export const sandboxPaymentService = new SandboxPaymentService();
export default sandboxPaymentService;
