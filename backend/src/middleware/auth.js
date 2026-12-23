import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Please sign in.' } });
    }

    const payload = jwt.verify(token, jwtSecret());
    const user = await User.findById(payload.sub).select('fullName email phone role additionalRoles language');
    if (!user) {
      return res.status(401).json({ error: { code: 'INVALID_SESSION', message: 'Your session is no longer valid.' } });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: { code: 'INVALID_SESSION', message: 'Please sign in again.' } });
    }
    return next(error);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || ![req.user.role, ...(req.user.additionalRoles || [])].some(role => allowedRoles.includes(role))) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to do that.' } });
    }
    return next();
  };
}

export function createAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret(), { expiresIn: '7d' });
}
