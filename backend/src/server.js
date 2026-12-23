import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { connectDatabase } from './config/database.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import authRoutes from './routes/auth.js';
import marketplaceRoutes from './routes/marketplace.js';
import chatRoutes from './routes/chat.js';

const app = express();
const port = Number(process.env.PORT || 5000);
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
// Render terminates the public connection at its proxy and forwards one trusted hop.
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    const isThisProjectsVercelDeployment = /^https:\/\/mama-mboga-connect(?:-[a-z0-9-]+-njia1|-njia1)?\.vercel\.app$/i.test(origin || '');
    if (!origin || allowedOrigins.includes(origin) || isThisProjectsVercelDeployment) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
}));

app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api', marketplaceRoutes);

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'mama-mboga-connect-api',
    database: process.env.MONGODB_URI ? 'configured' : 'not-configured',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  await connectDatabase();
  app.listen(port, () => {
    console.log(`Mama Mboga Connect API listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error('API startup failed:', error.message);
  process.exit(1);
});
