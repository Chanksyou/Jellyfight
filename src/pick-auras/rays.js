// The Prism Jelly's side card (aura="rays"): shafts of white light slanting down through the water and splitting
// as they cross the jelly into a fan of cool cyan and violet rays, a few crystal glints drifting, and a crisp cool
// rim on the bell's upper edge. kit.js says what paint() can call.
export const RAMP = 'aura-rays-ramp';
export const RAMP_FALLBACK = ['#ffffff', '#e8ffff', '#a8f4ff', '#6a5cd8'];

export const PAINT = /* glsl */`
// a shaft of light: a soft-edged band across uv at angle a, centred on offset o, w wide, shimmering along itself
float shaft(vec2 uv, float a, float o, float w, float t) {
  vec2 n = vec2(cos(a), sin(a));
  float d = dot(uv - vec2(0.5, 0.55), n) - o;
  float along = dot(uv, vec2(-n.y, n.x));
  float sh = 0.75 + 0.25 * sin(along * 28.0 - t * 2.4 + o * 40.0);
  return (1.0 - smoothstep(0.0, w, abs(d))) * sh;
}

vec3 paint(vec2 uv) {
  float t = uTime, s = uStrength;
  vec3 hot = uRamp[0], pale = uRamp[1], cyan = uRamp[2], deep = uRamp[3];
  vec3 c = water(uv);
  c += deep * 0.14 * fbm(uv * 2.5 + vec2(t * 0.03, -t * 0.04), 3) * s;   // a violet depth
  // the white shafts coming in from the upper left, above the jelly, drifting slowly
  float sway = 0.02 * sin(t * 0.5);
  float inLight = 0.0;
  inLight += shaft(uv, 0.62, -0.18 + sway, 0.035, t);
  inLight += shaft(uv, 0.62, -0.06 + sway, 0.022, t + 1.3) * 0.7;
  float upper = smoothstep(0.35, 0.75, uv.y);                       // only above the jelly's middle
  c += mix(pale, hot, 0.5) * inLight * upper * 0.55 * s;
  // below the jelly the light splits into a fan of rays: violet, cyan, pale, each a little further round
  float fan = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i), a = -0.35 + k * 0.32 + 0.03 * sin(t * 0.7 + k);
    float r = shaft(uv, a, 0.0, 0.012 + 0.004 * k, t + k * 2.0) * (1.0 - smoothstep(0.55, 0.2, uv.y)) * smoothstep(0.0, 0.25, uv.y);
    vec3 col = i == 0 ? deep * 1.6 : (i == 1 ? cyan : pale);
    c += col * r * 0.6 * s;
    fan += r;
  }
  // crystal glints: a few cells twinkling on their own beats
  vec2 gp = uv * 6.0 + vec2(0.0, t * 0.05), id = floor(gp), h = hash2(id);
  float tw = pow(max(0.0, sin(t * 1.7 + h.x * 40.0)), 10.0);
  if (uLayers >= 2.0) c += mix(cyan, hot, 0.6) * glint(fract(gp) - 0.5 - (h - 0.5) * 0.5, 0.12) * tw * step(0.55, h.y) * 0.9 * s;
  vec4 pr = portrait(uv);
  vec4 j = jelly(uv);
  c = c * (1.0 - min(pr.a, j.x)) + pr.rgb;
  c += pale * inLight * upper * 0.18 * j.x * s;                     // the light crosses the jelly, softer
  float rr = rim(uv, vec2(-0.4, 1.0), 0.02);
  c += mix(cyan, hot, 0.5) * rr * (0.55 + 0.15 * sin(t * 1.6)) * s;
  return c;
}
`;
