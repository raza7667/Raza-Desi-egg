import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { DEFAULT_BUSINESS_SETTINGS, DEFAULT_PRODUCTS, INITIAL_ADMIN_EMAIL } from './src/lib/defaults.ts';
import { calculateBill } from './src/lib/pricing.ts';
import type { BusinessSettings, CartItem, Coupon, Product } from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: any): Record<string, any> & { id: string } {
  const nameParts = String(doc.name || '').split('/');
  const id = nameParts[nameParts.length - 1] || '';
  const out: Record<string, any> & { id: string } = { id };
  const fields = doc.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

async function fetchPublicCollection(collectionName: string): Promise<any[]> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/${collectionName}?pageSize=100&key=${firebaseConfig.apiKey}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { documents?: any[] };
    return (data.documents || []).map(decodeFirestoreDoc);
  } catch {
    return [];
  }
}

async function fetchPublicDoc(collectionName: string, docId: string): Promise<any | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/${collectionName}/${encodeURIComponent(docId)}?key=${firebaseConfig.apiKey}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return decodeFirestoreDoc(data);
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }> };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email) return null;
    return {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

async function checkIsAdminUser(uid: string, email: string, emailVerified: boolean, idToken: string): Promise<boolean> {
  if (!emailVerified) return false;
  if (email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) return true;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Serve uploaded images cleanly
  app.use('/uploads', express.static(UPLOAD_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, business: 'Raja Anda Dukaan' });
  });

  // Authoritative backend bill validation & calculation
  app.post('/api/orders/calculate', async (req, res) => {
    try {
      const { items, couponCode } = req.body as {
        items?: CartItem[];
        couponCode?: string;
      };

      if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
        return res.status(400).json({ error: 'Cart must contain between 1 and 50 items.' });
      }

      for (const item of items) {
        if (
          !item ||
          typeof item.productId !== 'string' ||
          !Number.isFinite(Number(item.quantity)) ||
          Number(item.quantity) < 1 ||
          Number(item.quantity) > 5000
        ) {
          return res.status(400).json({ error: 'Invalid cart item quantity or product ID.' });
        }
      }

      const [liveProducts, liveSettings, liveCoupons] = await Promise.all([
        fetchPublicCollection('products'),
        fetchPublicDoc('business_settings', 'main'),
        fetchPublicCollection('coupons'),
      ]);

      const products: Product[] = liveProducts.length > 0 ? (liveProducts as Product[]) : DEFAULT_PRODUCTS;
      const settings: BusinessSettings = liveSettings
        ? { ...DEFAULT_BUSINESS_SETTINGS, ...(liveSettings as Partial<BusinessSettings>) }
        : DEFAULT_BUSINESS_SETTINGS;

      const productMap = new Map(products.map((p) => [p.id, p]));
      for (const item of items) {
        const prod = productMap.get(item.productId);
        if (!prod) {
          return res.status(400).json({ error: `Product not found: ${item.productId}` });
        }
        if (!prod.isAvailable || prod.isSoldOut) {
          return res.status(400).json({ error: `${prod.name} is currently unavailable or sold out.` });
        }
      }

      const normalizedCode = typeof couponCode === 'string' ? couponCode.trim().toUpperCase() : '';
      const matchedCoupon = normalizedCode
        ? (liveCoupons as Coupon[]).find((c) => c.code?.toUpperCase() === normalizedCode && c.isActive) || null
        : null;

      const summary = calculateBill(items, products, settings, matchedCoupon);

      if (settings.minimumOrderAmount > 0 && summary.subtotal < settings.minimumOrderAmount) {
        return res.status(400).json({
          error: `Minimum order amount is ₹${settings.minimumOrderAmount}.`,
          summary,
        });
      }

      res.json({
        valid: true,
        summary,
        couponApplied: Boolean(summary.appliedCouponCode),
      });
    } catch (err) {
      console.error('Order calculation failed:', err);
      res.status(500).json({ error: 'Unable to validate order calculation.' });
    }
  });

  // Admin-authenticated image upload (Product photos & PhonePe Merchant QR)
  app.post('/api/upload', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      if (!verifiedUser) {
        return res.status(401).json({ error: 'Unauthorized: Invalid authentication token.' });
      }
      const isAdmin = await checkIsAdminUser(
        verifiedUser.uid,
        verifiedUser.email,
        verifiedUser.emailVerified,
        idToken
      );
      if (!isAdmin) {
        return res.status(403).json({ error: 'Forbidden: Only authorized admins can upload store images.' });
      }

      const { dataUrl, kind } = req.body as { dataUrl?: string; kind?: string };
      if (typeof dataUrl !== 'string') {
        return res.status(400).json({ error: 'Image payload is required.' });
      }

      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are supported.' });
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 3 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image must be 3 MB or smaller.' });
      }

      const safePrefix = kind === 'qr' ? 'phonepe-qr' : 'product';
      const filename = `${safePrefix}-${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, filename);

      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }

      await fs.promises.writeFile(targetPath, buffer);
      return res.json({ url: `/uploads/${filename}` });
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ error: 'Image upload failed.' });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Raja Anda Dukaan server listening on http://localhost:${PORT}`);
  });
}

startServer();
