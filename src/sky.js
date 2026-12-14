import * as THREE from 'three';

// A repeatable 64 KiB of value noise keeps the cloud layers local and inexpensive.
// Filtering is done on the GPU instead of evaluating four hashes per octave.
function makeNoise() {
  const pixels = new Uint8Array(256 * 256);
  let seed = 0x483a17cb;
  for (let i = 0; i < pixels.length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    pixels[i] = seed >>> 24;
  }
  const tex = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const fragmentShader = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 top, horizon, sunColor, sunDir;
  uniform float time;
  uniform sampler2D field;

  float grain(vec2 p) {
    return texture2D(field, (p + 0.5) / 256.0).r;
  }

  // Rotate the lattice independently at each scale so the cloud shapes don't
  // lock to the axes of the landscape.
  float cloudBank(vec2 p) {
    const mat2 turn = mat2(1.64, 1.23, -1.23, 1.64);
    float n = 0.49 * grain(p);
    p = turn * p + 53.0;
    n += 0.28 * grain(p);
    p = turn * p + 11.0;
    n += 0.15 * grain(p);
    p = turn * p + 79.0;
    return n + 0.08 * grain(p);
  }

  void main() {
    vec3 d = normalize(vDir);
    float y = max(0.0, d.y);
    float toward = max(0.0, dot(d, sunDir));
    float lowSun = 1.0 - smoothstep(0.24, 0.66, sunDir.y);
    float glow = pow(toward, 8.0);
    vec3 air = mix(horizon, top, 1.0 - exp(-y * (3.0 + lowSun)));
    air += sunColor * (0.12 + lowSun * 0.24) * glow;

    // Two wind speeds and two projected heights, with no azimuth seam or
    // singularity at the horizon. Time is the scene's pausable clock in seconds.
    vec2 wind = vec2(-0.027, 0.008) * time;
    vec2 high = d.xz * vec2(2.8, 6.0) / (0.32 + y) + 0.45 * wind;
    float wisp = grain(high + 37.0) * 0.65 + grain(high * 2.4) * 0.35;
    vec3 ivory = mix(vec3(1.0, 0.99, 0.94), sunColor, 0.78 * lowSun);
    air = mix(air, ivory, 0.27 * smoothstep(0.47, 0.78, wisp) * smoothstep(0.0, 0.16, y));

    vec2 p = d.xz * vec2(2.2, 2.8) / (0.16 + y) + wind;
    float n = cloudBank(p);
    float veil = smoothstep(0.43, 0.68, n) * smoothstep(0.012, 0.12, y);
    float light = clamp(0.54 + 1.6 * (n - grain(p + 0.33 * sunDir.xz)), 0.0, 1.0);
    vec3 shadow = mix(top, horizon, 0.32) * 0.82;
    vec3 cloud = mix(shadow, ivory, 0.19 + 0.59 * light + 0.19 * glow);
    cloud += (1.0 - veil) * glow * sunColor * 0.75;
    vec3 col = mix(air, cloud, veil * 0.76);

    // A softer distant river haze; the disk stays round behind thin cloud.
    col = mix(col, mix(horizon, ivory, 0.18), 0.76 * exp(-y * 22.0));
    float disk = smoothstep(0.99946, 0.99956, toward);
    col += sunColor * (0.46 * pow(toward, 114.0) + 2.1 * disk) * (1.0 - 0.69 * veil);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeSky() {
  const field = makeNoise();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      sunColor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3() },
      time: { value: 0 },
      field: { value: field },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader,
  });
  mat.addEventListener('dispose', () => field.dispose());
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(685, 28, 14), mat);
  sphere.frustumCulled = false;
  sphere.renderOrder = -3;
  return sphere;
}
