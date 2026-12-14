import * as THREE from 'three';

// Public stair flight and limestone paving in landscape.js, in metres.
const tread = 38 / 56, rise = 15.5 / 56, paving = .021;
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => n * n * (3 - 2 * n);
const ink = 0x29262b, skin = 0xe5ad82, leather = 0x704032;

// Each stride has a fixed supporting foot and a swinging foot, both indexed
// by tread. Lift before crossing the riser. Bring both feet together to turn.
function walk(t, count, stepTime, depth, height) {
  const travel = (count + 1) * stepTime, turn = 2.1;
  const lap = t % (2 * (travel + turn));
  const back = lap >= travel + turn;
  const time = lap - (back ? travel + turn : 0);
  const step = Math.min(count + 1, time / stepTime);
  const k = Math.min(count, Math.floor(step)), u = step - k;
  const progress = Math.max(0, Math.min(count, step - .5));
  const dir = back ? -1 : 1;
  const swing = k % 2 ? 1 : -1;
  const lift = Math.sin(Math.PI * u);
  const offset = Math.max(0, k - 1) * (1 - ease(u)) + Math.min(count, k + 1) * ease(u);
  const fixed = k - progress, moving = offset - progress;
  const h = height * dir;
  return {
    at: back ? count - progress : progress,
    yaw: (Number(back) + ease(clamp((time - travel) / 1.65))) * Math.PI,
    arm: swing * (moving - fixed) * depth,
    bob: .033 * lift,
    foot: side => side === swing
      ? [moving * h + lift * (height + .075), -depth * moving]
      : [fixed * h, -depth * fixed]
  };
}

