// Every clip scene: the first file's (scenes.js), then the trailer's night scenes (night.js). Only the filming tool
// (tools/clips.mjs) loads this: the scenes are not part of the game or its checks, and the site doesn't serve tools/.
export * from './scenes.js';
import './night.js';

import './stillclaw.js';
