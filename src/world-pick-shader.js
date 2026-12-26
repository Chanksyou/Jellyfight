// The two worlds' living pictures on the "Where will you wake?" cards (world-pick.js). Each is one photograph taken in
// the real game with how far away everything in it is (tools/world-plates.mjs), and a shader that moves the eye through
// it and brings it to life, with the player's own jelly in it. Nothing of either world is loaded for them.
//   the apartment: lamps breathe, a vent blows, dust drifts, a ladybug walks by, the jelly bounces on the floor
//   the new world: the Elderbell beats, a ring of light runs out over the ground from it, mist, spores, the jelly a small light before it
export const PLATES = {
  apartment: { color: 'apartment.webp', depth: 'apartment-depth.webp', bug: 'apartment-bug.webp', fov: 60, near: 0.14, mid: [0.5, 0.46] },
  wild: { color: 'wild.webp', depth: 'wild-depth.webp', fov: 50, near: 0.3, mid: [0.5, 0.46], bell: [0.5, 0.381, 0.201, 0.2], bellAt: 1.488 },
};
export const BEAT = 5.2;   // s between the Elderbell's beats on the card

const KIT = /* glsl */`
precision highp float;
uniform sampler2D uColor, uDepth, uBug, uJelly;
uniform float uTime, uWake, uPush, uNear, uTan, uBellAt, uHasJelly;
uniform vec2 uEye, uMid; uniform vec4 uCrop, uBell;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { return 0.55 * noise(p) + 0.3 * noise(p * 2.1 + 7.0) + 0.15 * noise(p * 4.3 + 19.0); }
// where this point of the card looks in the picture once the eye has moved: near things slide and grow the most
vec2 look(vec2 uv) {
  vec2 p = uv;
  for (int i = 0; i < 5; i++) { float d = texture2D(uDepth, p).r; p = uv - uEye * (d - 0.2) - (uv - uMid) * uPush * (0.2 + d); }
  return clamp(p, 0.002, 0.998);
}
// where that point stands, from the camera (m)
vec3 place(vec2 p, float d) { return vec3((p - 0.5) * 2.0 * uTan * vec2(4.0 / 3.0, 1.0), -1.0) * uNear / max(d, 0.004); }
// drifting specks: one to a cell, each with a path and a twinkle of its own
float motes(vec2 p, float cells, vec2 drift, float size, float some) {
  p = p * vec2(4.0 / 3.0, 1.0) * cells - drift * uTime; vec2 i = floor(p), f = fract(p) - 0.5; float h = hash(i), k = hash(i + 31.0);
  vec2 at = 0.3 * vec2(sin(uTime * (0.3 + 0.5 * k) + h * 40.0), cos(uTime * (0.25 + 0.4 * h) + k * 40.0));
  return step(1.0 - some, h) * smoothstep(size, 0.0, length(f - at)) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.6 + 1.6 * k) + h * 90.0), 2.0));
}
// the player's jelly standing at \`foot\`, \`tall\` of the picture high: its colour as the screen shows it, and how much it covers
vec4 jelly(vec2 p, vec2 foot, float tall, vec2 squash, float sway) {
  vec2 q = (p - foot) * vec2(4.0 / 3.0, 1.0) / tall / squash; float tip = smoothstep(0.55, 0.0, q.y);
  q.x += 0.03 * sway * tip * sin(uTime * 2.1 - q.y * 7.0); q = vec2(q.x + 0.5, q.y);
  if (uHasJelly < 0.5 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return vec4(0.0);
  vec4 j = texture2D(uJelly, q); gl_FragColor = vec4(j.rgb / max(j.a, 0.001), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return vec4(gl_FragColor.rgb, clamp(j.a, 0.0, 1.0));
}
`;

