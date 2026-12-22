import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { BusinessEntry, Order, Product, RiderLocation, SellerApplication, Shop, User } from '../models/index.js';

const router = Router();
const DELIVERY_FEE_KES = 60;
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID.');
const productInput = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  unit: z.string().trim().min(1).max(24),
  priceKes: z.number().positive().max(1_000_000),
  stockQuantity: z.number().min(0).max(1_000_000),
  imageUrl: z.string().url().max(2048).optional().or(z.literal('')),
});
const shopInput = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  area: z.string().trim().min(2).max(120).default('Githurai 45'),
  addressText: z.string().trim().max(300).optional().default(''),
  shopAttendantDeliveryEnabled: z.boolean().optional().default(false),
  description: z.string().trim().max(1000).optional().default(''),
});
const applicationInput = z.object({
  shopName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  area: z.string().trim().min(2).max(120),
});
const checkoutInput = z.object({
  items: z.array(z.object({ productId: objectId, quantity: z.number().int().min(1).max(100) })).min(1).max(50),
  deliveryAddress: z.string().trim().min(5).max(500),
  deliveryLocation: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).optional(),
  deliveryMethod: z.enum(['rider', 'shop_attendant']).default('rider'),
}).superRefine((input, context) => {
  if (input.deliveryMethod === 'rider' && !input.deliveryLocation) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['deliveryLocation'], message: 'Pin your delivery location when choosing rider delivery.' });
  }
});

function fail(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}


