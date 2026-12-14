import * as THREE from 'three';

// The birds face local +X. Keeping wing joints in local space lets both
// flocks share five instanced draws, including the articulated primaries.
const ink = 0x203046;
const slate = 0x394758;
const pearl = 0xfff9e8;
const silver = 0xd8dfdc;
const red = 0xdc4228;
const gold = 0xc99645;
const elbow = 1.48;

function geometry(draw) {
  const positions = [];
  const colors = [];
  const tint = new THREE.Color();
  function tri(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    tint.setHex(color);
    for (let k = 0; k < 3; k++) colors.push(tint.r, tint.g, tint.b);
  }
  function quad(a, b, c, d, color) {
    tri(a, b, c, color);
    tri(c, d, a, color);
  }
  // Cross-sections: forward, elevation, vertical radius, lateral radius.
  function loft(rings, color, side = 0, segments = 8) {
    let previous;
    for (const [x, y, ry, rz] of rings) {
      const rim = Array.from({ length: segments }, (_, j) => {
        const a = (j + 0.5) * 2 * Math.PI / segments;
        return [x, y + Math.cos(a) * ry, side + Math.sin(a) * rz];
      });
      if (previous) {
        for (let j = 0; j < segments; j++) {
          const k = (j + 1) % segments;
          if (ry || rz) tri(previous[j], rim[j], rim[k], color);
          if (previous[j][2] !== previous[k][2] || previous[j][1] !== previous[k][1]) {
            tri(previous[j], rim[k], previous[k], color);
          }
        }
      }
      previous = rim;
    }
  }
  draw({ tri, quad, loft });
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  result.computeVertexNormals();
  return result;
}

function craneBody({ loft, tri, quad }) {
  loft([[-1.25, .01, 0, 0], [-.75, .04, .14, .2], [-.24, .02, .28, .32],
    [.26, 0, .26, .24], [.55, .04, .16, .14], [.72, .11, 0, 0]], pearl);
  loft([[.35, .03, 0, 0], [.58, .04, .126, .13], [.81, .08, .105, .105],
    [1.1, .19, .086, .089], [1.55, .24, .09, .092], [1.78, .22, 0, 0]], ink);
  loft([[1.42, .24, 0, 0], [1.61, .265, .14, .133], [1.78, .25, .153, .132],
    [1.95, .225, .086, .082], [2.02, .23, 0, 0]], ink);
  loft([[1.49, .34, 0, 0], [1.65, .367, .078, .131], [1.8, .368, .07, .117],
    [1.92, .31, 0, 0]], red);
  loft([[1.87, .225, .074, .066], [2.08, .211, .057, .05],
    [2.67, .158, 0, 0]], gold, 0, 6);
  for (const s of [-1, 1]) {
    // Folded tail feathers, white nape stripe, and trailing legs.
    tri([-.28, .19, .14*s], [-1.38, -.07, .23*s], [-.77, -.09, .13*s], slate);
    quad([.56, .155, .07*s], [1.12, .277, .06*s], [1.13, .22, .096*s],
      [.67, .09, .12*s], pearl);
    quad([1.12, .277, .06*s], [1.63, .36, .102*s], [1.67, .258, .141*s],
      [1.13, .22, .096*s], pearl);
    loft([[-2.45, -.135, 0, 0], [-2.21, -.134, .035, .038],
      [-1.99, -.125, .023, .024], [-.38, -.08, .049, .04]], ink, .077*s, 5);
  }
}

function upperWing(s) {
  return geometry(({ quad, tri }) => {
    const a = [.32, .10, .11*s];
    const b = [.46, .12, .89*s];
    const c = [.34, 0, elbow*s];
    const d = [-.74, 0, elbow*s];
    const e = [-.92, .04, .78*s];
    const f = [-.60, .095, .09*s];
    const ridge = [0, .21, .85*s];
    tri(a, b, ridge, pearl);
    tri(b, c, ridge, pearl);
    tri(c, d, ridge, silver);
    tri(d, e, ridge, pearl);
    quad(e, f, a, ridge, pearl);
    for (let k = 0; k < 5; k++) {
      const edge = .33 + .225 * k;
      tri([-.43, .095, edge*s], [-1.04 + k*.025, -.035, (edge+.03)*s],
        [-.62, .06, (edge+.25)*s], k % 2 ? silver : pearl);
    }
  });
}

