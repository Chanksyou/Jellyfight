// Wardrobe catalogue. Regenerate the static contact sheet with node tools/wardrobe.mjs.
import { OPTIONS, DEFAULT_LOOK } from './character.js';

export const palettes = [
  ['Moonlight','#758cff','#b8f5ff'], ['Cotton candy','#ff83c8','#86e8ff'],
  ['Deep abyss','#402183','#00eace'], ['Solar flare','#ff593d','#ffb52e'],
  ['Aurora','#00d7ac','#9b68ff'], ['Blossom','#f78da7','#ffcecd'],
  ['Toxic bloom','#94e83c','#18ae93'], ['Black pearl','#242239','#c79bff'],
  ['Disco','#f633a5','#643fff'], ['Ghost','#b5d5df','#e8ffff'],
];
export const starters = [
  ['Mochi','moon',1,'big','smile','sprout','shy'],
  ['Voltage','nettle',0,'angry','fangs','horns','chaotic'],
  ['Void','crystal',2,'cyclops','none','witch','royal'],
  ['Sunny','egg',3,'big','open','partyhat','goofy'],
  ['Bloom','lion',4,'sleepy','smile','flower','chill'],
  ['Katsu','box',5,'round','fangs','catears','curious'],
].map(([name,body,p,eyes,mouth,top,mood]) => {
  const [,color,accent] = palettes[p];
  return { ...DEFAULT_LOOK, name, body, color, accent, eyes, mouth, top, topColor: accent, mood };
});
// Each signature is a draft of ordinary, independently wearable pieces.
export const signatures = [
  ['Deep Sea','lantern','#151946','#16f7cc','#58ffee','obsidian','rings','lynx','pout','antennae','shy'],
  ['Disco Jelly','spool','#7244ed','#ff48bf','#2a0b88','pearl','mirror','nova','grin','tophat','goofy'],
  ['Dendi','nettle','#eab880','#55354a','#baf063','gummy','tabby','lynx','purr','catears','sassy'],
  ['Sakura','parasol','#f04684','#fff1ed','#59204d','opal','petals','joy','smile','flower','chill'],
  ['Royal Jelly','lantern','#e45c12','#ffdc54','#8b2346','gummy','glass','wink','smirk','crown','royal'],
  ['Cosmic Horror','spool','#301054','#ad32ff','#ff7854','glass','galaxy','oracle','fangs','horns','chaotic'],
  ['Apt. Survivor','parasol','#168d88','#ff932e','#152645','frost','stripes','wink','grin','beanie','curious'],
].map(([name,body,color,accent,eyeColor,finish,pattern,eyes,mouth,top,mood]) => ({
  ...DEFAULT_LOOK, name, body, color, accent, eyeColor, finish, pattern, eyes, mouth, top, topColor: accent, mood,
}));

export const collections = {
  Kitchen: ['chef','goldkettle','bottlecap','moustache','koi'],
  Bathroom: ['duck','showercap','bubble','bubblegum','frost'],
  Bedroom: ['sleepy','sock','lampshade','beanie','stars'],
  'Lost & found': ['thimble','paperboat','bow','monocle','rosette'],
  Office: ['stickynote','goldbook','goldspecs','stripes','rings'],
  'After hours': ['headset','pixelshades','comb','neon','galaxy'],
  Dendi: ['catears','fangs','freckles','fishbowl','hearts'],
};
export const atlas = [
  ...signatures.map((look,i) => ['signature',String(i),look]),
  ...starters.map((look,i) => ['starter',String(i),look]),
  ...Object.entries(OPTIONS).flatMap(([k,list]) => list.map(([id]) => [k,id,{
    ...DEFAULT_LOOK, color:'#267598', accent:'#ffaf70', topColor:'#ffba52',
    eyes: k === 'pattern' ? 'round' : 'big', [k]:id,
  }])),
];
export const atlasRows = Math.ceil(atlas.length / 12);
