import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCharacter } from '../src/character.js';

test('normalizes canonical Mini App character from players and cloud save', () => {
  const character = normalizeCharacter(
    { id: 123, name: 'Hero', username: 'hero', cls: 'Берсерк', room: 42, level: 5, wins: 40, kills: 100, bosses: 4, updated: '2026-01-01' },
    { data: JSON.stringify({ inv: [{ id: 'axe', qty: 1 }], eq: { weapon: 'axe' }, hp: 850, atk: 120, df: 80 }), ts: 1760000000 },
  );
  assert.equal(character.telegramId, 123);
  assert.equal(character.name, 'Hero');
  assert.equal(character.className, 'Берсерк');
  assert.equal(character.room, 42);
  assert.deepEqual(character.inventory, [{ id: 'axe', qty: 1 }]);
  assert.equal(character.stats.attack, 120);
  assert.equal(character.revision.saveTs, 1760000000);
});

test('creates character DTO from save even without app_players row', () => {
  const character = normalizeCharacter(
    { id: 456 },
    { data: JSON.stringify({ cls: 'Страж', maxCleared: 12, level: 2, inv: [] }), ts: 100 },
  );
  assert.equal(character.telegramId, 456);
  assert.equal(character.className, 'Страж');
  assert.equal(character.room, 12);
});
