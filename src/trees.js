import * as THREE from 'three';

const circle = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);
const pine = [0x396247, 0x3e7058, 0x365f51, 0x426a50];
const camphor = [0x5e824a, 0x548153, 0x81934c, 0x72914a, 0x537259];
const ginkgo = [0xe9b745, 0xd78632, 0xeca83c, 0xe4c04c, 0xd9793e];

// One tiny cutout shared by every spray. Clumps, twigs and individual leaves
// survive at different mip levels; no downloaded sprites or DOM dependencies.
function makeSpray(random) {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  // Neutral edge bleed avoids dark fringes in the lower mip levels.
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = 196;
  }
  function leaf(x, y, r, a, tint) {
    const c = Math.cos(a) / r, s = Math.sin(a) / r;
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(n - 1, y + r); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(n - 1, x + r); i++) {
        const u = (i - x) * c + (j - y) * s;
        const v = (j - y) * c - (i - x) * s;
        if (u * u + 3.5 * v * v > 1) continue;
        const p = (j * n + i) * 4;
        data[p] = data[p + 1] = data[p + 2] = Math.min(255, tint + 20 * v);
        data[p + 3] = 255;
      }
    }
  }
  for (let i = 0; i < 105; i++) {
    const a = i * 2.4, d = Math.sqrt(random()) * 97;
    const x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d;
    const shade = 70 + 95 * random() + y * .24;
    for (let j = 0; j < 45; j++) {
      const t = random() * circle, r = random() * 26;
      leaf(x + Math.cos(t) * r, y + Math.sin(t) * r, 2 + random() * 4.5,
        t + random(), shade + 60 * random());
    }
  }
  const map = new THREE.DataTexture(data, n, n);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Four intersecting, tilted sprays form one 3D tuft. The last is almost
