// An invented topography composed around the tower, not a survey of modern Wuhan.
// The bridge follows the silhouette of the double-deck road/rail bridge and
// the paired traditional towers, at a deliberately compressed scale.
import * as THREE from 'three';

const TAU = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));
const waterY = -21.8;
const nearBank = x => -78 + Math.sin(x * .039) * 4 + Math.cos(x * .024) * 3;
const farBank = x => -232 + Math.sin(x * .021) * 6;
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

function hill(x, z) {
  const fringe = smooth((Math.max(Math.abs(x) * .7, Math.abs(z)) - 19) / 15);
  const height = Math.max(Math.abs(x) * .78, Math.abs(z));
  const shape = (Math.hypot(x * .82, z) * .55 + height * .45 - 23) / 54;
  const ridge = Math.sin(.085 * x + .02 * z) * 1.5 + Math.sin(.11 * z - .07 * x) * 1.2;
  const bank = nearBank(x);
  const ground = -.36 - 16.3 * smooth(shape) + fringe * ridge;
  const natural = ground + (-19.15 - ground) * smooth((bank + 11 - z) / 11);
  // Keep the main ceremonial flight on a clear axis.
  const stairs = -.4 - 15.5 * clamp((z - 23) / 38);
  const local = smooth((z - 18) / 6) * smooth((80 - z) / 12) * smooth((14 - Math.abs(x)) / 7);
  return THREE.MathUtils.lerp(natural, stairs - .7, local);
}

