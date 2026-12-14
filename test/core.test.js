import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { presets, timeModes, flightPose, nextView } from '../src/state.js';

function assertPose({ position, target }) {
  for (const point of [position, target]) {
    assert.equal(point.length, 3);
    assert.ok(point.every(Number.isFinite), 'A camera coordinate is not finite');
  }
  const distance = Math.hypot(...position.map((value, i) => value - target[i]));
  assert.ok(distance > 1e-6, 'Camera and look-at target must not coincide');
}

function samePose(actual, expected) {
  for (const key of ['position', 'target']) {
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(actual[key][i] - expected[key][i]) < 1e-7,
        `${key}[${i}] should match the specified endpoint`);
    }
  }
}

test('the four cameras are distinct, with valid look-at vectors', () => {
  assert.equal(presets.length, 4);
  assert.equal(new Set(presets.map(p => p.position.join(','))).size, 4);
  presets.forEach(assertPose);
});

test('the tour visits each view once before returning home', () => {
  const stops = [0];
  for (let i = 0; i < presets.length; i++) stops.push(nextView(stops.at(-1)));
  assert.deepEqual(stops, [0, 1, 2, 3, 0]);
});

test('each camera flight reaches both endpoints and keeps finite coordinates', () => {
  const before = JSON.stringify(presets);
  for (const from of presets) {
    for (const to of presets) {
      samePose(flightPose(from, to, 0), from);
      samePose(flightPose(from, to, 1), to);
      for (let n = 0; n <= 32; n++) assertPose(flightPose(from, to, n / 32));
    }
  }
  assert.equal(JSON.stringify(presets), before, 'interpolation changed a saved camera');
});

test('out-of-range times are clamped instead of overshooting', () => {
  samePose(flightPose(presets[0], presets[2], -1), presets[0]);
  samePose(flightPose(presets[0], presets[2], 2), presets[2]);
});

test('time-of-day palettes exist and differ', () => {
  const keys = ['dawn', 'day', 'dusk'];
  for (const key of keys) assert.ok(timeModes[key], `Missing ${key}`);
  assert.equal(new Set(keys.map(key => JSON.stringify(timeModes[key]))).size, 3);
});

test('HTML offers one button per viewpoint and palette, plus accessible controls', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const buttons = html.match(/<button\b[^>]*>/gi) ?? [];
  const values = name => buttons
    .map(tag => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1])
    .filter(Boolean).sort();
  assert.deepEqual(values('data-view'), ['0', '1', '2', '3']);
  assert.deepEqual(values('data-time'), ['dawn', 'day', 'dusk']);
  for (const id of ['tour', 'reset', 'about']) assert.ok(values('id').includes(id), id);
  assert.match(html, /<dialog\b[^>]*\bid\s*=\s*['"]about-dialog['"]/i);
  assert.match(html, /\bid\s*=\s*['"]scene-status['"]/i);
});
