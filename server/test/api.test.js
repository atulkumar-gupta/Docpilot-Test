// import { test, before, after } from 'node:test';
// import assert from 'node:assert/strict';
// import { mkdtemp, writeFile } from 'node:fs/promises';
// import os from 'node:os';
// import path from 'node:path';

// const dir = await mkdtemp(path.join(os.tmpdir(), 'docpilot-'));
// process.env.DB_PATH = path.join(dir, 'db.json');

// const { buildSeed } = await import('../src/seedData.js');
// const { createApp } = await import('../src/app.js');
// const { readDb, writeDb } = await import('../src/db.js');

// let server;
// let base;

// before(async () => {
//   await writeFile(process.env.DB_PATH, JSON.stringify(buildSeed()));
//   server = createApp().listen(0);
//   await new Promise((r) => server.once('listening', r));
//   base = `http://127.0.0.1:${server.address().port}`;
// });

// after(() => server.close());

// async function call(method, url, { token, body } = {}) {
//   const res = await fetch(base + url, {
//     method,
//     headers: {
//       'content-type': 'application/json',
//       ...(token ? { authorization: `Bearer ${token}` } : {}),
//     },
//     body: body ? JSON.stringify(body) : undefined,
//   });
//   return { status: res.status, body: await res.json() };
// }

// async function login(email) {
//   const r = await call('POST', '/api/auth/login', { body: { email, password: 'test1234' } });
//   assert.equal(r.status, 200);
//   return r.body.token;
// }

// test('login works with the right password', async () => {
//   const r = await call('POST', '/api/auth/login', { body: { email: 'asha@test.com', password: 'test1234' } });
//   assert.equal(r.status, 200);
//   assert.ok(r.body.token);
//   assert.equal(r.body.user.passwordHash, undefined);
// });

// test('login fails with a wrong password', async () => {
//   const r = await call('POST', '/api/auth/login', { body: { email: 'asha@test.com', password: 'nope123' } });
//   assert.equal(r.status, 401);
// });

// test('file list shows only my files', async () => {
//   const token = await login('asha@test.com');
//   const r = await call('GET', '/api/files', { token });
//   assert.equal(r.status, 200);
//   assert.ok(r.body.items.every((f) => f.ownerId === 'u_asha'));
// });

// test('running a tool uses one credit', async () => {
//   const token = await login('asha@test.com');
//   const before = (await call('GET', '/api/me', { token })).body.user.credits;
//   const r = await call('POST', '/api/tools/run', { token, body: { tool: 'compress', fileId: 'f_1001' } });
//   assert.equal(r.status, 200);
//   assert.equal(r.body.credits, before - 1);
// });
// test('user with zero credits cannot run a tool', async () => {
//   const token = await login('ravi@test.com');

//   const db = await readDb();
//   db.files.push({
//     id: 'f_ravi_test',
//     ownerId: 'u_ravi',
//     name: 'test.pdf',
//     sizeKb: 100,
//     pages: 1,
//   });
//   await writeDb(db);

//   const r = await call('POST', '/api/tools/run', {
//     token,
//     body: { tool: 'compress', fileId: 'f_ravi_test' },
//   });

//   assert.equal(r.status, 402);
//   assert.equal(r.body.error, 'NO_CREDITS');
// });
// test('expired weekly plan does not allow unlimited tool access', async () => {
//   const token = await login('neha@test.com');

//   const db = await readDb();
//   db.files.push({
//     id: 'f_neha_test',
//     ownerId: 'u_neha',
//     name: 'test.pdf',
//     sizeKb: 100,
//     pages: 1,
//   });
//   await writeDb(db);

//   const r = await call('POST', '/api/tools/run', {
//     token,
//     body: { tool: 'compress', fileId: 'f_neha_test' },
//   });

//   assert.equal(r.status, 402);
//   assert.equal(r.body.error, 'NO_CREDITS');
// });

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = await mkdtemp(path.join(os.tmpdir(), 'docpilot-'));
process.env.DB_PATH = path.join(dir, 'db.json');

const { buildSeed } = await import('../src/seedData.js');
const { createApp } = await import('../src/app.js');
const { readDb, writeDb } = await import('../src/db.js');
const { config } = await import('../src/config.js');

let server;
let base;

