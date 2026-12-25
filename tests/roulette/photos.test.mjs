import test from 'node:test';
import assert from 'node:assert/strict';
import { artistsIn, pickPhoto } from '../../src/lib/roulette/photos.js';

const url = (id) => `https://cdn-images.dzcdn.net/images/artist/${String(id).repeat(32)}/250x250-000000-80-0-0.jpg`;
const found = (name, id) => ({ name, picture_medium: url(id) });

test('a photo is used only when the artist name matches', () => {
  const results = [found('Carlos Vives', 1), found('Shakira', 2)];
  assert.equal(pickPhoto(results, 'shakira'), url(2));
  assert.equal(pickPhoto(results, 'Carlos Vives & Shakira'), url(1));
  assert.equal(pickPhoto(results, 'Shakira Martínez'), null);
  assert.equal(pickPhoto([found('Maná', 3)], 'Mana'), url(3));
});

test('empty placeholders and foreign hosts are ignored', () => {
  const blank = { name: 'Lu', picture_medium: 'https://cdn-images.dzcdn.net/images/artist//250x250-000000-80-0-0.jpg' };
  const foreign = { name: 'Lu', picture_medium: 'https://evil.example/images/artist/a.jpg' };
  assert.equal(pickPhoto([blank, foreign], 'Lu'), null);
});

test('errors that Deezer sends with a 200 are not taken as an artist without photo', () => {
  assert.throws(() => artistsIn({ error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } }), /failed/);
  assert.throws(() => artistsIn({}), /failed/);
  assert.deepEqual(artistsIn({ data: [] }), []);
});
