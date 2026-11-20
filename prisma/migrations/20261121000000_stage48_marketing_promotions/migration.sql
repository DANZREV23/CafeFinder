-- Stage 48: Advanced Cafe Marketing, Campaigns, Coupons & Promotional Management (Additive PostgreSQL Migration)

DO $$ BEGIN
  CREATE TYPE "CampaignType" AS ENUM (
    'PERCENTAGE_DISCOUNT',
    'FIXED_AMOUNT_DISCOUNT',
    'FREE_DELIVERY',
    'BUY_X_GET_Y',
    'PRODUCT_BUNDLE',
    'SEASONAL_PROMOTION',
    'NEW_CUSTOMER_PROMOTION',
    'LOYALTY_MEMBER_PROMOTION',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "CampaignStatus" AS ENUM (
    'DRAFT',
    'SCHEDULED',
    'ACTIVE',
    'PAUSED',
    'EXPIRED',
    'CANCELLED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "CampaignScope" AS ENUM (
    'CAFE',
    'PLATFORM'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "DiscountValueType" AS ENUM (
    'PERCENTAGE',
    'FIXED_AMOUNT',
    'FREE_DELIVERY',
    'BUY_X_GET_Y',
    'BUNDLE_FIXED_PRICE',
    'BUNDLE_PERCENTAGE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "CustomerEligibilityType" AS ENUM (
    'ALL',
    'NEW_CUSTOMERS',
    'LOYALTY_MEMBERS'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "CouponStatus" AS ENUM (
    'ACTIVE',
    'PAUSED',
    'EXPIRED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "RedemptionStatus" AS ENUM (
    'RESERVED',
    'REDEEMED',
    'RELEASED',
    'REVERSED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "MarketingEventType" AS ENUM (
    'CAMPAIGN_VIEW',
    'CAMPAIGN_CLICK',
    'COUPON_ATTEMPT_SUCCESS',
    'COUPON_ATTEMPT_FAILED',
    'RESERVATION_CREATED',
    'RESERVATION_RELEASED',
    'REDEMPTION_CONFIRMED',
    'REDEMPTION_REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "promotional_campaigns" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT,
  "scope" "CampaignScope" NOT NULL DEFAULT 'CAFE',
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "description" TEXT NOT NULL,
  "campaignType" "CampaignType" NOT NULL,
  "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "bannerImageUrl" TEXT,
  "bannerHeadline" VARCHAR(180),
  "badgeText" VARCHAR(48),
  "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "displayPriority" INTEGER NOT NULL DEFAULT 0,
  "discountValueType" "DiscountValueType" NOT NULL DEFAULT 'PERCENTAGE',
  "discountValue" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "maxDiscountAmount" DECIMAL(12,2),
  "minOrderAmount" DECIMAL(12,2),
  "buyQuantity" INTEGER,
  "getQuantity" INTEGER,
  "getDiscountPercent" DECIMAL(5,2) DEFAULT 100,
  "bundleRequiredProductIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "bundlePrice" DECIMAL(12,2),
  "customerEligibility" "CustomerEligibilityType" NOT NULL DEFAULT 'ALL',
  "usageLimitTotal" INTEGER,
  "usageLimitPerCustomer" INTEGER,
  "currentReservedCount" INTEGER NOT NULL DEFAULT 0,
  "currentRedeemedCount" INTEGER NOT NULL DEFAULT 0,
  "allowStackWithFreeDelivery" BOOLEAN NOT NULL DEFAULT false,
  "allowStackWithLoyalty" BOOLEAN NOT NULL DEFAULT true,
  "allowStackWithGiftCard" BOOLEAN NOT NULL DEFAULT true,
  "allowStackWithBundles" BOOLEAN NOT NULL DEFAULT false,
  "stackableCampaignGroup" VARCHAR(64),
  "appliesToAllProducts" BOOLEAN NOT NULL DEFAULT true,
  "moderationNotes" TEXT,
  "moderatedById" TEXT,
  "moderatedAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_campaigns_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_campaigns_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "promotional_campaigns_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_campaigns_slug_key" ON "promotional_campaigns"("slug");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_cafeId_idx" ON "promotional_campaigns"("cafeId");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_scope_idx" ON "promotional_campaigns"("scope");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_status_idx" ON "promotional_campaigns"("status");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_campaignType_idx" ON "promotional_campaigns"("campaignType");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_startAt_idx" ON "promotional_campaigns"("startAt");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_endAt_idx" ON "promotional_campaigns"("endAt");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_isFeatured_idx" ON "promotional_campaigns"("isFeatured");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_isPublic_idx" ON "promotional_campaigns"("isPublic");
CREATE INDEX IF NOT EXISTS "promotional_campaigns_displayPriority_idx" ON "promotional_campaigns"("displayPriority");

CREATE TABLE IF NOT EXISTS "promotional_campaign_products" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_campaign_products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_campaign_products_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_campaign_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_campaign_products_campaignId_productId_key" ON "promotional_campaign_products"("campaignId", "productId");
CREATE INDEX IF NOT EXISTS "promotional_campaign_products_campaignId_idx" ON "promotional_campaign_products"("campaignId");
CREATE INDEX IF NOT EXISTS "promotional_campaign_products_productId_idx" ON "promotional_campaign_products"("productId");

CREATE TABLE IF NOT EXISTS "promotional_campaign_categories" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_campaign_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_campaign_categories_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_campaign_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "cafe_product_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_campaign_categories_campaignId_categoryId_key" ON "promotional_campaign_categories"("campaignId", "categoryId");
CREATE INDEX IF NOT EXISTS "promotional_campaign_categories_campaignId_idx" ON "promotional_campaign_categories"("campaignId");
CREATE INDEX IF NOT EXISTS "promotional_campaign_categories_categoryId_idx" ON "promotional_campaign_categories"("categoryId");

CREATE TABLE IF NOT EXISTS "promotional_coupons" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "cafeId" TEXT,
  "code" VARCHAR(64) NOT NULL,
  "normalizedCode" VARCHAR(64) NOT NULL,
  "description" TEXT,
  "discountValueType" "DiscountValueType",
  "discountValue" DECIMAL(12,2),
  "maxDiscountAmount" DECIMAL(12,2),
  "minOrderAmount" DECIMAL(12,2),
  "usageLimitTotal" INTEGER,
  "usageLimitPerCustomer" INTEGER,
  "currentReservedCount" INTEGER NOT NULL DEFAULT 0,
  "currentRedeemedCount" INTEGER NOT NULL DEFAULT 0,
  "status" "CouponStatus" NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "appliesToAllCampaignProducts" BOOLEAN NOT NULL DEFAULT true,
  "eligibleProductIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "eligibleCategoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "allowStackWithGiftCard" BOOLEAN,
  "allowStackWithLoyalty" BOOLEAN,
  "allowStackWithFreeDelivery" BOOLEAN,
  "disabledReason" TEXT,
  "disabledByUserId" TEXT,
  "disabledAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_coupons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_coupons_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_coupons_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_coupons_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "promotional_coupons_disabledByUserId_fkey" FOREIGN KEY ("disabledByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_coupons_normalizedCode_key" ON "promotional_coupons"("normalizedCode");
CREATE INDEX IF NOT EXISTS "promotional_coupons_campaignId_idx" ON "promotional_coupons"("campaignId");
CREATE INDEX IF NOT EXISTS "promotional_coupons_cafeId_idx" ON "promotional_coupons"("cafeId");
CREATE INDEX IF NOT EXISTS "promotional_coupons_status_idx" ON "promotional_coupons"("status");
CREATE INDEX IF NOT EXISTS "promotional_coupons_startsAt_idx" ON "promotional_coupons"("startsAt");
CREATE INDEX IF NOT EXISTS "promotional_coupons_endsAt_idx" ON "promotional_coupons"("endsAt");

CREATE TABLE IF NOT EXISTS "promotional_redemptions" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "couponId" TEXT,
  "orderId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "userId" TEXT,
  "normalizedCode" VARCHAR(64),
  "status" "RedemptionStatus" NOT NULL DEFAULT 'RESERVED',
  "subtotalBeforeDiscount" DECIMAL(12,2) NOT NULL,
  "productDiscountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "deliveryDiscountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalDiscountAmount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "snapshotJson" JSONB,
  "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "redeemedAt" TIMESTAMP(3),
  "releasedAt" TIMESTAMP(3),
  "reversedAt" TIMESTAMP(3),
  "releaseReason" TEXT,
  "reversalReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_redemptions_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_redemptions_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "promotional_coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "promotional_redemptions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_redemptions_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_redemptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_redemptions_orderId_campaignId_key" ON "promotional_redemptions"("orderId", "campaignId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_campaignId_idx" ON "promotional_redemptions"("campaignId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_couponId_idx" ON "promotional_redemptions"("couponId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_orderId_idx" ON "promotional_redemptions"("orderId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_cafeId_idx" ON "promotional_redemptions"("cafeId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_userId_idx" ON "promotional_redemptions"("userId");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_status_idx" ON "promotional_redemptions"("status");
CREATE INDEX IF NOT EXISTS "promotional_redemptions_reservedAt_idx" ON "promotional_redemptions"("reservedAt");

CREATE TABLE IF NOT EXISTS "promotional_analytics_events" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT,
  "couponId" TEXT,
  "cafeId" TEXT,
  "userId" TEXT,
  "eventType" "MarketingEventType" NOT NULL,
  "normalizedCode" VARCHAR(64),
  "metadataJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_analytics_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promotional_analytics_events_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_analytics_events_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "promotional_coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_analytics_events_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "promotional_analytics_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "promotional_analytics_events_campaignId_idx" ON "promotional_analytics_events"("campaignId");
CREATE INDEX IF NOT EXISTS "promotional_analytics_events_couponId_idx" ON "promotional_analytics_events"("couponId");
CREATE INDEX IF NOT EXISTS "promotional_analytics_events_cafeId_idx" ON "promotional_analytics_events"("cafeId");
CREATE INDEX IF NOT EXISTS "promotional_analytics_events_eventType_idx" ON "promotional_analytics_events"("eventType");
CREATE INDEX IF NOT EXISTS "promotional_analytics_events_createdAt_idx" ON "promotional_analytics_events"("createdAt");

CREATE TABLE IF NOT EXISTS "platform_promotion_policies" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "maxCouponsPerOrder" INTEGER NOT NULL DEFAULT 1,
  "allowPlatformWithCafeStacking" BOOLEAN NOT NULL DEFAULT false,
  "allowFreeDeliveryStacking" BOOLEAN NOT NULL DEFAULT true,
  "allowLoyaltyWithPromotions" BOOLEAN NOT NULL DEFAULT true,
  "allowGiftCardWithPromotions" BOOLEAN NOT NULL DEFAULT true,
  "allowBundlesWithCoupons" BOOLEAN NOT NULL DEFAULT false,
  "marketingConsentRequired" BOOLEAN NOT NULL DEFAULT true,
  "maxMarketingEmailsPerWeek" INTEGER NOT NULL DEFAULT 2,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_promotion_policies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_promotion_policies_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "user_marketing_preferences" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "emailPromotionsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "campaignAnnouncementsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "loyaltyOffersEnabled" BOOLEAN NOT NULL DEFAULT false,
  "unsubscribeToken" VARCHAR(96) NOT NULL,
  "consentedAt" TIMESTAMP(3),
  "unsubscribedAt" TIMESTAMP(3),
  "consentSource" VARCHAR(80),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_marketing_preferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_marketing_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_marketing_preferences_userId_key" ON "user_marketing_preferences"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "user_marketing_preferences_unsubscribeToken_key" ON "user_marketing_preferences"("unsubscribeToken");
CREATE INDEX IF NOT EXISTS "user_marketing_preferences_userId_idx" ON "user_marketing_preferences"("userId");
CREATE INDEX IF NOT EXISTS "user_marketing_preferences_unsubscribeToken_idx" ON "user_marketing_preferences"("unsubscribeToken");

ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "appliedCampaignId" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "appliedCouponId" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "appliedCouponCode" VARCHAR(64);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "promotionDiscountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryDiscountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "promotionSnapshotJson" JSONB;

CREATE INDEX IF NOT EXISTS "cafe_orders_appliedCampaignId_idx" ON "cafe_orders"("appliedCampaignId");
CREATE INDEX IF NOT EXISTS "cafe_orders_appliedCouponId_idx" ON "cafe_orders"("appliedCouponId");

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_appliedCampaignId_fkey" FOREIGN KEY ("appliedCampaignId") REFERENCES "promotional_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_appliedCouponId_fkey" FOREIGN KEY ("appliedCouponId") REFERENCES "promotional_coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE "cafe_order_items" ADD COLUMN IF NOT EXISTS "originalUnitPrice" DECIMAL(12,2);
ALTER TABLE "cafe_order_items" ADD COLUMN IF NOT EXISTS "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
