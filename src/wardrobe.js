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
  ...starters.map((look,i) => ['starter',String(i),look]),
  ...Object.entries(OPTIONS).flatMap(([k,list]) => list.map(([id]) => [k,id,{
    ...DEFAULT_LOOK, color:'#267598', accent:'#ffaf70', topColor:'#ffba52',
    eyes: k === 'pattern' ? 'round' : 'big', [k]:id,
  }])),
];