async function recordCompletedSale(order) {
  if (!order || order.status !== 'completed' || !order.completedAt) return null;
  return BusinessEntry.findOneAndUpdate(
    { order: order._id },
    {
      $setOnInsert: {
        shop: order.shop,
        order: order._id,
        entryType: 'sale',
        description: `Order ${order.orderCode}`,
        amountKes: order.subtotalKes,
        createdAt: order.completedAt,
        updatedAt: order.completedAt,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

function distanceKm(a, b) {
  const radians = value => value * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function assignNearestRider(order) {
  if (!order || order.deliveryMethod !== 'rider' || !order.deliveryLocation || order.rider) return order;
  const busyRiders = await Order.distinct('rider', {
    rider: { $ne: null },
    status: { $in: ['ready_for_pickup', 'picked_up', 'on_the_way'] },
  });
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  const candidates = await User.find({
    role: 'rider',
    riderAvailability: 'available',
    riderLocationUpdatedAt: { $gte: cutoff },
    _id: { $nin: busyRiders },
    'riderLocation.latitude': { $exists: true },
    'riderLocation.longitude': { $exists: true },
  }).select('riderLocation');
  candidates.sort((a, b) => distanceKm(a.riderLocation, order.deliveryLocation) - distanceKm(b.riderLocation, order.deliveryLocation));
  const nearest = candidates[0];
  if (!nearest) {
    await Order.updateOne({ _id: order._id, rider: null }, { $set: { deliveryAssignmentStatus: 'unavailable' } });
    return Order.findById(order._id);
  }
  const reserved = await User.findOneAndUpdate(
    { _id: nearest._id, riderAvailability: 'available' },
    { $set: { riderAvailability: 'busy' } },
    { new: true },
  );
  if (!reserved) return Order.findById(order._id);
  const assigned = await Order.findOneAndUpdate(
    { _id: order._id, rider: null, status: 'ready_for_pickup', deliveryMethod: 'rider' },
    { $set: { rider: nearest._id, deliveryAssignmentStatus: 'assigned', deliveryAssignedAt: new Date() } },
    { new: true, runValidators: true },
  );
  if (!assigned) await User.updateOne({ _id: nearest._id, riderAvailability: 'busy' }, { $set: { riderAvailability: 'available' } });
  return assigned || Order.findById(order._id);
}

async function assignPendingRiderOrders() {
  const pending = await Order.find({
    deliveryMethod: 'rider', rider: null, status: 'ready_for_pickup',
    deliveryAssignmentStatus: { $in: ['pending', 'unavailable'] },
  }).sort({ createdAt: 1 }).limit(50);
  for (const order of pending) await assignNearestRider(order);
}

function publicProduct(product) {
  return {
    id: product.id, name: product.name, category: product.category, unit: product.unit,
    priceKes: product.priceKes, stockQuantity: product.stockQuantity,
    imageUrl: product.imageUrl, isAvailable: product.isAvailable,
    shop: product.shop?.name
      ? { id: String(product.shop._id || product.shop.id), name: product.shop.name, shopAttendantDeliveryEnabled: Boolean(product.shop.shopAttendantDeliveryEnabled) }
      : undefined,
  };
}

router.get('/products', async (req, res, next) => {
  try {
    const filter = { isAvailable: true, stockQuantity: { $gt: 0 } };
    if (req.query.category && req.query.category !== 'All') filter.category = String(req.query.category).slice(0, 60);
    if (req.query.q) filter.$text = { $search: String(req.query.q).slice(0, 80) };
    const products = await Product.find(filter).populate({
      path: 'shop', match: { isVerified: true, isOpen: true }, select: 'name shopAttendantDeliveryEnabled',
    }).sort({ createdAt: -1 }).limit(100);
    res.json({ products: products.filter(p => p.shop).map(publicProduct) });
  } catch (error) { next(error); }
});

router.get('/shops', async (_req, res, next) => {
  try {
    const shops = await Shop.find({ isVerified: true, isOpen: true }).select('name area description shopAttendantDeliveryEnabled').sort({ name: 1 }).limit(100);
    res.json({ shops });
  } catch (error) { next(error); }
});

router.post('/seller-applications', requireAuth, async (req, res, next) => {
  try {
    const input = applicationInput.parse(req.body);
    if (![req.user.role, ...(req.user.additionalRoles || [])].some(role => ['customer', 'seller', 'rider'].includes(role))) {
      return fail(res, 403, 'ROLE_NOT_ELIGIBLE', 'This account cannot submit a seller application.');
    }
    const existing = await SellerApplication.findOne({ user: req.user.id });
    if (existing?.status === 'pending' || existing?.status === 'approved') {
      return fail(res, 409, 'APPLICATION_EXISTS', 'You already have an active seller application.');
    }
    const application = await SellerApplication.findOneAndUpdate(
      { user: req.user.id }, { ...input, status: 'pending', reviewedBy: null, reviewedAt: null, reviewNote: '' },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    res.status(201).json({ application });
  } catch (error) { next(error); }
});

router.get('/seller/me', requireAuth, async (req, res, next) => {
  try {
    const [application, shop] = await Promise.all([
      SellerApplication.findOne({ user: req.user.id }),
      Shop.findOne({ owner: req.user.id }),
    ]);
    res.json({ application, shop });
  } catch (error) { next(error); }
});

router.post('/shops', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const input = shopInput.parse(req.body);
    if (await Shop.exists({ owner: req.user.id })) return fail(res, 409, 'SHOP_EXISTS', 'Your account already has a shop.');
    const shop = await Shop.create({ ...input, owner: req.user.id, isVerified: false });
    res.status(201).json({ shop });
  } catch (error) { next(error); }
});

router.patch('/shops/me', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const input = shopInput.partial().parse(req.body);
    const shop = await Shop.findOneAndUpdate({ owner: req.user.id }, { $set: input }, { new: true, runValidators: true });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Create your shop profile first.');
    res.json({ shop });
  } catch (error) { next(error); }
});

router.get('/products/mine', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Create your shop profile first.');
    const products = await Product.find({ shop: shop.id }).sort({ createdAt: -1 });
    res.json({ products: products.map(publicProduct) });
  } catch (error) { next(error); }
});

router.post('/products', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const input = productInput.parse(req.body);
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Create your shop profile first.');
    const product = await Product.create({ ...input, shop: shop.id, isAvailable: input.stockQuantity > 0 });
    res.status(201).json({ product: publicProduct(product) });
  } catch (error) { next(error); }
});

router.patch('/products/:id', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = productInput.partial().parse(req.body);
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    if (input.stockQuantity !== undefined) input.isAvailable = input.stockQuantity > 0;
    const product = await Product.findOneAndUpdate({ _id: id, shop: shop.id }, { $set: input }, { new: true, runValidators: true });
    if (!product) return fail(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found in your shop.');
    res.json({ product: publicProduct(product) });
  } catch (error) { next(error); }
});

