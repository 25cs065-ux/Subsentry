import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { AlertRule } from '../src/models/AlertRule.js';
import { GmailToken } from '../src/models/GmailToken.js';
import { IgnoredEmail } from '../src/models/IgnoredEmail.js';
import { NotificationLog } from '../src/models/NotificationLog.js';
import { OAuthState } from '../src/models/OAuthState.js';
import { Subscription } from '../src/models/Subscription.js';
import { SubscriptionCandidate } from '../src/models/SubscriptionCandidate.js';
import { startDb, stopDb } from './helpers/testDb.js';

const A = 'user_alice';
const B = 'user_bob';
const models = [Subscription, GmailToken, SubscriptionCandidate, IgnoredEmail, OAuthState, AlertRule, NotificationLog];
const tokens = {};

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  vi.stubEnv('CLERK_JWT_KEY', await exportSPKI(publicKey));
  vi.stubEnv('CLERK_SECRET_KEY', undefined);
  vi.stubEnv('CLERK_AUTHORIZED_PARTIES', 'http://localhost:3000');
  await startDb();

  const now = Math.floor(Date.now() / 1000);
  for (const user of [A, B]) {
    tokens[user] = await new SignJWT({ azp: 'http://localhost:3000' })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA' })
      .setIssuer('https://clerk.example.com')
      .setSubject(user)
      .setIssuedAt(now - 60)
      .setExpirationTime(now + 600)
      .sign(privateKey);
  }
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await stopDb();
});

async function seed(userId) {
  const renewalDate = new Date();
  const sub = await Subscription.create({ userId, name: 'Netflix', amount: 10, billingCycle: 'monthly', renewalDate });
  await GmailToken.create({ userId, email: `${userId}@example.test`, accessToken: 'a', refreshToken: 'r', expiresAt: renewalDate });
  await SubscriptionCandidate.create({ userId, messageId: 'm1', vendorName: 'Netflix', confidenceScore: 90 });
  await IgnoredEmail.create({ userId, messageId: 'm2' });
  await OAuthState.create({ userId, state: `state-${userId}` });
  await AlertRule.create({ userId });
  await NotificationLog.create({ userId, subscriptionId: sub._id, renewalDate, channel: 'email' });
}

const snapshot = (userId) =>
  Promise.all(models.map((Model) => Model.find({ userId }).sort({ _id: 1 }).lean()));
const counts = async (userId) => (await snapshot(userId)).map((docs) => docs.length);

const purge = (body, user = A) =>
  request(app).delete('/api/account/data').set('Authorization', `Bearer ${tokens[user]}`).send(body);

describe('DELETE /api/account/data', () => {
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((Model) => Model.deleteMany({})));
    await seed(A);
    await seed(B);
  });

  it('rejects requests without credentials', async () => {
    const res = await request(app).delete('/api/account/data').send({ confirm: 'DELETE' });
    expect(res.status).toBe(401);
    expect(await counts(A)).toEqual(models.map(() => 1));
  });

  it.each([undefined, {}, { confirm: 'delete' }, { confirm: true }])('returns 400 for %j', async (body) => {
    const res = await purge(body);
    expect(res.status).toBe(400);
    expect(await counts(A)).toEqual(models.map(() => 1));
  });

  it('purges only the caller, ignoring any userId in the body', async () => {
    const before = await snapshot(B);
    const res = await purge({ confirm: 'DELETE', userId: B });
    expect(res.status).toBe(200);
    expect(Object.values(res.body.deleted)).toEqual(models.map(() => 1));
    expect(await counts(A)).toEqual(models.map(() => 0));
    expect(await snapshot(B)).toEqual(before);
  });

  it('succeeds with zero counts when run again', async () => {
    await purge({ confirm: 'DELETE' });
    const res = await purge({ confirm: 'DELETE' });
    expect(res.status).toBe(200);
    expect(Object.values(res.body.deleted)).toEqual(models.map(() => 0));
  });
});
