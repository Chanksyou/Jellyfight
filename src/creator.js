// Creator changes stay in the draft until Save. Purchases, gifts and explicit slot saves persist.
import { PRINTS, SPECIES, SWATCHES, MOODS, OPTIONS, OWN_COLOR_TOPS, normalizeLook, randomLook } from './character.js';
import { esc } from './leaderboard.js';
import { requirement, unlocked, closed, shown, ofLight, needText, requirementText, feats, price, bank, buy, starterCredit, gifts, claim, hasGift, GOAL, trackedLook, histories } from './cosmetics.js';
import { icon } from './icons.js';
import { portraitCard, sendPicture } from './share-card.js';
import { shareUrl } from './source.js';
import { sfx } from './sfx.js';
import { LOOK } from './look.js';
import { WILD_PATTERNS } from './wild.js';
import { starters, signatures, atlas, atlasRows, palettes, wearHat } from './wardrobe.js';

const gestures = {
  chill:'Drifts gently', curious:'Leans in to investigate', sleepy:'Nods off',
  sassy:'Gives the side-eye', goofy:'Squashes and bounces', shy:'Hides and peeks back',
  royal:'Glides chin up', chaotic:'Does a barrel roll',
};
const tabs = ['Looks','Body','Colors','Face','Hats'];
const parts = { body:'Species', arms:'Arms', tentacles:'Tentacles', pattern:'Bell pattern', finish:'Finish', eyes:'Eyes', mouth:'Mouth', top:'Hats' };
const names = ['Rose','Coral','Orange','Gold','Lime','Mint','Blue','Indigo','Lilac','Ivory','Brown','Charcoal'];
const art = (key,id) => {
  const n = atlas.findIndex(([k,v]) => key === k && id === v);
  return `<span class="portrait" style="background-position:${n%12*100/11}% ${Math.floor(n/12)*100/(atlasRows-1)}%"></span>`;
};
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
function write(k,v) {
  try { localStorage.setItem(k,v); return true; } catch { return false; }
}
const slot = i => 'jellyrun.outfit.' + i;
// pieces bought or claimed since the wardrobe was last opened: their tiles keep a New mark until it next opens
const FRESH = 'jellyrun.freshLooks';
const freshList = () => { try { const a = JSON.parse(read(FRESH)); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch { return []; } };
function outfit(i) {
  try { const a = JSON.parse(read(slot(i))); if (a && typeof a === 'object') return normalizeLook(a); } catch {}
}
function count(event, key = '') {
  // Local aggregate counters only. Never send player names, colors or identifiers.
  try {
    const k = 'jf.wardrobeCounts', counts = JSON.parse(localStorage.getItem(k) || '{}');
    const id = event + (key ? '/' + key : '');
    counts[id] = (counts[id]|0)+1;
    localStorage.setItem(k,JSON.stringify(counts));
  } catch {}
}
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const pick = list => list[Math.floor(Math.random()*list.length)];
const title = s => s[0].toUpperCase() + s.slice(1);
const button = (act,label,extra='') => `<button type="button" data-act="${act}" ${extra}>${label}</button>`;
const fields = {Body:['body','arms','tentacles'], Colors:['color','accent','pattern','finish'], Face:['eyes','mouth','eyeColor'], Hats:['top','topColor']};

export class Creator {
  constructor(callbacks) {
    Object.assign(this,callbacks);
    this.el = document.createElement('div');
    this.el.innerHTML = `<style>${CSS}</style>
    <div id="creator" role="dialog" aria-modal="true" aria-label="Change your look" hidden>
      <header><h2>Change your look</h2><span class="pearls"></span>${button('cancel','Cancel')}</header>
      <nav aria-label="Categories">${tabs.map(t=>button('tab',t,`data-tab="${t}"`)).join('')}</nav>
      <div class="scroll"></div>
      <div class="need" aria-live="polite"></div>
      <footer>
        ${button('undo','↶','aria-label="Undo" title="Undo"')}
        ${button('redo','↷','aria-label="Redo" title="Redo"')}
        ${button('random',icon('reroll')+' Mix','class="ui-btn" aria-label="Surprise me"')}
        ${button('done','Save look','class="ui-btn ui-btn--primary"')}
      </footer>
      <aside>${button('compare','Original') }${button('view','Run view')}${button('photo','Photo')}</aside>
      <dialog class="studio" aria-label="Jelly portrait">
        <img alt="Portrait preview" hidden>
        <div>
          <h2>Jelly portrait</h2>
          <p role="status"></p>
          <label><input type="checkbox"> Include Jelly name</label>
          ${button('share',icon('share')+' Share','class="ui-btn ui-btn--primary"')}
          ${button('download','Save PNG')}
          ${button('back','Back to wardrobe')}
        </div>
      </dialog>
      <div class="cr-hint" role="status"></div>
    </div>`;
    this.panel = this.el.querySelector('#creator');
    this.studio = this.panel.querySelector('.studio');
    this.studio.addEventListener('close',()=>{ if (!this.studio.open) this.discardPhoto(); });
    this.studio.querySelector('input').addEventListener('change',()=>this.exposePhoto());
    this.body = this.panel.querySelector('.scroll');
    this.hint = this.panel.querySelector('.cr-hint');
    this.note = this.panel.querySelector('.need');
    this.panel.addEventListener('click',e => this.click(e));
    this.panel.addEventListener('input',e => this.input(e.target));
    this.panel.addEventListener('focusout', () => { this.lastInput = null; });
    this.panel.addEventListener('change',e => {
      if (e.target.dataset.k === 'name') e.target.value = this.look.name;
      if (e.target.type === 'color') {
        clearTimeout(this.pending);
        const k = e.target.dataset.k;
        if (e.target.value !== this.look[k]) this.push({...this.look,[k]:e.target.value}, k, e.target);
        this.render();
      }
    });
    this.panel.addEventListener('keydown', e => {
      e.stopPropagation();
      if (this.studio.open) return;
      if (e.key === 'Escape') this.cancel();
      if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
      if (e.key === 'Tab') {
        const all = [...this.panel.querySelectorAll('input,button:enabled')].filter(b=>b.offsetWidth);
        if (e.target === (e.shiftKey ? all[0] : all.at(-1))) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
      }
    });
  }
  mount(parent) { parent.appendChild(this.el); }
  get isOpen() { return !this.panel.hidden; }
  open(look) {
    this.original = this.look = normalizeLook(look);
    this.past = []; this.future = []; this.locks = new Set();
    this.tab = 'Looks'; this.runView = false; this.comparing = false; this.trying = null;
    this.named = this.look.name !== 'Jelly'; this.lastInput = null; this.replace = null; this.filter = 'All'; this.focus = 'body';
    this.opener = document.activeElement;
    this.thumbs = new Map();
    this.fresh = new Set(freshList()); write(FRESH,'[]');
    const credit = starterCredit();
    this.panel.hidden = false;
    this.render(); this.body.scrollTop = 0;
    this.panel.querySelector('[data-tab="Looks"]').focus({preventScroll:true});
    this.frame('body');
    if (credit) this.hint.textContent = '+' + credit + ' Pearls back for new starter items';
    count('creator_open');
  }
  discardPhoto() {
    this.snapshot = null;
    this.picture = null;
    const image = this.studio.querySelector('img');
    if (image.src) URL.revokeObjectURL(image.src);
    image.removeAttribute('src'); image.hidden = true;
  }
  async exposePhoto() {
    const d = this.studio, status = d.querySelector('p'), image = d.querySelector('img');
    const shot = this.snapshot, version = ++shot.version;
    const actions = d.querySelectorAll('[data-act=share],[data-act=download]');
    actions.forEach(b=>b.disabled=true);
    this.picture = null; image.hidden = true;
    status.textContent='Making portrait…';
    try {
      const blob = await portraitCard(shot.face,shot.look,SPECIES[shot.look.body].name,d.querySelector('input').checked);
      if (!blob) throw Error('No file');
      if (!d.open || this.snapshot!==shot || version!==shot.version) return;
      if (image.src) URL.revokeObjectURL(image.src);
      image.src = URL.createObjectURL(blob);
      image.hidden = false; this.picture = blob;
      status.textContent='1080 × 1350 PNG';
      actions.forEach(b=>b.disabled=false);
    } catch {
      if (shot===this.snapshot && version===shot.version) status.textContent='Could not make this portrait. Go back and try again.';
    }
  }
  close() {
    if (this.studio.open) this.studio.close();
    this.discardPhoto();
    clearTimeout(this.pending);
    this.panel.hidden = true;
    this.thumbs = null;
    this.body.replaceChildren();
    this.opener?.focus({preventScroll:true});
  }
  cancel() { count('creator_cancel'); this.onCancel(this.original); }
  frame(key) {
    this.focus = key;
    this.onFrame(this.runView ? 'run' : key);
    this.panel.querySelector('[data-act="view"]').textContent = this.runView ? 'Close up' : 'Run view';
  }
  thumbnail(i,a) {
    if (!this.thumbs.has(i)) this.thumbs.set(i,this.portrait(a));
    const url = this.thumbs.get(i);
    return url ? '<img class="portrait" alt="" src="'+url+'">' : art('body',a.body);
  }
  controls() {
    this.panel.querySelector('[data-act="photo"]').disabled = !!this.trying;
    this.panel.querySelector('[data-act="undo"]').disabled = !this.past.length;
    this.panel.querySelector('[data-act="redo"]').disabled = !this.future.length;
    this.panel.querySelector('[data-act="compare"]').textContent = this.comparing ? 'My edits' : 'Original';
  }
  clear() {
    const desc = this.body.querySelector('.blurb');
    if (desc) desc.textContent = SPECIES[this.look.body].blurb;
    this.note.textContent = '';
    this.hint.textContent = this.look.name + ' · Drag to spin';
    this.body.querySelector('.try')?.classList.remove('try');
    this.trying = null; this.comparing = false;
    this.controls();
  }
  restore() {
    if (this.trying || this.comparing) this.onPreview(this.look,false);
    this.clear();
  }
  push(next, focus, input = null) {
    const old = this.look;
    this.look = normalizeLook(next);
    if ((!input || this.lastInput !== input) && !same(old,this.look)) {
      this.past.push(old); if (this.past.length > 40) this.past.shift();
      this.future = [];
    }
    this.lastInput = input;
    if (focus === 'name') {
      this.named=true;
      this.restore(); this.onChange(this.look,'name'); return;
    }
    this.clear();
    if (!input) this.render();
    if (focus === 'mood') this.runView = false;
    this.frame(focus);
    this.onChange(this.look,focus);
    if (focus === 'mood') this.hint.textContent = title(this.look.mood) + ' · ' + gestures[this.look.mood];
    if (!input) count('cosmetic_equip',focus);
  }
  input(t) {
    if (t.dataset.k === 'name') this.push({...this.look,name:t.value},'name',t);
    else if (t.type === 'color') {
      clearTimeout(this.pending);   // (a new world pattern takes a moment to paint: only once the finger rests)
      this.pending = setTimeout(() => {
        if (!t.isConnected) return;
        this.push({...this.look,[t.dataset.k]:t.value},t.dataset.k,t);
        t.closest('.sw').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===t.value));
      }, WILD_PATTERNS[this.look.pattern] ? 160 : 16);
    }
  }
  render() {
    const L = this.look, B = bank(), F = feats(), tab = this.tab;
    const active = document.activeElement, scroll = this.body.scrollTop;
    const target = active && this.body.contains(active) ? JSON.stringify(active.dataset) : null;
    this.clear();
    this.panel.querySelector('.pearls').innerHTML = icon('pearl') + B.pearls.toLocaleString() + ' Pearls';
    this.panel.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
    const tile = (k,v,label) => {
      const cost = price(k,v), shut = closed(k,v,F), need = requirement(k,v) || shut, open = unlocked(k,v,F,B.bought);
      const extra = open ? '' : need ? (shut ? icon('pearl')+' '+cost+' ' : icon('star'))+icon('lock') : icon('pearl')+' '+cost;
      const kind = need && !shut ? 'award' : cost ? 'shop' : 'free';
      const fresh = this.fresh?.has(k+':'+v);
      return `<button class="ui-chip ${open?'':'locked'}" data-kind="${kind}" data-k="${k}" data-v="${v}" aria-pressed="${L[k]===v}" aria-label="${esc(label+(fresh?', new':'')+(open?'':need?', locked':', '+cost+' Pearls'))}">${art(k,v)}<span>${esc(label)}</span>${extra ? '<small>'+extra+'</small>':''}${fresh ? '<i class="new" aria-hidden="true">New</i>':''}</button>`;
    };
    // the new world's own, under the others (none of them before it is open to players)
    const light = (k,list) => { const own = list.filter(([v])=>ofLight(k,v)&&shown(k,v)); return own.length ? '<p class="light">From Again, Little Light</p><div class="chips">'+own.map(([v,n])=>tile(k,v,n)).join('')+'</div>' : ''; };
    const section = (k,list=OPTIONS[k]) => `<section><h3>${parts[k]}${button('shuffle','Mix','data-key="'+k+'"')}${button('lock',this.locks.has(k)?'Pinned':'Pin','data-key="'+k+'" aria-pressed="'+this.locks.has(k)+'"')}</h3>
      <div class="chips">${list.filter(([v])=>!ofLight(k,v)).map(([v,n])=>tile(k,v,n)).join('')}</div>${light(k,list)}</section>`;
    const colors = (k,label) => `<h3>${label}</h3><div class="sw">${SWATCHES.map((v,i)=>`<button data-k="${k}" data-v="${v}" aria-label="${names[i]}" style="--c:${v}" aria-pressed="${L[k].toLowerCase()===v}"></button>`).join('')}<input type="color" aria-label="Custom ${label}" data-k="${k}" value="${L[k]}"></div>`;
    const gift = hasGift(B) ? `<h3>First run · pick one free</h3><div class="chips">${gifts.filter(g=>!B.bought.includes(g)).map(g=>{
      const [k,v]=g.split(':');
      return button('gift',art(k,v)+OPTIONS[k].find(x=>x[0]===v)[1],`class="ui-chip" data-item="${g}"`);
    }).join('')}</div>` : '';
    let html = '';
    if (tab === 'Looks') {
      const stat = histories().find(x=>x.name===L.name), goal = trackedLook();
      html = gift + (goal ? `<p>Tracking · ${esc(goal)} ${button('untrack','Stop')}</p>` : '') +
        `<label class="identity">Jelly name<input type="text" data-k="name" maxlength="16" value="${esc(L.name)}"></label>
        ${stat ? `<p>${stat.runs|0} runs · ${stat.wins|0} wins · ${stat.kills|0} bugs${stat.first?' · First escape '+esc(String(stat.first)):''}</p>`:''}
        <h3>Try a look</h3><div class="chips starters">${starters.map((a,i)=>button('start',art('starter',String(i))+a.name,`class="ui-chip" data-i="${i}"`)).join('')}</div>
        <h3>Signature sets</h3><div class="chips starters">${signatures.map((a,i)=>button('signature',art('signature',String(i))+a.name,`class="ui-chip" data-i="${i}"`)).join('')}</div>
        <h3>My jellies</h3><div class="slots">${[0,1,2].map(i=>{
          const a=outfit(i), attr=`data-i="${i}"`;
          return `<div>${a?button('load',this.thumbnail(i,a)+esc(a.name),attr):''}${button('store',a?(this.replace===i?'Confirm replace':'Replace'):'Save here',attr)}</div>`;
        }).join('')}</div>
        <h3>Personality</h3><p>Tap a mood to preview its title pose. All moods play the same.</p>
        <div class="filters">${MOODS.map(v=>`<button data-k="mood" data-v="${v}" aria-pressed="${L.mood===v}">${title(v)}</button>`).join('')}</div>`;
    } else if (tab === 'Body') html = section('body') + `<p class="blurb">${SPECIES[L.body].blurb}</p><p>Species changes your look. Choose your abilities when you play.</p>` + section('arms') + section('tentacles');
    else if (tab === 'Colors') html = `<h3>Palettes ${button('invert','Swap colors')}${button('lock',this.locks.has('color')?'Pinned':'Pin','data-key="color"')}</h3>
      <div class="palettes">${palettes.map(([name,a,b],i)=>button('palette',`<i style="background:linear-gradient(115deg,${a} 50%,${b} 50%)"></i>${name}`,`data-i="${i}" aria-pressed="${a===L.color&&b===L.accent}"`)).join('')}</div>`
      + section('pattern',OPTIONS.pattern.filter(([id])=>!Object.hasOwn(PRINTS,id)))
      + `<h3>Trophy prints · ${F.achievements.filter(id=>Object.values(PRINTS).some(([,a])=>a===id)).length}/${Object.keys(PRINTS).length}</h3>
        <p>Win a challenge in Trophies to unlock its print. Tap any print to try it on.</p>
        <div class="chips">${Object.entries(PRINTS).map(([id,[name]])=>tile('pattern',id,name)).join('')}</div>`
      + section('finish') + colors('color','Bell and tentacles') + colors('accent','Arms and rim');
    else if (tab === 'Face') html = section('eyes') + section('mouth') + colors('eyeColor','Eye color');
    else {
      const filter = ['All','Owned','Shop','Awards'];
      html = `<div class="filters">${filter.map(v=>button('filter',v,`data-filter="${v}" aria-pressed="${v===this.filter}"`)).join('')}</div>` +
        (!OWN_COLOR_TOPS.includes(L.top) ? `<details><summary>Hat color</summary>${colors('topColor','Hat color')}</details>`:'') +
        section('top',OPTIONS.top.filter(([v])=>this.filter==='All'||(this.filter==='Owned'?unlocked('top',v,F,B.bought):this.filter==='Shop'?price('top',v):requirement('top',v))));
    }
    const expanded = [...this.body.querySelectorAll('details')].map(d=>d.open);
    const sections = {
      Looks:[...(gift ? ['Gift'] : []),'Starters','Sets','Saved','Mood'],
      Body:['Species','Arms','Tentacles'], Face:['Eyes','Mouth','Eye color'], Colors:['Palettes','Pattern','Prints','Finish','Bell','Arms'] };
    const links = sections[tab];
    const jumps = links ? '<div class="jump">'+links.map((n,i)=>button('jump',n,'data-i="'+i+'"')).join('')+'</div>' : '';
    this.body.innerHTML = jumps + html;
    this.body.querySelectorAll('details').forEach((d,i)=>d.open=!!expanded[i]);
    this.body.scrollTop = scroll;
    if (target) [...this.body.querySelectorAll('button,input')].find(b=>JSON.stringify(b.dataset)===target)?.focus({preventScroll:true});
  }

  tryOn(b,k,v) {
    this.clear();
    const name = OPTIONS[k].find(x=>x[0]===v)[1], cost=price(k,v), have=bank().pearls, F=feats(), shut=closed(k,v,F);
    const says = name + ' · ' + (shut ? cost+' Pearls, once you '+needText(shut,F) : cost ? cost+' Pearls' : requirementText(requirement(k,v),F));
    this.trying = [k,v]; this.controls(); b.classList.add('try');
    this.note.dataset.for = k;
    this.note.innerHTML = `<span>${esc(says)}${!shut&&cost>have?' · '+(cost-have)+' more':''}</span>` +
      (cost && !shut && cost<=have ? button('buy','Buy & equip',`data-buy="${k}" data-v="${v}"`) :
        button('track',read(GOAL)===k+':'+v?'Untrack':'Track'));
    this.hint.textContent = 'Trying it on · '+says;
    if (k==='body' && this.body.querySelector('.blurb')) this.body.querySelector('.blurb').textContent = SPECIES[v].blurb;
    this.frame(k);
    this.onPreview(this.wear(this.look,k,v),true);
    count('cosmetic_preview',k+':'+v);
  }
  click(e) {
    const b=e.target.closest('button');
    if (!b || b.disabled) return;
    const {act,k,v,key,tab,item} = b.dataset, i=Number(b.dataset.i), L=this.look;
    this.lastInput = null;
    if (act!=='store') this.replace=null;
    if (act!=='buy') sfx.uiPress(act==='done');
    if (act==='photo') {
      const look = this.comparing ? this.original : L;
      this.studio.querySelector('input').checked = false;
      this.snapshot = { look, face:this.photograph(look), version:0 };
      this.exposePhoto();
      this.studio.showModal();
      return;
    }
    if (act==='back') return this.studio.close();
    if (act==='share' || act==='download') {
      const shot = this.snapshot;
      sendPicture(this.picture,'jelly-portrait.png',`My Jelly · ${shareUrl('share-look')}`,act==='download')
        .catch(()=>{ if (this.snapshot===shot) this.studio.querySelector('p').textContent='Could not save. Try again.'; });
      return;
    }
    if (act==='jump') {
      const el=this.body.querySelectorAll('h3')[i];
      if (el) {
        this.body.scrollTop += el.getBoundingClientRect().top - this.body.getBoundingClientRect().top;
        el.tabIndex=-1; el.focus({preventScroll:true});
      }
      return;
    }
    if (act==='done') {
      this.restore(); count('creator_save',same(L,this.original)?'unchanged':'changed'); this.onDone(L); return;
    }
    if (act==='cancel') return this.cancel();
    if (act==='compare') {
      if (this.comparing) return this.restore();
      this.restore(); this.comparing=true; this.controls(); this.onPreview(this.original,false);
      this.hint.textContent='Original look · tap My edits to return'; return;
    }
    if (act==='view') { this.runView=!this.runView; this.frame(this.focus); return; }
    if (act==='tab' || act==='filter') {
      this.restore(); this.body.replaceChildren();
      this.tab=tab || this.tab; this.filter=b.dataset.filter || 'All';
      this.render(); this.body.scrollTop=0;
      this.frame(({Face:'eyes',Hats:'top'})[this.tab] || 'body');
      if (act==='filter') this.body.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      count('creator_category',this.tab); return;
    }
    if (act==='track' || act==='untrack') {
      const id=act==='untrack'?null:this.trying?.join(':');
      const off=!id || id===read(GOAL);
      if (!write(GOAL,off?'':id)) { this.hint.textContent='Storage unavailable'; return; }
      count('cosmetic_track',off?'off':id);
      if (!id) { this.restore(); this.render(); }
      else { this.hint.textContent=off?'Tracking stopped':trackedLook(); b.textContent=off?'Track':'Untrack'; }
      return;
    }
    if (act==='buy' || act==='gift') {
      const [part,id]=item ? item.split(':') : this.trying;
      if (!(item ? claim(item) : buy(part,id))) { this.hint.textContent='Could not save this choice'; return; }
      const from = b.getBoundingClientRect();
      sfx.purchase(); this.fresh.add(part+':'+id); write(FRESH,JSON.stringify([...new Set([...freshList(),part+':'+id])]));
      this.push(this.wear(L,part,id),part);
      this.onBought?.(part,id); this.burst(from);
      this.hint.textContent='Unlocked · '+OPTIONS[part].find(x=>x[0]===id)[1];
      this.hint.animate?.([{opacity:0.3},{opacity:1}],{duration:300});
      count(item?'first_gift':'cosmetic_purchase',part+':'+id); return;
    }
    if (act==='undo' || act==='redo') {
      const [from,to]=act==='undo'?[this.past,this.future]:[this.future,this.past];
      if (!from.length) return;
      to.push(L); this.look=from.pop(); this.render(); this.onChange(this.look,'body');
      this.frame('body'); count('creator_'+act); return;
    }
    if (act==='lock') {
      const keys = key==='color'?['color','accent']:key==='top'?['top','topColor']:key==='eyes'?['eyes','eyeColor']:[key];
      const pinned=this.locks.has(key);
      for (const field of keys) pinned?this.locks.delete(field):this.locks.add(field);
      this.restore(); this.render(); return;
    }
    if (act==='store') {
      this.restore();
      if (outfit(i) && this.replace!==i) { this.replace=i; this.render(); return; }
      if (!write(slot(i),JSON.stringify(L))) { this.hint.textContent='Storage unavailable'; return; }
      this.thumbs.delete(i); count('look_preset_save'); this.replace=null; this.render(); this.hint.textContent='Saved to My jellies'; return;
    }
    if (act==='load') {
      const a=outfit(i);
      if (!a || Object.keys(OPTIONS).some(field=>a[field]!==this.original[field] && !unlocked(field,a[field]))) {
        this.hint.textContent='This look needs a cosmetic you don’t own'; return;
      }
      this.named=true; return this.push(a,'body');
    }
    if (act==='start' || act==='signature') {
      const preset = (act==='start' ? starters : signatures)[i];
      return this.push({...preset,name:this.named?L.name:preset.name},'body');
    }
    if (act==='invert') return this.push({...L,color:L.accent,accent:L.color},'color');
    if (act==='palette') return this.push({...L,color:palettes[i][1],accent:palettes[i][2]},'color');
    if (act==='random' || act==='shuffle') {
      const f=feats(), bought=bank().bought, next={...L};
      const random=randomLook((part,id)=>unlocked(part,id,f,bought));
      const [,color,accent]=pick(palettes);
      Object.assign(random,{color,accent,topColor:accent,finish:pick(OPTIONS.finish.filter(([id])=>unlocked('finish',id,f,bought)))[0]});
      const keys=key?[key]:fields[this.tab] || Object.values(fields).flat();
      for (const field of keys) if (!this.locks.has(field)) next[field]=random[field];
      if (key && !this.locks.has(key) && next[key]===L[key]) {
        const choices=OPTIONS[key].filter(([id])=>id!==L[key] && unlocked(key,id,f,bought));
        if (choices.length) next[key]=pick(choices)[0];
      }
      count('creator_randomize',key||this.tab);
      return this.push(next,key || 'body');
    }
    if (!k) return;
    if (!unlocked(k,v)) return this.tryOn(b,k,v);
    this.push(this.wear(L,k,v),k);
  }
  // Pearls burst from where the price was (transform and opacity only; none under Reduce effects)
  burst(from) {
    if (document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const n = LOOK.num('creator-buy-pearls', 10), x = from.left + from.width / 2, y = from.top + from.height / 2;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'); p.className = 'cr-pearl'; p.style.left = x + 'px'; p.style.top = y + 'px';
      this.el.appendChild(p);
      const a = -Math.PI / 2 + (i / n - 0.5) * 2.4, d = 50 + 40 * ((i * 7) % 5) / 4;
      p.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1)`, opacity: 1, offset: 0.6 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 24}px)) scale(.6)`, opacity: 0 }],
        { duration: LOOK.num('creator-buy-burst-ms', 700), easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
    }
  }
  wear(look,k,v) { return k === 'top' ? wearHat(look,v) : {...look,[k]:v}; }
}