/** A few present-day visitors, posed entirely from the scene clock. */
export function createPeople() {
  const group = new THREE.Group();
  group.name = '登楼客';
  const matte = new THREE.MeshLambertMaterial({ flatShading: true });
  function batch(geometry, count, material = matte) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Initial foot positions do not bound the walkers' full paths.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -7, 37), 33);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const round = batch(new THREE.IcosahedronGeometry(.5, 1), 80);
  const taper = batch(new THREE.CylinderGeometry(.45, .5, 1, 9), 96);
  const block = batch(new THREE.BoxGeometry(), 24);
  // Contact patches follow the feet instead of baking walkers into the static
  // shadow map. Their short axes keep them inside the edges of the steps.
  const shade = batch(new THREE.CircleGeometry(.5, 12), 12,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .22, depthWrite: false }));
  const frame = new THREE.Object3D(), part = new THREE.Object3D();
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const axis = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  let first = true;
  function draw(mesh, color) {
    part.updateMatrix();
    const index = mesh.count++;
    mesh.setMatrixAt(index, matrix.multiplyMatrices(frame.matrix, part.matrix));
    if (first) mesh.setColorAt(index, tint.set(color));
  }
  function shape(mesh, color, x, y, z, w, h, d, tilt = 0, yaw = 0, roll = 0) {
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.set(tilt, yaw, roll);
    draw(mesh, color);
  }
  function limb(color, width, x, y, z, xx, yy, zz) {
    part.position.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2);
    v.set(xx - x, yy - y, zz - z);
    part.scale.set(width, v.length() + .045, width);
    part.quaternion.setFromUnitVectors(axis, v.normalize());
    draw(taper, color);
  }

  function person(t, x, y, z, yaw, coat, trim, style, gait) {
    frame.position.set(x, y, z);
    frame.rotation.y = yaw + (gait?.yaw ?? 0);
    frame.updateMatrix();
    const bob = (gait?.bob ?? 0) + .006 * Math.sin(2.4 * t);
    const arm = gait?.arm ?? 0;
    const look = gait ? 0 : ease(clamp(.65 + 1.45 * Math.sin(.57 * t)));
    const turn = .34 * Math.sin(.87 * t) - .23 * look;
    const trousers = style === 1 ? 0x493936 : 0x283342;
    for (const s of [-1, 1]) {
      const [dy, dz] = gait ? gait.foot(s) : [0, .07 * s];
      const leg = s * .107;
      const knee = .455 + bob + .57 * dy;
      const bend = .52 * dz - .065 - Math.max(0, dy) * .57;
      limb(trousers, .155, leg, .87 + bob, 0, leg, knee, bend);
      limb(trousers, .14, leg, knee, bend, leg, .087 + dy, dz);
      shape(round, ink, leg, .06 + dy, dz - .051, .156, .123, .263);
      const shadowY = gait && z > 23 ? -.28 - Math.floor((z + dz * Math.cos(frame.rotation.y) - 23) / tread) * rise : paving;
      shape(shade, ink, leg, shadowY - y + .01, dz, .29, .42, 1, -Math.PI / 2);
      const gesture = s === 1 ? look : 0;
      const elbow = .99 + bob + .34 * gesture;
      const reach = .25 * s * arm - .065 - .27 * gesture;
      const wrist = .764 + bob + .83 * gesture;
      const hand = .52 * s * arm - .16 - .04 * gesture;
      limb(coat, .141, .177 * s, 1.267 + bob, 0, .24 * s, elbow, reach);
      limb(coat, .121, .24 * s, elbow, reach, (.23 - .15 * gesture) * s, wrist, hand);
      shape(round, skin, (.23 - .15 * gesture) * s, wrist, hand, .111, .14, .113);
    }
    shape(taper, coat, 0, 1.046 + bob, 0, .437, .57, .322, -.069);
    shape(round, coat, 0, 1.276 + bob, -.015, .482, .213, .319);
    shape(taper, trim, 0, 1.364 + bob, -.034, .334, .095, .312);
    shape(block, trim, .109, 1.216 + bob, -.167, .086, .306, .055, 0, 0, -.18);
    shape(round, skin, -.046 * Math.sin(turn), 1.532 + bob, -.068, .3, .352, .301, -.11, turn);
    shape(round, ink, 0, 1.611 + bob, -.018, .322, .263, .327, -.39, turn);
    if (style === 1) {
      shape(round, ink, 0, 1.683 + bob, .106, .155, .172, .158);
      shape(block, trim, -.094, 1.594 + bob, .112, .06, .21, .049, -.26);
    } else {
      shape(round, leather, 0, 1.09 + bob, .162, .343, .403, .207);
      shape(block, trim, 0, 1.146 + bob, .252, .256, .06, .035);
      if (style === 2) {
        shape(taper, trim, 0, 1.689 + bob, -.044, .361, .136, .339);
        shape(round, trim, -.04 * Math.sin(turn), 1.643 + bob, -.166, .36, .035, .246, 0, turn);
      }
    }
  }

  function update(seconds) {
    for (const mesh of group.children) mesh.count = 0;
    function climb(t, x, coat, trim, style) {
      const gait = walk(t, 49, .77, tread, rise);
      const index = 51 - gait.at;
      person(t, x, -.28 - index * rise, 23 + (index + .5) * tread, 0, coat, trim, style, gait);
    }
    climb(seconds + 32, -2.55, 0xb53929, 0xffc85a, 1);
    climb(seconds + 16, 1.25, 0x2c7081, 0xffe9bc, 2);
    climb(seconds + 53, 3.48, 0xd69737, 0x8e3f28, 0);
    // Two friends strolling abreast and one visitor shading their eyes.
    for (let i = 0; i < 2; i++) {
      const t = seconds + 5 + .29 * i;
      const gait = walk(t, 16, .61, .61, 0);
      person(t, -16.9 + .61 * gait.at, paving, 19.4 + i * 1.03, -Math.PI / 2,
        i ? 0x42625b : 0xe0bc87, i ? 0xe68f40 : 0xa92e26, i, gait);
    }
    person(seconds, 11.6, paving, 21.26, Math.PI - .35, 0xb74932, 0xffdda2, 1);
    for (const mesh of group.children) mesh.instanceMatrix.needsUpdate = true;
    first = false;
  }
  function dispose() {
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    shade.material.dispose();
    matte.dispose();
  }
  update(0);
  return { group, update, dispose };
}