export function createLandscape() {
  const world = new THREE.Group();
  world.name = '蛇山与长江';
  let seed = 0x198506;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const range = (a, b) => a + random() * (b - a);
  const sample = values => values[Math.floor(random() * values.length)];
  const colour = (hex, v = 1) => new THREE.Color(hex).multiplyScalar(v);
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const batches = new Map();
  const meshes = {
    block: new THREE.BoxGeometry(1, 1, 1),
    boulder: new THREE.IcosahedronGeometry(1, 0),
    canopy: new THREE.IcosahedronGeometry(1, 1),
    post: new THREE.CylinderGeometry(1, 1, 1, 8),
    tip: new THREE.ConeGeometry(1, 1, 8),
    fan: new THREE.ConeGeometry(1, 1, 4)
  };
  const instance = new THREE.Object3D();
  function add(form, x, y, z, width, height, depth, c, yaw = 0, tilt = 0, roll = 0) {
    instance.position.set(x, y, z);
    instance.scale.set(width, height, depth);
    instance.rotation.set(tilt, yaw, roll, 'YXZ');
    instance.updateMatrix();
    if (!batches.has(form)) batches.set(form, []);
    batches.get(form).push([instance.matrix.clone(), c.isColor ? c : colour(c)]);
  }
  const box = (...args) => add('block', ...args);
  const crown = (...args) => add('canopy', ...args);
  function beam(a, b, r, c) {
    const A = v(...a), B = v(...b), delta = B.clone().sub(A);
    const mid = A.lerp(B, .5);
    const mat = new THREE.Matrix4().compose(
      mid, new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.clone().normalize()),
      v(r, delta.length(), r)
    );
    if (!batches.has('block')) batches.set('block', []);
    batches.get('block').push([mat, colour(c)]);
  }

  // Continuous contours; the main terrace covers the centre of this relief.
  const P = [], C = [];
  function tri(a, b, c, col) {
    P.push(...a, ...b, ...c);
    const tone = col.isColor ? col : colour(col);
    for (let i = 0; i < 3; i++) C.push(tone.r, tone.g, tone.b);
  }
  function patch(a, b, c, d, col) {
    tri(a, b, c, col);
    tri(a, c, d, col);
  }
  const xs = [-630, -500, -355, -260, -186, -142, -117, -94];
  for (let x = -84; x <= 84; x += 4) xs.push(x);
  xs.push(94, 117, 142, 186, 260, 355, 500, 630);
  function bankLine(x, far) {
    const z0 = far ? farBank(x) : nearBank(x);
    const row = [[x, waterY - 3, z0], [x, -19.15, z0]];
    if (far) {
      for (const d of [4, 10, 28, 48, 88, 155, 250, 405]) {
        const dk = ((x + 108) / 55) ** 2 + ((d - 44) / 27) ** 2;
        row.push([x, -18.5 + 20 * Math.exp(-dk) + Math.cos(x * .047) * 1.4, z0 - d]);
      }
    } else {
      for (const d of [2.6, 5, 10, 13]) row.push([x, hill(x, z0 + d), z0 + d]);
      for (let z = -56; z <= 92; z += 4) row.push([x, hill(x, z), z]);
      for (const z of [115, 155, 205, 300, 480, 630]) row.push([x, hill(x, z), z]);
    }
    return row;
  }
  for (const far of [false, true]) {
    let last;
    for (const x of xs) {
      const next = bankLine(x, far);
      if (last) {
        for (let j = 0; j < next.length - 1; j++) {
          const col = j === 0 ? 0x7b8774 : j === 1 ? 0xb8ac89 :
            far ? 0x668078 : 0x768558;
          const tint = colour(col, range(.91, 1.04));
          patch(last[j], next[j], next[j + 1], last[j + 1], tint);
        }
      }
      last = next;
    }
  }
  // Distant hills in two washes; keep the river open all the way to the horizon.
  for (let layer = 0; layer < 2; layer++) {
    let prev;
    const n = 112;
    for (let i = 0; i <= n; i++) {
      const a = (i % n) * TAU / n;
      const radius = 363 + layer * 128 + Math.cos(7 * a) * 28;
      const x = radius * Math.sin(a), z = radius * Math.cos(a);
      const y = 12 + layer * 18 + Math.sin(8 * a + layer) * 10 + Math.sin(17 * a) * 5 + 7 * Math.cos(5 * a);
      const cut = smooth(Math.abs(z + 154) / 148);
      const row = [[x * .7, -29, z * .7], [x, -27 + (y + 27) * cut, z], [x * 1.25, -30, z * 1.25]];
      if (prev) for (let j = 0; j < 2; j++) {
        patch(prev[j], row[j], row[j + 1], prev[j + 1],
          colour(layer ? 0x8da1a1 : 0x728b85, range(.91, 1.04)));
      }
      prev = row;
    }
  }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  ground.computeVertexNormals();
  const terrain = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  terrain.name = '蛇山 · 龟山';
  terrain.receiveShadow = true;
  world.add(terrain);

  // River colour is lit, so it follows the daylight rig without a special renderer.
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(1440, 200),
    new THREE.MeshPhongMaterial({ color: 0x558f97, specular: 0xb3ac85, shininess: 32 })
  );
  river.name = '长江';
  river.position.set(0, waterY, -154);
  river.rotation.x = -Math.PI / 2;
  river.receiveShadow = true;
  world.add(river);
  for (let i = 0; i < 570; i++) {
    const x = range(-350, 350), z = range(farBank(x) + 2, nearBank(x) - 2);
    const c = sample([0x82acaa, 0x719da0, 0x52878d, 0x4e8289, 0x85b5af]);
    box(x, waterY + .028, z, range(1.4, 10.4), .016, range(.09, .32), c, range(-.008, .008));
  }

  // Broken trail of warm glints opens up between the bridge and the tower.
  for (let i = 0; i < 95; i++) {
    box(range(-136, -78) + Math.sin(i) * 8, waterY + .056, range(-223, -88),
      range(.8, 5.6), .012, range(.1, .44), sample([0xc3c5a7, 0xb4c5ad, 0x8aaea3]));
  }

  function ferry(x, z, length, sail) {
    const y = waterY;
    box(x, y + .4, z, length, .9, length * .22, 0x475e63);
    box(x, y + .98, z, length * .92, .24, length * .24, 0x925239);
    box(x - length * .14, y + 1.61, z, length * .49, 1.06, length * .19, 0xe7d4ac);
    box(x - length * .14, y + 2.18, z, length * .54, .23, length * .23, 0x5e4841);
    for (const side of [-1, 1]) {
      box(x - length * .14, y + 1.7, z + side * length * .098, length * .42, .37, .03, 0x4e6868);
      box(x - length * .93, y + .088, z + side * length * .20, length * .76, .024, .31, 0xc8d4c4, -side * .22);
    }
    if (sail) {
      const u = x + length * .18;
      add('post', u, y + 4.7, z, .08, 8.8, .08, 0x674839);
      for (let i = 0; i < 5; i++) {
        const w = 4.4 - i * .46;
        box(u - w * .43, y + 3.11 + i * 1.17, z + .14, w, 1.15, .09, i % 2 ? 0xf1cc91 : 0xdeab76, .05, -.12, .13);
      }
    }
  }
  ferry(-159, -137, 18, true);
  ferry(58, -192, 14, true);
  ferry(114, -108, 17, false);
  ferry(-10, -121, 12, false);

  // Wuhan Yangtze River Bridge: eight intermediate piers, nine open truss bays.
  const start = -62, end = -246, dist = start - end;
  const bridgeX = z => -47 + (z - start) * .158;
  const deck = -5.4, truss = 5.75, line = 0x536d70, stone = 0xc9bb99;
  const bridgePoint = (z, side, height) => [bridgeX(z) + side * 4.8, height, z];
  for (const j of [0, 1]) {
    box(bridgeX(-154), deck - j * truss, -154, j ? 9.7 : 12.14, .7, dist * 1.013, j ? 0x676e68 : 0x878477, Math.atan(.158));
  }
  for (let i = 0; i < 10; i++) {
    const z = start - dist * i / 9, x = bridgeX(z);
    if (i > 0 && i < 9) {
      box(x, -17, z, 11.3, 11.8, 3.0, 0x969687, Math.atan(.158));
      box(x, -11.9, z, 12.3, 1.5, 4.3, 0xb4aca0, Math.atan(.158));
      box(x, waterY + .72, z, 13.5, 1.5, 4.6, 0x797f7b, Math.atan(.158));
    }
    if (i === 9) break;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const z0 = z - j * dist / 36, z1 = z0 - dist / 36;
        const a = bridgePoint(z0, side, deck), b = bridgePoint(z1, side, deck);
        const c = bridgePoint(z0, side, deck - truss), d = bridgePoint(z1, side, deck - truss);
        beam(a, c, .36, line);
        beam(j % 2 ? c : a, j % 2 ? b : d, .43, line);
        beam(a, b, .54, line); beam(c, d, .54, line);
        if (j % 2 === 0) {
          const xx = bridgeX(z0) + side * 5.6;
          add('post', xx, deck + 1.81, z0, .082, 3.36, .082, 0x555951);
          box(xx, deck + 3.54, z0, .32, .48, .32, 0xf6d396);
        }
      }
    }
  }
  for (const z of [start, end]) for (const sign of [-1, 1]) {
    const x = bridgeX(z) + sign * 8.1;
    box(x, -9, z, 5.8, 22, 6, stone);
    for (let n = 0; n < 3; n++) {
      box(x + sign * 2.91, -6, z + 1.5 * (n - 1), .085, 9.8, .59, 0x535852);
      box(x + (n - 1) * 1.5, -6, z + 3.02, .59, 9.8, .085, 0x515d5d);
    }
    box(x, 1.65, z, 6.66, .67, 6.66, stone);
    for (const [yy, r] of [[3.15, 5.25], [5, 4.5]]) {
      add('fan', x, yy, z, r, 2.15, r, 0x526c66, Math.PI / 4);
      box(x, yy - .51, z, 4.7, 1.2, 4.7, stone);
    }
    crown(x, 6.45, z, .45, .52, .45, 0x9a4031);
  }

  // Guishan television mast and a soft skyline on the opposite bank.
  const tx = -115, tz = -274;
  add('post', tx, 19, tz, 1.47, 64, 1.47, 0x9b9d94);
  for (const [y, r, h, c] of [[30, 5.8, 2, 0x89989a], [33, 7.2, 4, 0x596d74], [36, 5, 2.4, 0xb8b9a9], [42, 3.35, 1.5, 0xa4a996]]) {
    add('post', tx, y, tz, r, h, r, c);
  }
  for (let i = 0; i < 6; i++) add('post', tx, 49 + i * 3, tz, .52 - i * .066, 3.1, .52 - i * .066, i % 2 ? 0xc7c7b4 : 0xa95f4c);
  function city(x, z, h, w) {
    const c = sample([0x758989, 0x849997, 0x899a9a, 0x9fa9a3, 0xb3ad99, 0xa3a99f]);
    box(x, -21 + h * .5, z, w, h, w * .82, c);
    const bands = Math.floor(h / 4.2);
    for (let i = 0; i < bands; i++) {
      box(x, -19 + (i + .6) * 4, z, w + .16, 1.1, w * .82 + .16, colour(c, .68));
    }
    if (h > 39) box(x, h - 19.54, z, w * .66, 3, w * .58, c);
  }
  for (let i = 0; i < 58; i++) {
    const x = -395 + i * 13.8;
    if (x > -173 && x < -63) continue;
    city(x, range(-342, -285), range(21, 46) + 28 * Math.exp(-((x - 34) ** 2) / 3187), range(7.1, 12));
  }
  for (let i = 0; i < 40; i++) {
    city(-290 + i * 15.2, range(153, 221), range(21, 37), range(6.4, 13.1));
    if (i < 22) for (const s of [-1, 1]) city(s * range(172, 235), -44 + i * 11, range(21, 41), range(6.1, 11.6));
  }

  // Terrace: simple limestone paving and a clear axial approach.
  box(0, -.77, 0, 47, 1.5, 46, 0xb5aa91);
  box(0, -.165, 0, 46.3, .31, 45.4, 0xd5c7a8);
  for (let i = -7; i <= 7; i++) {
    for (const side of [-1, 1]) {
      box(i * 3, .007, side * 20.45, 2.97, .028, 4.13, colour(0xd6c7aa, range(.93, 1.04)));
      box(side * 20.45, .007, i * 2.37, 4.13, .028, 2.34, colour(0xd6c7aa, range(.93, 1.04)));
    }
  }
  function fence(x, z, r, n, step) {
    const a = Math.sin(r), b = Math.cos(r);
    for (let i = 0; i <= n; i++) {
      const xx = x + i * step * a, zz = z + i * step * b;
      box(xx, .70, zz, .36, 1.4, .36, 0xc5b896);
      box(xx, 1.37, zz, .48, .17, .48, 0xe1d4b5);
      add('boulder', xx, 1.57, zz, .17, .21, .17, 0xcaba93);
      if (i < n) {
        for (const y of [.29, 1.06]) box(xx + step * a / 2, y, zz + step * b / 2, .2, .15, step, 0xcac1a6, r);
      }
    }
  }
  for (const sign of [-1, 1]) {
    fence(sign * 22.3, -22, 0, 16, 2.75);
    fence(sign * 6, 22, sign * Math.PI / 2, 6, 2.7);
  }
  fence(-22, -22, Math.PI / 2, 16, 2.75);
  for (let i = 0; i < 56; i++) {
    const z = 23 + (i + .5) * 38 / 56, y = -.28 - i * 15.5 / 56;
    box(0, y - .44, z, 12, .88, .69, i % 2 ? 0xc0b29a : 0xc9bfa7);
    for (const s of [-1, 1]) {
      const x = 5.63 * s;
      if (i % 4 === 0) {
        box(x, y + .37, z, .48, 1.55, .5, 0xd0c2aa);
        box(x, y + 1.21, z, .61, .20, .64, 0xdacdb6);
        beam([x, y + .90, z], [x, y - .206, z + 2.715], .22, 0xcab998);
      }
      if (i % 12 === 0) {
        const lx = 7.36 * s;
        add('post', lx, y + 1.04, z, .136, 4.45, .136, 0x593a28);
        box(lx, y + 3.38, z, .93, 1.22, .93, 0xc3562e);
        add('fan', lx, y + 4.29, z, 1.04, .72, 1.04, 0x414e44, Math.PI / 4);
        box(lx, y + 2.72, z, 1.08, .16, 1.08, 0x523826);
      }
    }
  }

  function tree(x, y, z, h, gold, near) {
    const radius = h * (gold ? .31 : .40);
    const col = gold ? sample([0xd79439, 0xd6a544, 0xca7539, 0xddae4a]) :
      sample([0x3d694c, 0x4f774e, 0x345c4b, 0x527752, 0x647f4a]);
    const form = near ? 'canopy' : 'boulder';
    add(near ? 'post' : 'block', x, y + h * .28, z, h * .032, h * .69, h * .032, 0x564334);
    add(form, x, y + h * .69, z, radius, h * (gold ? .41 : .275), radius, colour(col, .9), range(0, TAU));
    for (let j = 0; j < (near ? 4 : 1); j++) {
      const a = j * 2.39 + range(-.34, .34);
      const d = radius * range(.35, .95);
      const cx = x + d * Math.cos(a), cz = z + d * Math.sin(a);
      const cy = y + h * (.52 + j * .10);
      if (near) beam([x, y + h * .31, z], [cx, cy, cz], h * .028, 0x5d4938);
      add(form, cx, cy, cz, radius * .79, h * (gold ? .25 : .165), radius * .7,
        colour(col, range(.91, 1.14) + j * .06), a);
    }
  }
  for (let i = 0; i < 620; i++) {
    const x = range(-133, 133), z = range(-62, 122);
    if ((Math.abs(x) < 27 && Math.abs(z) < 27) || (Math.abs(x) < 12 && z > 13) ||
       (Math.abs(x + 47) < 10 && z < -49)) continue;
    const near = Math.hypot(x, z) < 58;
    const h = range(3.9, 9.4) * (near ? .84 : 1.25);
    tree(x, hill(x, z) - .5, z, h, random() < .22, near);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = side * range(11.8, 14.5), z = 27 + i * 5.25;
      tree(x, hill(x, z) - .6, z, range(4.6, 7.1), i % 3 === 0, true);
    }
    for (let i = 0; i < 27; i++) {
      const z = range(-22, 20), x = side * range(23.4, 27);
      add('boulder', x, hill(x, z), z, range(.9, 2.3), range(.6, 1.7), range(1, 2.1), sample([0x819074, 0x989478, 0x808b74]));
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = range(-320, 320), z = farBank(x) - range(11, 37);
    const y = -19.7 + 18 * Math.exp(-(((x + 108) / 55) ** 2 + ((z + 276) / 28) ** 2));
    tree(x, y - .9, z, range(6, 10), false, false);
  }
  // One draw call per instanced primitive, rather than one per leaf, railing or bay.
  const material = new THREE.MeshLambertMaterial();
  for (const [form, transforms] of batches) {
    const mesh = new THREE.InstancedMesh(meshes[form], material, transforms.length);
    transforms.forEach(([mat, c], i) => { mesh.setMatrixAt(i, mat); mesh.setColorAt(i, c); });
    mesh.name = '江岸 · ' + form;
    mesh.receiveShadow = true;
    mesh.castShadow = form === 'canopy';
    mesh.computeBoundingSphere();
    world.add(mesh);
  }
  return world;
}
