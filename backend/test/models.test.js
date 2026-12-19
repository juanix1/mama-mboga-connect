import test from 'node:test';
import assert from 'node:assert/strict';
import { User, Shop, Product, Order, roles, orderStatuses } from '../src/models/index.js';

test('account roles are restricted to known roles', () => {
  assert.deepEqual(roles, ['customer', 'seller', 'rider', 'admin']);
  assert.equal(User.schema.path('role').enumValues.includes('admin'), true);
});

test('password hashes are salted and verify the original password', async () => {
  const hash = await User.hashPassword('correct-horse-battery-staple');
  assert.notEqual(hash, 'correct-horse-battery-staple');
  assert.equal(await import('bcryptjs').then(({ default: bcrypt }) => bcrypt.compare('correct-horse-battery-staple', hash)), true);
  assert.equal(await import('bcryptjs').then(({ default: bcrypt }) => bcrypt.compare('wrong-password', hash)), false);
});

test('new shops are private until admin verification', () => {
  assert.equal(Shop.schema.path('isVerified').defaultValue, false);
});

test('product stock and price enforce non-negative values', () => {
  assert.equal(Product.schema.path('priceKes').options.min, 0);
  assert.equal(Product.schema.path('stockQuantity').options.min, 0);
});

test('order lifecycle contains the supported marketplace states', () => {
  assert.ok(orderStatuses.includes('pending'));
  assert.ok(orderStatuses.includes('delivered'));
  assert.equal(Order.schema.path('status').enumValues.includes('on_the_way'), true);
});
