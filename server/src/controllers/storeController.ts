import { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { storeService } from '../services/storeService.js';
import { MediaService } from '../services/mediaService.js';
import { MEDIA_UPLOAD_DIR } from '../config/upload.js';
import { AppError } from '../utils/AppError.js';
import {
  ProductStatus,
  CafeOrderStatus,
  OrderPaymentStatus,
  FulfillmentMethod,
  OrderPaymentMethod,
  InventoryTransactionType,
  AdConversionType,
} from '@prisma/client';
import { advertisingService } from '../services/advertisingService.js';

const mediaService = new MediaService();

export class StoreController {
  // =========================================================================
  // Public Catalog & Settings
  // =========================================================================

  async getPublicProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      const categoryId = req.query.categoryId as string | undefined;
      const search = req.query.search as string | undefined;
      const minPrice = req.query.minPrice ? parseFloat(req.query.minPrice as string) : undefined;
      const maxPrice = req.query.maxPrice ? parseFloat(req.query.maxPrice as string) : undefined;
      const requiresShipping = req.query.requiresShipping !== undefined ? req.query.requiresShipping === 'true' : undefined;
      const availableForPickup = req.query.availableForPickup !== undefined ? req.query.availableForPickup === 'true' : undefined;
      const featured = req.query.featured !== undefined ? req.query.featured === 'true' : undefined;
      const sortBy = req.query.sortBy as 'price_asc' | 'price_desc' | 'newest' | 'featured' | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 12;

      const result = await storeService.getPublicProducts({
        cafeId,
        categoryId,
        search,
        minPrice,
        maxPrice,
        requiresShipping,
        availableForPickup,
        featured,
        sortBy,
        page,
        limit,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getPublicProductBySlug(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { slug } = req.params;
      const userId = req.user?.id;
      const product = await storeService.getPublicProductBySlug(slug, userId);
      res.status(200).json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  }

  async getCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      const categories = await storeService.getCategories(cafeId);
      res.status(200).json({ success: true, data: categories });
    } catch (error) {
      next(error);
    }
  }

  async getStoreSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const settings = await storeService.getStoreSettings(cafeId);
      res.status(200).json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Shopping Cart
  // =========================================================================

  async getCart(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const cart = await storeService.getCart(userId);
      res.status(200).json({ success: true, data: cart });
    } catch (error) {
      next(error);
    }
  }

  async addToCart(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { productId, variantId, quantity } = req.body;

      if (!productId) {
        throw new AppError('Product ID is required', 400);
      }

      const cart = await storeService.addToCart(userId, {
        productId,
        variantId,
        quantity: quantity ? parseInt(quantity, 10) : 1,
      });

      void (async () => {
        try {
          const matchedGroup = cart.cafeGroups.find((g: any) =>
            g.items?.some((it: any) => it.productId === productId)
          );
          if (matchedGroup) {
            await advertisingService.attributeConversion({
              cafeId: matchedGroup.cafeId,
              productId,
              conversionType: AdConversionType.ADD_TO_CART,
              sessionKey: (req.headers['x-ad-session'] as string) || (req.body?.adSessionKey as string),
              visitorIp: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
              visitorUa: req.headers['user-agent'] as string | undefined,
              userId,
            });
          }
        } catch (_) {}
      })();

      res.status(200).json({ success: true, data: cart });
    } catch (error) {
      next(error);
    }
  }

  async updateCartItem(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { cartItemId } = req.params;
      const { quantity } = req.body;

      if (quantity === undefined) {
        throw new AppError('Quantity is required', 400);
      }

      const cart = await storeService.updateCartItemQuantity(
        userId,
        cartItemId,
        parseInt(quantity, 10)
      );

      res.status(200).json({ success: true, data: cart });
    } catch (error) {
      next(error);
    }
  }

  async removeCartItem(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { cartItemId } = req.params;

      const cart = await storeService.removeCartItem(userId, cartItemId);
      res.status(200).json({ success: true, data: cart });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Checkout & Customer Orders
  // =========================================================================

  async checkout(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const {
        cafeId,
        fulfillmentMethod,
        pickupSlotStart,
        pickupSlotEnd,
        pickupInstructionsNote,
        shippingAddress,
        paymentMethod,
        giftCardCode,
        couponCode,
        campaignId,
        customerNotes,
        idempotencyKey,
      } = req.body;

      if (!cafeId || !fulfillmentMethod || !paymentMethod) {
        throw new AppError('Cafe ID, fulfillment method, and payment method are required', 400);
      }

      const result = await storeService.checkoutOrder(userId, {
        cafeId,
        fulfillmentMethod: fulfillmentMethod as FulfillmentMethod,
        pickupSlotStart,
        pickupSlotEnd,
        pickupInstructionsNote,
        shippingAddress,
        paymentMethod: paymentMethod as OrderPaymentMethod,
        giftCardCode,
        couponCode,
        campaignId,
        customerNotes,
        idempotencyKey,
      });

      if (!result.isDuplicate && result.order) {
        void (async () => {
          try {
            await advertisingService.attributeConversion({
              cafeId,
              orderId: result.order.id,
              conversionType: AdConversionType.COMPLETED_PAID_ORDER,
              conversionValue: Number(result.order.totalAmount),
              isPaidOrder: result.order.paymentStatus === OrderPaymentStatus.PAID,
              sessionKey: (req.headers['x-ad-session'] as string) || (req.body?.adSessionKey as string),
              visitorIp: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
              visitorUa: req.headers['user-agent'] as string | undefined,
              userId,
            });
          } catch (_) {}
        })();
      }

      res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getCustomerOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const status = req.query.status as CafeOrderStatus | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 15;

      const result = await storeService.getCustomerOrders(userId, { status, page, limit });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getCustomerOrderDetails(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { orderId } = req.params;

      const order = await storeService.getCustomerOrderDetails(userId, orderId);
      res.status(200).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }

  async submitPaymentProof(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { orderId } = req.params;
      const { paymentProofUrl, providerReference, notes } = req.body;

      if (!paymentProofUrl) {
        throw new AppError('Payment proof URL is required', 400);
      }

      const result = await storeService.submitPaymentProof(userId, orderId, {
        paymentProofUrl,
        providerReference,
        notes,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async cancelCustomerOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { orderId } = req.params;
      const { reason } = req.body;

      const result = await storeService.cancelCustomerOrder(userId, orderId, reason);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Owner Store Management
  // =========================================================================

  async getOwnerProducts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const products = await storeService.getOwnerProducts(ownerUserId, cafeId);
      res.status(200).json({ success: true, data: products });
    } catch (error) {
      next(error);
    }
  }

  async createProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const product = await storeService.createProduct(ownerUserId, cafeId, req.body);
      res.status(201).json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  }

  async updateProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { productId } = req.params;
      const product = await storeService.updateProduct(ownerUserId, productId, req.body);
      res.status(200).json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  }

  async deleteProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { productId } = req.params;
      const result = await storeService.deleteProduct(ownerUserId, productId);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async uploadProductImage(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      await storeService.verifyOwnerAccess(ownerUserId, cafeId);

      const file = req.file;
      if (!file) {
        throw new AppError('No image file uploaded', 400);
      }

      let finalFilename = file.filename;
      let finalMime = file.mimetype;
      let finalSize = file.size;
      let width: number | undefined;
      let height: number | undefined;

      // Optimize uploaded image into WebP and strip EXIF metadata cleanly when possible
      try {
        const parsed = path.parse(file.filename);
        const optimizedName = `${parsed.name}.webp`;
        const optimizedPath = path.join(MEDIA_UPLOAD_DIR, optimizedName);

        const info = await sharp(file.path)
          .rotate()
          .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 86 })
          .toFile(optimizedPath);

        width = info.width;
        height = info.height;
        finalSize = info.size;
        finalFilename = optimizedName;
        finalMime = 'image/webp';

        if (optimizedPath !== file.path && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch {
        // Fallback to original uploaded file if sharp fails
      }

      const relativeUrl = `/uploads/media/${finalFilename}`;
      const asset = await mediaService.registerAsset({
        filename: finalFilename,
        originalName: file.originalname,
        mimeType: finalMime,
        size: finalSize,
        width,
        height,
        url: relativeUrl,
        thumbnailUrl: relativeUrl,
        uploadedById: ownerUserId,
        altText: (req.body?.altText as string) || file.originalname.replace(/\.[^.]+$/, ''),
        caption: `Store product image (${cafeId})`,
      });

      res.status(201).json({
        success: true,
        data: {
          id: asset.id,
          url: relativeUrl,
          imageUrl: relativeUrl,
          altText: asset.altText || '',
          width: asset.width,
          height: asset.height,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async adjustInventory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId, productId } = req.params;
      const { variantId, quantityChange, type, reason, notes } = req.body;

      const result = await storeService.adjustInventory(ownerUserId, cafeId, productId, {
        variantId,
        quantityChange: parseInt(quantityChange, 10),
        type: type as InventoryTransactionType,
        reason,
        notes,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getInventoryTransactions(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const productId = req.query.productId as string | undefined;

      const transactions = await storeService.getInventoryTransactions(ownerUserId, cafeId, productId);
      res.status(200).json({ success: true, data: transactions });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const status = req.query.status as CafeOrderStatus | undefined;
      const paymentStatus = req.query.paymentStatus as OrderPaymentStatus | undefined;
      const fulfillmentMethod = req.query.fulfillmentMethod as FulfillmentMethod | undefined;
      const search = req.query.search as string | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const orders = await storeService.getOwnerOrders(ownerUserId, cafeId, {
        status,
        paymentStatus,
        fulfillmentMethod,
        search,
        page,
        limit,
      });

      res.status(200).json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  async updateOrderStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { orderId } = req.params;
      const { status, trackingNumber, shippingCarrier, fulfillmentNotes, cancelReason } = req.body;

      const order = await storeService.updateOrderStatus(ownerUserId, orderId, {
        status: status as CafeOrderStatus,
        trackingNumber,
        shippingCarrier,
        fulfillmentNotes,
        cancelReason,
      });

      res.status(200).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }

  async verifyOrderPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { orderId } = req.params;
      const { approved, notes } = req.body;

      const order = await storeService.verifyPaymentProof(ownerUserId, orderId, {
        approved: Boolean(approved),
        notes,
      });

      res.status(200).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerStoreSettings(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;

      await storeService.verifyOwnerAccess(ownerUserId, cafeId);
      const settings = await storeService.getStoreSettings(cafeId);
      res.status(200).json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerStoreSettings(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const settings = await storeService.updateStoreSettings(ownerUserId, cafeId, req.body);
      res.status(200).json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerStoreAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const analytics = await storeService.getOwnerStoreAnalytics(ownerUserId, cafeId);
      res.status(200).json({ success: true, data: analytics });
    } catch (error) {
      next(error);
    }
  }

  async createCategory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ownerUserId = req.user!.id;
      const { cafeId } = req.params;
      const { name, description } = req.body;
      const cat = await storeService.createCategory(ownerUserId, cafeId, { name, description });
      res.status(201).json({ success: true, data: cat });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Admin Moderation
  // =========================================================================

  async getAdminProducts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as ProductStatus | undefined;
      const search = req.query.search as string | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const result = await storeService.getAdminProducts({ status, search, page, limit });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async adminUpdateProductStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const adminUserId = req.user!.id;
      const { productId } = req.params;
      const { status, reason } = req.body;

      const result = await storeService.adminUpdateProductStatus(
        adminUserId,
        productId,
        status as ProductStatus,
        reason
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const storeController = new StoreController();
