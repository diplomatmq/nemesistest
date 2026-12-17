import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { validateTelegramInitData, signSession, verifySession } from '../src/auth.js';

test('validates Telegram initData and returns the Telegram user', () => {
  const botToken = 'test-token';
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'test',
    user: JSON.stringify({ id: 123456789, first_name: 'Test' }),
  });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  assert.equal(validateTelegramInitData(params.toString(), botToken).id, 123456789);
});

test('rejects expired Telegram initData', () => {
  const botToken = 'test-token';
  const params = new URLSearchParams({
    auth_date: '1',
    user: JSON.stringify({ id: 123456789 }),
  });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  assert.equal(validateTelegramInitData(params.toString(), botToken), null);
});

test('browser session signature and expiry are enforced', () => {
  const secret = 'test-session-secret';
  const token = signSession({ sid: 'session', telegramId: 123, exp: Math.floor(Date.now() / 1000) + 60 }, secret);
  assert.equal(verifySession(token, secret).telegramId, 123);
  assert.equal(verifySession(`${token}-invalid`, secret), null);
});

test('rejects sessions without expiration, missing account, or trailing data', () => {
  const secret = 'testing-only';
  const exp = Math.floor(Date.now()/1000)+60;
  assert.equal(verifySession(signSession({sid:'s',telegramId:123},secret),secret),null);
  assert.equal(verifySession(signSession({sid:'s',exp},secret),secret),null);
  assert.equal(verifySession(signSession({sid:'s',telegramId:123,exp},secret)+'.extra',secret),null);
});
