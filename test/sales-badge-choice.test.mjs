import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeColors, badgePalettes, defaultBadge, readBadge, saveBadge } from '../src/sales-badge-choice.mjs';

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

test('all nine badge palettes match the measured v108 tokens', () => {
  const expected = {
    Yellow: ['#f1d789', '#fff0bb', '#3b2b13', '#352819'],
    Green: ['#a7e1a7', '#e1ffd7', '#123b27', '#163324'],
    Blue: ['#8bbcf0', '#dcecff', '#173955', '#172f46'],
    Purple: ['#dec0f4', '#f6e5ff', '#3f215a', '#322043'],
    Orange: ['#ffc18b', '#ffead6', '#51251f', '#422922'],
    Pink: ['#f9bed4', '#ffedf5', '#542539', '#411f34'],
    Teal: ['#88e3dc', '#dcfff8', '#103932', '#112f32'],
    'Light blue': ['#bddffd', '#eef7ff', '#22415c', '#1b2b40'],
    Lime: ['#dce992', '#fcffd0', '#343a15', '#30351b'],
  };
  assert.deepEqual(Object.keys(badgePalettes), Object.keys(expected));
  assert.deepEqual(Object.keys(badgeColors), Object.keys(expected));
  for (const [name, tokens] of Object.entries(expected)) {
    const { fill, rim, ink, night } = badgePalettes[name];
    assert.deepEqual([fill, rim, ink, night], tokens, name);
    assert.equal(badgeColors[name], fill, name);
  }
});
