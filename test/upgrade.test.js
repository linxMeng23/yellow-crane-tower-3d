import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Box3, Matrix4, ShaderLib, Vector3 } from 'three';
import { createAtmosphere } from '../src/atmosphere.js';
import { filmDuration, filmPose } from '../src/cinema.js';
import { createLandscape } from '../src/landscape.js';
import { createPeople } from '../src/people.js';
import { timeModes } from '../src/state.js';
import { createTower } from '../src/tower.js';

test('the 24-second film keeps its camera clear of the tower in all four chapters', () => {
  const tower = new Box3().setFromObject(createTower());
  assert.ok(!tower.isEmpty());
  assert.equal(filmDuration, 24);
  const captions = new Set();
  for (let frame = 0; frame <= filmDuration * 24; frame++) {
    const t = frame / 24;
    const shot = filmPose(t);
    assert.equal(shot.view, Math.min(3, Math.floor(t / 6)));
    assert.ok(Object.hasOwn(timeModes, shot.mode));
    assert.ok(shot.caption.trim());
    captions.add(shot.caption);
    assert.ok(shot.fade >= 0 && shot.fade <= 1);
    if (t % 6 === 0) assert.equal(shot.fade, 1, 'cuts should be masked');
    if (t % 6 === 3) assert.equal(shot.fade, 0);
    for (const point of [shot.position, shot.target]) {
      assert.equal(point.length, 3);
      assert.ok(point.every(Number.isFinite));
    }
    const eye = new Vector3(...shot.position);
    assert.ok(eye.distanceTo(new Vector3(...shot.target)) > 1);
    assert.ok(tower.distanceToPoint(eye) > 0.34, 'near plane clips tower at ' + t);
  }
  assert.equal(captions.size, 4);
  assert.deepEqual(filmPose(-1), filmPose(0));
  assert.deepEqual(filmPose(25), filmPose(24));
});

test('river shader hooks still match Three.js and the scene clock drives the water', () => {
  const land = createLandscape();
  const atmosphere = createAtmosphere(land);
  const river = land.getObjectByName('长江');
  // Match the installed shader template rather than an artificial #include stub.
  const shader = { ...ShaderLib.phong, uniforms: { ...ShaderLib.phong.uniforms } };
  river.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /riverXY\s*=/);
  assert.match(shader.fragmentShader, /normal\s*=\s*normalize\([^;]*waveNormal/);
  for (const palette of Object.values(timeModes)) {
    atmosphere.light(palette);
    assert.ok(Number.isFinite(shader.uniforms.glint.value));
  }
  atmosphere.update(12, true);
  assert.equal(shader.uniforms.riverTime.value, 12);
  atmosphere.update(18, false);
  assert.equal(shader.uniforms.riverTime.value, 0);
});

test('all four ferries pass between the bridge piers over a complete loop', () => {
  const land = createLandscape();
  const atmosphere = createAtmosphere(land);
  const water = land.getObjectByName('长江').position.y;
  const piers = [], hulls = [];
  const matrix = new Matrix4(), bounds = new Box3();
  land.updateMatrixWorld();
  land.traverse(mesh => {
    if (!mesh.isInstancedMesh) return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
      // Extract vertical supports that extend from below water to deck height.
      if (bounds.min.y <= water && bounds.max.y > water + 3 && bounds.max.z < -75) piers.push(bounds.clone());
    }
  });
  atmosphere.group.traverse(mesh => {
    if (mesh.isInstancedMesh && mesh.parent !== atmosphere.group) hulls.push(mesh);
  });
  assert.equal(piers.length, 8);
  assert.equal(hulls.length, 4);
  // The slowest ferry takes 750 / 3.2 seconds to wrap around.
  for (let t = 0; t <= 235; t += 0.5) {
    atmosphere.update(t, true);
    atmosphere.group.updateMatrixWorld();
    for (const hull of hulls) {
      bounds.setFromObject(hull);
      assert.ok(Math.abs(hull.parent.position.y - water) < 0.1);
      assert.ok(!piers.some(pier => pier.intersectsBox(bounds)), 'ferry inside pier at ' + t);
    }
  }
});

test('instanced walkers have finite poses, stay in bounds and can replay any frame', () => {
  const people = createPeople();
  const matrix = new Matrix4(), center = new Vector3();
  function sample(t) {
    people.update(t);
    const data = [];
    people.group.traverse(mesh => {
      if (!mesh.isInstancedMesh) return;
      assert.ok(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        assert.ok(matrix.elements.every(Number.isFinite));
        assert.ok(matrix.determinant() > 0);
        center.setFromMatrixPosition(matrix);
        assert.ok(mesh.boundingSphere.containsPoint(center), 'walker outside culling bounds');
        data.push(...matrix.elements);
      }
    });
    assert.ok(data.length > 0);
    return data;
  }
  const first = sample(0);
  for (const t of [1.75, 6, 12, 24, 40, 81, 600]) {
    const frame = sample(t);
    assert.equal(frame.length, first.length);
    assert.notDeepEqual(frame, first);
  }
  assert.deepEqual(sample(0), first);
  people.dispose();
});

test('film is opt-in, accessible and does not preload from a domain root', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<button\b[^>]*id="film"[^>]*aria-controls="film-dialog"/);
  assert.match(html, /<dialog\b[^>]*id="film-dialog"[^>]*aria-labelledby="film-title"/);
  const [video] = html.match(/<video\b[^>]*id="film-video"[^>]*>/) ?? [];
  assert.ok(video);
  for (const attr of ['controls', 'playsinline', 'preload="none"']) assert.ok(video.includes(attr));
  assert.doesNotMatch(video, /\bautoplay\b|\bsrc\s*=/);
  assert.doesNotMatch(html, /<(?:script|img|link|video|source)\b[^>]*(?:href|src)=["'](?:\/|https?:)/i);
  for (const id of ['film-status', 'intro-replay', 'motion-toggle']) assert.ok(html.includes('id="' + id + '"'));
});
