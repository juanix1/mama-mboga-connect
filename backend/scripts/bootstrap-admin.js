import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../src/models/index.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const fullName = process.env.ADMIN_FULL_NAME?.trim();
const password = process.env.ADMIN_PASSWORD;

if (!process.env.MONGODB_URI || !email || !fullName || !password || password.length < 12) {
  console.error('Set MONGODB_URI, ADMIN_EMAIL, ADMIN_FULL_NAME and ADMIN_PASSWORD (at least 12 characters).');
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const passwordHash = await User.hashPassword(password);
  const admin = await User.findOneAndUpdate(
    { email },
    { $set: { fullName, email, passwordHash, role: 'admin' } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  console.log(`Admin account ready: ${admin.email}`);
} catch (error) {
  console.error('Admin bootstrap failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
