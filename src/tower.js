/**
 * An architectural interpretation of the 1985 Wuhan tower, not a survey.
 * Each stepped quarter of the roof has three independent rising corners.
 * +Y is up. The main stair and the 黄鹤楼 plaque face +Z.
 */
import * as THREE from 'three';

const PAINT = {
  vermilion: 0xa43f29, lacquer: 0x6c281d, red: 0xc94a27, wood: 0x51261c,
  ink: 0x1e3236, teal: 0x235858, jade: 0x4f8276, gold: 0xe6aa50,
  yellow: 0xf0b94d, clay: 0xc67822, brass: 0xf3c863,
  ash: 0x9b917f, stone: 0xc6b99e, pale: 0xe1d4b6,
  paper: 0xe2b976, bronze: 0x70412b,
};
const { PI, cos } = Math;
const quarter = PI / 2;

// Side coordinates: position along the side, elevation, outward distance.
function side(i, x, y, z) {
  switch (i % 4) {
    case 0: return [x, y, z];
    case 1: return [z, y, -x];
    case 2: return [-x, y, -z];
    default: return [-z, y, x];
  }
}

function buildPlaque(label, sideIndex, y, z, width, height) {
  // A canvas is just a locally rasterised typographic texture. Geometry-only
  // environments (e.g. Node or a DOM-less smoke test) still get the gilt frames.
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#172525';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.strokeStyle = '#d7a655';
  ctx.lineWidth = 6;
  ctx.strokeRect(13, 13, 998, 294);
  ctx.strokeRect(27, 27, 970, 266);
  ctx.fillStyle = '#f7d77a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 213px "STKaiti","KaiTi","Noto Serif CJK SC","Songti SC",serif';
  const chars = [...label];
  chars.forEach((ch, i) => ctx.fillText(ch, 66 + (i + .5) * 892 / chars.length, 165));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map })
  );
  plaque.name = label;
  plaque.position.set(...side(sideIndex, 0, y, z));
  plaque.rotation.y = sideIndex * quarter;
  return plaque;
}

