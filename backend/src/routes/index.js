import { Router } from 'express';
import healthRoutes from './health.routes.js';
import productRoutes from './product.routes.js';
import categoryRoutes from './category.routes.js';
import collectionRoutes from './collection.routes.js';
import iphoneModelRoutes from './iphoneModel.routes.js';
import orderRoutes from './order.routes.js';
import settingsRoutes from './settings.routes.js';
import bannerRoutes from './banner.routes.js';
import shippingRoutes from './shipping.routes.js';
import adminAuthRoutes from './adminAuth.routes.js';
import adminProductRoutes from './adminProduct.routes.js';
import adminCategoryRoutes from './adminCategory.routes.js';
import adminCollectionRoutes from './adminCollection.routes.js';
import adminIphoneModelRoutes from './adminIphoneModel.routes.js';
import adminAttributeRoutes from './adminAttribute.routes.js';
import adminInventoryRoutes from './adminInventory.routes.js';
import adminOrderRoutes from './adminOrder.routes.js';
import adminSettingsRoutes from './adminSettings.routes.js';
import adminDashboardRoutes from './adminDashboard.routes.js';
import adminAnalyticsRoutes from './adminAnalytics.routes.js';
import adminCustomerRoutes from './adminCustomer.routes.js';
import adminCouponRoutes from './adminCoupon.routes.js';
import adminAccessRoutes from './adminAccess.routes.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/', (_req, res) => {
  return sendSuccess(res, {
    data: {
      name: 'Arz Accessories 2.0 API',
      version: '2.0.0',
      phase: 'phase-5-dynamic-storefront',
      status: 'operational',
      endpoints: {
        health: '/api/health',
        readiness: '/api/health/ready',
        products: '/api/products',
        categories: '/api/categories',
        collections: '/api/collections',
        iphoneModels: '/api/iphone-models',
        orders: '/api/orders',
        settings: '/api/settings/public',
        banners: '/api/banners',
        shipping: '/api/shipping/options',
        admin: '/api/admin',
      },
    },
  });
});

// Public storefront & system endpoints
router.use('/health', healthRoutes);
router.use('/products', productRoutes);
router.use('/categories', categoryRoutes);
router.use('/collections', collectionRoutes);
router.use('/iphone-models', iphoneModelRoutes);
router.use('/orders', orderRoutes);
router.use('/settings', settingsRoutes);
router.use('/banners', bannerRoutes);
router.use('/shipping', shippingRoutes);

// Admin endpoints (authentication & RBAC enforced inside each router)
router.use('/admin/auth', adminAuthRoutes);
router.use('/admin/products', adminProductRoutes);
router.use('/admin/categories', adminCategoryRoutes);
router.use('/admin/collections', adminCollectionRoutes);
router.use('/admin/iphone-models', adminIphoneModelRoutes);
router.use('/admin/attributes', adminAttributeRoutes);
router.use('/admin/inventory', adminInventoryRoutes);
router.use('/admin/orders', adminOrderRoutes);
router.use('/admin/settings', adminSettingsRoutes);
router.use('/admin/dashboard', adminDashboardRoutes);
router.use('/admin/analytics', adminAnalyticsRoutes);
router.use('/admin/customers', adminCustomerRoutes);
router.use('/admin/coupons', adminCouponRoutes);
router.use('/admin/access', adminAccessRoutes);

export default router;