router.post('/orders', requireAuth, async (req, res, next) => {
  let session;
  try {
    const input = checkoutInput.parse(req.body);
    const quantities = new Map();
    for (const item of input.items) {
      quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    }
    const ids = [...quantities.keys()];
    session = await mongoose.startSession();
    let createdOrder;

    await session.withTransaction(async () => {
      const products = await Product.find({ _id: { $in: ids }, isAvailable: true })
        .populate('shop', 'name isVerified isOpen shopAttendantDeliveryEnabled')
        .session(session);

      if (products.length !== ids.length) {
        throw Object.assign(new Error('One or more products are unavailable.'), { status: 409, code: 'PRODUCT_UNAVAILABLE' });
      }

      const shopIds = new Set(products.map(product => String(product.shop?._id)));
      if (shopIds.size !== 1 || products.some(product => !product.shop?.isVerified || !product.shop?.isOpen)) {
        throw Object.assign(new Error('An order can contain products from one open, verified shop only.'), { status: 409, code: 'ONE_SHOP_ONLY' });
      }

      if (input.deliveryMethod === 'shop_attendant' && !products[0].shop?.shopAttendantDeliveryEnabled) {
        throw Object.assign(new Error('This shop has not enabled shop attendant delivery. Choose rider delivery.'), { status: 409, code: 'SHOP_DELIVERY_UNAVAILABLE' });
      }

      const items = [];
      let subtotalKes = 0;
      for (const product of products) {
        const quantity = quantities.get(String(product.id));
        const updated = await Product.findOneAndUpdate(
          { _id: product.id, shop: product.shop.id, isAvailable: true, stockQuantity: { $gte: quantity } },
          { $inc: { stockQuantity: -quantity } },
          { new: true, session },
        );
        if (!updated) {
          throw Object.assign(new Error(`Not enough stock for ${product.name}.`), { status: 409, code: 'INSUFFICIENT_STOCK' });
        }
        if (updated.stockQuantity === 0) {
          await Product.updateOne({ _id: product.id }, { $set: { isAvailable: false } }, { session });
        }
        subtotalKes += product.priceKes * quantity;
        items.push({
          product: product.id,
          productName: product.name,
          quantity,
          unit: product.unit,
          unitPriceKes: product.priceKes,
        });
      }

      const [order] = await Order.create([{
        orderCode: `MBC-${randomUUID().slice(0, 8).toUpperCase()}`,
        customer: req.user.id,
        shop: products[0].shop.id,
        items,
        subtotalKes,
        deliveryFeeKes: DELIVERY_FEE_KES,
        totalKes: subtotalKes + DELIVERY_FEE_KES,
        deliveryAddress: input.deliveryAddress,
        deliveryMethod: input.deliveryMethod,
        deliveryAssignmentStatus: input.deliveryMethod === 'shop_attendant' ? 'not_required' : 'pending',
        ...(input.deliveryLocation ? { deliveryLocation: input.deliveryLocation } : {}),
      }], { session });
      createdOrder = order;
    });

    if (createdOrder.deliveryMethod === 'rider' && createdOrder.status === 'ready_for_pickup') {
      createdOrder = await assignNearestRider(createdOrder);
    }
    return res.status(201).json({ order: createdOrder });
  } catch (error) {
    if (error.status) return fail(res, error.status, error.code, error.message);
    return next(error);
  } finally {
    if (session) await session.endSession();
  }
});

router.get('/orders/mine', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ customer: req.user.id }).populate('shop', 'name').populate('rider', 'fullName phone').sort({ createdAt: -1 }).limit(50);
    res.json({ orders });
  } catch (error) { next(error); }
});


router.patch('/orders/:id/confirm-receipt', requireAuth, async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const order = await Order.findOneAndUpdate(
      { _id: id, customer: req.user.id, status: { $in: ['delivered', 'awaiting_confirmation'] }, completedAt: null },
      { $set: { status: 'completed', completedAt: new Date() } },
      { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'ORDER_NOT_CONFIRMABLE', 'Only a delivered order can be confirmed, and it can only be confirmed once.');
    await recordCompletedSale(order);
    res.json({ order });
  } catch (error) { next(error); }
});

