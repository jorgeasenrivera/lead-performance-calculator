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

test('default assignment requires verified absence of any local badge record', async () => {
  const {localBadgeIsAbsent}=await import('../src/sales-badge-choice.mjs');
  assert.equal(localBadgeIsAbsent('a',{getItem:()=>null}),true);
  assert.equal(localBadgeIsAbsent('a',{getItem:()=>'{'}),false);
  assert.equal(localBadgeIsAbsent('a',{getItem:()=>JSON.stringify({color:'Blue',icon:'Rocket'})}),false);
  assert.equal(localBadgeIsAbsent('a',{getItem(){throw Error('denied');}}),false);
});