const APARTMENT = /* glsl */`
vec3 world(vec2 p, vec2 uv) {
  float d = texture2D(uDepth, p).r, t = uTime; vec3 c = texture2D(uColor, p).rgb;
  // the lamps breathe, and the red one by the chair more slowly
  float warm = smoothstep(0.04, 0.34, c.r - c.b);
  c *= 1.0 + warm * (0.09 * sin(t * 1.3) + 0.07 * (noise(vec2(t * 5.0, 3.0)) - 0.5));
  c += c * vec3(0.55, 0.12, 0.2) * smoothstep(0.7, 1.0, p.x) * smoothstep(0.65, 0.3, p.y) * (0.5 + 0.5 * sin(t * 0.9));
  // the TV's colours wash over the floor
  float pool = exp(-dot((p - vec2(0.62, 0.17)) * vec2(3.2, 8.0), (p - vec2(0.62, 0.17)) * vec2(3.2, 8.0)));
  c += pool * 0.16 * (0.5 + 0.5 * cos(t * 0.7 + vec3(0.0, 2.1, 4.2)));
  // warm air off the vent
  float up = p.y - 0.28, wisp = exp(-pow((p.x - 0.527 - 0.02 * sin(p.y * 16.0 - t * 1.8) * up * 4.0) / (0.012 + up * 0.1), 2.0)) * smoothstep(0.0, 0.03, up) * smoothstep(0.42, 0.1, up);
  c += vec3(1.0, 0.86, 0.78) * wisp * 0.3 * fbm(vec2(p.x * 34.0, p.y * 9.0 - t * 1.5));
  // a ladybug on its rounds: it trots, stops to look, and trots on
  float trip = t / 15.0 + 0.72, k = fract(trip) * 5.0, go = (floor(k) + smoothstep(0.0, 0.72, fract(k))) / 5.0, trot = step(fract(k), 0.66);
  vec2 bug = vec2(mix(1.12, -0.14, go), 0.262), b = (p - bug) * vec2(4.0 / 3.0, 1.0) / 0.15;
  c *= 1.0 - 0.45 * smoothstep(1.0, 0.0, length((b - vec2(0.03, -0.27)) * vec2(2.4, 9.0)));
  float a = 0.05 * trot * sin(t * 22.0); b = mat2(cos(a), -sin(a), sin(a), cos(a)) * b; b.y -= 0.03 * trot * abs(sin(t * 22.0));
  if (max(abs(b.x), abs(b.y)) < 0.5) { vec4 l = texture2D(uBug, b + 0.5); c = mix(c, l.rgb * vec3(0.95, 0.8, 0.78), smoothstep(0.2, 0.8, l.a)); }
  // your jelly, bouncing on the floorboards
  float h = fract(t / 1.7), air = clamp(h / 0.62, 0.0, 1.0), lift = 4.0 * air * (1.0 - air), land = h > 0.62 ? exp(-(h - 0.62) * 9.0) * cos((h - 0.62) * 26.0) : 0.0;
  vec2 foot = vec2(0.27, 0.262); float under = smoothstep(1.0, 0.0, length((p - foot - vec2(0.0, 0.012)) * vec2(11.0, 46.0) * (1.0 + 0.5 * lift)));
  c *= 1.0 - under * (0.6 - 0.35 * lift);
  vec4 j = jelly(p, foot + vec2(0.0, lift * 0.075 - 0.035), 0.36, vec2(1.0 + 0.14 * land - 0.05 * lift, 1.0 - 0.17 * land + 0.06 * lift), 1.0);
  c = mix(c, j.rgb * vec3(1.05, 0.96, 0.93), j.a);
  // dust in the lamplight, near and far
  c += vec3(1.0, 0.8, 0.52) * (0.5 * motes(p - uEye * 0.5, 7.0, vec2(0.10, 0.07), 0.05, 0.5) + 0.3 * motes(p - uEye * 0.2, 14.0, vec2(-0.08, 0.10), 0.07, 0.45));
  return c * mix(vec3(0.8, 0.74, 0.78), vec3(1.12, 1.07, 1.03), uWake);
}`;