router.post('/orders/:id/dispute', requireAuth, async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({
      reason: z.enum(['missing_items', 'damaged_items', 'wrong_order', 'not_received', 'other']),
      details: z.string().trim().max(1000).optional().default(''),
    }).parse(req.body);
    const order = await Order.findOneAndUpdate(
      { _id: id, customer: req.user.id, status: { $in: ['delivered', 'awaiting_confirmation'] } },
      { $set: { status: 'disputed', dispute: { ...input, openedAt: new Date(), resolvedAt: null } } },
      { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'ORDER_NOT_DISPUTABLE', 'A problem can only be reported for a delivered order that has not been completed.');
    res.status(201).json({ order });
  } catch (error) { next(error); }
});

router.post('/orders/:id/review', requireAuth, async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({
      rating: z.number().int().min(1).max(5),
      deliveryRating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).optional().default(''),
    }).parse(req.body);
    const order = await Order.findOneAndUpdate(
      { _id: id, customer: req.user.id, status: 'completed', 'review.submittedAt': null },
      { $set: { review: { ...input, submittedAt: new Date() } } },
      { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'ORDER_NOT_REVIEWABLE', 'Only completed orders can be reviewed, and each order can be reviewed once.');
    res.status(201).json({ order });
  } catch (error) { next(error); }
});

router.get('/seller/orders', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const orders = await Order.find({ shop: shop.id }).populate('customer', 'fullName phone').populate('rider', 'fullName phone').sort({ createdAt: -1 }).limit(100);
    res.json({ orders });
  } catch (error) { next(error); }
});

router.patch('/seller/orders/:id/status', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ status: z.enum(['accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way', 'delivered']) }).parse(req.body);
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const existing = await Order.findOne({ _id: id, shop: shop.id });
    if (!existing) return fail(res, 404, 'ORDER_NOT_FOUND', 'Order not found in your shop.');
    const allowed = {
      pending: ['accepted'],
      accepted: ['preparing'],
      preparing: ['ready_for_pickup'],
      ready_for_pickup: existing.deliveryMethod === 'shop_attendant' ? ['picked_up'] : [],
      picked_up: existing.deliveryMethod === 'shop_attendant' ? ['on_the_way'] : [],
      on_the_way: existing.deliveryMethod === 'shop_attendant' ? ['delivered'] : [],
    };
    if (!(allowed[existing.status] || []).includes(input.status)) {
      return fail(res, 409, 'ORDER_STATUS_CONFLICT', 'That status change is not allowed for this delivery method.');
    }
    const update = { status: input.status };
    if (input.status === 'delivered') { update.status = 'awaiting_confirmation'; update.deliveredAt = new Date(); }
    const order = await Order.findOneAndUpdate(
      { _id: id, shop: shop.id, status: existing.status },
      { $set: update }, { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'ORDER_STATUS_CONFLICT', 'The order changed. Refresh and try again.');
    let updatedOrder = order;
    if (input.status === 'ready_for_pickup' && order.deliveryMethod === 'rider' && !order.rider) {
      updatedOrder = await assignNearestRider(order);
    }
    res.json({ order: updatedOrder });
  } catch (error) { next(error); }
});

router.get('/seller/ledger', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const entries = await BusinessEntry.find({ shop: shop.id }).sort({ createdAt: -1 }).limit(100);
    res.json({ entries });
  } catch (error) { next(error); }
});

router.post('/seller/ledger', requireAuth, requireRole('seller'), async (req, res, next) => {
  try {
    const input = z.object({
      entryType: z.enum(['sale', 'expense']),
      description: z.string().trim().min(2).max(300),
      amountKes: z.number().positive().max(100_000_000),
    }).parse(req.body);
    const shop = await Shop.findOne({ owner: req.user.id });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const entry = await BusinessEntry.create({ ...input, shop: shop.id });
    res.status(201).json({ entry });
  } catch (error) { next(error); }
});

router.get('/admin/seller-applications', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const applications = await SellerApplication.find({ status: 'pending' }).populate('user', 'fullName email phone').sort({ createdAt: 1 });
    res.json({ applications });
  } catch (error) { next(error); }
});

