import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/index.js';
import { requireAuth, createAccessToken } from '../middleware/auth.js';

const router = Router();
const registrationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skipSuccessfulRequests: true });
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(24).optional().default(''),
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    language: user.language || 'en',
    role: user.role,
    roles: [...new Set([user.role, ...(user.additionalRoles || [])])],
  };
}

router.post('/register', registrationLimiter, async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const email = input.email.toLowerCase();
    if (await User.exists({ email })) {
      return res.status(409).json({ error: { code: 'EMAIL_IN_USE', message: 'An account with this email already exists.' } });
    }

    const passwordHash = await User.hashPassword(input.password);
    const user = await User.create({
      fullName: input.fullName,
      email,
      phone: input.phone,
      passwordHash,
      role: 'customer',
    });

    return res.status(201).json({
      user: publicUser(user),
      token: createAccessToken(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: { code: 'EMAIL_IN_USE', message: 'An account with this email already exists.' } });
    }
    return next(error);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');
    if (!user || !(await user.comparePassword(input.password))) {
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } });
    }

    return res.json({ user: publicUser(user), token: createAccessToken(user) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/language', requireAuth, async (req, res, next) => {
  try {
    const input = z.object({ language: z.enum(['en', 'sw', 'ar']) }).parse(req.body);
    const user = await User.findByIdAndUpdate(req.user.id, { $set: { language: input.language } }, { new: true })
      .select('fullName email phone role additionalRoles language');
    if (!user) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Account not found.' } });
    return res.json({ user: publicUser(user) });
  } catch (error) { return next(error); }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
