// The Shellwarden's eight arms: what each is doing, worked out as a chain of points the model draws her skin along
// (src/shellwarden-model.js), and the frame of her body they hang from. No joints: an arm is either on the ground, held
// where its suckers are planted, or free, a line of angles (`free`), or some of both (`lift`).
import * as THREE from 'three';

const { sin, cos, hypot, atan2, max, min, PI, abs, exp } = Math, TAU = PI * 2;
export const ARMS = 8, NODES = 20;
export const ROOT = 0.046, LEN = 0.42;                                // how far from her middle an arm begins, and how long it is at rest (m)
export const azimuth = (a) => (a + 0.5) * TAU / ARMS - (a > 3 ? TAU : 0);   // which way arm `a` points from straight ahead: 0..3 on her left (+x), 4..7 back round her right
export const thick = (u) => 0.033 * (1 - u) ** 0.95 + 0.0045;         // how thick it is, `u` along it (0 at her body, 1 the tip)

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
// her body's frame in the world: `pose` { x, y, z, yaw, pitch, roll } from `home`, y the middle of the ring her arms begin at, off the ground of her spot
export function bodyFrame(pose, home, to) { return to.compose(_p.set(home.x + pose.x, home.y + pose.y, home.z + pose.z), _q.setFromEuler(_e.set(-pose.pitch, pose.yaw, pose.roll)), _s); }
