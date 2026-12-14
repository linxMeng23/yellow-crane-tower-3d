import * as THREE from 'three';

// Public flight: keep the walking surface in sync with the footfalls in people.js.
const count = 56, tread = 38 / count, rise = 15.5 / count;
const top = 23, end = top + count * tread;
const level = i => -.28 - i * rise;
const slope = z => level((z - top) / tread - .5);

// One static mesh for the entire approach. Cut the stone and its joints into
// the surface itself: no overlapping planes, line primitives or texture maps.
export function createApproach() {
  const positions = [], colors = [], indices = [];
  const stone = new THREE.Color(0xd4c7af), joint = new THREE.Color(0x958a74);
  const trim = new THREE.Color(0xe5d6b9), wood = new THREE.Color(0x673c2a);
  const red = new THREE.Color(0xec6530), gold = new THREE.Color(0xe5ab58);
  const tile = new THREE.Color(0x405653);
  function face(a, b, c, d, color, s = 1, t = s, u = t, v = s) {
    const i = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    for (const f of [s, t, u, v]) colors.push(color.r * f, color.g * f, color.b * f);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // [depth, height, light] in the tread cross section. The back darkens
  // under the preceding stone; a small two-cut bevel catches the sky.
  const profile = [
    [0, 0, .63], [.13, 0, .98], [tread - .042, 0, 1],
    [tread - .013, -.009, 1.09], [tread, -.033, 1.11],
    [tread, -.088, 1.07], [tread, -.111, .79], [tread, -rise, .68]
  ];
  const axis = 5.63, edge = axis - .32;
  for (let i = 0; i < count; i++) {
    const y = level(i), z = top + i * tread;
    function slab(left, right, color, tone) {
      const west = left === -edge ? tone * .57 : tone;
      const east = right === edge ? tone * .57 : tone;
      for (let k = 1; k < profile.length; k++) {
        const [a, h, l] = profile[k - 1], [b, j, m] = profile[k];
        face([left, y + h, z + a], [left, y + j, z + b],
          [right, y + j, z + b], [right, y + h, z + a], color, west * l, west * m, east * m, east * l);
      }
    }
    // Vary the bond and grain without consuming the landscape random stream.
    const n = i % 2 ? 7 : 8;
    let x = -edge;
    for (let k = 1; k <= n; k++) {
      const right = k === n ? edge : (k - n / 2) * 1.49 + .1 * Math.sin(6.7 * k + i * 43);
      slab(x, right, stone, .98 + .074 * Math.sin(i * 19.7 + k * 7.92));
      if (k < n) slab(right, right + .018, joint, .98);
      x = right + .018;
    }
  }
  // Close the last riser where the flight meets the hillside.
  face([-edge, level(count), end], [-edge, level(count) - 1.25, end],
    [edge, level(count) - 1.25, end], [edge, level(count), end], joint);

  // An eight-sided turned profile. Wide flats give a clipped square shaft;
  // narrower flats transition into the lotus-bud crown and lantern collars.
  function turned(x, y, z, rings) {
    let previous;
    for (const [h, r, color, shade = 1, corner = .414] of rings) {
      const a = r * corner;
      const ring = [[r, -a], [r, a], [a, r], [-a, r], [-r, a], [-r, -a], [-a, -r], [a, -r]]
        .map(([u, v]) => [x + u, y + h, z + v]);
      if (previous) for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        face(previous[i], ring[i], ring[j], previous[j], color, shade);
      }
      previous = ring;
    }
    // Top cap in three strips, wound toward the sky.
    const [, , cap] = rings.at(-1);
    for (let i = 0; i < 3; i++)
      face(previous[i], previous[7 - i], previous[6 - i], previous[i + 1], cap);
  }
  for (const side of [-1, 1]) {
    const x = axis * side;
    // Sloping curb and handrail follow the same pitch without gaps at posts.
    function coping(z0, z1, section) {
      const at = ([u, h], z) => [x + u, slope(z) + h, z];
      for (let i = 0; i < section.length; i++) {
        const a = section[i], b = section[(i + 1) % section.length];
        face(at(a, z0), at(a, z1), at(b, z1), at(b, z0), b[2], b[3]);
      }
      // The uphill end abuts the terrace; seal the exposed downhill curb.
      if (z1 === end) {
        const cap = section.map(point => at(point, z1));
        for (let i = 0, j = cap.length - 1; i + 1 < j; i++, j--)
          face(cap[i], cap[j], cap[j - 1], cap[i + 1], stone, .79);
      }
    }
    coping(top, end, [
      [-.32, -1.25, joint], [-.32, .145, stone, .76], [-.37, .175, joint],
      [-.37, .235, stone], [-.325, .27, trim], [.325, .27, stone],
      [.37, .235, trim], [.37, .175, stone], [.32, .145, joint], [.32, -1.25, stone, .76]
    ]);
    const first = top + .32, last = end - .32;
    coping(first, last, [
      [-.098, .87, joint], [-.135, .935, stone, .77], [-.135, 1.02, stone],
      [-.086, 1.066, trim], [.086, 1.066, trim], [.135, 1.02, trim],
      [.135, .935, stone], [.098, .87, stone, .77]
    ]);
    const bay = (last - first) / 14;
    for (let i = 0; i <= 14; i++) {
      const z = first + i * bay;
      turned(x, slope(z), z, [
        [.12, .268, stone, 1, .77], [.36, .268, stone, .88, .77],
        [.435, .184, trim, 1, .78], [1.08, .184, stone, .94, .78],
        [1.15, .254, stone, .8, .73], [1.213, .254, trim, 1, .73],
        [1.28, .145, stone], [1.32, .116, joint],
        [1.41, .17, stone], [1.51, .143, trim], [1.655, .018, trim]
      ]);
      if (i === 14) break;
      for (let k = 1; k <= 3; k++) {
        const p = z + k * bay / 4;
        turned(x, slope(p), p, [
          [.2, .129, stone], [.37, .129, stone, .87], [.474, .072, trim],
          [.696, .072, stone], [.795, .13, stone, .86], [.954, .13, stone]
        ]);
      }
    }
    // Warm octagonal lanterns, with a flared tile hood and brass rings.
    for (let i = 0; i < count; i += 12) {
      const z = top + (i + .5) * tread;
      turned(7.36 * side, level(i), z, [
        [-1.7, .235, wood], [.19, .235, joint], [.32, .114, stone], [2.45, .114, wood],
        [2.52, .18, gold], [2.68, .51, wood], [2.77, .51, wood], [2.81, .356, gold],
        [2.96, .45, red, 1.35], [2.99, .453, gold], [3.37, .461, red, 2.24],
        [3.73, .453, red, 2.24], [3.76, .45, gold], [3.9, .356, red, 1.35],
        [3.96, .48, gold], [4.035, .7, wood], [4.105, .72, tile],
        [4.16, .49, tile], [4.42, .13, tile], [4.51, .116, gold], [4.646, .017, gold]
      ]);
      for (let j = 0; j < 8; j++) {
        const angle = Math.PI * (j + .5) / 4;
        const point = (delta, h) => [7.36 * side + .511 * Math.cos(angle + delta),
          level(i) + h, z + .511 * Math.sin(angle + delta)];
        face(point(-.038, 2.962), point(-.038, 3.76), point(.038, 3.76), point(.038, 2.962), wood);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = '登楼石阶';
  mesh.receiveShadow = true;
  return mesh;
}
