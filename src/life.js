import * as THREE from 'three';

// Cranes face +X, with the span along Z. Their bodies share one instance
// batch; all twelve flexing wings share one indexed, dynamic surface.
const ink = 0x18283a, slate = 0x35485a;
const pearl = 0xfff9e8, silver = 0xd3deda;

function surface(points, colors, indices) {
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

function craneBody() {
  const points = [], colors = [], indices = [];
  const tint = new THREE.Color();
  // Smooth, tapered sections along the spine. The neck has a white nape
  // and ink throat; the head's red cap is visible even from above.
  function loft(rings, color, side = 0, segments = 10, nape = false) {
    let previous;
    for (const [x, y, ry, rz] of rings) {
      const rim = [];
      for (let j = 0; j < (ry || rz ? segments : 1); j++) {
        const a = j * 2 * Math.PI / segments;
        rim.push(points.length / 3);
        points.push(x, y + Math.cos(a) * ry, side + Math.sin(a) * rz);
        tint.setHex(nape && Math.cos(a) > .25 ? pearl : color);
        colors.push(tint.r, tint.g, tint.b);
      }
      if (previous) {
        for (let j = 0; j < segments; j++) {
          const k = (j + 1) % segments;
          if (previous.length > 1) indices.push(previous[j], previous[k], rim[k] ?? rim[0]);
          if (rim.length > 1) indices.push(previous[j] ?? previous[0], rim[k], rim[j]);
        }
      }
      previous = rim;
    }
  }
  loft([[-1.29, .06, 0, 0], [-.82, .08, .12, .2], [-.52, .055, .23, .31],
    [-.14, .012, .29, .35], [.21, 0, .27, .28], [.48, .02, .19, .165],
    [.71, .08, 0, 0]], pearl, 0, 14);
  loft([[.35, .03, 0, 0], [.52, .04, .146, .145], [.77, .067, .105, .11],
    [1, .155, .092, .097], [1.29, .246, .088, .092], [1.56, .282, .103, .104],
    [1.78, .266, 0, 0]], ink, 0, 12, true);
  loft([[1.44, .265, 0, 0], [1.58, .288, .124, .123], [1.72, .27, .155, .14],
    [1.84, .253, .128, .12], [1.96, .238, .071, .073], [2.04, .22, 0, 0]], ink);
  loft([[1.53, .356, 0, 0], [1.64, .379, .063, .113], [1.75, .382, .07, .113],
    [1.87, .344, 0, 0]], 0xdf3529);
  loft([[1.86, .245, .076, .076], [2.03, .223, .058, .056],
    [2.65, .143, 0, 0]], 0xd8a352);
  for (const s of [-1, 1]) {
    loft([[1.74, .287, 0, 0], [1.78, .29, .032, .019], [1.812, .287, 0, 0]],
      0xf1cd80, .124*s, 6);
    loft([[-1.18, -.014, 0, 0], [-.97, .02, .063, .106],
      [-.55, .049, .11, .123], [-.36, .08, 0, 0]], silver, .134*s, 7);
    loft([[-2.39, -.154, 0, 0], [-2.19, -.138, .037, .039],
      [-1.92, -.14, .024, .024], [-1.43, -.12, .031, .033],
      [-.75, -.11, .045, .041], [-.41, -.066, .058, .05]], ink, .076*s, 6);
  }
  return surface(points, colors, indices);
}

// Each wing is built in its spread pose. Strips are ordered from front to
// back and run outwards; each feather keeps a rounded shoulder and a slim tip.
function wingTemplate() {
  const points = [], colors = [], indices = [];
  const tint = new THREE.Color();
  function strip(rows, color) {
    let previous;
    for (const row of rows) {
      const start = points.length;
      for (let i = 0; i < row.length; i++) {
        points.push(row[i]);
        tint.setHex(color);
        colors.push(tint.r, tint.g, tint.b);
        if (previous !== undefined && i > 0) {
          indices.push(previous+i-1, previous+i, start+i, previous+i-1, start+i, start+i-1);
        }
      }
      previous = start;
    }
  }
  // Curved white shoulder and coverts. Vary the chord and the height of
  // the ridge instead of modelling the entire wing as a hinged rectangle.
  const ribs = [
    [.09, .33, -.65, .11], [.43, .39, -.78, .15], [.78, .38, -.80, .16],
    [1.15, .41, -.77, .15], [1.51, .51, -.68, .13], [1.88, .56, -.56, .12],
    [2.22, .48, -.46, .087], [2.50, .39, -.28, .057], [2.68, .26, -.1, .031],
    [2.81, .12, .036, .007],
  ];
  strip(ribs.map(([z, front, back, y]) => [
    [front, y*.55, z], [front*.72 + back*.28, y, z], [back*.63 + front*.37, y*.68, z],
    [back, -.018, z],
  ]), pearl);
  // A blade is a shallow arch. Its width is measured across its own axis,
  // so the last few primaries split like fingers rather than saw teeth.
  function feather(x, z, tx, tz, width, color, drop, spread = 0) {
    const dx = tx-x, dz = tz-z;
    const scale = width / Math.hypot(dx, dz);
    strip([[0, .72], [.4, 1], [.78, .68], [.94, .35], [1, .04]].map(([u, w]) =>
      [1, 0, -1].map(k => [
        x + dx*u + dz*scale*w*k,
        -.04 - drop*u*u + (1-Math.abs(k))*.019,
        z + dz*u - dx*scale*w*k, spread*u*u,
      ])), color);
  }
  for (let j = 0; j < 11; j++) {
    const u = j / 10;
    feather(-.49 + .28*u*u, .31+1.7*u, -1.13-.071*Math.sin(u*Math.PI)+.18*u*u,
      .25+1.99*u, .155, j%2 ? ink : slate, .044);
  }
  const tips = [
    [-.96, 2.46], [-.92, 2.68], [-.83, 2.91], [-.71, 3.12], [-.55, 3.31],
    [-.36, 3.46], [-.14, 3.53], [.079, 3.46], [.265, 3.29], [.403, 3.04],
  ];
  tips.forEach(([x,z], i) => {
    const u = i / (tips.length-1);
    feather(-.28+.66*u, 1.97+.27*u, x, z, .129, i%2 ? ink : slate, .097, u-.5);
  });
  return { points, colors, indices };
}

const span = 3.6;
const sections = 16;
const stride = span / sections;
function flightSurfaces(material, count) {
  const template = wingTemplate();
  const colors = [], indices = [];
  for (let n = 0; n < count*2; n++) {
    const offset = colors.length / 3;
    colors.push(...template.colors);
    for (const i of template.indices) indices.push(offset+i);
  }
  const geom = surface(new Float32Array(colors.length), colors, indices);
  const mesh = new THREE.Mesh(geom, material);
  mesh.name = '舒翼';
  mesh.frustumCulled = false;
  const positions = geom.attributes.position.setUsage(THREE.DynamicDrawUsage);
  geom.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const heights = new Float32Array(sections+1), reaches = new Float32Array(sections+1);
  const point = new THREE.Vector3();
  // Integrate tangent angles along the span. This keeps the wing's length
  // constant as it bends, and lets the hand lag the elbow on the upstroke.
  function flex(wing, matrix, side, phase, effort, trim) {
    const recovery = .5 + .5*Math.cos(phase);
    heights[0] = .016;
    reaches[0] = 0;
    for (let j = 1; j <= sections; j++) {
      const u = (j-.5)/sections;
      const stroke = Math.sin(phase - 1.28*u*u);
      const curl = .42 * recovery * u;
      const angle = .17 - .29*u + trim + effort * ((.56 + .38*u)*stroke - curl);
      heights[j] = heights[j-1] + stride*Math.sin(angle);
      reaches[j] = reaches[j-1] + stride*Math.cos(angle);
    }
    let i = wing * template.points.length;
    const sweep = .07 + .31*recovery*effort;
    const twist = .133 * effort * Math.cos(phase-.78);
    // The outer primaries fan on the power stroke and close on recovery.
    const fan = effort*(.13 - .29*recovery);
    for (const [x,y,z,spread = 0] of template.points) {
      const j = Math.floor(z/stride);
      const f = z/stride - j, u = z/span;
      const lift = heights[j] + f*(heights[j+1] - heights[j]);
      const reach = reaches[j] + f*(reaches[j+1] - reaches[j]);
      point.set(x - sweep*u*u + fan*spread, lift+y + twist*x*u, side*reach).applyMatrix4(matrix);
      positions.setXYZ(i++, point.x, point.y, point.z);
    }
  }
  return { mesh, flex };
}

// The second flight circles farther over the river and descends into the
// bridge shot. Neither flock approaches the balconies, even at full span.
const birds = [
  // start azimuth, radius, height, size, wing phase
  [.23, 56, 38, 1.19, .4],
  [.006, 50, 35, 1.02, 2.2],
  [.047, 64, 43, 1.08, 4.6],
  [2.94, 108, 37, 1.15, 3.2],
  [2.79, 98, 39, 1.04, 1.2],
  [2.83, 117, 34, 1.10, 5.2],
];

function fly(point, i, t) {
  const [start, r, y, , seed] = birds[i];
  const river = i >= 3;
  // Broad shared turns with smaller individual corrections to the V.
  const arc = start + t*(river ? .074 : .113) + .04*Math.sin(t*.33)
    + .024*Math.sin(t*.39+seed);
  const radius = r + 2.1*Math.sin(.34*t+seed) + 1.5*Math.cos(.22*t);
  const lift = river ? 12*Math.cos(.2*t) : 1.28*Math.cos(.31*t);
  point.set(radius*Math.sin(arc), y+lift+1.53*Math.sin(.47*t+seed),
    radius*Math.cos(arc) - (river ? 23 : 0));
}

export function createLife() {
  const group = new THREE.Group();
  group.name = '黄鹤过江';
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .86,
  });
  const bodies = new THREE.InstancedMesh(craneBody(), material, birds.length);
  bodies.name = 'cranes';
  bodies.frustumCulled = false;
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const wings = flightSurfaces(material, birds.length);
  group.add(bodies, wings.mesh);
  const pose = new THREE.Object3D();
  const velocity = new THREE.Vector3(), previous = new THREE.Vector3();
  let lastTime;
  function update(seconds, motion = true) {
    const t = Number.isFinite(seconds) ? seconds : 0;
    if (!motion || t === lastTime) return;
    for (let i = 0; i < birds.length; i++) {
      const [, , , size, seed] = birds[i];
      const beat = t * (4.53 + .078*i) + seed + .42*Math.sin(.93*t+seed);
      const phase = beat + .17*Math.sin(beat);
      const effort = .063 + .937*THREE.MathUtils.smoothstep(Math.sin(.76*t+seed), -.51, .72);
      fly(pose.position, i, t);
      // Face the actual flight path, not just the tangent to the orbit.
      fly(previous, i, t-.05);
      fly(velocity, i, t+.05);
      velocity.sub(previous);
      const bank = -.22 + .15*Math.sin(.57*t+seed) + .06*Math.sin(.91*t+seed);
      const yaw = Math.atan2(-velocity.z, velocity.x);
      const pitch = Math.atan2(velocity.y, Math.hypot(velocity.x,velocity.z));
      pose.position.y -= .117*effort*Math.sin(phase-.46);
      pose.rotation.set(bank, yaw, pitch + .024*effort*Math.cos(phase), 'YZX');
      pose.scale.setScalar(size);
      pose.updateMatrix();
      bodies.setMatrixAt(i, pose.matrix);
      const trim = .049*Math.cos(.81*t+seed);
      const stagger = .063*Math.sin(.57*t+seed);
      wings.flex(2*i, pose.matrix, -1, phase-stagger, effort, -trim);
      wings.flex(2*i+1, pose.matrix, 1, phase+stagger, effort, trim);
    }
    bodies.instanceMatrix.needsUpdate = true;
    const geom = wings.mesh.geometry;
    geom.attributes.position.needsUpdate = true;
    geom.computeVertexNormals();
    lastTime = t;
  }
  function dispose() {
    bodies.geometry.dispose();
    bodies.dispose();
    wings.mesh.geometry.dispose();
    material.dispose();
  }
  update(0);
  return { group, update, dispose };
}
