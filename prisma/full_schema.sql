-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'OWNER', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "CafeStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "ReviewReportReason" AS ENUM ('SPAM', 'HARASSMENT', 'OFFENSIVE_CONTENT', 'FALSE_INFORMATION', 'DUPLICATE', 'IRRELEVANT', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "PostStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CollectionVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "TestimonialStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TimeSensitiveStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('WORKSHOP', 'TASTING', 'LIVE_MUSIC', 'OPEN_MIC', 'COMMUNITY', 'MEETUP', 'CLASS', 'COMPETITION', 'SEASONAL', 'OTHER');

-- CreateEnum
CREATE TYPE "SpecialType" AS ENUM ('DISCOUNT', 'BOGO', 'HAPPY_HOUR', 'SEASONAL', 'COMBO', 'STUDENT', 'MEMBERSHIP', 'NEW_MENU', 'LIMITED_TIME', 'OTHER');

-- CreateEnum
CREATE TYPE "AnnouncementPriority" AS ENUM ('NORMAL', 'IMPORTANT', 'URGENT');

-- CreateEnum
CREATE TYPE "InquiryCategory" AS ENUM ('GENERAL', 'HOURS', 'MENU', 'RESERVATION', 'EVENT', 'SPECIAL', 'WIFI', 'AMENITIES', 'PRIVATE_EVENT', 'ACCESSIBILITY', 'OTHER');

-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'READ', 'IN_PROGRESS', 'RESPONDED', 'CLOSED', 'SPAM');

