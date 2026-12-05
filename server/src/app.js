
import express from 'express';
import crypto from 'node:crypto';
import { readDb, writeDb, newId } from './db.js';
import { hashPassword, verifyPassword, issueToken, requireAuth } from './auth.js';
import { PACKS, DAY_MS, isPlanActive } from './plans.js';
import { config } from './config.js';

export const TOOLS = ['compress', 'merge', 'split', 'ocr', 'convert'];

const FREE_CREDITS_ON_SIGNUP = 3;
const REFERRAL_BONUS = 5;
const MAX_REFERRALS = 20;
const REFERRAL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function generateReferralCode(users) {
  let code;

  do {
    code = Array.from(crypto.randomBytes(6), (byte) =>
      REFERRAL_CHARS[byte % REFERRAL_CHARS.length]
    ).join('');
  } while (users.some((user) => user.referralCode === code));

  return code;
}

function ensureReferralCodes(db) {
  for (const user of db.users) {
    if (!user.referralCode) {
      user.referralCode = generateReferralCode(db.users);
    }

    if (typeof user.referralCount !== 'number') {
      user.referralCount = 0;
    }
  }
}

function publicUser(user) {
  const { passwordHash, ...rest } = user;
  return { ...rest, planActive: isPlanActive(user) };
}

// Pretend to do the real file work (compress, OCR ...).
function processFile(tool, file) {
  return new Promise((resolve) =>
    setTimeout(() => resolve({ tool, fileId: file.id }), 300)
  );
}

