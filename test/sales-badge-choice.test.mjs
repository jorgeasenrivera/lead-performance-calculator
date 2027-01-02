import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultBadge, readBadge, saveBadge } from '../src/sales-badge-choice.mjs';

test('badge choices persist only for the supplied account and valid everyday choices', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const choice = { color: 'Green', icon: 'Rocket' };
  assert.deepEqual(readBadge('a', storage), defaultBadge);
  assert.equal(saveBadge('a', choice, storage), true);
  assert.deepEqual(readBadge('a', storage), choice);
  assert.deepEqual(readBadge('b', storage), defaultBadge);
  assert.equal(saveBadge('a', { color: 'Yellow', icon: 'Gold' }, storage), false);
  assert.equal(saveBadge(null, choice, storage), false);
  assert.equal(saveBadge('a', { color: 'constructor', icon: 'Initials' }, storage), false);
  values.set('sage:sales:badge:v1:a', '{');
  assert.deepEqual(readBadge('a', storage), defaultBadge);
  assert.equal(saveBadge('a', choice, { setItem() { throw Error('denied'); } }), false);
});

test('new account defaults are stable, eligible and require the Auth creation boundary', () => {
  const cutoff = '2027-01-02T14:56:00Z';
  const id = '6e159c91-f995-420a-819a-322c24a99078';
  const empty = () => ({
    getItem() { return null; },
    setItem() { assert.fail('reading a default must never save it'); },
  });
  const choice = readBadge(id, empty(), cutoff);
  assert.notEqual(choice.icon, 'Initials');
  assert.deepEqual(readBadge(id, empty(), '2027-01-02T15:56:00+01:00'), choice);
  assert.deepEqual(readBadge(id, { getItem() { throw Error('denied'); } }, cutoff), choice);
  for (const date of [undefined, '2027-01-02T14:55:59Z', '2027-02-30T00:00:00Z', '2027-01-03', 'invalid']) {
    assert.deepEqual(readBadge(id, empty(), date), defaultBadge);
  }
  assert.deepEqual(readBadge('demo', empty(), cutoff), defaultBadge);
  const icons = new Set();
  const colors = new Set();
  for (let n = 0; n < 512; n++) {
    const next = readBadge(id.slice(0, -3) + n.toString(16).padStart(3, '0'), empty(), cutoff);
    icons.add(next.icon);
    colors.add(next.color);
  }
  assert.deepEqual([...icons].sort(), ['Bolt', 'Comet', 'Dice', 'Flag', 'Headset', 'Roadster', 'Rocket', 'UFO']);
  assert.deepEqual([...colors].sort(), ['Blue', 'Green', 'Light blue', 'Lime', 'Orange', 'Pink', 'Purple', 'Teal', 'Yellow']);
  const saved = { color: 'Purple', icon: 'Initials' };
  assert.deepEqual(readBadge(id, { getItem: () => JSON.stringify(saved) }, cutoff), saved);
});