function lowerWing(s) {
  return geometry(({ tri, quad }) => {
    quad([.34, 0, 0], [.21, -.05, .83*s], [-.62, -.083, 1.1*s],
      [-.74, 0, 0], pearl);
    tri([.21, -.05, .83*s], [.03, -.123, 1.24*s], [-.68, -.08, 1.09*s], silver);
    for (let k = 0; k < 7; k++) {
      const u = k / 6;
      const base = .17 - .89*u;
      const reach = 1.75 - .69*u*u;
      const x = .08 - 1.15*u;
      const c = k % 2 ? slate : ink;
      const root = .93 - .57*u;
      const tip = [x, -.17 - .09*u, reach*s];
      quad([base+.12, -.045, root*s], [x+.097, -.15, (reach-.22)*s],
        tip, [base-.08, -.05, (root-.06)*s], c);
      tri(tip, [x-.072, -.146, (reach-.21)*s], [base-.08, -.05, (root-.06)*s], c);
    }
  });
}

// Slightly staggered Vs. Both stay outside the tower's balconies, even
// during small variations in their flight radius.
const birds = [
  // angle, radius, height, size, angular rate, wing cycle offset
  [.23, 57, 39, 1.24, .113, .4],
  [.012, 52, 35, 1.07, .113, 2.2],
  [.042, 64, 42, 1.09, .113, 4.6],
  [3.19, 92, 53, 1.1, .071, 3.2],
  [3.05, 86, 54, .97, .071, 1.2],
  [3.07, 99, 51, 1.05, .071, 5.2],
];

export function createLife() {
  const group = new THREE.Group();
  group.name = '黄鹤过江';
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: .86,
  });
  function batch(name, shape) {
    const mesh = new THREE.InstancedMesh(shape, material, birds.length);
    mesh.name = name;
    mesh.frustumCulled = false; // moving instances share a changing bounding sphere
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  }
  const bodies = batch('cranes', geometry(craneBody));
  const arms = [-1, 1].map(s => ({
    s, inner: batch('coverts', upperWing(s)), outer: batch('primaries', lowerWing(s)),
  }));
  const pose = new THREE.Object3D();
  const joint = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  let initialized = false;
  function update(seconds, motion = true) {
    if (initialized && !motion) return;
    const t = Number.isFinite(seconds) ? seconds : 0;
    for (let i = 0; i < birds.length; i++) {
      const [start, r, y, size, rate, seed] = birds[i];
      const a = start + t * rate;
      const radius = r + 1.3 * Math.sin(.29*t + seed);
      const wave = t * (4.35 + .075*i) + seed;
      const glide = THREE.MathUtils.smoothstep(Math.sin(.87*t + seed), -.5, .66);
      pose.position.set(
        radius * Math.sin(a),
        y + 1.24 * Math.sin(.47*t + seed) - .068 * glide * Math.sin(wave),
        radius * Math.cos(a)
      );
      pose.rotation.set(.19 + .085*Math.sin(.48*t + seed), a,
        .078*Math.cos(.47*t + seed), 'YZX');
      pose.scale.setScalar(size);
      pose.updateMatrix();
      bodies.setMatrixAt(i, pose.matrix);
      for (const { s, inner, outer } of arms) {
        const flap = .135 + .52*glide*Math.sin(wave) + s*.033*Math.sin(wave*.4);
        const flex = -.025 + glide*(.29*Math.sin(wave-.88) - .08);
        joint.copy(pose.matrix).multiply(local.makeRotationX(-s*flap));
        inner.setMatrixAt(i, joint);
        joint.multiply(local.makeTranslation(0, 0, s*elbow));
        joint.multiply(local.makeRotationX(-s*flex));
        outer.setMatrixAt(i, joint);
      }
    }
    for (const part of group.children) part.instanceMatrix.needsUpdate = true;
    initialized = true;
  }
  function dispose() {
    for (const part of group.children) {
      part.geometry.dispose();
      part.dispose();
    }
    material.dispose();
  }
  update(0);
  return { group, update, dispose };
}