export function createApp() {
  const app = express();

  // Webhook needs the raw body to check the signature.
  app.use('/api/payments/webhook', express.raw({ type: '*/*' }));
  app.use(express.json());

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // ---------- Auth ----------

  app.post('/api/auth/signup', async (req, res) => {
    const { name, email, password, referralCode, ref } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'MISSING_FIELDS' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'WEAK_PASSWORD' });
    }

    const db = await readDb();
    ensureReferralCodes(db);

    const cleanEmail = String(email).trim().toLowerCase();

    if (db.users.some((u) => u.email === cleanEmail)) {
      return res.status(409).json({ error: 'EMAIL_TAKEN' });
    }

    const code = String(referralCode || ref || '').trim().toUpperCase();

    let referrer = null;

    if (code) {
      referrer = db.users.find((u) => u.referralCode === code);

      if (!referrer) {
        return res.status(400).json({ error: 'INVALID_REFERRAL_CODE' });
      }
    }

    const user = {
      id: newId('u'),
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash: hashPassword(String(password)),
      credits: FREE_CREDITS_ON_SIGNUP + (referrer ? REFERRAL_BONUS : 0),
      plan: null,
      planExpiresAt: null,
      referralCode: generateReferralCode(db.users),
      referralCount: 0,
      referredBy: referrer ? referrer.id : null,
      createdAt: Date.now(),
    };

    if (referrer && referrer.referralCount < MAX_REFERRALS) {
      referrer.credits += REFERRAL_BONUS;
      referrer.referralCount += 1;
    }

    db.users.push(user);
    await writeDb(db);

    res.status(201).json({
      token: issueToken(user.id),
      user: publicUser(user),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    const db = await readDb();

    const user = db.users.find(
      (u) => u.email === String(email || '').trim().toLowerCase()
    );

    if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
      return res.status(401).json({ error: 'INVALID_LOGIN' });
    }

    ensureReferralCodes(db);
    await writeDb(db);

    res.json({
      token: issueToken(user.id),
      user: publicUser(user),
    });
  });

  app.get('/api/me', requireAuth, async (req, res) => {
    const db = await readDb();
    ensureReferralCodes(db);

    const user = db.users.find((u) => u.id === req.userId);

    if (!user) {
      return res.status(401).json({ error: 'UNAUTHORIZED' });
    }

    await writeDb(db);
    res.json({ user: publicUser(user) });
  });

  // ---------- Files ----------

  app.get('/api/files', requireAuth, async (req, res) => {
    const db = await readDb();

    res.json({
      items: db.files.filter((f) => f.ownerId === req.userId),
    });
  });

  app.get('/api/files/:id', requireAuth, async (req, res) => {
    const db = await readDb();

    const file = db.files.find(
      (f) => f.id === req.params.id && f.ownerId === req.userId
    );

    if (!file) {
      return res.status(404).json({ error: 'FILE_NOT_FOUND' });
    }

    res.json({ file });
  });

  // ---------- Tools ----------

  app.post('/api/tools/run', requireAuth, async (req, res) => {
    const { tool, fileId } = req.body || {};

    if (!TOOLS.includes(tool)) {
      return res.status(400).json({ error: 'UNKNOWN_TOOL' });
    }

    const db = await readDb();
    const user = db.users.find((u) => u.id === req.userId);

    if (!user) {
      return res.status(401).json({ error: 'UNAUTHORIZED' });
    }

    const file = db.files.find(
      (f) => f.id === fileId && f.ownerId === user.id
    );

    if (!file) {
      return res.status(404).json({ error: 'FILE_NOT_FOUND' });
    }

    const unlimited = isPlanActive(user);

    if (!unlimited && user.credits <= 0) {
      return res.status(402).json({ error: 'NO_CREDITS' });
    }

    await processFile(tool, file);

    if (!unlimited) {
      user.credits -= 1;
    }

    const job = {
      id: newId('j'),
      userId: user.id,
      fileId: file.id,
      tool,
      status: 'done',
      usedCredit: !unlimited,
      createdAt: Date.now(),
    };

    db.jobs.push(job);
    await writeDb(db);

    res.json({ job, credits: user.credits });
  });

  app.get('/api/jobs', requireAuth, async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, parseInt(req.query.limit, 10) || 10)
    );

    const db = await readDb();

    const all = db.jobs
      .filter((j) => j.userId === req.userId)
      .sort((a, b) => b.createdAt - a.createdAt);

    const items = all.slice((page - 1) * limit, page * limit);

    res.json({
      items,
      page,
      limit,
      total: all.length,
    });
  });

  // ---------- Payments ----------

  app.get('/api/packs', (req, res) => {
    res.json({ packs: PACKS });
  });

  app.post('/api/payments/create-order', requireAuth, async (req, res) => {
    const { pack } = req.body || {};

    if (!PACKS[pack]) {
      return res.status(400).json({ error: 'UNKNOWN_PACK' });
    }

    const db = await readDb();

    const order = {
      id: newId('order'),
      userId: req.userId,
      pack,
      amount: PACKS[pack].price,
      status: 'created',
      createdAt: Date.now(),
    };

    db.orders.push(order);
    await writeDb(db);

    res.status(201).json({ order });
  });

  // Called by the payment gateway (server to server).
  app.post('/api/payments/webhook', async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const signature = req.get('x-signature');

    const expected = crypto
      .createHmac('sha256', config.webhookSecret)
      .update(raw)
      .digest('hex');

    if (!signature || signature !== expected) {
      return res.status(401).json({ error: 'BAD_SIGNATURE' });
    }

    let event;

    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'BAD_JSON' });
    }

    if (event.type !== 'payment.captured') {
      return res.json({ ok: true, ignored: true });
    }

    const { orderId, paymentId } = event.data || {};
    const db = await readDb();

    const order = db.orders.find((o) => o.id === orderId);

    if (!order) {
      return res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    }

    // Ignore duplicate webhook events.
    if (order.status === 'paid') {
      return res.json({ ok: true, duplicate: true });
    }

    if (order.status !== 'created') {
      return res.status(400).json({ error: 'INVALID_ORDER_STATUS' });
    }

    const user = db.users.find((u) => u.id === order.userId);

    if (!user) {
      return res.status(404).json({ error: 'USER_NOT_FOUND' });
    }

    const pack = PACKS[order.pack];

    if (!pack) {
      return res.status(400).json({ error: 'INVALID_PACK' });
    }

    if (!paymentId || db.payments.some((p) => p.id === paymentId)) {
      return res.status(400).json({ error: 'INVALID_PAYMENT' });
    }

    if (pack.credits) {
      user.credits += pack.credits;
    }

    if (pack.days) {
      user.plan = order.pack;
      user.planExpiresAt = Date.now() + pack.days * DAY_MS;
    }

    order.status = 'paid';
    order.paymentId = paymentId;

    db.payments.push({
      id: paymentId,
      orderId,
      amount: order.amount,
      at: Date.now(),
    });

    await writeDb(db);

    res.json({ ok: true });
  });

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR' });
  });

  return app;
}
