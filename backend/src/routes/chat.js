import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { ChatMessage, Order, Shop, User } from '../models/index.js';

const router = Router();
const languages = ['en', 'sw', 'ar'];

async function canAccessOrder(order, user) {
  if (user.role === 'admin') return true;
  if (String(order.customer) === String(user.id) || String(order.rider || '') === String(user.id)) return true;
  const shop = await Shop.findById(order.shop).select('owner');
  return Boolean(shop && String(shop.owner) === String(user.id));
}

async function translate(text, target) {
  const endpoint = process.env.LIBRETRANSLATE_URL;
  if (!endpoint) return { text, available: false };
  try {
    const response = await fetch(endpoint.replace(/\/$/, '') + '/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: text, source: 'auto', target, format: 'text',
        ...(process.env.LIBRETRANSLATE_API_KEY ? { api_key: process.env.LIBRETRANSLATE_API_KEY } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { text, available: false };
    const payload = await response.json();
    return typeof payload.translatedText === 'string'
      ? { text: payload.translatedText, available: true }
      : { text, available: false };
  } catch { return { text, available: false }; }
}

router.use(requireAuth);

router.get('/orders/:orderId/messages', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order || !(await canAccessOrder(order, req.user))) {
      return res.status(404).json({ error: { code: 'CHAT_NOT_FOUND', message: 'Chat is not available for this order.' } });
    }
    const messages = await ChatMessage.find({ order: order.id })
      .populate('sender', 'fullName role')
      .sort({ createdAt: 1 }).limit(200);
    const language = languages.includes(req.user.language) ? req.user.language : 'en';
    res.json({ messages: messages.map(message => ({
      _id: message.id, text: message.text, sourceLanguage: message.sourceLanguage,
      translatedText: message.translations?.get(language) || message.text,
      translationAvailable: message.translationAvailable,
      sender: message.sender ? { fullName: message.sender.fullName, role: message.sender.role } : null,
      createdAt: message.createdAt,
    })) });
  } catch (error) { next(error); }
});

router.post('/orders/:orderId/messages', async (req, res, next) => {
  try {
    const input = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const order = await Order.findById(req.params.orderId);
    if (!order || !(await canAccessOrder(order, req.user))) {
      return res.status(404).json({ error: { code: 'CHAT_NOT_FOUND', message: 'Chat is not available for this order.' } });
    }
    const shop = await Shop.findById(order.shop).select('owner');
    const participantIds = [order.customer, order.rider, shop?.owner].filter(Boolean).map(String);
    const recipients = await User.find({ _id: { $in: participantIds, $ne: req.user.id } }).select('language');
    const targetLanguages = [...new Set(recipients.map(user => languages.includes(user.language) ? user.language : 'en'))];
    const translations = new Map();
    let translationAvailable = targetLanguages.length > 0;
    for (const target of targetLanguages) {
      const result = await translate(input.text, target);
      translations.set(target, result.text);
      translationAvailable = translationAvailable && result.available;
    }
    const message = await ChatMessage.create({
      order: order.id, sender: req.user.id, text: input.text,
      sourceLanguage: languages.includes(req.user.language) ? req.user.language : 'en',
      translations, translationAvailable,
    });
    res.status(201).json({ message: { id: message.id, text: message.text, translationAvailable } });
  } catch (error) { next(error); }
});

export default router;