router.patch('/admin/seller-applications/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ decision: z.enum(['approved', 'rejected']), reviewNote: z.string().trim().max(1000).optional().default('') }).parse(req.body);
    const application = await SellerApplication.findById(id);
    if (!application || application.status !== 'pending') return fail(res, 404, 'APPLICATION_NOT_FOUND', 'Pending application not found.');
    application.status = input.decision;
    application.reviewNote = input.reviewNote;
    application.reviewedBy = req.user.id;
    application.reviewedAt = new Date();
    await application.save();
    if (input.decision === 'approved') await User.updateOne({ _id: application.user }, { $addToSet: { additionalRoles: 'seller' } });
    res.json({ application });
  } catch (error) { next(error); }
});

router.patch('/admin/shops/:id/verification', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ isVerified: z.boolean() }).parse(req.body);
    const shop = await Shop.findByIdAndUpdate(id, { $set: { isVerified: input.isVerified } }, { new: true });
    if (!shop) return fail(res, 404, 'SHOP_NOT_FOUND', 'Shop not found.');
    res.json({ shop });
  } catch (error) { next(error); }
});


router.get('/rider/availability', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const rider = await User.findById(req.user.id).select('riderAvailability riderLocation riderLocationUpdatedAt');
    res.json({ availability: rider?.riderAvailability || 'offline', location: rider?.riderLocation || null, updatedAt: rider?.riderLocationUpdatedAt || null });
  } catch (error) { next(error); }
});

router.patch('/rider/availability', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const input = z.object({
      isAvailable: z.boolean(),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
    }).refine(value => !value.isAvailable || (value.latitude !== undefined && value.longitude !== undefined), {
      message: 'Share your current GPS location before going online.',
    }).parse(req.body);
    if (!input.isAvailable && await Order.exists({ rider: req.user.id, status: { $in: ['ready_for_pickup', 'picked_up', 'on_the_way'] } })) {
      return fail(res, 409, 'ACTIVE_DELIVERY', 'Complete your assigned delivery before going offline.');
    }
    const update = { riderAvailability: input.isAvailable ? 'available' : 'offline' };
    if (input.latitude !== undefined && input.longitude !== undefined) {
      update.riderLocation = { latitude: input.latitude, longitude: input.longitude };
      update.riderLocationUpdatedAt = new Date();
    }
    await User.updateOne({ _id: req.user.id, role: 'rider' }, { $set: update });
    if (input.isAvailable) await assignPendingRiderOrders();
    const rider = await User.findById(req.user.id).select('riderAvailability riderLocation riderLocationUpdatedAt');
    res.json({ availability: rider.riderAvailability, location: rider.riderLocation, updatedAt: rider.riderLocationUpdatedAt });
  } catch (error) { next(error); }
});

router.post('/rider/location', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const input = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).parse(req.body);
    const rider = await User.findOneAndUpdate(
      { _id: req.user.id, role: 'rider', riderAvailability: { $in: ['available', 'busy'] } },
      { $set: { riderLocation: input, riderLocationUpdatedAt: new Date() } },
      { new: true },
    ).select('riderAvailability riderLocation riderLocationUpdatedAt');
    if (!rider) return fail(res, 409, 'RIDER_OFFLINE', 'Go online before sharing your location.');
    if (rider.riderAvailability === 'available') await assignPendingRiderOrders();
    res.json({ location: rider.riderLocation, updatedAt: rider.riderLocationUpdatedAt });
  } catch (error) { next(error); }
});

router.post('/rider/orders/:id/location', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).parse(req.body);
    const order = await Order.findOne({ _id: id, rider: req.user.id, status: { $in: ['picked_up', 'on_the_way'] } });
    if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', 'Active assigned order not found.');
    const location = await RiderLocation.findOneAndUpdate(
      { order: order.id, rider: req.user.id },
      { $set: { ...input, recordedAt: new Date() }, $setOnInsert: { order: order.id, rider: req.user.id } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    res.status(201).json({ location });
  } catch (error) { next(error); }
});

router.get('/orders/:id/location', requireAuth, async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const order = await Order.findOne({ _id: id, $or: [{ customer: req.user.id }, { rider: req.user.id }] });
    if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
    if (!['picked_up', 'on_the_way'].includes(order.status)) {
      return res.json({ location: null, deliveryLocation: order.deliveryLocation || null, status: order.status });
    }
    const location = await RiderLocation.findOne({ order: id }).sort({ recordedAt: -1 });
    res.json({ location, deliveryLocation: order.deliveryLocation || null, status: order.status });
  } catch (error) { next(error); }
});


