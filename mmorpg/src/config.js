import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

// Minimal dotenv loader (no extra dependency): reads mmorpg/.env then repo root .env.
const here = path.dirname(fileURLToPath(import.meta.url));
for (const f of [path.resolve(here, '../.env'), path.resolve(here, '../../.env')]) {
  if (existsSync(f)) {
    for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) {
        let v = m[2].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        process.env[m[1]] = v;
      }
    }
  }
}

const required = (name, fallback = null) => {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== null) return fallback;
    throw new Error(`Missing required env var: ${name}`);
  }
  return v;
};

export const config = {
  port: parseInt(process.env.MMORPG_PORT || '9999', 10),
  host: process.env.MMORPG_HOST || '0.0.0.0',
  publicUrl: process.env.MMORPG_PUBLIC_URL || 'https://test.ebashnya.win/mmo/',
  botToken: required('BOT_TOKEN'),
  botUsername: process.env.BOT_USERNAME || '',
  appName: process.env.APP_NAME || 'game',
  corsOrigin: process.env.MMORPG_CORS_ORIGIN || '',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USER || 'postgres',
    password: required('DB_PASSWORD'),
    database: process.env.DB_NAME || 'nemesis_game_test',
    max: 15,
  },
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  link: {
    ttlSec: 5 * 60,
    confirmTtlSec: 60,
  },
  session: {
    cookieName: 'mmo_sid',
    ttlSec: 7 * 24 * 3600,
    secret: (process.env.MMORPG_SESSION_SECRET || '').length >= 32
      ? process.env.MMORPG_SESSION_SECRET : randomBytes(32).toString('hex'),
  },
  game: {
    tickHz: 20,
    snapshotHz: 10,
    chunkSize: 640,
    viewRadius: 2,
    worldW: 4096,
    worldH: 4096,
  },
};