-- CreateEnum
CREATE TYPE "InquiryPriority" AS ENUM ('NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "InquirySource" AS ENUM ('CAFE_PROFILE', 'EVENT', 'SPECIAL', 'EXPLORE', 'OTHER');

-- CreateEnum
CREATE TYPE "InquirySenderRole" AS ENUM ('OWNER', 'CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "LoyaltyProgramStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'SUSPENDED', 'ENDED');

-- CreateEnum
CREATE TYPE "LoyaltyAccountStatus" AS ENUM ('ACTIVE', 'LEFT', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "LoyaltyTransactionType" AS ENUM ('EARN', 'REDEEM', 'ADJUSTMENT', 'EXPIRE', 'REVERSAL');

-- CreateEnum
CREATE TYPE "LoyaltyRewardStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "LoyaltyRedemptionStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'REDEEMED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CheckInStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CafeChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CafeChangeRequestType" AS ENUM ('BUSINESS_INFO', 'LOCATION', 'HOURS', 'AMENITIES', 'PHOTOS', 'OTHER');

-- CreateEnum
CREATE TYPE "CafeSubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CafeAnalyticsEventType" AS ENUM ('PROFILE_VIEW', 'FAVORITE_ADDED', 'FAVORITE_REMOVED', 'DIRECTIONS_CLICK', 'WEBSITE_CLICK', 'PHONE_CLICK', 'INSTAGRAM_CLICK', 'FACEBOOK_CLICK', 'INQUIRY_SUBMITTED', 'LOYALTY_ENROLLED', 'REWARD_REDEEMED');

-- CreateEnum
CREATE TYPE "EmailJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('PENDING', 'BUILDING', 'MIGRATING', 'RESTARTING', 'VERIFYING', 'SUCCEEDED', 'FAILED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "url" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "altText" TEXT,
    "caption" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_revisions" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_redirects" (
    "id" TEXT NOT NULL,
    "oldPath" TEXT NOT NULL,
    "newPath" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL DEFAULT 301,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "avatarUrl" TEXT,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isProfilePublic" BOOLEAN NOT NULL DEFAULT true,
    "bio" TEXT,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "shortDescription" TEXT,
    "description" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "priceRange" INTEGER DEFAULT 1,
    "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[],
    "status" "CafeStatus" NOT NULL DEFAULT 'DRAFT',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "trending" BOOLEAN NOT NULL DEFAULT false,
    "isOpen247" BOOLEAN NOT NULL DEFAULT false,
    "ratingAverage" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "ownerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "followerCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cafes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_submissions" (
    "id" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "cafeId" TEXT,
    "name" TEXT NOT NULL,
    "shortDescription" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT,
    "country" TEXT NOT NULL,
    "postalCode" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "priceRange" INTEGER DEFAULT 1,
    "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[],
    "isOpen247" BOOLEAN NOT NULL DEFAULT false,
    "status" "CafeSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_submission_photos" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_submission_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_submission_amenities" (
    "submissionId" TEXT NOT NULL,
    "amenityId" TEXT NOT NULL,

    CONSTRAINT "cafe_submission_amenities_pkey" PRIMARY KEY ("submissionId","amenityId")
);

-- CreateTable
CREATE TABLE "amenities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amenities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_amenities" (
    "cafeId" TEXT NOT NULL,
    "amenityId" TEXT NOT NULL,

    CONSTRAINT "cafe_amenities_pkey" PRIMARY KEY ("cafeId","amenityId")
);

-- CreateTable
CREATE TABLE "cafe_hours" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "isClosed" BOOLEAN NOT NULL DEFAULT false,
    "openTime" TEXT,
    "closeTime" TEXT,

    CONSTRAINT "cafe_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_photos" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "caption" TEXT,
    "altText" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isCover" BOOLEAN NOT NULL DEFAULT false,
    "mediaAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_reviews" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "coffeeRating" INTEGER DEFAULT 0,
    "ambianceRating" INTEGER DEFAULT 0,
    "serviceRating" INTEGER DEFAULT 0,
    "overallRating" INTEGER NOT NULL,
    "comment" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "moderationNotes" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_review_photos" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'APPROVED',
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_review_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_review_reports" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" "ReviewReportReason" NOT NULL,
    "description" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolutionNotes" TEXT,
    "actionTaken" TEXT,

    CONSTRAINT "cafe_review_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_review_helpful" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_review_helpful_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_review_responses" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'APPROVED',
    "moderationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_review_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_review_revisions" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "overallRating" INTEGER NOT NULL,
    "coffeeRating" INTEGER,
    "ambianceRating" INTEGER,
    "serviceRating" INTEGER,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_review_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_owner_claims" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "website" TEXT,
    "message" TEXT,
    "verificationInformation" TEXT,
    "verificationNotes" TEXT,
    "rejectionReason" TEXT,
    "status" "ClaimStatus" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "cafe_owner_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_change_requests" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "type" "CafeChangeRequestType" NOT NULL,
    "status" "CafeChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL,
    "reason" TEXT,
    "adminNotes" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_favorites" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_favorites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_posts" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "excerpt" TEXT,
    "content" TEXT NOT NULL,
    "coverImage" TEXT,
    "coverImageAlt" TEXT,
    "category" VARCHAR(100),
    "metaTitle" VARCHAR(70),
    "metaDescription" VARCHAR(160),
    "canonicalUrl" TEXT,
    "authorId" TEXT NOT NULL,
    "status" "PostStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "coverImageId" TEXT,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curated_lists" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "coverImage" TEXT,
    "coverImageAlt" TEXT,
    "coverImageId" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "status" "PostStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curated_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curated_list_cafes" (
    "listId" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "editorialNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curated_list_cafes_pkey" PRIMARY KEY ("listId","cafeId")
);

-- CreateTable
CREATE TABLE "testimonials" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "avatarUrl" TEXT,
    "content" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "status" "TestimonialStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "description" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menus" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_categories" (
    "id" TEXT NOT NULL,
    "menuId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "imageUrl" TEXT,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_tags" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "menu_item_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_option_groups" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minSelection" INTEGER NOT NULL DEFAULT 0,
    "maxSelection" INTEGER NOT NULL DEFAULT 1,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "menu_item_option_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_options" (
    "id" TEXT NOT NULL,
    "optionGroupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceModifier" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "menu_item_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_analytics_events" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "userId" TEXT,
    "eventType" "CafeAnalyticsEventType" NOT NULL,
    "visitorHash" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_cafe_views" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_cafe_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "preferredCity" TEXT,
    "preferredPriceRange" INTEGER,
    "preferredAmenities" TEXT[],
    "preferredCoffeeTypes" TEXT[],
    "preferredVibes" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_jobs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "toAddress" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "EmailJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,
    "providerMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployment_records" (
    "id" TEXT NOT NULL,
    "deploymentId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "environment" TEXT NOT NULL DEFAULT 'production',
    "status" "DeploymentStatus" NOT NULL DEFAULT 'PENDING',
    "migrationStatus" TEXT,
    "healthStatus" TEXT,
    "rollbackStatus" TEXT,
    "details" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deployment_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operational_alerts" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL DEFAULT 'INFO',
    "message" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'OPEN',
    "count" INTEGER NOT NULL DEFAULT 1,
    "details" JSONB,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "operational_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_job_runs" (
    "id" TEXT NOT NULL,
    "jobName" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "processedCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_job_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_job_locks" (
    "jobName" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "processId" TEXT,

    CONSTRAINT "maintenance_job_locks_pkey" PRIMARY KEY ("jobName")
);

-- CreateTable
CREATE TABLE "cafe_events" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "shortDescription" TEXT,
    "description" TEXT NOT NULL,
    "eventType" "EventType" NOT NULL DEFAULT 'COMMUNITY',
    "status" "TimeSensitiveStatus" NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Manila',
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "location" TEXT,
    "capacity" INTEGER,
    "registrationUrl" TEXT,
    "price" DECIMAL(10,2),
    "currency" TEXT NOT NULL DEFAULT 'PHP',
    "coverPhotoId" TEXT,
    "coverPhotoUrl" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "moderationNotes" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_specials" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "shortDescription" TEXT,
    "description" TEXT NOT NULL,
    "specialType" "SpecialType" NOT NULL DEFAULT 'SEASONAL',
    "status" "TimeSensitiveStatus" NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Manila',
    "terms" TEXT,
    "redemptionInstructions" TEXT,
    "price" DECIMAL(10,2),
    "discountPercent" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'PHP',
    "coverPhotoId" TEXT,
    "coverPhotoUrl" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "moderationNotes" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_specials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_announcements" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "priority" "AnnouncementPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "TimeSensitiveStatus" NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endAt" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Manila',
    "coverPhotoId" TEXT,
    "coverPhotoUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "moderationNotes" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_collections" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "visibility" "CollectionVisibility" NOT NULL DEFAULT 'PRIVATE',
    "coverCafeId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "user_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_collection_items" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "note" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_collection_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_follows" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "eventsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "specialsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "announcementsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "menuUpdatesEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_inquiries" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "userId" TEXT,
    "guestName" TEXT,
    "guestEmail" TEXT,
    "subject" VARCHAR(150) NOT NULL,
    "message" TEXT NOT NULL,
    "category" "InquiryCategory" NOT NULL DEFAULT 'GENERAL',
    "status" "InquiryStatus" NOT NULL DEFAULT 'NEW',
    "priority" "InquiryPriority" NOT NULL DEFAULT 'NORMAL',
    "source" "InquirySource" NOT NULL DEFAULT 'CAFE_PROFILE',
    "eventId" TEXT,
    "specialId" TEXT,
    "hasUnreadResponse" BOOLEAN NOT NULL DEFAULT false,
    "ipAddressHash" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "readAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "cafe_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_inquiry_responses" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "responderUserId" TEXT NOT NULL,
    "senderRole" "InquirySenderRole" NOT NULL DEFAULT 'OWNER',
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_inquiry_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_loyalty_programs" (
    "id" TEXT NOT NULL,
    "cafeId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "status" "LoyaltyProgramStatus" NOT NULL DEFAULT 'DRAFT',
    "pointsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pointsPerVisit" INTEGER NOT NULL DEFAULT 10,
    "minimumRedemptionPoints" INTEGER NOT NULL DEFAULT 50,
    "maxPointsPerDay" INTEGER NOT NULL DEFAULT 50,
    "checkInCooldownHours" INTEGER NOT NULL DEFAULT 12,
    "termsAndConditions" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "moderationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_loyalty_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_loyalty_accounts" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "LoyaltyAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "pointsBalance" INTEGER NOT NULL DEFAULT 0,
    "lifetimePointsEarned" INTEGER NOT NULL DEFAULT 0,
    "lifetimePointsRedeemed" INTEGER NOT NULL DEFAULT 0,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_loyalty_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_loyalty_transactions" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "type" "LoyaltyTransactionType" NOT NULL,
    "points" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "reason" TEXT,
    "referenceType" VARCHAR(64),
    "referenceId" VARCHAR(64),
    "idempotencyKey" VARCHAR(128),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_loyalty_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_rewards" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "pointsCost" INTEGER NOT NULL,
    "status" "LoyaltyRewardStatus" NOT NULL DEFAULT 'ACTIVE',
    "stockLimit" INTEGER,
    "redeemedCount" INTEGER NOT NULL DEFAULT 0,
    "maxPerCustomer" INTEGER,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "termsAndConditions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cafe_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_reward_redemptions" (
    "id" TEXT NOT NULL,
    "rewardId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "pointsSpent" INTEGER NOT NULL,
    "status" "LoyaltyRedemptionStatus" NOT NULL DEFAULT 'REQUESTED',
    "redemptionCodeHash" VARCHAR(128),
    "codeHint" VARCHAR(16),
    "notes" TEXT,
    "rejectionReason" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "processedByUserId" TEXT,

    CONSTRAINT "cafe_reward_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cafe_visit_check_ins" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "status" "CheckInStatus" NOT NULL DEFAULT 'PENDING',
    "visitNotes" TEXT,
    "ownerNotes" TEXT,
    "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
    "processedByUserId" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cafe_visit_check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_uploadedById_idx" ON "media_assets"("uploadedById");

-- CreateIndex
CREATE INDEX "media_assets_mimeType_idx" ON "media_assets"("mimeType");

-- CreateIndex
CREATE INDEX "content_revisions_entityType_entityId_idx" ON "content_revisions"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "content_revisions_authorId_idx" ON "content_revisions"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "content_redirects_oldPath_key" ON "content_redirects"("oldPath");

-- CreateIndex
CREATE INDEX "content_redirects_oldPath_idx" ON "content_redirects"("oldPath");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "sessions_tokenHash_idx" ON "sessions"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "cafes_slug_key" ON "cafes"("slug");

-- CreateIndex
CREATE INDEX "cafes_status_idx" ON "cafes"("status");

-- CreateIndex
CREATE INDEX "cafes_city_idx" ON "cafes"("city");

-- CreateIndex
CREATE INDEX "cafes_featured_idx" ON "cafes"("featured");

-- CreateIndex
CREATE INDEX "cafes_trending_idx" ON "cafes"("trending");

-- CreateIndex
CREATE INDEX "cafes_ratingAverage_idx" ON "cafes"("ratingAverage");

-- CreateIndex
CREATE INDEX "cafes_createdAt_idx" ON "cafes"("createdAt");

-- CreateIndex
CREATE INDEX "cafes_ownerId_idx" ON "cafes"("ownerId");

-- CreateIndex
CREATE INDEX "cafes_priceRange_idx" ON "cafes"("priceRange");

-- CreateIndex
CREATE INDEX "cafes_verified_idx" ON "cafes"("verified");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_submissions_cafeId_key" ON "cafe_submissions"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_submissions_submittedById_idx" ON "cafe_submissions"("submittedById");

-- CreateIndex
CREATE INDEX "cafe_submissions_status_idx" ON "cafe_submissions"("status");

-- CreateIndex
CREATE INDEX "cafe_submission_photos_submissionId_idx" ON "cafe_submission_photos"("submissionId");

-- CreateIndex
CREATE UNIQUE INDEX "amenities_name_key" ON "amenities"("name");

-- CreateIndex
CREATE UNIQUE INDEX "amenities_slug_key" ON "amenities"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_hours_cafeId_dayOfWeek_key" ON "cafe_hours"("cafeId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "cafe_photos_cafeId_idx" ON "cafe_photos"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_photos_mediaAssetId_idx" ON "cafe_photos"("mediaAssetId");

-- CreateIndex
CREATE INDEX "cafe_reviews_cafeId_idx" ON "cafe_reviews"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_reviews_userId_idx" ON "cafe_reviews"("userId");

-- CreateIndex
CREATE INDEX "cafe_reviews_status_idx" ON "cafe_reviews"("status");

-- CreateIndex
CREATE INDEX "cafe_reviews_helpfulCount_idx" ON "cafe_reviews"("helpfulCount");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_reviews_cafeId_userId_key" ON "cafe_reviews"("cafeId", "userId");

-- CreateIndex
CREATE INDEX "cafe_review_photos_reviewId_idx" ON "cafe_review_photos"("reviewId");

-- CreateIndex
CREATE INDEX "cafe_review_photos_status_idx" ON "cafe_review_photos"("status");

-- CreateIndex
CREATE INDEX "cafe_review_reports_reviewId_idx" ON "cafe_review_reports"("reviewId");

-- CreateIndex
CREATE INDEX "cafe_review_reports_reporterId_idx" ON "cafe_review_reports"("reporterId");

-- CreateIndex
CREATE INDEX "cafe_review_reports_status_idx" ON "cafe_review_reports"("status");

-- CreateIndex
CREATE INDEX "cafe_review_helpful_reviewId_idx" ON "cafe_review_helpful"("reviewId");

-- CreateIndex
CREATE INDEX "cafe_review_helpful_userId_idx" ON "cafe_review_helpful"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_review_helpful_reviewId_userId_key" ON "cafe_review_helpful"("reviewId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_review_responses_reviewId_key" ON "cafe_review_responses"("reviewId");

-- CreateIndex
CREATE INDEX "cafe_review_responses_ownerId_idx" ON "cafe_review_responses"("ownerId");

-- CreateIndex
CREATE INDEX "cafe_review_responses_status_idx" ON "cafe_review_responses"("status");

-- CreateIndex
CREATE INDEX "cafe_review_revisions_reviewId_idx" ON "cafe_review_revisions"("reviewId");

-- CreateIndex
CREATE INDEX "cafe_review_revisions_userId_idx" ON "cafe_review_revisions"("userId");

-- CreateIndex
CREATE INDEX "cafe_owner_claims_cafeId_idx" ON "cafe_owner_claims"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_owner_claims_userId_idx" ON "cafe_owner_claims"("userId");

-- CreateIndex
CREATE INDEX "cafe_owner_claims_status_idx" ON "cafe_owner_claims"("status");

-- CreateIndex
CREATE INDEX "cafe_owner_claims_submittedAt_idx" ON "cafe_owner_claims"("submittedAt");

-- CreateIndex
CREATE INDEX "cafe_owner_claims_reviewedAt_idx" ON "cafe_owner_claims"("reviewedAt");

-- CreateIndex
CREATE INDEX "cafe_change_requests_cafeId_idx" ON "cafe_change_requests"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_change_requests_requestedById_idx" ON "cafe_change_requests"("requestedById");

-- CreateIndex
CREATE INDEX "cafe_change_requests_status_idx" ON "cafe_change_requests"("status");

-- CreateIndex
CREATE INDEX "cafe_change_requests_type_idx" ON "cafe_change_requests"("type");

-- CreateIndex
CREATE INDEX "cafe_change_requests_createdAt_idx" ON "cafe_change_requests"("createdAt");

-- CreateIndex
CREATE INDEX "cafe_change_requests_reviewedAt_idx" ON "cafe_change_requests"("reviewedAt");

-- CreateIndex
CREATE INDEX "cafe_favorites_userId_idx" ON "cafe_favorites"("userId");

-- CreateIndex
CREATE INDEX "cafe_favorites_cafeId_idx" ON "cafe_favorites"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_favorites_userId_createdAt_idx" ON "cafe_favorites"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "cafe_favorites_cafeId_createdAt_idx" ON "cafe_favorites"("cafeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_favorites_userId_cafeId_key" ON "cafe_favorites"("userId", "cafeId");

-- CreateIndex
CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_slug_idx" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_status_idx" ON "blog_posts"("status");

-- CreateIndex
CREATE INDEX "blog_posts_publishedAt_idx" ON "blog_posts"("publishedAt");

-- CreateIndex
CREATE INDEX "blog_posts_scheduledAt_idx" ON "blog_posts"("scheduledAt");

-- CreateIndex
CREATE INDEX "blog_posts_category_idx" ON "blog_posts"("category");

-- CreateIndex
CREATE INDEX "blog_posts_authorId_idx" ON "blog_posts"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "curated_lists_slug_key" ON "curated_lists"("slug");

-- CreateIndex
CREATE INDEX "curated_lists_slug_idx" ON "curated_lists"("slug");

-- CreateIndex
CREATE INDEX "curated_lists_status_idx" ON "curated_lists"("status");

-- CreateIndex
CREATE INDEX "curated_lists_featured_idx" ON "curated_lists"("featured");

-- CreateIndex
CREATE INDEX "curated_lists_scheduledAt_idx" ON "curated_lists"("scheduledAt");

-- CreateIndex
CREATE INDEX "curated_lists_sortOrder_idx" ON "curated_lists"("sortOrder");

-- CreateIndex
CREATE INDEX "notifications_userId_idx" ON "notifications"("userId");

-- CreateIndex
CREATE INDEX "notifications_isRead_idx" ON "notifications"("isRead");

-- CreateIndex
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_userId_idx" ON "activity_logs"("userId");

-- CreateIndex
CREATE INDEX "activity_logs_entityType_entityId_idx" ON "activity_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "activity_logs_createdAt_idx" ON "activity_logs"("createdAt");

-- CreateIndex
CREATE INDEX "menus_cafeId_idx" ON "menus"("cafeId");

-- CreateIndex
CREATE INDEX "menu_categories_menuId_idx" ON "menu_categories"("menuId");

-- CreateIndex
CREATE INDEX "menu_items_categoryId_idx" ON "menu_items"("categoryId");

-- CreateIndex
CREATE INDEX "menu_item_tags_itemId_idx" ON "menu_item_tags"("itemId");

-- CreateIndex
CREATE INDEX "menu_item_option_groups_itemId_idx" ON "menu_item_option_groups"("itemId");

-- CreateIndex
CREATE INDEX "menu_item_options_optionGroupId_idx" ON "menu_item_options"("optionGroupId");

-- CreateIndex
CREATE INDEX "cafe_analytics_events_cafeId_createdAt_idx" ON "cafe_analytics_events"("cafeId", "createdAt");

-- CreateIndex
CREATE INDEX "cafe_analytics_events_cafeId_eventType_createdAt_idx" ON "cafe_analytics_events"("cafeId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "cafe_analytics_events_visitorHash_cafeId_eventType_createdA_idx" ON "cafe_analytics_events"("visitorHash", "cafeId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "user_cafe_views_userId_viewedAt_idx" ON "user_cafe_views"("userId", "viewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_cafe_views_userId_cafeId_key" ON "user_cafe_views"("userId", "cafeId");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_userId_key" ON "user_preferences"("userId");

-- CreateIndex
CREATE INDEX "user_preferences_preferredCity_idx" ON "user_preferences"("preferredCity");

-- CreateIndex
CREATE INDEX "email_jobs_status_idx" ON "email_jobs"("status");

-- CreateIndex
CREATE INDEX "email_jobs_availableAt_idx" ON "email_jobs"("availableAt");

-- CreateIndex
CREATE INDEX "email_jobs_createdAt_idx" ON "email_jobs"("createdAt");

-- CreateIndex
CREATE INDEX "email_jobs_userId_idx" ON "email_jobs"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "deployment_records_deploymentId_key" ON "deployment_records"("deploymentId");

-- CreateIndex
CREATE INDEX "deployment_records_status_idx" ON "deployment_records"("status");

-- CreateIndex
CREATE INDEX "deployment_records_startedAt_idx" ON "deployment_records"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "operational_alerts_key_key" ON "operational_alerts"("key");

-- CreateIndex
CREATE INDEX "operational_alerts_status_idx" ON "operational_alerts"("status");

-- CreateIndex
CREATE INDEX "operational_alerts_severity_idx" ON "operational_alerts"("severity");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_job_runs_executionId_key" ON "maintenance_job_runs"("executionId");

-- CreateIndex
CREATE INDEX "maintenance_job_runs_jobName_idx" ON "maintenance_job_runs"("jobName");

-- CreateIndex
CREATE INDEX "maintenance_job_runs_status_idx" ON "maintenance_job_runs"("status");

-- CreateIndex
CREATE INDEX "maintenance_job_runs_startedAt_idx" ON "maintenance_job_runs"("startedAt");

-- CreateIndex
CREATE INDEX "cafe_events_cafeId_idx" ON "cafe_events"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_events_status_idx" ON "cafe_events"("status");

-- CreateIndex
CREATE INDEX "cafe_events_startAt_idx" ON "cafe_events"("startAt");

-- CreateIndex
CREATE INDEX "cafe_events_endAt_idx" ON "cafe_events"("endAt");

-- CreateIndex
CREATE INDEX "cafe_events_eventType_idx" ON "cafe_events"("eventType");

-- CreateIndex
CREATE INDEX "cafe_events_isFeatured_idx" ON "cafe_events"("isFeatured");

-- CreateIndex
CREATE INDEX "cafe_events_createdById_idx" ON "cafe_events"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_events_cafeId_slug_key" ON "cafe_events"("cafeId", "slug");

-- CreateIndex
CREATE INDEX "cafe_specials_cafeId_idx" ON "cafe_specials"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_specials_status_idx" ON "cafe_specials"("status");

-- CreateIndex
CREATE INDEX "cafe_specials_startAt_idx" ON "cafe_specials"("startAt");

-- CreateIndex
CREATE INDEX "cafe_specials_endAt_idx" ON "cafe_specials"("endAt");

-- CreateIndex
CREATE INDEX "cafe_specials_specialType_idx" ON "cafe_specials"("specialType");

-- CreateIndex
CREATE INDEX "cafe_specials_isFeatured_idx" ON "cafe_specials"("isFeatured");

-- CreateIndex
CREATE INDEX "cafe_specials_createdById_idx" ON "cafe_specials"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_specials_cafeId_slug_key" ON "cafe_specials"("cafeId", "slug");

-- CreateIndex
CREATE INDEX "cafe_announcements_cafeId_idx" ON "cafe_announcements"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_announcements_status_idx" ON "cafe_announcements"("status");

-- CreateIndex
CREATE INDEX "cafe_announcements_startAt_idx" ON "cafe_announcements"("startAt");

-- CreateIndex
CREATE INDEX "cafe_announcements_priority_idx" ON "cafe_announcements"("priority");

-- CreateIndex
CREATE INDEX "cafe_announcements_createdById_idx" ON "cafe_announcements"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_announcements_cafeId_slug_key" ON "cafe_announcements"("cafeId", "slug");

-- CreateIndex
CREATE INDEX "user_collections_userId_idx" ON "user_collections"("userId");

-- CreateIndex
CREATE INDEX "user_collections_visibility_idx" ON "user_collections"("visibility");

-- CreateIndex
CREATE INDEX "user_collections_slug_idx" ON "user_collections"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "user_collections_userId_slug_key" ON "user_collections"("userId", "slug");

-- CreateIndex
CREATE INDEX "user_collection_items_collectionId_idx" ON "user_collection_items"("collectionId");

-- CreateIndex
CREATE INDEX "user_collection_items_cafeId_idx" ON "user_collection_items"("cafeId");

-- CreateIndex
CREATE UNIQUE INDEX "user_collection_items_collectionId_cafeId_key" ON "user_collection_items"("collectionId", "cafeId");

-- CreateIndex
CREATE INDEX "cafe_follows_userId_idx" ON "cafe_follows"("userId");

-- CreateIndex
CREATE INDEX "cafe_follows_cafeId_idx" ON "cafe_follows"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_follows_userId_createdAt_idx" ON "cafe_follows"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "cafe_follows_cafeId_createdAt_idx" ON "cafe_follows"("cafeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_follows_userId_cafeId_key" ON "cafe_follows"("userId", "cafeId");

-- CreateIndex
CREATE INDEX "cafe_inquiries_cafeId_idx" ON "cafe_inquiries"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_inquiries_userId_idx" ON "cafe_inquiries"("userId");

-- CreateIndex
CREATE INDEX "cafe_inquiries_status_idx" ON "cafe_inquiries"("status");

-- CreateIndex
CREATE INDEX "cafe_inquiries_category_idx" ON "cafe_inquiries"("category");

-- CreateIndex
CREATE INDEX "cafe_inquiries_priority_idx" ON "cafe_inquiries"("priority");

-- CreateIndex
CREATE INDEX "cafe_inquiries_createdAt_idx" ON "cafe_inquiries"("createdAt");

-- CreateIndex
CREATE INDEX "cafe_inquiries_cafeId_status_idx" ON "cafe_inquiries"("cafeId", "status");

-- CreateIndex
CREATE INDEX "cafe_inquiries_userId_status_idx" ON "cafe_inquiries"("userId", "status");

-- CreateIndex
CREATE INDEX "cafe_inquiry_responses_inquiryId_idx" ON "cafe_inquiry_responses"("inquiryId");

-- CreateIndex
CREATE INDEX "cafe_inquiry_responses_responderUserId_idx" ON "cafe_inquiry_responses"("responderUserId");

-- CreateIndex
CREATE INDEX "cafe_inquiry_responses_createdAt_idx" ON "cafe_inquiry_responses"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_loyalty_programs_cafeId_key" ON "cafe_loyalty_programs"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_loyalty_programs_cafeId_idx" ON "cafe_loyalty_programs"("cafeId");

-- CreateIndex
CREATE INDEX "cafe_loyalty_programs_status_idx" ON "cafe_loyalty_programs"("status");

-- CreateIndex
CREATE INDEX "cafe_loyalty_programs_startsAt_idx" ON "cafe_loyalty_programs"("startsAt");

-- CreateIndex
CREATE INDEX "cafe_loyalty_programs_endsAt_idx" ON "cafe_loyalty_programs"("endsAt");

-- CreateIndex
CREATE INDEX "cafe_loyalty_accounts_programId_idx" ON "cafe_loyalty_accounts"("programId");

-- CreateIndex
CREATE INDEX "cafe_loyalty_accounts_userId_idx" ON "cafe_loyalty_accounts"("userId");

-- CreateIndex
CREATE INDEX "cafe_loyalty_accounts_status_idx" ON "cafe_loyalty_accounts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_loyalty_accounts_programId_userId_key" ON "cafe_loyalty_accounts"("programId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "cafe_loyalty_transactions_idempotencyKey_key" ON "cafe_loyalty_transactions"("idempotencyKey");

-- CreateIndex
CREATE INDEX "cafe_loyalty_transactions_accountId_idx" ON "cafe_loyalty_transactions"("accountId");

-- CreateIndex
CREATE INDEX "cafe_loyalty_transactions_type_idx" ON "cafe_loyalty_transactions"("type");

-- CreateIndex
CREATE INDEX "cafe_loyalty_transactions_createdAt_idx" ON "cafe_loyalty_transactions"("createdAt");

-- CreateIndex
CREATE INDEX "cafe_loyalty_transactions_referenceType_referenceId_idx" ON "cafe_loyalty_transactions"("referenceType", "referenceId");

-- CreateIndex
CREATE INDEX "cafe_rewards_programId_idx" ON "cafe_rewards"("programId");

-- CreateIndex
CREATE INDEX "cafe_rewards_status_idx" ON "cafe_rewards"("status");

-- CreateIndex
CREATE INDEX "cafe_rewards_pointsCost_idx" ON "cafe_rewards"("pointsCost");

-- CreateIndex
CREATE INDEX "cafe_rewards_endsAt_idx" ON "cafe_rewards"("endsAt");

-- CreateIndex
CREATE INDEX "cafe_reward_redemptions_rewardId_idx" ON "cafe_reward_redemptions"("rewardId");

-- CreateIndex
CREATE INDEX "cafe_reward_redemptions_accountId_idx" ON "cafe_reward_redemptions"("accountId");

-- CreateIndex
CREATE INDEX "cafe_reward_redemptions_status_idx" ON "cafe_reward_redemptions"("status");

-- CreateIndex
CREATE INDEX "cafe_reward_redemptions_requestedAt_idx" ON "cafe_reward_redemptions"("requestedAt");

-- CreateIndex
CREATE INDEX "cafe_reward_redemptions_expiresAt_idx" ON "cafe_reward_redemptions"("expiresAt");

-- CreateIndex
CREATE INDEX "cafe_visit_check_ins_programId_idx" ON "cafe_visit_check_ins"("programId");

-- CreateIndex
CREATE INDEX "cafe_visit_check_ins_accountId_idx" ON "cafe_visit_check_ins"("accountId");

-- CreateIndex
CREATE INDEX "cafe_visit_check_ins_status_idx" ON "cafe_visit_check_ins"("status");

-- CreateIndex
CREATE INDEX "cafe_visit_check_ins_createdAt_idx" ON "cafe_visit_check_ins"("createdAt");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafes" ADD CONSTRAINT "cafes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_submissions" ADD CONSTRAINT "cafe_submissions_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_submissions" ADD CONSTRAINT "cafe_submissions_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_submission_photos" ADD CONSTRAINT "cafe_submission_photos_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "cafe_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_submission_amenities" ADD CONSTRAINT "cafe_submission_amenities_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "cafe_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_submission_amenities" ADD CONSTRAINT "cafe_submission_amenities_amenityId_fkey" FOREIGN KEY ("amenityId") REFERENCES "amenities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_amenities" ADD CONSTRAINT "cafe_amenities_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_amenities" ADD CONSTRAINT "cafe_amenities_amenityId_fkey" FOREIGN KEY ("amenityId") REFERENCES "amenities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_hours" ADD CONSTRAINT "cafe_hours_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_photos" ADD CONSTRAINT "cafe_photos_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_photos" ADD CONSTRAINT "cafe_photos_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_reviews" ADD CONSTRAINT "cafe_reviews_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_reviews" ADD CONSTRAINT "cafe_reviews_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_photos" ADD CONSTRAINT "cafe_review_photos_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "cafe_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_reports" ADD CONSTRAINT "cafe_review_reports_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "cafe_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_reports" ADD CONSTRAINT "cafe_review_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_reports" ADD CONSTRAINT "cafe_review_reports_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_helpful" ADD CONSTRAINT "cafe_review_helpful_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "cafe_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_helpful" ADD CONSTRAINT "cafe_review_helpful_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_responses" ADD CONSTRAINT "cafe_review_responses_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "cafe_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_responses" ADD CONSTRAINT "cafe_review_responses_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_revisions" ADD CONSTRAINT "cafe_review_revisions_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "cafe_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_review_revisions" ADD CONSTRAINT "cafe_review_revisions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_owner_claims" ADD CONSTRAINT "cafe_owner_claims_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_owner_claims" ADD CONSTRAINT "cafe_owner_claims_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_owner_claims" ADD CONSTRAINT "cafe_owner_claims_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_change_requests" ADD CONSTRAINT "cafe_change_requests_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_change_requests" ADD CONSTRAINT "cafe_change_requests_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_change_requests" ADD CONSTRAINT "cafe_change_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_favorites" ADD CONSTRAINT "cafe_favorites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_favorites" ADD CONSTRAINT "cafe_favorites_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_coverImageId_fkey" FOREIGN KEY ("coverImageId") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curated_lists" ADD CONSTRAINT "curated_lists_coverImageId_fkey" FOREIGN KEY ("coverImageId") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curated_list_cafes" ADD CONSTRAINT "curated_list_cafes_listId_fkey" FOREIGN KEY ("listId") REFERENCES "curated_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curated_list_cafes" ADD CONSTRAINT "curated_list_cafes_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menus" ADD CONSTRAINT "menus_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "menu_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_tags" ADD CONSTRAINT "menu_item_tags_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_option_groups" ADD CONSTRAINT "menu_item_option_groups_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_options" ADD CONSTRAINT "menu_item_options_optionGroupId_fkey" FOREIGN KEY ("optionGroupId") REFERENCES "menu_item_option_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_analytics_events" ADD CONSTRAINT "cafe_analytics_events_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_analytics_events" ADD CONSTRAINT "cafe_analytics_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_cafe_views" ADD CONSTRAINT "user_cafe_views_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_cafe_views" ADD CONSTRAINT "user_cafe_views_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_jobs" ADD CONSTRAINT "email_jobs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operational_alerts" ADD CONSTRAINT "operational_alerts_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_events" ADD CONSTRAINT "cafe_events_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_events" ADD CONSTRAINT "cafe_events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_events" ADD CONSTRAINT "cafe_events_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_specials" ADD CONSTRAINT "cafe_specials_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_specials" ADD CONSTRAINT "cafe_specials_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_specials" ADD CONSTRAINT "cafe_specials_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_announcements" ADD CONSTRAINT "cafe_announcements_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_announcements" ADD CONSTRAINT "cafe_announcements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_announcements" ADD CONSTRAINT "cafe_announcements_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_collections" ADD CONSTRAINT "user_collections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_collection_items" ADD CONSTRAINT "user_collection_items_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "user_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_collection_items" ADD CONSTRAINT "user_collection_items_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_follows" ADD CONSTRAINT "cafe_follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_follows" ADD CONSTRAINT "cafe_follows_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiries" ADD CONSTRAINT "cafe_inquiries_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiries" ADD CONSTRAINT "cafe_inquiries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiries" ADD CONSTRAINT "cafe_inquiries_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "cafe_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiries" ADD CONSTRAINT "cafe_inquiries_specialId_fkey" FOREIGN KEY ("specialId") REFERENCES "cafe_specials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiry_responses" ADD CONSTRAINT "cafe_inquiry_responses_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "cafe_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_inquiry_responses" ADD CONSTRAINT "cafe_inquiry_responses_responderUserId_fkey" FOREIGN KEY ("responderUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_loyalty_programs" ADD CONSTRAINT "cafe_loyalty_programs_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_loyalty_accounts" ADD CONSTRAINT "cafe_loyalty_accounts_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_loyalty_accounts" ADD CONSTRAINT "cafe_loyalty_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_loyalty_transactions" ADD CONSTRAINT "cafe_loyalty_transactions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_loyalty_transactions" ADD CONSTRAINT "cafe_loyalty_transactions_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_rewards" ADD CONSTRAINT "cafe_rewards_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_reward_redemptions" ADD CONSTRAINT "cafe_reward_redemptions_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "cafe_rewards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_reward_redemptions" ADD CONSTRAINT "cafe_reward_redemptions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_reward_redemptions" ADD CONSTRAINT "cafe_reward_redemptions_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_visit_check_ins" ADD CONSTRAINT "cafe_visit_check_ins_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_visit_check_ins" ADD CONSTRAINT "cafe_visit_check_ins_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cafe_visit_check_ins" ADD CONSTRAINT "cafe_visit_check_ins_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Stage 44: Cafe Gift Cards, Digital Vouchers & Monetary Ledger

-- CreateEnum GiftCardProductStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardProductStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardStatus" AS ENUM ('PENDING_PAYMENT', 'PENDING_ISSUANCE', 'ACTIVE', 'PARTIALLY_REDEEMED', 'FULLY_REDEEMED', 'EXPIRED', 'CANCELLED', 'REFUNDED', 'SUSPENDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardTransactionType
DO $$ BEGIN
  CREATE TYPE "GiftCardTransactionType" AS ENUM ('ISSUANCE', 'REDEMPTION', 'REFUND', 'ADJUSTMENT', 'REVERSAL', 'EXPIRATION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardPaymentStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardPaymentMethod
DO $$ BEGIN
  CREATE TYPE "GiftCardPaymentMethod" AS ENUM ('MANUAL_OVER_THE_COUNTER', 'BANK_TRANSFER_VERIFIED', 'GCASH_QR_MANUAL', 'PROVIDER_CHECKOUT');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- AlterEnum CafeAnalyticsEventType
DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'GIFT_CARD_PURCHASED';
EXCEPTION WHEN others THEN null; END $$;

DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'GIFT_CARD_REDEEMED';
EXCEPTION WHEN others THEN null; END $$;

-- CreateTable cafe_gift_card_products
CREATE TABLE IF NOT EXISTS "cafe_gift_card_products" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "imageUrl" TEXT,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "isCustomAmount" BOOLEAN NOT NULL DEFAULT false,
  "fixedAmount" DECIMAL(12, 2),
  "minimumAmount" DECIMAL(12, 2),
  "maximumAmount" DECIMAL(12, 2),
  "status" "GiftCardProductStatus" NOT NULL DEFAULT 'DRAFT',
  "termsAndConditions" TEXT,
  "validityDays" INTEGER,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_cards
CREATE TABLE IF NOT EXISTS "cafe_gift_cards" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "purchaserUserId" TEXT,
  "recipientUserId" TEXT,
  "recipientName" VARCHAR(100) NOT NULL,
  "recipientEmail" VARCHAR(191) NOT NULL,
  "senderName" VARCHAR(100) NOT NULL,
  "personalMessage" TEXT,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "originalAmount" DECIMAL(12, 2) NOT NULL,
  "currentBalance" DECIMAL(12, 2) NOT NULL,
  "status" "GiftCardStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "codeHash" VARCHAR(128) NOT NULL,
  "codeHint" VARCHAR(16) NOT NULL,
  "encryptedCode" TEXT,
  "claimTokenHash" VARCHAR(128),
  "deliveryMethod" VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
  "deliveryStatus" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "deliveredAt" TIMESTAMP(3),
  "issuedAt" TIMESTAMP(3),
  "activatedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "cancelReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_card_transactions
CREATE TABLE IF NOT EXISTS "cafe_gift_card_transactions" (
  "id" TEXT NOT NULL,
  "giftCardId" TEXT NOT NULL,
  "type" "GiftCardTransactionType" NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "balanceAfter" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "referenceType" VARCHAR(50),
  "referenceId" VARCHAR(100),
  "idempotencyKey" VARCHAR(128),
  "description" VARCHAR(255),
  "notes" TEXT,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_card_payments
CREATE TABLE IF NOT EXISTS "cafe_gift_card_payments" (
  "id" TEXT NOT NULL,
  "giftCardId" TEXT NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "paymentMethod" "GiftCardPaymentMethod" NOT NULL DEFAULT 'MANUAL_OVER_THE_COUNTER',
  "status" "GiftCardPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "providerReference" VARCHAR(100),
  "paymentProofUrl" TEXT,
  "idempotencyKey" VARCHAR(128),
  "customerNotes" TEXT,
  "confirmedByUserId" TEXT,
  "confirmedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "refundedAmount" DECIMAL(12, 2),
  "refundReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_payments_pkey" PRIMARY KEY ("id")
);

-- Unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_cards_codeHash_key" ON "cafe_gift_cards"("codeHash");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_cards_claimTokenHash_key" ON "cafe_gift_cards"("claimTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_card_transactions_idempotencyKey_key" ON "cafe_gift_card_transactions"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_card_payments_idempotencyKey_key" ON "cafe_gift_card_payments"("idempotencyKey");

-- Indexes for performance & query optimization
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_cafeId_idx" ON "cafe_gift_card_products"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_status_idx" ON "cafe_gift_card_products"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_startsAt_endsAt_idx" ON "cafe_gift_card_products"("startsAt", "endsAt");

CREATE INDEX IF NOT EXISTS "cafe_gift_cards_cafeId_idx" ON "cafe_gift_cards"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_purchaserUserId_idx" ON "cafe_gift_cards"("purchaserUserId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_recipientUserId_idx" ON "cafe_gift_cards"("recipientUserId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_recipientEmail_idx" ON "cafe_gift_cards"("recipientEmail");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_status_idx" ON "cafe_gift_cards"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_expiresAt_idx" ON "cafe_gift_cards"("expiresAt");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_codeHint_idx" ON "cafe_gift_cards"("codeHint");

CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_giftCardId_idx" ON "cafe_gift_card_transactions"("giftCardId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_type_idx" ON "cafe_gift_card_transactions"("type");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_createdAt_idx" ON "cafe_gift_card_transactions"("createdAt");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_ref_idx" ON "cafe_gift_card_transactions"("referenceType", "referenceId");

CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_giftCardId_idx" ON "cafe_gift_card_payments"("giftCardId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_status_idx" ON "cafe_gift_card_payments"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_method_idx" ON "cafe_gift_card_payments"("paymentMethod");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_providerRef_idx" ON "cafe_gift_card_payments"("providerReference");

-- Foreign key constraints
DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_products" ADD CONSTRAINT "cafe_gift_card_products_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "cafe_gift_card_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_purchaserUserId_fkey"
    FOREIGN KEY ("purchaserUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_recipientUserId_fkey"
    FOREIGN KEY ("recipientUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_transactions" ADD CONSTRAINT "cafe_gift_card_transactions_giftCardId_fkey"
    FOREIGN KEY ("giftCardId") REFERENCES "cafe_gift_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_transactions" ADD CONSTRAINT "cafe_gift_card_transactions_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_payments" ADD CONSTRAINT "cafe_gift_card_payments_giftCardId_fkey"
    FOREIGN KEY ("giftCardId") REFERENCES "cafe_gift_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_payments" ADD CONSTRAINT "cafe_gift_card_payments_confirmedByUserId_fkey"
    FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Cafe Sandbox Payment Configurations & Test Transactions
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

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_cafeId_method_key" ON "cafe_sandbox_payment_configs"("cafeId", "method");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_cafeId_idx" ON "cafe_sandbox_payment_configs"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_method_idx" ON "cafe_sandbox_payment_configs"("method");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payments_referenceCode_key" ON "cafe_sandbox_payments"("referenceCode");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_cafeId_idx" ON "cafe_sandbox_payments"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_configId_idx" ON "cafe_sandbox_payments"("configId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_method_idx" ON "cafe_sandbox_payments"("method");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_status_idx" ON "cafe_sandbox_payments"("status");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_createdAt_idx" ON "cafe_sandbox_payments"("createdAt");

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payment_configs" ADD CONSTRAINT "cafe_sandbox_payment_configs_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payments" ADD CONSTRAINT "cafe_sandbox_payments_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payments" ADD CONSTRAINT "cafe_sandbox_payments_configId_fkey"
    FOREIGN KEY ("configId") REFERENCES "cafe_sandbox_payment_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
