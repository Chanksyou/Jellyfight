// The Plunder Jelly's side card (aura="plunder"): shallow sea-teal water with slow rippling currents, a faint compass
// rose turning behind the jelly, and gold coin glints drifting down and twinkling, a warm gold rim on the bell's upper
// edge. kit.js says what paint() can call.
export const RAMP = 'aura-plunder-ramp';
export const RAMP_FALLBACK = ['#fff4c0', '#ffe680', '#4de0c8', '#0e5a5a'];

export const PAINT = /* glsl */`
vec3 paint(vec2 uv) {
  float t = uTime, s = uStrength;
  vec3 hot = uRamp[0], gold = uRamp[1], teal = uRamp[2], deep = uRamp[3];
  vec3 c = water(uv);
  // currents: two slow layers of ripples across the card, teal over the deep
  float cur = fbm(uv * vec2(3.0, 5.0) + vec2(t * 0.06, sin(uv.x * 4.0 + t * 0.4) * 0.15), 3);
  c = mix(c, deep, 0.25 * s);
  c += teal * 0.22 * smoothstep(0.45, 0.85, cur) * s;
  // a faint compass rose behind the jelly: a thin ring and four points, turning slowly
  vec2 p = uv - vec2(0.5, 0.52);
  float r = length(p), a = atan(p.y, p.x) + t * 0.12;
  float ring = 1.0 - smoothstep(0.0, 0.006, abs(r - 0.33));
  float pts = pow(max(0.0, cos(a * 4.0)), 24.0) * (1.0 - smoothstep(0.2, 0.42, r)) * smoothstep(0.1, 0.2, r);
  c += mix(teal, gold, 0.5) * (ring * 0.35 + pts * 0.25) * s;
  // coin glints: cells drifting down, each twinkling on its own beat
  if (uLayers >= 2.0) {
    vec2 gp = uv * 7.0 + vec2(0.0, t * 0.12), id = floor(gp), h = hash2(id);
    float tw = pow(max(0.0, sin(t * 1.9 + h.x * 40.0)), 10.0);
    c += mix(gold, hot, 0.5) * glint(fract(gp) - 0.5 - (h - 0.5) * 0.5, 0.11) * tw * step(0.6, h.y) * s;
  }
  vec4 pr = portrait(uv);
  vec4 j = jelly(uv);
  c = c * (1.0 - min(pr.a, j.x)) + pr.rgb;
  float rr = rim(uv, vec2(-0.3, 1.0), 0.02);
  c += gold * rr * (0.5 + 0.15 * sin(t * 1.5)) * s;
  return c;
}
`;
