import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { User, Shop, Product, Order, ChatMessage, roles, orderStatuses } from '../src/models/index.js';

test('account roles are restricted to known roles', () => {
  assert.deepEqual(roles, ['customer', 'seller', 'rider', 'admin']);
  assert.equal(User.schema.path('role').enumValues.includes('admin'), true);
});

test('password hashes are salted and verify the original password', async () => {
  const hash = await User.hashPassword('correct-horse-battery-staple');
  assert.notEqual(hash, 'correct-horse-battery-staple');
  assert.equal(await bcrypt.compare('correct-horse-battery-staple', hash), true);
  assert.equal(await bcrypt.compare('wrong-password', hash), false);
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


test('language preference defaults to English and only allows supported languages', () => {
  assert.equal(User.schema.path('language').defaultValue, 'en');
  assert.deepEqual(User.schema.path('language').enumValues, ['en', 'sw', 'ar']);
});

test('chat messages keep original text and recipient translations', () => {
  assert.equal(ChatMessage.schema.path('text').options.maxlength, 2000);
  assert.equal(ChatMessage.schema.path('sourceLanguage').enumValues.includes('ar'), true);
  assert.equal(ChatMessage.schema.path('translations').instance, 'Map');
});
