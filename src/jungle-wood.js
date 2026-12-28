// The bark every root of the new world wears, whichever land it is in: great plates and the splits between them, fibres on those close up, lichen in crusts,
// moss in cushions on what faces up, and sap welling in a few long veins. It says what the wood is like at a point; its own shader lights it, in its own land's
// colours: the roots at the edge of the jungle and of the bog and the bog's dead trees (jungle-rim.js), the Elderbell's (jungle-elder.js, elder-root.js), the Underbell's (mire-underbell.js) and the Tanglecrown's (jungle-hollow.js).
// The pixel shader needs SHARED (jungle-shader.js) before it, and `uDetail` (closeUp()) among its uniforms.
const TAU = Math.PI * 2;

export const WOOD = /* glsl */`
uniform highp sampler2DArray uDetail;     // jungle-textures.js: slope, how light, how high; moss, soil, rock, bark
struct Wood {
  vec3 n, col;          // which way it faces, and its colour with no light on it
  vec4 tuft;            // the moss close up
  float high, split;    // how far out of its cracks it is; how deep down in one
  float moss, sap;      // how much moss is on it; how much light comes through (0 where it is thin, or under moss)
};
// at: where; n0: which way the root faces there; skin: along it (m), round it (0..1), how often the bark's fibres repeat round it, a number of its own;
// r: how thick it is (m); open: how open it lies to the light; far: from the camera (m); then its colours: bark and moss, dark to light, and lichen
Wood woodAt(vec3 at, vec3 n0, vec4 skin, float r, float open, float far, vec3 barkA, vec3 barkB, vec3 mossA, vec3 mossB, vec3 crustC) {
  Wood W; float s = skin.x, a = skin.y, own = skin.w, thick = smoothstep(0.004, 0.022, r);
  // its bark twice: great plates and the splits between them, which show from afar, and the fibres on them close up
  vec4 broad = texture2D(uNoise, vec2(a, s * 1.3 + own)), slow = texture2D(uNoise, vec2(a, s * 0.45 + own * 1.7));
  vec2 fine = vec2(s * 8.3333, a * skin.z + own) + (broad.rg - 0.5) * vec2(0.0, 0.35), wide = vec2(s * 3.1 + own, a + s * 0.35 + (slow.r - 0.5) * 0.5);
  vec4 plate = texture(uDetail, vec3(wide, 3.0)), fibre = texture(uDetail, vec3(fine, 3.0));
  float near = smoothstep(2.4, 0.7, far); W.high = plate.a * 0.65 + mix(0.5, fibre.a, near) * 0.35;
  // which way the pictures lie on it
  vec3 dx = dFdx(at), dy = dFdy(at), px = cross(dy, n0), py = cross(n0, dx); vec2 gx = dFdx(skin.xy), gy = dFdy(skin.xy);
  vec3 T = px * gx.x + py * gy.x, B = px * gx.y + py * gy.y; T /= max(length(T), 1e-9); B /= max(length(B), 1e-9);
  vec2 lie = (plate.xy * 2.0 - 1.0) * 1.5 * thick + (fibre.xy * 2.0 - 1.0) * near * 1.5;
  vec3 n = normalize(n0 + (T * lie.x + B * lie.y) * step(1e-12, dot(gx, gx) + dot(gy, gy)));
  W.split = smoothstep(0.42, 0.12, W.high);                              // down in a crack
  vec3 col = mix(barkA, barkB, clamp(0.15 + 0.55 * broad.g + 0.75 * (plate.b - 0.35), 0.0, 1.0)) * mix(1.0, 0.1 + 1.75 * fibre.b, near) * (0.65 + 1.1 * plate.b) * (1.0 - 0.7 * W.split);
  col = mix(col, col * vec3(0.78, 1.0, 1.02), slow.g);                      // greener and greyer in stretches
  // lichen in pale crusts where the bark is dry, moss in ragged cushions on what faces up and down in the cracks beside it
  float crust = smoothstep(0.6, 0.68, texture2D(uNoise, vec2(a * 2.0, s * 3.7 + own)).b * 0.6 + slow.a * 0.5) * smoothstep(0.35, 0.6, W.high) * open;
  col = mix(col, crustC * (0.5 + fibre.b), 0.5 * crust);
  W.tuft = texture(uDetail, vec3(at.xz * 9.0 + at.y * vec2(4.0, 6.0), 0.0));
  W.moss = smoothstep(0.44, 0.6, n0.y * 0.5 + 0.55 * slow.b + 0.35 * (broad.b - 0.5) + 0.3 * (W.tuft.a - 0.5) - 0.18 * W.high) * thick;
  W.col = mix(col, mix(mossA, mossB, W.tuft.b * 0.8 + 0.5 * (broad.r - 0.4)) * (0.35 + 1.2 * W.tuft.a), W.moss);
  W.n = normalize(mix(n, n0 + vec3(W.tuft.x * 2.0 - 1.0, 0.0, W.tuft.y * 2.0 - 1.0) * 0.9 * near, W.moss));
  // the light is inside the wood: sap in a few long veins that come near the skin and sink away, seen down in the cracks, and the wood round
  // them warmed by it. It wells up as a pulse goes by along the thread
  float line = abs(texture2D(uNoise, vec2(a + (broad.b - 0.5) * 0.12 + (plate.a - 0.5) * 0.05, s * 0.55 + own)).r - 0.5), wells = smoothstep(0.34, 0.6, texture2D(uNoise, vec2(own * 0.37, s * 0.7)).g + 0.3 * (slow.a - 0.5));
  W.sap = (smoothstep(0.035, 0.0, line) * (0.25 + 0.75 * smoothstep(0.7, 0.3, W.high)) + 0.2 * smoothstep(0.16, 0.0, line) * (0.4 + W.split) + 0.05 * W.split) * (0.12 + 0.88 * wells) * thick * (1.0 - 0.8 * W.moss);
  return W;
}`;

// how often the fibres repeat round a root `r` m thick
export const repeats = (r) => Math.max(1, Math.round(TAU * r * 0.8 / 0.12));
// how far from round it is, at angle A and s metres along (a number of its own): many fibres grown together, twisting as they go, with a knot here and there
export const fused = (A, s, own, lobes = 1) => 1 + lobes * (0.13 * Math.sin(2 * A + s * 6 + own) + 0.1 * Math.sin(3 * A - s * 9 + own * 2) + 0.9 * Math.max(0, Math.sin(s * 5.3 + own * 3) * Math.cos(A + own + s * 2) - 0.55));