before(async () => {
  await writeFile(process.env.DB_PATH, JSON.stringify(buildSeed()));
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(method, url, { token, body, signature } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(signature ? { 'x-signature': signature } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  return { status: res.status, body: await res.json() };
}

async function login(email) {
  const r = await call('POST', '/api/auth/login', {
    body: { email, password: 'test1234' },
  });

  assert.equal(r.status, 200);
  return r.body.token;
}

test('login works with the right password', async () => {
  const r = await call('POST', '/api/auth/login', {
    body: { email: 'asha@test.com', password: 'test1234' },
  });

  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal(r.body.user.passwordHash, undefined);
});

test('login fails with a wrong password', async () => {
  const r = await call('POST', '/api/auth/login', {
    body: { email: 'asha@test.com', password: 'nope123' },
  });

  assert.equal(r.status, 401);
});

test('file list shows only my files', async () => {
  const token = await login('asha@test.com');
  const r = await call('GET', '/api/files', { token });

  assert.equal(r.status, 200);
  assert.ok(r.body.items.every((f) => f.ownerId === 'u_asha'));
});

test('running a tool uses one credit', async () => {
  const token = await login('asha@test.com');
  const before = (await call('GET', '/api/me', { token })).body.user.credits;

  const r = await call('POST', '/api/tools/run', {
    token,
    body: { tool: 'compress', fileId: 'f_1001' },
  });

  assert.equal(r.status, 200);
  assert.equal(r.body.credits, before - 1);
});

test('user with zero credits cannot run a tool', async () => {
  const token = await login('ravi@test.com');

  const db = await readDb();
  db.files.push({
    id: 'f_ravi_test',
    ownerId: 'u_ravi',
    name: 'test.pdf',
    sizeKb: 100,
    pages: 1,
  });
  await writeDb(db);

  const r = await call('POST', '/api/tools/run', {
    token,
    body: { tool: 'compress', fileId: 'f_ravi_test' },
  });

  assert.equal(r.status, 402);
  assert.equal(r.body.error, 'NO_CREDITS');
});

test('expired weekly plan does not allow unlimited tool access', async () => {
  const token = await login('neha@test.com');

  const db = await readDb();
  db.files.push({
    id: 'f_neha_test',
    ownerId: 'u_neha',
    name: 'test.pdf',
    sizeKb: 100,
    pages: 1,
  });
  await writeDb(db);

  const r = await call('POST', '/api/tools/run', {
    token,
    body: { tool: 'compress', fileId: 'f_neha_test' },
  });

  assert.equal(r.status, 402);
  assert.equal(r.body.error, 'NO_CREDITS');
});

test('duplicate payment webhook does not add credits twice', async () => {
  const token = await login('asha@test.com');

  const before = (await call('GET', '/api/me', { token })).body.user.credits;

  // Create a 10-credit pack order.
  const orderResponse = await call('POST', '/api/payments/create-order', {
    token,
    body: { pack: 'pack10' },
  });

  assert.equal(orderResponse.status, 201);

  const orderId = orderResponse.body.order.id;

  const webhookBody = {
    type: 'payment.captured',
    data: {
      orderId,
      paymentId: 'payment_test_001',
    },
  };

  const rawBody = JSON.stringify(webhookBody);

  const signature = crypto
    .createHmac('sha256', config.webhookSecret)
    .update(rawBody)
    .digest('hex');

  // First webhook should add 10 credits.
  const first = await call('POST', '/api/payments/webhook', {
    body: webhookBody,
    signature,
  });

  assert.equal(first.status, 200);

  // Second webhook should be ignored.
  const second = await call('POST', '/api/payments/webhook', {
    body: webhookBody,
    signature,
  });

  assert.equal(second.status, 200);
  assert.equal(second.body.duplicate, true);

  const after = (await call('GET', '/api/me', { token })).body.user.credits;

  assert.equal(after, before + 10);
});
test('job history pagination returns the correct newest jobs', async () => {
  const token = await login('asha@test.com');

  const db = await readDb();

  const allJobs = db.jobs
    .filter((job) => job.userId === 'u_asha')
    .sort((a, b) => b.createdAt - a.createdAt);

  const page1 = await call('GET', '/api/jobs?page=1&limit=10', {
    token,
  });

  assert.equal(page1.status, 200);
  assert.deepEqual(
    page1.body.items.map((job) => job.id),
    allJobs.slice(0, 10).map((job) => job.id)
  );

  const page2 = await call('GET', '/api/jobs?page=2&limit=10', {
    token,
  });

  assert.equal(page2.status, 200);
  assert.deepEqual(
    page2.body.items.map((job) => job.id),
    allJobs.slice(10, 20).map((job) => job.id)
  );
});
test('invalid referral code rejects signup without creating a user', async () => {
  const before = await readDb();

  const r = await call('POST', '/api/auth/signup', {
    body: {
      name: 'Invalid Referral',
      email: 'invalid-referral@test.com',
      password: 'test1234',
      referralCode: 'WRONG1',
    },
  });

  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'INVALID_REFERRAL_CODE');

  const after = await readDb();
  assert.equal(after.users.length, before.users.length);
});

test('valid referral code gives 5 bonus credits to both users', async () => {
  const referrerToken = await login('asha@test.com');

  const referrerBefore = (await call('GET', '/api/me', {
    token: referrerToken,
  })).body.user;

  const r = await call('POST', '/api/auth/signup', {
    body: {
      name: 'Referral User',
      email: 'referral-user@test.com',
      password: 'test1234',
      referralCode: referrerBefore.referralCode,
    },
  });

  assert.equal(r.status, 201);
  assert.equal(r.body.user.credits, 8);
  assert.equal(r.body.user.referredBy, referrerBefore.id);

  const referrerAfter = (await call('GET', '/api/me', {
    token: referrerToken,
  })).body.user;

  assert.equal(referrerAfter.credits, referrerBefore.credits + 5);
  assert.equal(referrerAfter.referralCount, referrerBefore.referralCount + 1);
});

test('legacy ref field works and referrer reward stops after 20 referrals', async () => {
  const referrerToken = await login('ravi@test.com');

  const db = await readDb();
  const referrer = db.users.find((u) => u.id === 'u_ravi');

  referrer.referralCount = 20;
  await writeDb(db);

  const beforeCredits = referrer.credits;

  const r = await call('POST', '/api/auth/signup', {
    body: {
      name: 'Legacy Referral',
      email: 'legacy-referral@test.com',
      password: 'test1234',
      ref: referrer.referralCode,
    },
  });

  assert.equal(r.status, 201);
  assert.equal(r.body.user.credits, 8);

  const referrerAfter = (await call('GET', '/api/me', {
    token: referrerToken,
  })).body.user;

  assert.equal(referrerAfter.credits, beforeCredits);
  assert.equal(referrerAfter.referralCount, 20);
});
test('user cannot access another users file', async () => {
  const token = await login('ravi@test.com');

  const r = await call('GET', '/api/files/f_1001', { token });

  assert.equal(r.status, 404);
  assert.equal(r.body.error, 'FILE_NOT_FOUND');
});