// One repeating tile bay. Three bands share the same draw call: overlapping
// barrel tiles, painted soffit rafters, and a round tile end above a jade lip.
// Mip levels let the ribs fade together in the distance instead of shimmering.
function glazeAtlas() {
  const width = 64, height = 512;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x + .5) / width - .5;
      const v = (y + .5) / height;
      let rgb;
      if (v < .5) {
        const rib = Math.abs(u) < .18;
        const row = (v * 40 + (rib ? .35 : 0)) % 1;
        const lap = row < .09 ? .68 : row < .18 ? 1.04 : 1 - .13 * row;
        const roll = rib ? .74 + .33 * cos((u + .05) * 11) :
          .83 - .14 * cos((Math.abs(u) - .18) * 10);
        const l = lap * roll;
        rgb = [Math.min(255, 266 * l), 188 * l, 74 * l];
      } else if (v < .75) {
        const bay = Math.abs(u);
        const beam = v < .537 || (v > .594 && v < .607);
        rgb = beam ? (v < .515 || bay > .42 ? [220, 159, 82] : [73, 155, 139]) :
          bay < .21 ? [207, 93, 52] : bay < .29 ? [125, 55, 35] : [165, 73, 42];
      } else {
        const t = (v - .75) * 4;
        const r = Math.hypot(u, t - .306);
        rgb = t > .64 ? (t > .9 ? [244, 186, 99] : [49, 108, 102]) :
          r < .09 || (r > .17 && r < .25) ? [255, 208, 105] :
          r < .28 ? [163, 89, 37] : [225, 143, 49];
      }
      pixels.set([...rgb, 255], (y * width + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function createTower() {
  const group = new THREE.Group();
  group.name = '黄鹤楼 · 蛇山';
  const c = PAINT;
  const tmp = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const batches = new Map();
  const roofPos = [], roofUV = [], roofIndices = [];
  const colorCache = new Map();
  function linear(color) {
    if (!colorCache.has(color)) colorCache.set(color, new THREE.Color(color));
    return colorCache.get(color);
  }
  function batch(kind, color) {
    let b = batches.get(kind);
    if (!b) {
      b = [];
      batches.set(kind, b);
    }
    tmp.updateMatrix();
    b.push([tmp.matrix.clone(), linear(color)]);
  }
  function box(i, x, y, z, w, h, d, color) {
    tmp.position.set(...side(i, x, y, z));
    tmp.rotation.set(0, i * quarter, 0);
    tmp.scale.set(w, h, d);
    batch('timber', color);
  }
  function column(x, y, z, radius, h, color, kind = 'post') {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(radius, h, radius);
    batch(kind, color);
  }
  function beam(a, b, r, color, kind = 'edge') {
    const u = new THREE.Vector3(...a);
    const v = new THREE.Vector3(...b);
    const delta = v.clone().sub(u);
    const len = delta.length();
    if (len < .00001) return;
    tmp.position.copy(u).lerp(v, .5);
    tmp.scale.set(r, len + r * .38, r);
    tmp.quaternion.setFromUnitVectors(up, delta.normalize());
    batch(kind, color);
  }

  // Stone plinth, stepped forecourt, flanking balustrades and stone stair cheeks.
  box(0, 0, .30, 0, 34.2, .60, 34.2, c.ash);
  box(0, 0, .64, 0, 34.5, .15, 34.5, c.pale);
  box(0, 0, 1.18, 0, 32.4, .94, 32.4, c.stone);
  box(0, 0, 1.67, 0, 32.8, .22, 32.8, c.pale);
  box(0, 0, 1.90, 0, 31.9, .27, 31.9, c.stone);
  box(0, 0, 2.06, 0, 32.1, .12, 32.1, c.pale);
  for (let i = 0; i < 4; i++) {
    const front = i === 0;
    const n = front ? 14 : 12;
    const run = front ? 6.0 : 4.75;
    const w = front ? 9.4 : 6.8;
    for (let k = 0; k < n; k++) {
      const h = (n - k) * 2.12 / n;
      const z = 15.95 + (k + .5) * run / n;
      box(i, 0, (h - .046) / 2, z, w, h - .046, run / n, c.stone);
      // Slightly projecting limestone treads with staggered joints.
      const blocks = front ? 5 : 4;
      for (let s = 0; s < blocks; s++) {
        const shift = k % 2 ? .32 : 0;
        const left = (s === 0 ? 0 : s + shift) / blocks - .5;
        const right = (s + 1 === blocks ? blocks : s + 1 + shift) / blocks - .5;
        box(i, (left + right) * w / 2, h - .023, z + .013,
          (right - left) * w - .011, .046, run / n + .026, (k + s) % 3 ? c.pale : 0xdaceb0);
      }
    }
    for (const dir of [-1, 1]) {
      for (let k = 0; k <= 3; k++) {
        const v = k / 3;
        const cap = 2.94 - 2.10 * v;
        const h = Math.min(1.08, cap);
        const x = dir * w / 2, z = 16 + v * run;
        box(i, x, cap - h / 2, z, .255, h, .255, c.stone);
        box(i, x, cap, z, .36, .105, .36, c.pale);
        const [px, , pz] = side(i, x, cap, z);
        column(px, cap + .125, pz, .14, .17, c.pale, 'bell');
        column(px, cap + .23, pz, .065, .145, c.pale, 'tip');
      }
      for (const h of [2.18, 2.76]) {
        beam(side(i, dir * w / 2, h, 16), side(i, dir * w / 2, h - 2.10, 16 + run), .083, c.pale);
      }
      const x0 = w / 2 + .1;
      for (let k = 0; k <= 6; k++) {
        const x = dir * (x0 + (15.7 - x0) * k / 6);
        box(i, x, 2.57, 15.70, .23, .94, .23, c.stone);
        box(i, x, 3.05, 15.70, .34, .12, .34, c.pale);
      }
      for (const h of [2.34, 2.88]) box(i, dir * (15.7 + x0) / 2, h, 15.70, 15.7 - x0, .13, .15, c.pale);
    }
  }

  // The last point of each quarter meets the first of the next. Three outer
  // corners per quarter give the characteristic sixty upturned tips.
  const outline = [
    [-.456, 1, 1], [.456, 1, 1],
    [.456, .816, 0], [.816, .816, 1], [.816, .456, 0], [1, .456, 1],
  ];
  function roof(radius, floor, root, crown, top) {
    const boost = top ? 1.74 : 1.5;
    const depth = top ? 12 : 7;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < outline.length - 1; j++) {
        const a = outline[j], b = outline[j + 1];
        const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const samples = Math.ceil(span * 33);
        // Keep the bay width near 26 cm, including on the shorter side returns.
        const bays = Math.round(span * radius / .26);
        const tip = (x, v, below = 0) => {
          const px = a[0] + (b[0] - a[0]) * x;
          const pz = a[1] + (b[1] - a[1]) * x;
          const power = j === 0 ? 4.9 : 2.45;
          const rise = a[2] * (1 - x) ** power + b[2] * x ** power;
          const curl = rise * (1 - v) ** 2;
          const k = radius * (1 - v) + root * v + .28 * curl;
          const arc = (crown - floor) * (.22 * v + .78 * v * v);
          const y = floor + arc + boost * curl - below;
          return side(i, px * k, y, pz * k);
        };
        // Share vertices for continuous normals within a sweep, not across a
        // hip or a fascia crease. Every adjoining edge samples the same curve.
        function strip(rows, uv0, uv1, point, reverse = false) {
          const start = roofPos.length / 3;
          for (let k = 0; k <= rows; k++) {
            const v = k / rows;
            for (let u = 0; u <= samples; u++) {
              const x = u / samples;
              roofPos.push(...point(x, v));
              roofUV.push(bays * x, uv0 + (uv1 - uv0) * v);
              if (k === rows || u === samples) continue;
              const p = start + k * (samples + 1) + u;
              const q = p + samples + 1;
              if (reverse) roofIndices.push(p, q, q + 1, p, q + 1, p + 1);
              else roofIndices.push(p, p + 1, q + 1, p, q + 1, q);
            }
          }
        }
        strip(depth, .003, top ? .497 : .309, tip);
        strip(Math.ceil(depth / 2), .503, .747, (x, v) => tip(x, v, .29), true);
        strip(1, .753, .997, (x, v) => tip(x, 0, .29 * v), true);

        if (a[2]) {
          for (let k = 0; k < depth; k++) {
            beam(tip(0, k / depth, -.068), tip(0, (k + 1) / depth, -.068),
              top ? .106 : .09, c.brass);
          }
          // Curl the ridge into a tapered, gilded hook instead of a straight peg.
          const [x, y, z] = tip(0, 0);
          const distance = Math.hypot(x, z);
          let prev = [x, y + .063, z];
          for (let n = 1; n <= 5; n++) {
            const t = n / 5, r = 1 + (.91 * t - .41 * t ** 3) / distance;
            const next = [x * r, y + .063 + t * (.28 + .69 * t), z * r];
            beam(prev, next, .126 - .084 * t, n < 4 ? c.clay : c.yellow);
            prev = next;
          }
          column(x, y - .47, z, .021, .65, c.bronze, 'edge');
          column(x, y - .88, z, .127, .23, c.gold, 'bell');
          column(x, y - 1.08, z, .031, .19, c.brass, 'edge');
        }
      }
    }
  }

  function gallery(i, level, base, wall, r, lintel) {
    const width = r * 1.57;
    const ht = lintel - base;
    const stone = level === 0;
    const panels = level > 2 ? 5 : 7;
    const step = width / panels;
    for (let k = 0; k < panels; k++) {
      const x = (k - (panels - 1) / 2) * step;
      const door = k === Math.floor(panels / 2);
      box(i, x, base + ht * .51, wall, step * .92, ht * .85, .14, c.wood);
      box(i, x, base + ht * .597, wall + .09, step * .84, ht * .52, .065, door ? c.ink : c.paper);
      box(i, x, base + ht * .192, wall + .09, step * .79, ht * .245, .055, c.lacquer);
      for (let p = -2; p <= 2; p++) {
        box(i, x + p * step * .165, base + ht * .60, wall + .15, .055, ht * .57, .08, c.wood);
      }
      for (const v of [.32, .46, .71, .87]) box(i, x, base + ht * v, wall + .158, step * .88, .075, .065, c.wood);
      // Narrow transoms and a recessed lower panel keep the long rows of
      // windows legible on the low-angle approach.
      for (const v of [.423, .745]) box(i, x, base + ht * v, wall + .15, step * .85, .038, .052, c.wood);
      for (const v of [.13, .263]) box(i, x, base + ht * v, wall + .126, step * .61, .041, .045, c.vermilion);
      if (door) {
        box(i, x, base + ht * .43, wall + .18, .10, ht * .84, .13, c.red);
        for (const d of [-1, 1]) {
          box(i, x + d * .18, base + ht * .38, wall + .23, .09, .45, .12, c.gold);
          box(i, x + d * step * .425, base + ht * .43, wall + .18, .083, ht * .84, .13, c.red);
        }
      }
    }
    const front = r * .98;
    box(i, 0, lintel - .52, front, width + 1.15, .41, .46, c.teal);
    box(i, 0, lintel - .81, front, width + .84, .15, .51, c.gold);
    box(i, 0, lintel - 1.01, front, width + .74, .23, .41, c.vermilion);
    box(i, 0, lintel - .14, front, width + 1.52, .32, .61, c.wood);
    for (let k = 0; k <= panels; k++) {
      const x = (k - panels / 2) * step;
      const [px, , pz] = side(i, x, base, front);
      const rad = level === 0 ? .31 : .235;
      column(px, base + ht / 2, pz, rad, ht - .04, c.vermilion);
      column(px, base + .19, pz, rad + .12, .34, c.ash);
      column(px, base + .39, pz, rad + .07, .12, c.pale);
      column(px, lintel - 1.26, pz, rad + .035, .1, c.gold);
      // Layered brackets reaching out beneath the deep eaves.
      box(i, x, lintel - 1.1, front, rad * 3.6, .24, .77, c.jade);
      box(i, x, lintel - .83, front + .29, .40, .27, 1.48, c.lacquer);
      box(i, x, lintel - .56, front + .39, 1.27, .25, .61, c.jade);
      box(i, x, lintel - .31, front + .63, .38, .23, 1.87, c.red);
      box(i, x, lintel - .31, front + 1.56, .26, .19, .10, c.gold);
      for (const d of [-1, 1]) {
        beam(side(i, x, lintel - 1.2, front + .18),
          side(i, x + d * .63, lintel - .61, front + .62), .08, c.jade);
      }
    }
    if (!stone) {
      const postCount = 12;
      const z = r + .46;
      for (const height of [.27, .77, 1.11]) {
        box(i, 0, base + height, z, 2 * z, .105, .105, height === 1.11 ? c.gold : c.vermilion);
      }
      for (let k = 0; k < postCount; k++) {
        const x = (k / postCount * 2 - 1) * z;
        box(i, x, base + .61, z, .125, 1.23, .125, c.red);
        box(i, x, base + 1.24, z, .16, .08, .16, c.gold);
        const delta = z / postCount;
        beam(side(i, x, base + .30, z), side(i, x + delta, base + .77, z), .039, c.lacquer);
        beam(side(i, x + delta, base + .77, z), side(i, x + 2 * delta, base + .30, z), .039, c.lacquer);
      }
    }
  }

  // Eave heights and setbacks tuned for the riverside silhouette.
  const floors = [2.12, 10.85, 18.34, 25.66, 32.91];
  const eaves = [8.55, 16.21, 23.62, 30.83, 39.25];
  const radii = [16.65, 14.77, 13.27, 11.99, 10.98];
  const galleries = [12.65, 10.9, 9.66, 8.65, 7.42];
  const labels = ['黄鹤楼', '南维高拱', '楚天极目', '北斗平临'];
  for (let level = 0; level < 5; level++) {
    const base = floors[level], height = eaves[level] - base;
    const radius = radii[level], r = galleries[level];
    const wall = r * .787;
    const top = level === 4;
    const crown = top ? 47.16 : floors[level + 1] + .16;
    const inner = top ? .10 : galleries[level + 1] * .92;
    if (level !== 0) {
      box(0, 0, base - .26, 0, 2 * r + .88, .49, 2 * r + .88, c.vermilion);
      box(0, 0, base - .033, 0, 2 * r + 1.13, .135, 2 * r + 1.13, c.gold);
    }
    box(0, 0, base + height / 2, 0, 2 * wall, height, 2 * wall, c.lacquer);
    // A recessed attic closes the sightline behind the flared corner joins.
    if (!top) box(0, 0, eaves[level] + (crown - eaves[level]) / 2 - .1, 0,
                  2 * inner, crown - eaves[level] + .2, 2 * inner, c.wood);
    for (let i = 0; i < 4; i++) {
      gallery(i, level, base, wall, r, eaves[level]);
      if (top) {
        const plaqueY = eaves[level] - 1.87;
        const w = 6.3, h = 2.23;
        box(i, 0, plaqueY, r + .70, w + .27, h + .27, .28, c.gold);
        box(i, 0, plaqueY, r + .87, w + .09, h + .09, .09, c.ink);
        const plaque = buildPlaque(labels[i], i, plaqueY, r + .924, w, h);
        if (plaque) group.add(plaque);
      }
    }
    roof(radius, eaves[level], inner, crown, top);
  }

  // Bronze-gilt summit: stacked plates, a pear-shaped jewel, a pointed staff.
  column(0, 47.18, 0, .91, .47, c.bronze);
  column(0, 47.49, 0, .81, .23, c.brass);
  column(0, 47.91, 0, .65, .75, c.gold, 'bell');
  column(0, 48.38, 0, .71, .21, c.brass);
  column(0, 48.82, 0, .44, .91, c.gold, 'jewel');
  column(0, 49.44, 0, .23, .64, c.bronze);
  column(0, 49.86, 0, .32, .57, c.brass, 'jewel');
  column(0, 50.71, 0, .14, 1.38, c.gold, 'tip');

  const shapes = {
    timber: () => new THREE.BoxGeometry(),
    post: () => new THREE.CylinderGeometry(1, 1, 1, 12),
    edge: () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true),
    bell: () => new THREE.CylinderGeometry(.45, 1, 1, 10),
    jewel: () => new THREE.SphereGeometry(1, 12, 7).scale(1, .5, 1),
    tip: () => new THREE.ConeGeometry(1, 1, 10),
  };
  const finish = new THREE.MeshStandardMaterial({ roughness: .79, metalness: .06 });
  for (const [kind, entries] of batches) {
    const mesh = new THREE.InstancedMesh(shapes[kind](), finish, entries.length);
    entries.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.name = 'tower-' + kind;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3));
  surface.setAttribute('uv', new THREE.Float32BufferAttribute(roofUV, 2));
  surface.setIndex(roofIndices);
  surface.computeVertexNormals();
  const tiles = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    map: glazeAtlas(), roughness: .51, metalness: .075,
  }));
  tiles.name = 'tower-glazed-tiles';
  tiles.castShadow = tiles.receiveShadow = true;
  group.add(tiles);
  group.userData.architecture = { levels: 5, eaveTips: 60, decorativeReconstruction: true };
  return group;
}