const CSS = `
#creator {
  --width: min(410px, 47vw);
  position:fixed; z-index:20; inset:0 0 0 auto; width:var(--width);
  background:url("./assets/ui/caustic-wash.webp") 0 0 / 220px repeat, linear-gradient(160deg,var(--ui-panel-raised),var(--ui-deep));
  color:var(--ui-ink); font: 500 var(--ui-size-label)/1.25 var(--ui-font-text);
  display:flex; flex-direction:column; box-sizing:border-box;
  border:1px solid var(--ui-glass-rim); box-shadow:0 0 30px var(--ui-shade);
}
#creator[hidden],#creator .studio [hidden] {display:none}
#creator .studio {color:var(--ui-ink);background:var(--ui-deep);border:1px solid var(--ui-glass-rim);border-radius:22px;padding:14px;max-height:90dvh;max-width:94vw;box-sizing:border-box;text-align:center}
#creator .studio[open] {display:flex;align-items:center;gap:14px}
#creator .studio::backdrop {background:#010917d9}
#creator .studio img {width:min(52vw,65dvh,480px);height:auto;border-radius:12px}
#creator .studio div {display:grid;gap:7px;min-width:0}
#creator .studio h2,#creator .studio p {margin:0}
#creator .studio p {color:var(--ui-mint)}
#creator .studio label {display:flex;align-items:center;gap:6px;justify-content:center;cursor:pointer}
#creator .studio [type=checkbox] {width:21px;min-height:21px;height:21px;accent-color:var(--ui-mint)}
#creator .studio .ui-btn {color:var(--ui-gold-ink)}
@media(orientation:portrait) {
  #creator .studio[open] {flex-direction:column}
  #creator .studio img {width:min(80vw,40dvh,480px)}
  #creator .studio div {width:100%}
}
#creator :is(header,footer,nav,h3,.need,.identity,.filters) {display:flex;align-items:center;gap:6px;flex:none}
#creator button,#creator summary,#creator input {font:inherit;color:inherit;cursor:pointer;min-height:var(--ui-target);box-sizing:border-box}
#creator button {border-radius:14px;min-width:44px;padding:4px 8px}
#creator button:not(.ui-btn,.ui-chip),#creator input {border:1px solid var(--ui-glass-rim);background:#05193599}
#creator button:disabled {opacity:.38;cursor:default}
#creator button[aria-pressed=true],#creator button.try {border-color:var(--ui-mint);background-color:#176366;box-shadow:inset 0 0 0 1px var(--ui-mint)}
#creator button.try {border-color:var(--ui-gold);box-shadow:inset 0 0 0 1px var(--ui-gold)}
#creator :focus-visible {outline:2px solid var(--ui-gold);outline-offset:-3px}
#creator header,#creator footer,#creator .need {padding:7px 12px}
#creator h2 {font:600 var(--ui-size-heading)/1.05 var(--ui-font-display);margin:0 auto 0 0}
#creator .pearls,#creator small {display:flex;align-items:center;gap:3px;color:var(--ui-gold)}
#creator .ui-icon {width:1em;height:1em}
#creator nav {padding:0 10px 7px;border-bottom:1px solid var(--ui-line);gap:3px}
#creator nav button,#creator .filters button {flex:1;padding:3px;font-weight:600}
#creator .scroll {overflow:auto;flex:1;min-height:0;padding:0 12px 20px;overscroll-behavior:contain}
#creator h3 {margin:8px 0;color:var(--ui-mint);font:600 var(--ui-size-body)/1.2 var(--ui-font-text)}
#creator h3 button {font-size:var(--ui-size-label);color:var(--ui-ink)}
#creator h3 button:first-of-type {margin-left:auto}
#creator p {color:var(--ui-ink-dim);margin:8px 0;line-height:1.4}
#creator .identity {margin:10px 0 14px;justify-content:space-between}
#creator input[type=text] {border-radius:14px;padding:0 12px;width:65%;font-size:16px;cursor:text}
#creator .chips,#creator .slots,#creator .palettes {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
#creator .starters,#creator .slots {grid-template-columns:repeat(3,minmax(0,1fr))}
#creator .palettes {grid-template-columns:repeat(2,minmax(0,1fr));margin:8px 0}
#creator .palettes button {display:flex;gap:8px;align-items:center;text-align:left}
#creator .palettes i {width:28px;height:28px;border-radius:50%;box-shadow:inset 0 2px 4px #ffffff99;flex:none}
#creator .chips .ui-chip,#creator .slots button {position:relative;display:flex;flex-direction:column;align-items:center;justify-content:start;width:100%;padding:3px 3px 7px;gap:4px;color:var(--ui-ink);white-space:normal;overflow-wrap:anywhere;font-size:var(--ui-size-label);line-height:1.15}
#creator .slots button {justify-content:center}
#creator .portrait {display:block;width:min(100%,86px);aspect-ratio:1;background:url("./assets/ui/wardrobe.webp") 0 0 / 1200% ${atlasRows*100}%;border-radius:11px}
#creator .starters .portrait {width:100%}
#creator .chips .new {position:absolute;top:4px;left:4px;font:700 10px/1 var(--ui-font-text);font-style:normal;letter-spacing:.06em;text-transform:uppercase;color:var(--ui-gold-ink);background:var(--ui-gold);border-radius:20px;padding:3px 6px}
.cr-pearl {position:fixed;z-index:40;width:10px;height:10px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 35% 30%,#fff,var(--ui-frame-shop) 45%,#7aa6c4)}
#creator .chips [data-kind=shop] {border-color:var(--ui-frame-shop);box-shadow:inset 0 0 0 1px var(--ui-frame-shop-glow),0 0 8px var(--ui-frame-shop-glow)}
#creator .chips [data-kind=award] {border-color:var(--ui-frame-award);box-shadow:inset 0 0 0 1px var(--ui-frame-award-glow),0 0 10px var(--ui-frame-award-glow);overflow:hidden}
#creator .chips [data-kind=award]::before {content:'';position:absolute;inset:0 auto 0 0;width:40%;background:linear-gradient(115deg,transparent,var(--ui-frame-award-sheen),transparent);transform:translateX(-120%);animation:cr-sheen var(--ui-frame-sheen-time) linear infinite;pointer-events:none}
@keyframes cr-sheen {60%,100% {transform:translateX(300%)}}
body.calm #creator .chips [data-kind=award]::before {animation:none;opacity:0}
@media (prefers-reduced-motion:reduce) {#creator .chips [data-kind=award]::before {animation:none;opacity:0}}
#creator .jump {display:flex;gap:4px;overflow:auto;padding-top:4px}
#creator .jump button {flex:1;color:var(--ui-mint);background:none;border:0;padding:0 3px;white-space:nowrap}
#creator footer .ui-btn--primary {font:600 var(--ui-size-body)/1.1 var(--ui-font-display);color:var(--ui-gold-ink)}
#creator footer [data-act=random] {min-width:75px}
#creator .cr-hint {overflow-wrap:anywhere}
#creator img.portrait {background:none}
@media(min-width:641px) and (max-height:450px) {
  #creator .starters .portrait {max-width:76px}
  #creator .identity {margin:6px 0}
  #creator .chips .ui-chip {font-size:12px}
  #creator aside {top:5px}
}
@media(max-width:640px) and (orientation:landscape) {
  #creator {--width:53vw}
  #creator button {padding:2px 4px}
  #creator .chips:not(.starters) {grid-template-columns:repeat(3,minmax(0,1fr))}
}
#creator .chips [aria-pressed=true]::after {content:'✓';position:absolute;top:4px;right:4px;background:var(--ui-mint);color:#03242e;border-radius:20px;padding:2px 5px}
#creator small {font-size:inherit}
#creator .filters,#creator .sw {display:flex;flex-wrap:wrap;margin:10px 0}
#creator .sw button,#creator .sw input {padding:6px;width:44px;height:44px;border:0;background:none}
#creator .sw button::before {content:'';display:block;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 20%,#fffa,transparent 50%),var(--c)}
#creator .sw [aria-pressed=true]::before {content:'✓';font-weight:bold;text-shadow:0 1px 4px black;line-height:30px}
#creator summary {line-height:44px;border-bottom:1px solid var(--ui-line)}
#creator .need {color:var(--ui-gold);background:var(--ui-panel-raised);justify-content:space-between}
#creator .need:empty {display:none}
#creator .need button {flex:none}
#creator footer {border-top:1px solid var(--ui-line);padding-bottom:max(8px,env(safe-area-inset-bottom))}
#creator footer .ui-btn--primary {flex:1}
#creator footer button:is([data-act=undo],[data-act=redo]) {font-size:23px}
#creator aside,#creator .cr-hint {position:fixed;left:0;right:var(--width);text-align:center}
#creator aside {flex-wrap:wrap;top:max(10px,env(safe-area-inset-top));display:flex;gap:6px;justify-content:center}
#creator .cr-hint {bottom:10px;pointer-events:none;text-shadow:0 1px 3px #001;padding:0 8px}
@media(max-width:640px) and (orientation:portrait) {
  #creator {--width:0px;top:40%;width:100%;border-radius:20px 20px 0 0}
  #creator .cr-hint {bottom:calc(60% + 6px)}
}
@media(max-width:365px),(max-height:450px) {
  #creator .chips:not(.starters) {gap:4px}
  #creator header,#creator footer,#creator .need,#creator nav {padding:3px 5px}
  #creator nav {overflow-x:auto}
  #creator header {font-size:12px}
  #creator h2 {font-size:15px}
}
@media(hover:hover) {#creator button:hover:not(:disabled) {border-color:var(--ui-mint)}}
@media(prefers-reduced-motion:no-preference) {
  body:not(.calm) #creator button {transition:transform var(--ui-fast) var(--ui-ease-arrive)}
  body:not(.calm) #creator button:active {transform:scale(.96)}
}
`;