router.get('/admin/delivery-map', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const activeStatuses = ['ready_for_pickup', 'picked_up', 'on_the_way'];
    const orders = await Order.find({ status: { $in: activeStatuses } })
      .populate('customer', 'fullName phone')
      .populate('shop', 'name area addressText location')
      .populate('rider', 'fullName phone')
      .sort({ updatedAt: -1 }).limit(200);
    const ids = orders.map(order => order._id);
    const locations = await RiderLocation.find({ order: { $in: ids } }).sort({ recordedAt: -1 });
    const latest = new Map();
    for (const location of locations) {
      const key = String(location.order);
      if (!latest.has(key)) latest.set(key, location);
    }
    const deliveries = orders.map(order => ({
      id: String(order._id),
      orderCode: order.orderCode,
      status: order.status,
      deliveryAddress: order.deliveryAddress,
      deliveryLocation: order.deliveryLocation || null,
      customer: order.customer,
      shop: order.shop,
      rider: order.rider,
      riderLocation: latest.get(String(order._id)) || null,
      updatedAt: order.updatedAt,
    }));
    res.json({ deliveries });
  } catch (error) { next(error); }
});

router.get('/admin/overview', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const [users, customers, sellers, riders, pendingApplications, shops, unverifiedShops, products, orders, openOrders] = await Promise.all([
      User.countDocuments(), User.countDocuments({ role: 'customer' }), User.countDocuments({ $or: [{ role: 'seller' }, { additionalRoles: 'seller' }] }),
      User.countDocuments({ $or: [{ role: 'rider' }, { additionalRoles: 'rider' }] }), SellerApplication.countDocuments({ status: 'pending' }),
      Shop.countDocuments(), Shop.countDocuments({ isVerified: false }), Product.countDocuments(),
      Order.countDocuments(), Order.countDocuments({ status: { $nin: ['completed', 'cancelled'] } }),
    ]);
    res.json({ metrics: { users, customers, sellers, riders, pendingApplications, shops, unverifiedShops, products, orders, openOrders } });
  } catch (error) { next(error); }
});

router.get('/admin/users', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const filter = {};
    if (['customer', 'seller', 'rider', 'admin'].includes(String(req.query.role))) filter.role = String(req.query.role);
    const users = await User.find(filter).select('fullName email phone role riderAvailability riderLocationUpdatedAt createdAt').sort({ createdAt: -1 }).limit(200);
    res.json({ users });
  } catch (error) { next(error); }
});

router.patch('/admin/users/:id/role', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ role: z.enum(['customer', 'rider']) }).parse(req.body);
    const user = await User.findByIdAndUpdate(id, { $set: { role: input.role } }, { new: true, runValidators: true })
      .select('fullName email phone role createdAt');
    if (!user) return fail(res, 404, 'USER_NOT_FOUND', 'User not found.');
    res.json({ user });
  } catch (error) { next(error); }
});

router.get('/admin/shops', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const shops = await Shop.find().populate('owner', 'fullName email phone').sort({ createdAt: -1 }).limit(200);
    res.json({ shops });
  } catch (error) { next(error); }
});

router.get('/admin/products', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const products = await Product.find().populate('shop', 'name').sort({ createdAt: -1 }).limit(200);
    res.json({ products: products.map(publicProduct) });
  } catch (error) { next(error); }
});

router.patch('/admin/products/:id/availability', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ isAvailable: z.boolean() }).parse(req.body);
    const product = await Product.findByIdAndUpdate(id, { $set: { isAvailable: input.isAvailable } }, { new: true, runValidators: true });
    if (!product) return fail(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    res.json({ product: publicProduct(product) });
  } catch (error) { next(error); }
});

router.get('/admin/orders', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const orders = await Order.find().populate('customer', 'fullName phone email').populate('shop', 'name').populate('rider', 'fullName phone').sort({ createdAt: -1 }).limit(200);
    res.json({ orders });
  } catch (error) { next(error); }
});