const WILD = /* glsl */`
vec3 world(vec2 p, vec2 uv) {
  float t = uTime, b = fract(t / ${BEAT.toFixed(1)}) * ${BEAT.toFixed(1)}, pulse = smoothstep(0.0, 0.22, b) * exp(-max(0.0, b - 0.22) * 1.5), slow = 0.5 + 0.5 * sin(t * 0.8);
  vec3 teal = vec3(0.42, 0.95, 0.84);
  // the bell draws in and lets go on its beat
  vec2 q = (p - uBell.xy) / uBell.zw; float in0 = smoothstep(1.5, 0.75, length(q)) * smoothstep(-0.5, 0.0, q.y);
  p += (p - uBell.xy) * vec2(0.085, -0.075) * in0 * (pulse - 0.2 * slow); q = (p - uBell.xy) / uBell.zw;
  float d = texture2D(uDepth, p).r; vec3 c = texture2D(uColor, p).rgb, at = place(p, d);
  float bell = smoothstep(1.04, 0.9, length(q)) * smoothstep(-0.06, 0.02, q.y);
  c *= 1.0 + bell * (0.3 * pulse - 0.18); c += teal * 0.26 * (0.25 + pulse) * exp(-1.9 * length(q)) * (1.0 - bell);
  // the beat runs out over the ground as a ring of light, and everything it passes answers
  vec3 heart = place(uBell.xy, uNear / uBellAt); float far = distance(at, heart), R = b * 0.62, ring = smoothstep(R - 0.42, R, far) * smoothstep(R + 0.05, R, far) * exp(-R * 0.75) * smoothstep(0.03, 0.09, d) * (1.0 - bell);
  c += (c * 2.3 + teal * 0.05) * ring * smoothstep(0.0, 0.3, b);
  // moonlight moving in its shaft
  float s = dot(p - vec2(0.40, 0.40), vec2(0.86, 0.5)), shaft = exp(-s * s * 90.0) * smoothstep(0.36, 0.7, p.y) * (1.0 - bell);
  c += vec3(0.62, 0.8, 0.86) * shaft * 0.2 * noise(vec2(s * 26.0, t * 0.22)) ;
  // mist that lies low and lets the bell through
  float mist = fbm(vec2(p.x * 3.2 + t * 0.06, p.y * 7.0 - t * 0.03) + fbm(vec2(p.x * 2.0 - t * 0.04, p.y * 4.0))) * smoothstep(0.52, 0.18, p.y) * (1.0 - 0.8 * d);
  c = mix(c, vec3(0.13, 0.30, 0.32) * (0.8 + 0.7 * pulse), 0.62 * smoothstep(0.3, 0.8, mist));
  // your jelly, a small light sinking through the shaft towards it
  vec2 me = vec2(0.365 + 0.022 * sin(t * 0.37), 0.62 + 0.03 * sin(t * 0.61)); float glow = length((p - me - vec2(0.0, 0.09)) * vec2(4.0 / 3.0, 1.0));
  c += teal * (0.26 + 0.3 * pulse) * exp(-glow * 12.0);
  float push = pow(0.5 + 0.5 * sin(t * 1.5), 2.0);
  vec4 j = jelly(p, me, 0.15, vec2(1.0 - 0.09 * push, 1.0 + 0.07 * push), 1.8); c = mix(c, mix(j.rgb, teal * dot(j.rgb, vec3(0.45)), 0.45) * (1.0 + 0.5 * pulse), j.a * 0.85);
  // spores going up
  c += teal * 0.8 * motes(p - uEye * 0.6, 6.0, vec2(0.05, 0.13), 0.055, 0.5) + vec3(0.9, 0.68, 0.9) * 0.45 * motes(p - uEye * 0.25, 13.0, vec2(-0.04, 0.09), 0.07, 0.35);
  c *= mix(0.62, 1.12, uWake);
  return min(c, 0.72) + 0.26 * (1.0 - exp(-max(c - 0.72, 0.0) * 2.6));   // (bright, never burnt out)
}`;

export const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const FRAGMENT = Object.fromEntries(Object.entries({ apartment: APARTMENT, wild: WILD }).map(([k, body]) => [k, `${KIT}${body}
void main() { vec2 uv = uCrop.xy + vUv * uCrop.zw; vec3 c = world(look(uv), uv); gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`]));
