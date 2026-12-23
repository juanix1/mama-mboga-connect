import test from 'node:test';
import assert from 'node:assert/strict';
import { translateText, supportedLanguages } from './i18n.js';

test('all three selectable languages are registered', () => {
  assert.deepEqual(supportedLanguages.map(language => language.code), ['en', 'sw', 'ar']);
  assert.equal(supportedLanguages.find(language => language.code === 'ar').dir, 'rtl');
});

test('English remains the original language', () => {
  assert.equal(translateText('Marketplace', 'en'), 'Marketplace');
});

test('Kiswahili translates common marketplace navigation', () => {
  assert.equal(translateText('Marketplace', 'sw'), 'Soko');
  assert.equal(translateText('My orders', 'sw'), 'Oda zangu');
});

test('Arabic translates common marketplace navigation', () => {
  assert.equal(translateText('Marketplace', 'ar'), 'السوق');
  assert.equal(translateText('My orders', 'ar'), 'طلباتي');
});

test('unknown or user-generated text is preserved', () => {
  assert.equal(translateText('Fresh mangoes - 2 kg', 'ar'), 'Fresh mangoes - 2 kg');
});