router.patch('/admin/orders/:id/assign-rider', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ riderId: objectId }).parse(req.body);
    const rider = await User.findOne({ _id: input.riderId, role: 'rider' });
    if (!rider) return fail(res, 404, 'RIDER_NOT_FOUND', 'Choose an existing rider account.');
    const order = await Order.findOneAndUpdate(
      { _id: id, deliveryMethod: 'rider', status: { $in: ['ready_for_pickup', 'picked_up', 'on_the_way'] } },
      { $set: { rider: rider.id, deliveryAssignmentStatus: 'assigned', deliveryAssignedAt: new Date() } }, { new: true, runValidators: true },
    ).populate('rider', 'fullName phone');
    if (!order) return fail(res, 409, 'ORDER_NOT_ASSIGNABLE', 'Order must be ready for pickup before assigning a rider.');
    await User.updateOne({ _id: rider.id }, { $set: { riderAvailability: 'busy' } });
    res.json({ order });
  } catch (error) { next(error); }
});

router.patch('/admin/orders/:id/status', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ status: z.enum(['accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way', 'delivered', 'awaiting_confirmation', 'completed', 'cancelled']) }).parse(req.body);
    const previous = await Order.findById(id).select('rider status');
    if (!previous) return fail(res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
    const update = { status: input.status };
    if (input.status === 'delivered') { update.status = 'awaiting_confirmation'; update.deliveredAt = new Date(); }
    const order = await Order.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
    if (input.status === 'completed') await recordCompletedSale(order);
    if (previous.rider && ['delivered', 'awaiting_confirmation', 'completed', 'cancelled'].includes(input.status)) {
      const stillActive = await Order.exists({ rider: previous.rider, status: { $in: ['ready_for_pickup', 'picked_up', 'on_the_way'] } });
      if (!stillActive) {
        await User.updateOne({ _id: previous.rider }, { $set: { riderAvailability: 'available' } });
        await assignPendingRiderOrders();
      }
    }
    res.json({ order });
  } catch (error) { next(error); }
});


router.patch('/admin/orders/:id/resolve-dispute', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ resolutionNote: z.string().trim().min(3).max(1000), decision: z.enum(['completed', 'cancelled']).default('completed') }).parse(req.body);
    const order = await Order.findOneAndUpdate(
      { _id: id, status: 'disputed', 'dispute.openedAt': { $ne: null } },
      { $set: { status: input.decision, completedAt: input.decision === 'completed' ? new Date() : null, 'dispute.resolvedAt': new Date(), 'dispute.resolutionNote': input.resolutionNote } },
      { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'DISPUTE_NOT_OPEN', 'This order does not have an open dispute.');
    if (input.decision === 'completed') await recordCompletedSale(order);
    res.json({ order });
  } catch (error) { next(error); }
});

router.get('/rider/orders', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const orders = await Order.find({ rider: req.user.id, status: { $in: ['ready_for_pickup', 'picked_up', 'on_the_way'] } })
      .populate('shop', 'name phone addressText').populate('customer', 'fullName phone')
      .sort({ updatedAt: -1 }).limit(100);
    res.json({ orders });
  } catch (error) { next(error); }
});

router.patch('/rider/orders/:id/status', requireAuth, requireRole('rider'), async (req, res, next) => {
  try {
    const id = objectId.parse(req.params.id);
    const input = z.object({ status: z.enum(['picked_up', 'on_the_way', 'delivered']) }).parse(req.body);
    const allowed = input.status === 'picked_up'
      ? ['ready_for_pickup']
      : input.status === 'on_the_way' ? ['picked_up'] : ['on_the_way'];
    const update = { status: input.status };
    if (input.status === 'delivered') { update.status = 'awaiting_confirmation'; update.deliveredAt = new Date(); }
    const order = await Order.findOneAndUpdate(
      { _id: id, rider: req.user.id, status: { $in: allowed } },
      { $set: update }, { new: true, runValidators: true },
    );
    if (!order) return fail(res, 409, 'ORDER_STATUS_CONFLICT', 'This delivery cannot move to that status.');
    if (input.status === 'delivered') { await User.updateOne({ _id: req.user.id }, { $set: { riderAvailability: 'available' } }); await assignPendingRiderOrders(); }
    res.json({ order });
  } catch (error) { next(error); }
});

export default router;
