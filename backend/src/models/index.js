import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;
const roles = ['customer', 'seller', 'rider', 'admin'];
const orderStatuses = ['pending', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way', 'delivered', 'awaiting_confirmation', 'completed', 'disputed', 'cancelled'];

const userSchema = new Schema({
  fullName: { type: String, trim: true, required: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, required: true, unique: true },
  phone: { type: String, trim: true, default: '', maxlength: 24 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, default: 'customer', required: true },
  additionalRoles: { type: [{ type: String, enum: roles }], default: [] },
  avatarUrl: { type: String, default: '' },
  language: { type: String, enum: ['en', 'sw', 'ar'], default: 'en' },
  riderAvailability: { type: String, enum: ['offline', 'available', 'busy'], default: 'offline' },
  riderLocation: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  riderLocationUpdatedAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};
userSchema.statics.hashPassword = (password) => bcrypt.hash(password, 12);

const shopSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: { type: String, trim: true, required: true, maxlength: 120 },
  description: { type: String, trim: true, default: '', maxlength: 1000 },
  phone: { type: String, trim: true, default: '' },
  area: { type: String, trim: true, default: 'Githurai 45' },
  addressText: { type: String, trim: true, default: '' },
  location: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  isVerified: { type: Boolean, default: false, required: true },
  isOpen: { type: Boolean, default: true, required: true },
  shopAttendantDeliveryEnabled: { type: Boolean, default: false, required: true },
}, { timestamps: true });

const sellerApplicationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  shopName: { type: String, trim: true, required: true, maxlength: 120 },
  phone: { type: String, trim: true, required: true, maxlength: 24 },
  area: { type: String, trim: true, required: true, maxlength: 120 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '', maxlength: 1000 },
}, { timestamps: true });

const productSchema = new Schema({
  shop: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  name: { type: String, trim: true, required: true, maxlength: 120 },
  category: { type: String, trim: true, required: true, default: 'Vegetables' },
  unit: { type: String, trim: true, required: true, default: 'kg', maxlength: 24 },
  priceKes: { type: Number, required: true, min: 0 },
  stockQuantity: { type: Number, required: true, min: 0, default: 0 },
  imageUrl: { type: String, default: '' },
  isAvailable: { type: Boolean, default: true, index: true },
}, { timestamps: true });

productSchema.index({ name: 'text', category: 'text' });
productSchema.index({ shop: 1, isAvailable: 1 });

const orderItemSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true, min: 0.0001 },
  unit: { type: String, required: true },
  unitPriceKes: { type: Number, required: true, min: 0 },
}, { _id: false });

const orderSchema = new Schema({
  orderCode: { type: String, required: true, unique: true },
  customer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  shop: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  rider: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  deliveryMethod: { type: String, enum: ['rider', 'shop_attendant'], default: 'rider', required: true },
  deliveryAssignmentStatus: { type: String, enum: ['not_required', 'pending', 'assigned', 'unavailable'], default: 'pending' },
  deliveryAssignedAt: { type: Date, default: null },
  status: { type: String, enum: orderStatuses, default: 'pending', index: true },
  items: { type: [orderItemSchema], required: true, validate: v => v.length > 0 },
  subtotalKes: { type: Number, required: true, min: 0 },
  deliveryFeeKes: { type: Number, required: true, min: 0 },
  totalKes: { type: Number, required: true, min: 0 },
  deliveryAddress: { type: String, trim: true, required: true, maxlength: 500 },
  deliveryLocation: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  deliveredAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  dispute: {
    reason: { type: String, enum: ['missing_items', 'damaged_items', 'wrong_order', 'not_received', 'other'], default: undefined },
    details: { type: String, trim: true, maxlength: 1000, default: '' },
    resolutionNote: { type: String, trim: true, maxlength: 1000, default: '' },
    openedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  review: {
    rating: { type: Number, min: 1, max: 5, default: null },
    deliveryRating: { type: Number, min: 1, max: 5, default: null },
    comment: { type: String, trim: true, maxlength: 1000, default: '' },
    submittedAt: { type: Date, default: null },
  },
}, { timestamps: true });

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ shop: 1, createdAt: -1 });

const businessEntrySchema = new Schema({
  shop: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  entryType: { type: String, enum: ['sale', 'expense'], required: true },
  description: { type: String, trim: true, required: true, maxlength: 300 },
  amountKes: { type: Number, required: true, min: 0 },
  order: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
}, { timestamps: true });

businessEntrySchema.index({ order: 1 }, { unique: true, sparse: true });

const chatMessageSchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  text: { type: String, trim: true, required: true, maxlength: 2000 },
  sourceLanguage: { type: String, enum: ['en', 'sw', 'ar'], default: 'en' },
  translations: { type: Map, of: String, default: {} },
  translationAvailable: { type: Boolean, default: false },
}, { timestamps: true });

chatMessageSchema.index({ order: 1, createdAt: 1 });

const riderLocationSchema = new Schema({
  rider: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  recordedAt: { type: Date, default: Date.now, index: true },
});

export const User = mongoose.models.User || model('User', userSchema);
export const Shop = mongoose.models.Shop || model('Shop', shopSchema);
export const SellerApplication = mongoose.models.SellerApplication || model('SellerApplication', sellerApplicationSchema);
export const Product = mongoose.models.Product || model('Product', productSchema);
export const Order = mongoose.models.Order || model('Order', orderSchema);
export const BusinessEntry = mongoose.models.BusinessEntry || model('BusinessEntry', businessEntrySchema);
export const RiderLocation = mongoose.models.RiderLocation || model('RiderLocation', riderLocationSchema);
export const ChatMessage = mongoose.models.ChatMessage || model('ChatMessage', chatMessageSchema);
export { roles, orderStatuses };
