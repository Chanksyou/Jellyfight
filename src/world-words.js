// What a run says at its turns, in each world's own words: the apartment's as they have always been, and those of "Again, Little Light"
// (the story: a soldier of the Elderbell, a little light, made again after every death). Treasure and bug names have a home of their own,
// content/worlds/wild.kdl. `place` is a land's name (stages.js WORLDS).
export const the = (place) => place.replace(/^The /, 'the ');   // in the middle of a sentence

const APARTMENT = {
  start: 'Midnight. You\'re a 9 cm jellyfish.<br>This apartment wants you dead. Survive until dawn.',
  died: 'You dried out', diedSub: 'Back to a polyp. Another run awaits.', by: 'Dried out by', diedOf: 'Dried out', survived: 'Survived until dawn',
  freed: (name, self, area) => `${name} is beaten! It left a Treasure on the ${area}.`,
  won: 'You won!', again: 'Play again',
  reborn: (s) => `Back to a polyp… you bloom again in ${s} s.`,
  gift: 'A Legendary Treasure', giftSub: (next) => `Choose a Treasure for act ${next.id}.`,
  grow: (next) => `Choose how your attack grows for act ${next.id}.`,
  done: (act) => `Act ${act} complete`, onward: (next) => `On to act ${next.id} →`,
};
const WILD = {
  start: 'Night. The Elderbell made you, a 9 cm jellyfish.<br>The jungle has been taken from her. Take it back.',
  died: 'Your light went out', diedSub: '', by: 'Put out by', diedOf: 'Went out', survived: 'Free at sea',   // (diedSub: what the Elderbell says, deaths.js)
  freed: (name, self, area) => `${name} is ${self} again. A Treasure is on the ${area}.`,   // (an Elite beaten: the corruption is off it)
  won: 'You are free', again: 'Wake again',
  reborn: (s) => `Your light goes out… it wakes again in ${s} s.`,
  gift: 'A gift from the Elderbell', giftSub: (next) => `Choose a Legendary Treasure for ${the(next.subtitle)}.`,
  grow: (next) => `Choose how your attack grows for ${the(next.subtitle)}.`,
  done: (act, place) => `${place} ${/s$/.test(place) ? 'are' : 'is'} behind you`, onward: (next) => `On to ${the(next.subtitle)} →`,
};
export const wordsOf = (wild) => (wild ? WILD : APARTMENT);
