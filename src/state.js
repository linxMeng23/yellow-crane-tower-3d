export const presets = [
  { position: [68, 38, 117], target: [0, 23, 0] },
  { position: [37, 14, 65], target: [0, 29, 0] },
  { position: [16, 29, -27], target: [-61, 1, -174] },
  { position: [119, 78, 155], target: [-33, 10, -52] },
];

export const timeModes = {
  dawn: { top: 0x789aa7, horizon: 0xf4c3a0, fog: 0xdac3ab, sun: 0xffd7a3, sunPos: [106, 42, -74], hemi: 0xc2d8df, ground: 0x664f3e, intensity: 2.25, fill: 1.8, exposure: 1.14 },
  day:  { top: 0x59829d, horizon: 0xd7e1cb, fog: 0xbbc8b9, sun: 0xffe9c7, sunPos: [75, 132, 95], hemi: 0xd5e4f6, ground: 0x6e6c4c, intensity: 2.55, fill: 1.7, exposure: 1.07 },
  dusk: { top: 0x283b55, horizon: 0xe6a27d, fog: 0xa5a1a0, sun: 0xffb579, sunPos: [-106, 34, -112], hemi: 0x9baabb, ground: 0x493243, intensity: 2.55, fill: 1.35, exposure: 1.12 },
};

export function nextView(i) { return ((i + 1) % presets.length + presets.length) % presets.length; }

export function flightPose(from, to, p) {
  const v = Math.max(0, Math.min(1, p));
  const e = v * v * (3 - 2 * v);
  return {
    position: from.position.map((x, i) => x + (to.position[i] - x) * e),
    target: from.target.map((x, i) => x + (to.target[i] - x) * e),
  };
}
