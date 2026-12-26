// Every one of the new world's cosmetics, act by act (made of: wild-looks.js; opened by: cosmetics.js)
import * as jungle from './wild-jungle.js';
import * as bog from './wild-bog.js';
import * as shore from './wild-shore.js';
import * as coast from './wild-coast.js';
const acts = [jungle, bog, shore, coast];
export const WILD_HATS = Object.assign({}, ...acts.map((a) => a.hats));
export const WILD_PATTERNS = Object.assign({}, ...acts.map((a) => a.patterns));
