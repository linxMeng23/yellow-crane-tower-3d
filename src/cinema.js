// Shared by the live tour and the frame-by-frame movie export. Times are in
// seconds; each row is [eye X,Y,Z, look-at X,Y,Z] at 1.5-second intervals.
export const filmDuration = 24;
const shots = [
  {
    mode: 'dawn', caption: '昔人已乘黄鹤去，此地空余黄鹤楼。',
    // Track the slope of the stairway, then tilt up as the balustrades fall away.
    keys: [
      [-2.6, -10.2, 54,  0,  2, 22],
      [-1.8,  -6.0, 45,  0,  6, 15],
      [ 0.4,  -1.3, 36,  0, 13,  8],
      [ 4.2,   4.4, 29,  0, 21,  4],
      [ 9.5,  10.3, 25,  0, 29,  3],
    ],
  },
  {
    mode: 'day', caption: '黄鹤一去不复返，白云千载空悠悠。',
    // Start outside the near flock's orbit, then rise above it and push in.
    keys: [
      [54, 34,  54,  0, 33,  0],
      [60, 37,  40,  0, 35,  0],
      [61, 42,  20,  1, 36,  0],
      [49, 45,   1,  2, 37,  0],
      [32, 44, -13,  4, 38, -1],
    ],
  },
  {
    mode: 'day', caption: '晴川历历汉阳树，芳草萋萋鹦鹉洲。',
    // Reverse the gaze from gallery height, following the crossing to Hanyang.
    keys: [
      [ 19, 28, -28, -86,  5, -176],
      [ 11, 29, -31, -76,  1, -172],
      [  1, 31, -35, -64, -3, -167],
      [-10, 34, -40, -51, -5, -163],
      [-20, 37, -46, -39, -6, -160],
    ],
  },
  {
    mode: 'dusk', caption: '日暮乡关何处是？烟波江上使人愁。',
    // Back away from the gilded crown until both banks come into view.
    keys: [
      [ 36,  42,  72,  -4, 27,  -9],
      [ 55,  51,  91, -10, 24, -17],
      [ 80,  65, 111, -18, 20, -30],
      [111,  81, 131, -28, 15, -45],
      [143,  96, 148, -39, 10, -62],
    ],
  },
];
const shotDuration = filmDuration / shots.length;

// Cubic Hermite with shared central tangents. One-sided endpoint tangents
// keep the dolly moving into each cut rather than braking at the last key.
function interpolate(keys, progress) {
  const last = keys.length - 1;
  const u = progress * last;
  const i = Math.min(Math.floor(u), last - 1);
  const t = u - i;
  const left = keys[i], right = keys[i + 1];
  return left.map((a, axis) => {
    const b = right[axis];
    const m0 = i === 0 ? b - a : (b - keys[i - 1][axis]) * .5;
    const m1 = i + 1 === last ? b - a : (keys[i + 2][axis] - a) * .5;
    return a + t * (m0 + t * (3 * (b - a) - 2 * m0 - m1 + t * (2 * (a - b) + m0 + m1)));
  });
}

export function filmPose(seconds) {
  const time = Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, filmDuration)) : 0;
  const view = Math.min(Math.floor(time / shotDuration), shots.length - 1);
  const { mode, caption, keys } = shots[view];
  const local = time - view * shotDuration;
  const pose = interpolate(keys, local / shotDuration);
  // Dip to black for four frames on either side of each cut at 24 fps.
  const visible = Math.min(1, local / (view === 0 ? .32 : 1 / 6),
    (shotDuration - local) / (view === shots.length - 1 ? .48 : 1 / 6));
  const fade = 1 - visible * visible * (3 - 2 * visible);
  return { position: pose.slice(0, 3), target: pose.slice(3), mode, view, caption, fade };
}