// horizontal, so the crown stays full when looking straight down from the roof.
function makeTuft() {
  const points = [], normals = [], uv = [], indices = [];
  for (let i = 0; i < 4; i++) {
    const a = i * circle / 3, tilt = i === 3 ? 1.44 : .37;
    for (const [u, v] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
      const x = u * Math.cos(a) - v * Math.sin(a) * Math.sin(tilt);
      const z = u * Math.sin(a) + v * Math.cos(a) * Math.sin(tilt);
      const y = v * Math.cos(tilt);
      points.push(x, y, z);
      normals.push(x, .56 + y, z);
      uv.push((u + 1) / 2, (v + 1) / 2);
    }
    const j = i * 4;
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

export function plantGrove(world, groundHeight, farBank) {
  // Local seeding decouples planting from future changes to the plaza geometry.
  let seed = 0x198506;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const range = (a, b) => a + random() * (b - a);
  const wood = [], foliage = [];
  const object = new THREE.Object3D();
  function limb(a, b, radius, color) {
    object.position.copy(a).lerp(b, .5);
    object.scale.set(radius, a.distanceTo(b) * 1.04, radius);
    object.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    object.updateMatrix();
    wood.push([object.matrix.clone(), color]);
  }
  function tuft(p, w, h, tint, angle) {
    object.position.copy(p);
    object.scale.set(w, h, w * range(.68, 1.05));
    object.rotation.set(range(-.18, .18), angle, range(-.16, .16), 'YXZ');
    object.updateMatrix();
    foliage.push([object.matrix.clone(), tint]);
  }
  function tree(x, z, height, autumn, near) {
    const y = groundHeight(x, z);
    const species = autumn ? ginkgo : random() < .34 ? pine : camphor;
    const conifer = species === pine;
    const h = conifer ? height * 1.16 : height;
    const w = h * range(.85, 1.15) * (autumn ? .34 : conifer ? .36 : .51);
    const angle = random() * circle;
    const tint = new THREE.Color(species[Math.floor(random() * species.length)]);
    const bark = new THREE.Color(0x644a37).multiplyScalar(range(.65, 1.1));
    const point = (t, r = 0, a = angle) => new THREE.Vector3(
      x + w * r * Math.cos(a), y + h * t, z + w * r * Math.sin(a));
    const crotch = point(range(.23, .36), .08);
    const top = point(.84, range(.05, .32), angle + .55);
    if (near) {
      limb(point(-.11), crotch, h * .037, bark);
      limb(crotch, top, h * .026, bark);
    } else {
      limb(point(-.08), top, h * .031, bark);
    }
    // Pines carry flatter tiers. Camphor branches spread broadly, while the
    // taller, narrower golden trees gather light higher up their crowns.
    const count = near ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = angle + i * 2.4 + range(-.36, .36);
      const d = range(.44, .81) * (conifer ? 1.08 - t * .74 : 1 - t * .23);
      const level = (conifer ? .37 : .5) + t * (conifer ? .51 : .31) + range(-.05, .05);
      const p = point(level, d, a);
      // Distant crowns have no secondary branches; keep their inner edges
      // wrapped around the slanting stem, including the narrow upper tiers.
      if (!near) p.lerp(point(0).lerp(top, level / .84), .48);
      const width = w * range(.62, .85) * (conifer ? 1.03 - t * .53 : 1);
      const rise = h * (conifer ? .126 : autumn ? .23 : .195);
      const color = tint.clone().multiplyScalar(range(.82, 1.1) + .44 * t);
      if (near) {
        const fork = crotch.clone().lerp(top, t * .74);
        const elbow = fork.clone().lerp(p, .58);
        elbow.y -= h * .044;
        limb(fork, elbow, h * (.016 - .006 * t), bark);
        limb(elbow, p, h * .009, bark);
        tuft(point(level + .08, d + .17, a + .4), width * .65,
          rise * .73, color.clone().multiplyScalar(1.28), a + .8);
      }
      tuft(p, width, rise, color, a);
    }
    tuft(top, w * (conifer ? .44 : .75), h * .22, tint.clone().multiplyScalar(1.5), angle);
    // Low undergrowth hides abrupt trunk/ground transitions on the slopes.
    if (near || random() < .54) {
      const p = point(0, .57, angle + 1.3);
      p.y = groundHeight(p.x, p.z) + .28;
      tuft(p, range(1.25, 2.8), range(.57, 1.33), new THREE.Color(0x596f3a), angle);
    }
  }
  for (let i = 0; i < 620; i++) {
    const x = range(-133, 133), z = range(-62, 122);
    if ((Math.abs(x) < 27 && Math.abs(z) < 27) || (Math.abs(x) < 12 && z > 13) ||
       (Math.abs(x + 47) < 10 && z < -49)) continue;
    const near = Math.hypot(x, z) < 58;
    tree(x, z, range(3.9, 9.4) * (near ? .84 : 1.25), random() < .22, near);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    tree(side * range(11.8, 14.5), 27 + i * 5.25, range(4.6, 7.1), i % 3 === 0, true);
  }
  for (let i = 0; i < 160; i++) {
    const x = range(-320, 320);
    tree(x, farBank(x) - range(11, 37), range(6, 10), false, false);
  }
  // Interrupted banks of low planting frame the stairway without hiding
  // its lanterns. No extra mesh or transparent layer is needed.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 44; i++) {
      const z = range(25, 63), x = side * range(8.4, 11.8);
      const p = new THREE.Vector3(x, groundHeight(x, z) + .29, z);
      const shade = new THREE.Color(random() < .14 ? 0xb48b3e : 0x65833a);
      tuft(p, range(.84, 1.9), range(.45, 1.1), shade.multiplyScalar(range(.65, 1.4)), random() * circle);
    }
  }

  const wind = { value: 0 };
  world.userData.updateFoliage = t => { wind.value = t; };
  const leaves = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide, map: makeSpray(random), alphaTest: .39,
  });
  leaves.onBeforeCompile = shader => {
    shader.uniforms.groveTime = wind;
    shader.vertexShader = 'uniform float groveTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        float phase = dot(instanceMatrix[3].xz, vec2(.29, .11));
        float breeze = sin(phase - groveTime * 1.68) + .32 * sin(phase * 3.1 - groveTime * 3.8);
        vec3 shift = vec3(.068, .011, .024) * breeze * (.67 + .33 * position.y);
        // Dot with each local basis to undo its rotation and nonuniform scale.
        mat3 axes = mat3(instanceMatrix);
        transformed += (shift * axes) / vec3(dot(axes[0],axes[0]), dot(axes[1],axes[1]), dot(axes[2],axes[2]));
      `);
    // Both sides of a leaf spray use the outward normal of the whole tuft.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  function batch(name, geometry, material, instances) {
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    instances.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += .12;
    world.add(mesh);
  }
  batch('江岸 · 枝干', new THREE.CylinderGeometry(.45, 1, 1, 5, 1, true), new THREE.MeshLambertMaterial(), wood);
  batch('江岸 · 风叶', makeTuft(), leaves, foliage);
}
