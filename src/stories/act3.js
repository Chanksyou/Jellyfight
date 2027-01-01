// Stories: act 3: the bedroom and the Great White One (played in a page opened on act 3). Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { bus, PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { LOOK } from '../look.js';
import { STAGES, nav } from '../stages.js';
import { STAGE3 } from '../stage3.js';
import { unlock as unlockAudio, audio, sfx } from '../sfx.js';
import { juice } from '../juice.js';
import { ATTACKS as SHARK_ATTACKS } from '../shark.js';
import { buildShark } from '../shark-model.js';
import { G, JUMP_FEET, V, act3, keptOut, bossHits, cameraGlide, cameraInCorners, cameraSpots, cameraStory, cameraTour, everyAttack, fresh, bossFrame, holdJelly, near, ok, offs, sharkFight, r3, record, shownWarnings, sim, spawn, spy, step, stripLine, stub, tp, volumePairs } from './kit.js';

// --- act 3: the bedroom (stage3.js). These play in a page opened on act 3, carrying a level-10
act3('carries-the-run', {
  about: 'Act 3 starts in the bedroom with what act 2 left you: level, Treasures, evolutions and the score so far.',
  setup() { fresh(); },
  play() {
    const { run, player } = G();
    const inBedroom = run.stage.rooms.includes('Bedroom') && run.inStage(player.position.x, player.position.z);
    return ok(run.stage.id === 3 && run.level === 10 && run.owned.has('redEnvelope') && run.owned.has('nailClipper') && run.evolved.length === 2 && run.score() >= 12000 && inBedroom,
      { act: run.stage.id, level: run.level, owned: [...run.owned], evolved: run.evolved, score: run.score(), at: r3(player.position) });
  },
});
act3('nothing-under-the-bed', keptOut({
  about: 'The jelly can\'t get in under the bed: swimming at it from the side or the foot, even jumping, it gets no further than under the frame\'s rails (it used to walk on in and up among the slats, where six layers of bed hid it and the camera saw only a brown blur), and the camera stays clear of it there.',
  from: [[1.0, 9.5], [1.0, 10.4], [1.0, 9.2]], yaw: Math.PI / 2, look: [0, Math.PI / 2, 2.5],
  inside: (p) => { const r = G().player.cfg.radius; return p.x - r < 0.63 && p.x + r > -0.92 && p.z + r > 9.09 && p.z - r < 11.2 && p.y < 0.29; },
}));
act3('nothing-under-the-foot-of-the-bed', keptOut({
  about: 'Nor from the foot of the bed.',
  from: [[0.2, 8.7], [-0.5, 8.7]], yaw: Math.PI, look: [Math.PI, 2.5, -2.5],
  inside: (p) => { const r = G().player.cfg.radius; return p.x < 0.64 && p.x > -0.92 && p.z - r > 9.065 && p.y < 0.29; },
}));

act3('night-dragonflies-mantises-then-nests', {
  about: 'The act 3 night: dragonflies from the start, praying mantises from 0:45, and from 1:30 two wasp nests at two of the spots the act lists (none before). Only act 3\'s Bugs come.',
  // on the open floor at the act's start: a mantis walks, so it only spawns on floor level with the jelly
  setup() { fresh({ waves: true, elites: false }); tp(1.0, 0.05, 8.85, 0); },
  play() {
    const { run, enemies } = G();
    const pool = new Set(CONTENT.waves.bugs.filter((b) => b.act === 3).map((b) => b.id));
    // a stretch of the night held at time t: what comes (killed as it comes, so the cap never stops it)
    const during = (t, frames) => {
      const seen = new Set();
      step(frames, () => {
        run.t = t;
        for (const e of enemies.list) if (!e.dead && !e.proxy) { seen.add(e.type); if (e.type !== 'nest') enemies.kill(e, true); }
      });
      return seen;
    };
    const early = during(10, 900), later = during(70, 6000);   // a longer hold at 1:10: act 3's rate is lower now, so a mantis turns up more slowly
    const nestsBefore = enemies.list.filter((e) => !e.dead && e.type === 'nest').length;
    run.t = 89.5;
    step(60);
    const nests = enemies.list.filter((e) => !e.dead && e.type === 'nest');
    const listed = nests.every((n) => STAGE3.nests.spots.includes(n.spot)) && new Set(nests.map((n) => n.spot)).size === nests.length;
    const stray = [...early, ...later].filter((t) => !pool.has(t) && t !== 'nest');
    return ok([...early].join() === 'dragonfly' && later.has('mantis') && later.has('dragonfly') && !nestsBefore && !early.has('nest') && !later.has('nest') && nests.length === 2 && listed && !stray.length,
      { early: [...early], later: [...later], nestsBefore, nests: nests.map((n) => n.spot?.on), stray });
  },
});
act3('stag-beetles-from-1-00', {
  about: 'A roll favoring the last eligible bug cannot spawn a stag beetle before 1:00, but spawns one at exactly 1:00.',
  setup() { fresh({ waves: true, elites: false }); },
  play() {
    const { run, enemies, player } = G();
    stub(Math, 'random', () => .999999);
    stub(run, 'spawnPoint', () => player.position.clone()); // eligibility is separate from scenery placement
    const during = t => {
      enemies.clear(); run.t = t; run.spawnAcc = 1; run.spawnWaves(0);
      return enemies.list.filter(e => e.type === 'beetle').length;
    };
    const before = during(59.999), after = during(60);
    return ok(!before && after > 0, { before, after });
  },
});
act3('stag-beetle-with-sound', {
  about: 'The stag beetle\'s charge, shot and hit play their sounds on live audio without an error (a sound called without its length once threw in real play).',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(1.0, 0.05, 8.85, 0); },
  async play() {
    unlockAudio();
    await new Promise((r) => setTimeout(r, 200));
    fresh({ hurt: true, elites: false, bubbles: false, lash: false });
    tp(1.0, 0.05, 8.85, 0);
    const e = spawn('beetle', near(0.4, 0)), log = record('damage_taken');
    e.shotCd = 0.2;
    let charged = false;
    step(60 * 5, () => { if (e.state === 'charge') charged = true; return log.some((d) => d.source === 'beetle'); });
    const hit = log.find((d) => d.source === 'beetle');
    return ok(!!audio() && charged && hit?.amount > 0, { audio: !!audio(), charged, hit: hit?.amount });
  },
});
act3('act-3-is-tougher', {
  about: 'Act 3 is scaled for a level-10 jelly: its Bugs have 3x the health, hits on you do 2x, and each kill drops 1.4x the XP.',
  setup() { fresh({ hurt: true, elites: false }); },
  play() {
    const { run, enemies, xpDrops } = G(), stage = run.stage;
    const fly = enemies.spawn('dragonfly', near(0.5, 0), stage.toughness);
    const bugX = fly.maxHp / fly.T.hp;
    run.iFrames = 0;
    const m0 = run.health;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 2, source: 'test' });
    const took = m0 - run.health;
    let dropped = 0;
    stub(xpDrops, 'drop', (p, v, n) => { dropped += v * n; });
    run.onKill({ pos: near(0.1, 0), r: 0.01, xp: 5 });
    return ok(bugX === 3 && Math.abs(took - 4) < 0.01 && dropped === 7, { bugX, took: +took.toFixed(2), dropped });
  },
});
act3('treasure-spots', {
  about: 'Treasures can turn up all over the bedroom (the floor, the bed, the dresser), each on a real surface you can reach.',
  setup() { fresh(); },
  play() {
    const { run } = G();
    return ok(run.spots.length >= 8 && !run.spotRejects.length && run.spots.every((sp) => run.inStage(sp.at[0], sp.at[2])),
      { kept: run.spots.length, rejects: run.spotRejects });
  },
});
act3('walk-across-the-blanket', {
  about: 'The knit throw lies nearly flush with the sheet: the jelly walks over its edge in both directions without jumping, across the width of the bed.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const crossings = [];
    for (const x of [-0.65, -0.1, 0.5]) {
      for (const forward of [true, false]) {
        tp(x, 0.68, forward ? 10.3 : 9.8, 0);
        const r = sim(1.2, [forward ? 'KeyW' : 'KeyS']);
        crossings.push({ x, forward, ...r });
      }
    }
    return ok(crossings.every(r => r.grounded && Math.abs(r.pos[0] - r.x) < 0.04 && r.pos[1] > 0.58 && r.pos[1] < 0.61 && (r.forward ? r.pos[2] < 9.95 : r.pos[2] > 10.2)), { crossings });
  },
});
for (const v of STAGE3.vents) {
  act3(`vent-to-${v.to.replace('the ', '').replace(/ /g, '-')}`, {
    about: `Stepping on the ${v.name.toLowerCase()} flings you onto ${v.to}.`,
    setup() { fresh({ elites: false }); tp(v.at[0], 0.05, v.at[2], 0); },
    play() {
      const r = sim(3);
      const [x, y, z] = r.pos, [lx, ly, lz] = v.land;
      return ok(Math.hypot(x - lx, z - lz) < 0.08 && Math.abs(y - ly) < 0.06 && r.grounded, { end: r.pos, target: v.land });
    },
  });
}

for (const v of STAGE3.vents) {
  act3(`vent-ride-to-${v.to.replace('the ', '').replace(/ /g, '-')}-passes-through-nothing`, {
    about: `The ride from the ${v.name.toLowerCase()} never carries the jelly through furniture on the way (only the last touch-down meets the surface).`,
    setup() { fresh({ elites: false }); tp(v.at[0], 0.05, v.at[2], 0); },
    play() {
      const { player, world } = G();
      const out = { hit: false, distance: 0, normal: V(0, 0, 0), point: V(0, 0, 0) }, prev = V(0, 0, 0), d = V(0, 0, 0), hits = [];
      let flew = false;
      for (let i = 0; i < 400; i++) {
        prev.copy(player.position);
        step(1);
        const f = player.flight;
        if (f) flew = true; else if (flew) break;
        d.copy(player.position).sub(prev);
        if (f && f.t / f.T < 0.8 && d.lengthSq() > 1e-10 && world.sweepSphere(prev, d, 0.02, out)) hits.push(r3(player.position));
      }
      return ok(flew && !hits.length, { flew, hits: hits.slice(0, 5) });
    },
  });
}

act3('shark-wakes-when-time-runs-out', {
  about:'The bed arena now spawns the rigged Great White One, clears the elites and shows its Health bar.',
  setup(){fresh({elites:false});},
  play(){const {run,menus,player}=G();run.t=run.duration-.05;step(360,()=>{if(menus.open)document.querySelector('.jf-card')?.click();return run.phase==='boss'&&run.boss?.rise>=1;});const B=run.boss,A=run.stage.boss;
    return ok(B?.kind==='shark'&&B.model.rig.jaw&&run.bossWalls.every(m=>m.visible)&&player.position.y>.55&&B.position.x>A.arenaMin[0]&&B.position.z<A.arenaMax[2]&&/GREAT WHITE ONE/i.test(document.querySelector('#hud .boss')?.textContent),{kind:B?.kind,hp:B?.hp});},
});
act3('shark-arena-stops-at-the-pillows',{
  about:'The force field closes right along the front of the pillows: the two pillows and the bolster behind them are outside the fight, and the smoothed quilt lies nearly flush with the sheet, so the shark can reach every part of it.',
  setup(){sharkFight();},
  play(){const {run,APT}=G(),B=run.boss,A=run.stage.boss,box=new THREE.Box3();
    let pillowFront=Infinity;APT.scene.traverse(o=>{if(o.isMesh&&/pillow/i.test(o.name)&&o.position){box.setFromObject(o);if(box.max.x>A.arenaMin[0]&&box.min.x<A.arenaMax[0]&&box.min.z>9&&box.min.z<11.3)pillowFront=Math.min(pillowFront,box.min.z);}});
    const head=run.bossWalls.map(m=>m.position.z).reduce((a,b)=>Math.max(a,b),0);
    const ys=[];for(let x=A.arenaMin[0]+.03;x<A.arenaMax[0];x+=.1)for(let z=A.arenaMin[2]+.03;z<A.arenaMax[2];z+=.1)ys.push(B.floorAt(V(x,0,z)));
    const rise=Math.max(...ys)-Math.min(...ys);
    return ok(pillowFront>=A.arenaMax[2]-.005&&Math.abs(head-pillowFront)<.05&&rise<.06,{pillowFront:+pillowFront.toFixed(3),head:+head.toFixed(3),edge:A.arenaMax[2],rise:+rise.toFixed(3)});},
});
act3('shark-arena-wall-is-a-jaw-with-teeth-and-fins',{
  about:'The arena barrier is one draw shaped like the shark: a continuous jaw wall, rows of teeth along its gum and a dorsal fin at each corner. Fins surface first, the wall rises, the teeth snap up last, and all of it stays hidden below the bed until it rises.',setup(){},
  play(){const B=sharkFight({hurt:false}),W=B.arenaWalls,g=W.wallMesh.geometry,d=g.attributes.aDelay;let fins=0,wall=0,teeth=0;for(let i=0;i<d.count;i++){const k=d.getX(i);k<.5?fins++:k<1.5?wall++:teeth++;}
    const tri=g.attributes.position.count/3,own=[];W.group.traverse(o=>{if(o.isMesh)own.push(o);});
    W.setRise(0);const hidden=!W.wallMesh.visible;W.setRise(.2);const u=W.wallMesh.material.uniforms.uRise.value;W.setRise(1);
    return ok(fins>0&&wall>0&&teeth>wall&&tri<22000&&hidden&&u===.2&&own.length===2,{fins,wall,teeth,tri,meshes:own.length});},
});
act3('shark-arena-wall-grinds-up-and-thuds-when-seated',{
  about:'The rising wall plays a stone grind once when it starts, then a thud, a small shake and a ring of dust once when it seats.',setup(){fresh({bubbles:false,lash:false,elites:false});},
  play(){const {run}=G();run.startBossIntro();step(180,()=>run.phase==='boss'&&run.boss);const B=run.boss;holdJelly();
    const calls=[];for(const k of ['sharkWallRise','sharkWallSeat']){const f=sfx[k];stub(sfx,k,(...a)=>{calls.push(k);return f.apply(sfx,a);});}
    let shook=0;const sh=juice.shake;stub(juice,'shake',k=>{shook++;return sh.call(juice,k);});
    step(40);const early=[...calls];step(120);const seated=B.wallRise===1&&shook>0;step(60);
    return ok(early.join()==='sharkWallRise'&&calls.join()==='sharkWallRise,sharkWallSeat'&&seated,{early,calls,seated});},
});
act3('shark-arrival-raises-the-barrier-then-floods-the-bed',{
  about:'The shark jaw wall rises over 2.4 s (corner fins first, then the wall, then the teeth), then 3 cm water fills outward from the center of the bed, then the shark breaches out of it before attacks begin.',setup(){fresh({bubbles:false,lash:false,elites:false});},
  play(){const {run}=G();run.startBossIntro();step(180,()=>run.phase==='boss'&&run.boss);const B=run.boss,fields=run.bossWalls.map(m=>m.userData.field),U=B.water.material.uniforms,A=B.arena;holdJelly();
    const cx=(A.arenaMin[0]+A.arenaMax[0])/2,cz=(A.arenaMin[2]+A.arenaMax[2])/2;
    step(35);const mat=B.arenaWalls.wallMesh.material.uniforms,barrier=fields.every(f=>f.scale.y>0&&f.scale.y<1)&&B.wallRise>0&&B.wallRise<1&&mat.uRise.value===B.wallRise&&B.flooded===0&&B.rise===0;
    step(120);const flooding=B.wallRise===1&&fields.every(f=>f.scale.y===1)&&B.flooded>0&&B.flooded<1&&B.rise===0;
    step(100);const emerging=B.flooded===1&&B.rise>0&&B.rise<1&&B.phase==='rest';
    step(120,()=>B.ready);const depth=U.uDepth.value,centered=Math.hypot(U.uSource.value.x-cx,U.uSource.value.y-cz)<1e-5;
    return ok(barrier&&flooding&&emerging&&B.ready&&centered&&Math.abs(depth-.03)<1e-6&&B.arenaWalls.wallMesh.visible,{barrier,flooding,emerging,ready:B.ready,centered,depth});},
});
act3('shark-water-reacts-to-jelly-and-shark',{
  about:'The shark arena water simulates real propagating waves from the jelly swimming and the shark slamming, and dampens under Reduce effects.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),wasCalm=juice.calm;B.elapsed=-1e6;
    B.waterSim.curr.fill(0);B.waterSim.prev.fill(0);B.waterSim.foam.fill(0);B.waterSim.step(1/60);
    const still=B.waterSim.energy();
    P.position.set(B.water.position.x-.25,B.waterFloor+.003,B.water.position.z);P.grounded=true;B.updateWater(1/60,P);
    for(let i=0;i<10;i++){P.position.x+=.03;B.updateWater(1/60,P);}
    const jellyWave=B.waterSim.energy();
    B.burst(B.water.position.clone(),.22,true);
    for(let i=0;i<6;i++)B.waterSim.step(1/60,false);
    const slamWave=B.waterSim.energy();
    juice.calm=true;
    for(let i=0;i<60;i++)B.waterSim.step(1/60,true);
    const calmed=B.waterSim.energy();
    juice.calm=wasCalm;
    return ok(still<1e-4&&jellyWave>.005&&slamWave>jellyWave&&calmed<slamWave*.2,{still:+still.toFixed(4),jellyWave:+jellyWave.toFixed(4),slamWave:+slamWave.toFixed(4),calmed:+calmed.toFixed(4)});},
});
act3('shark-water-slows-grounded-feet-by-15-percent',{
  about:'Only feet touching the flooded bed receive 15% slow; jumping, below-bed positions and leaving the arena do not.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),log=record('status_applied');B.elapsed=-1e6;P.position.set(B.water.position.x,B.waterFloor+.003,B.water.position.z);P.grounded=true;
    B.update(1/60,P);const wet=log.filter(e=>e.targetId===PLAYER&&e.status==='slow');log.length=0;
    P.grounded=false;P.position.y=B.waterFloor+.2;B.update(1/60,P);P.grounded=true;P.position.y=B.waterFloor-.3;B.update(1/60,P);P.position.set(B.arena.arenaMax[0]+.2,B.waterFloor+.003,B.water.position.z);B.update(1/60,P);
    return ok(wet.length===1&&wet[0].strength===.15&&wet[0].duration===1/60&&!log.some(e=>e.targetId===PLAYER&&e.status==='slow'),{wet,unwanted:log.length});},
});
act3('shark-pools-bite-red-and-only-slow-blue',{
  about:'What the Great White One leaves in the water is water, never its Warning\'s shape: a blood pool is dark red and hot at its edge, with fins cutting round in it and fish leaping; the whirl that only slows is blue-grey with neither. Both lie on top of the sea at their real reach from first to last, only fading, and go with the shark.',readback:true,setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.state='idle';B.elapsed=-1e6;
    const at=P.position.clone(),far=at.clone();far.x+=.45;B.pool(at);B.pool(far,.17,true);const [red,blue]=B.pools,mats=red.m.material;step(12);
    const shown={fins:B.fins.count,fish:B.fish.count},onTop=[red,blue].every(p=>p.m.position.y>B.waterFloor+CONTENT.bosses.shark.skills.arrival.depth),
      kinds=red.m.userData.extra===1&&blue.m.userData.extra===0&&mats.userData.renderOrder<5&&red.m.material===blue.m.material&&!red.floor&&!red.volume;
    const near=[0,1,2].every(k=>{const m=new THREE.Matrix4(),p=new THREE.Vector3();B.fins.getMatrixAt(k,m);p.setFromMatrixPosition(m);return Math.hypot(p.x-at.x,p.z-at.z)<red.r;});
    // the two on their own, from above: what colour each comes out
    const swatch=(extra)=>{const r=G().APT.renderer,R=64,rt=new THREE.WebGLRenderTarget(R,R),S=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,10),
      g=new THREE.CircleGeometry(1,32).rotateX(-Math.PI/2),m=new THREE.InstancedMesh(g,mats,1),px=new Uint8Array(R*R*4);
      g.setAttribute('instanceOpacity',new THREE.InstancedBufferAttribute(new Float32Array([1]),1));g.setAttribute('instanceExtra',new THREE.InstancedBufferAttribute(new Float32Array([extra]),1));
      m.setMatrixAt(0,new THREE.Matrix4());m.setColorAt(0,B.color);S.add(m);cam.position.y=5;cam.up.set(0,0,-1);cam.lookAt(0,0,0);
      const was=r.getRenderTarget(),alpha=r.getClearAlpha();r.setRenderTarget(rt);r.setClearAlpha(0);r.clear();r.render(S,cam);r.setClearAlpha(alpha);r.readRenderTargetPixels(rt,0,0,R,R,px);r.setRenderTarget(was);rt.dispose();g.dispose();m.dispose();
      const sum=[0,0,0];let n=0;for(let i=0;i<px.length;i+=4)if(px[i+3]>200){n++;for(let c=0;c<3;c++)sum[c]+=px[i+c];}return {rgb:sum.map(v=>Math.round(v/Math.max(1,n))),cover:+(n/(R*R*Math.PI/4)).toFixed(2)};};
    const hot=swatch(1),cold=swatch(0);
    red.life=.2;blue.life=.2;B.hazards(.02,P);const full=red.m.scale.x===red.r&&red.m.userData.opacity<.5;
    B.clearHazards();const gone=!red.m.parent&&!blue.m.parent&&!B.fins.count&&!B.fish.count;
    B.warm(true);const warmed=B.warmPool;const held=!!warmed.parent;B.dispose();const swept=held&&!warmed.parent;   // the one laid while the game loads doesn't stay on the bed
    return ok(swept&&shown.fins===3&&shown.fish===4&&onTop&&kinds&&near&&hot.rgb[0]>hot.rgb[2]*1.8&&cold.rgb[2]>cold.rgb[0]&&hot.cover>.8&&cold.cover>.8&&full&&gone,{...shown,onTop,kinds,near,hot,cold,full,gone,swept});},
});
act3('shark-jaws-and-fins-are-articulated',{
  about:'The connected chin rotates around its cheek hinge, the head leads, and the fins and tail have independent poses.',setup(){},
  play(){const B=sharkFight(),R=B.model.rig;B.model.pose({gape:.8,headTurn:.2,left:.8,right:-.3,tailSwing:.4});B.holder.updateMatrixWorld(true);
    return ok(R.jaw.rotation.x===.8&&R.spine[4].rotation.y!==0&&R.eyes.parent===R.head.parent&&R.fins[0].rotation.y!==R.fins[1].rotation.y&&R.tail.rotation.y===.4&&R.jaw.position.z<R.head.geometry.boundingSphere.center.z+1,{jaw:R.jaw.rotation.x,tail:R.tail.rotation.y});},
});
act3('shark-is-a-sewn-plush',{
  about:'The Shark is cut from a painted cloth skin (belly panel, stitched seams) with a fleece pile, stuffed lumpy rather than a smooth tube, lit to stand out in the dark room; the circling fin and the illusion wear the same cloth, in the same 7 draws.',setup(){},
  play(){const B=sharkFight({hurt:false}),R=B.model.rig,mat=R.mat,skin=mat.map?.image,parts=[];B.model.traverse(o=>o.isMesh&&parts.push(o));
    // the body is no longer a perfect tube: the same ring's radius varies round it (stuffing lumps, seam puckers)
    // (the middle ring, found by its skin v: a smooth tube's half-width x/sin(angle round, from skin u) is the same all round)
    const p=R.trunk.geometry.attributes.position,uv=R.trunk.geometry.attributes.uv;let lo=1e9,hi=0;
    for(let i=0;i<p.count;i++){if(Math.abs(uv.getY(i)-.4)>1e-4)continue;const a=uv.getX(i)*Math.PI*2;if(Math.abs(Math.sin(a))<.5)continue;const w=p.getX(i)/Math.sin(a);lo=Math.min(lo,w);hi=Math.max(hi,w);}
    const lumpy=hi>0&&(hi-lo)/hi>.03,finUV=B.fin.geometry.attributes.uv.getY(0),ghost=B.ghost.model.rig.mat;
    const cloth=!!skin&&skin.width===1024&&skin.height===512&&!!mat.normalMap&&!!mat.userData.standOut&&mat.sheen>.5;
    return ok(cloth&&lumpy&&B.fin.material===mat&&finUV>.84&&parts.length===7&&parts.every(m=>m.material===mat||m===R.eyes)&&ghost.map===mat.map&&ghost.onBeforeCompile===mat.onBeforeCompile,{cloth,lumpy:+((hi-lo)/hi).toFixed(3),finUV,draws:parts.length});},
});
act3('low-shark-drops-its-fleece-and-builds-no-shader',{
  about:'On Low graphics the plush Shark keeps its painted skin but drops the fleece normal map and sheen (lite-materials.js userData.liteOff), and its fight builds no shader in play; back on Medium the fleece returns.',setup(){},
  async play(){const {gfx,APT,GAME}=G(),was=gfx.choice;
    try{gfx.setQuality('low');await gfx.ready;const before=new Set(APT.renderer.info.programs);
      const B=sharkFight({hurt:false}),m=B.model.rig.mat;step(30);GAME.render();
      const mine=new Set();B.holder.traverse(o=>{for(const x of [].concat(o.material||[]))mine.add(APT.renderer.properties.get(x).currentProgram);});
      const built=APT.renderer.info.programs.filter(p=>!before.has(p)&&mine.has(p)).length,low={fleece:!!m.normalMap,sheen:m.sheen,skin:!!m.map};
      gfx.setQuality('medium');await gfx.ready;const medium={fleece:!!m.normalMap,sheen:m.sheen};
      return ok(built===0&&!low.fleece&&low.sheen===0&&low.skin&&medium.fleece&&medium.sheen>0,{built,low,medium});}
    finally{gfx.setQuality(was);await gfx.ready;}},
});
act3('shark-has-angry-brows',{
  about:'Each eye has a dark stitched brow longer than the eye that slopes down toward the nose (its back end higher than its front), over a fabric lid, and they close with the blink. The menacing face: each eye sits on a red felt ring in the Shark\'s hostile colour, and the felt teeth are long enough to read from the fight camera.',setup(){},
  play(){const M=buildShark(),E=M.rig.eyes,g=E.geometry,p=g.attributes.position,c=g.attributes.color,dark=new THREE.Color(LOOK.color('shark-eye','#181d23'));const sides={};
    for(let i=0;i<p.count;i++){if(Math.abs(c.getX(i)-dark.r)+Math.abs(c.getY(i)-dark.g)+Math.abs(c.getZ(i)-dark.b)>.01)continue;const k=p.getX(i)<0?'left':'right',S=sides[k]||={top:null,front:null},v=[p.getY(i),p.getZ(i)];
      if(!S.top||v[0]>S.top[0])S.top=v;if(!S.front||v[1]>S.front[1])S.front=v;}
    const slope=Object.fromEntries(Object.entries(sides).map(([k,S])=>[k,S.front[1]-S.top[1]>.03?+((S.top[0]-S.front[0])/(S.front[1]-S.top[1])).toFixed(2):0]));
    const hot=new THREE.Color(LOOK.color('hostile-shark','#ff6548')),rings={};for(let i=0;i<p.count;i++)if(Math.abs(c.getX(i)-hot.r)+Math.abs(c.getY(i)-hot.g)+Math.abs(c.getZ(i)-hot.b)<.01)rings[p.getX(i)<0?'left':'right']=true;
    const J=M.rig.jaw.geometry,jp=J.attributes.position,jc=J.attributes.color,cream=new THREE.Color(LOOK.color('shark-belly','#e7e3d6'));let tooth=0;
    for(let i=0;i<jp.count;i++)if(Math.abs(jc.getX(i)-cream.r)+Math.abs(jc.getY(i)-cream.g)+Math.abs(jc.getZ(i)-cream.b)<.01)tooth=Math.max(tooth,jp.getY(i));
    M.pose({time:2.6});const blink=E.scale.y;
    return ok(Object.keys(slope).length===2&&Object.values(slope).every(v=>v>.4)&&blink<.5&&rings.left&&rings.right&&tooth>.028,{slope,blink:+blink.toFixed(2),rings,tooth:+tooth.toFixed(3)});},
});
for(const attack of [...new Set([...SHARK_ATTACKS.calm,...SHARK_ATTACKS.angry])])act3('shark-'+attack+'-warning-and-recovery',{
  about:`${attack} has a floor warning and matching finite volume, animates, then returns to a recovery window.`,setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();if(attack==='tornado')B.hp=B.maxHp*.84;B.begin(attack);step(8);
    const W=B.warning,paired=!!W&&W.floor.material.progress>0&&W.floor.material.progress===W.volume.material.progress;
    let hidden=false,air=false,moving=false;const first=B.position.clone();
    step(60*18,()=>{hidden ||= !B.model.visible&&B.fin.visible;air ||= B.lift>.1;moving ||= B.position.distanceTo(first)>.02;return B.phase==='rest';});
    return ok(paired&&B.phase==='rest'&&!B.warning&&B.model.visible&&!B.fin.visible&&(!['dive','burrowBite','maelstrom','tornado'].includes(attack)||hidden)&&(!['leap','dive','maelstrom','tornado'].includes(attack)||air),{paired,phase:B.phase,hidden,air,moving,player:r3(P.position)});},
});
act3('shark-flexible-rig-is-independent-and-normalized',{
  about:'Twelve joints bend the spine, fin elbows and tail; each clone has its own skeleton with normalized weights.',setup(){},
  play(){const B=sharkFight({hurt:false}),other=buildShark();let joints=0,valid=true;B.model.traverse(m=>{if(!m.isSkinnedMesh)return;joints+=m.skeleton.bones.length;
      const w=m.geometry.attributes.skinWeight;for(let i=0;i<w.count;i++)valid&&=Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5;
    });B.model.pose({coil:1,time:1,tailSwing:.4,left:.8});other.pose({time:0});
    const independent=B.model.rig.spine[2]!==other.rig.spine[2]&&B.model.rig.spine[2].rotation.y!==other.rig.spine[2].rotation.y;
    return ok(joints===12&&valid&&independent&&B.model.rig.fins[0].skeleton.bones[1].rotation.z!==0,{joints,valid,independent});},
});
act3('shark-walk-has-overlapping-body-and-fin-motion',{
  about:'Walking alternates fin steps and elbow bends while the spine and tail follow through continuously.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.recover();B.elapsed=-1e6;P.position.copy(B.position).add(V(0,0,-1));let span=0,last=B.model.rig.spine[2].rotation.y,maxStep=0;
    for(let i=0;i<45;i++){B.update(1/60,P);const n=B.model.rig.spine[2].rotation.y;span+=Math.abs(n-last);last=n;maxStep=Math.max(maxStep,Math.abs(B.model.rig.fins[0].rotation.y-B.model.rig.fins[1].rotation.y));}
    return ok(span>.01&&maxStep>.3&&Number.isFinite(B.model.rig.tail.skeleton.bones[2].rotation.y),{span,maxStep});},
});
for(const attack of ['dive','burrowBite','maelstrom','tornado'])act3(`shark-${attack}-emerges-through-the-floor`,{
  about:'The snout emerges before the body; buried geometry is clipped and the partially emerged boss stays shielded until the existing impact frame.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.begin(attack);B.phase='eruption';B.visualTilt=-.4-Math.sin(.15*Math.PI)*.9;const counts=[];let total=0;
    for(const fraction of [.36,.68,.99]){B.elapsed=B.skill().tell*fraction;B.update(.001,P);B.holder.updateMatrixWorld(true);let above=0;total=0;const p=V(0,0,0);
      B.model.traverse(m=>{if(!m.isMesh)return;m.skeleton?.update();for(let i=0;i<m.geometry.attributes.position.count;i+=37){m.getVertexPosition(i,p);p.applyMatrix4(m.matrixWorld);above+=p.y>B.floor+.002?1:0;total++;}});counts.push(above);
    }
    const hp=B.hp;B.damage(1);const shielded=B.shielded&&B.hp===hp,plane=B.model.rig.clipPlane;
    return ok(counts[0]===0&&counts[1]>0&&counts[1]<counts[2]&&shielded&&G().APT.renderer.localClippingEnabled&&Math.abs(plane.constant+B.floor)<1e-6,{counts,total,shielded});},
});
act3('shark-bite-hits-on-jaw-closure',{
  about:'The bite lunges and closes its jaw on the damage frame; a confirmed melee hit marks Prey and triggers frenzy.',setup(){},
  play(){const B=sharkFight(),P=holdJelly(),{run}=G();B.begin('bite');P.position.copy(B.warning.at);run.iFrames=0;const hits=record('player_hurt');let gape=null,lunge=0;
    step(120,()=>{lunge=Math.max(lunge,B.position.distanceTo(B.start));if(hits.some(h=>h.from==='shark-bite')){gape=B.model.rig.jaw.rotation.x;return true;}});
    return ok(gape!==null&&gape<.15&&lunge>.02&&B.prey>0&&B.frenzy>0&&B.bleed>0,{gape,lunge,prey:B.prey,frenzy:B.frenzy});},
});
act3('shark-warnings-show-on-the-water',{
  about:'Every Great White One Warning, its mirage\'s too, is drawn on top of the flooded bed and over a feeding-frenzy pool; what it hits is still measured from the bed.',setup(){},
  play(){const boss=sharkFight({hurt:false}),P=holdJelly(),out={};
    boss.ghost.position.copy(boss.position);boss.ghost.floor=boss.floor;
    for(const [who,B] of [['',boss],['mirage ',boss.ghost]])for(const n of ['bite','rear','combo','spin','leap','dive']){B.clearHazards();B.begin(n,P);const w=B.warning,top=boss.waterFloor+B.def.skills.arrival.depth;B.pool(w.at);const pool=B.pools.at(-1);
      out[who+n]={above:+((w.floor.position.y-top)*1000).toFixed(1),overPool:w.floor.position.y>pool.m.position.y&&w.floor.renderOrder>pool.m.material.userData.renderOrder,bed:Math.abs(w.at.y-B.floorAt(w.at))<.02};}
    return ok(Object.values(out).every(o=>o.above>2&&o.above<20&&o.overPool&&o.bed),out);},
});
act3('shark-leap-reaches-every-standing-spot',{
  about:'A stationary jelly is inside the locked leap splash everywhere on the playable bed, including all edges and corners; the shark itself stays inside its body clearance.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),A=B.arena,hits=record('damage_taken'),misses=[];let tested=0,outside=false;
    for(let ix=0;ix<=16;ix++)for(let iz=0;iz<=14;iz++){
      const margin=P.cfg.radius+.002;
      P.position.set(THREE.MathUtils.lerp(A.arenaMin[0]+margin,A.arenaMax[0]-margin,ix/16),0,THREE.MathUtils.lerp(A.arenaMin[2]+margin,A.arenaMax[2]-margin,iz/14));P.position.y=B.floorAt(P.position);
      B.position.fromArray(A.spawn);B.floor=B.floorAt(B.position);B.position.y=B.floor;B.clearHazards();B.begin('leap');const warning=B.warning,was=hits.length;
      for(let i=0;i<150&&B.phase!=='rest';i++){B.update(1/60,P);outside ||= B.position.x<A.arenaMin[0]+B.bound-.001||B.position.x>A.arenaMax[0]-B.bound+.001||B.position.z<A.arenaMin[2]+B.bound-.001||B.position.z>A.arenaMax[2]-B.bound+.001;}
      if(!hits.slice(was).some(e=>e.from==='shark-impact'))misses.push(r3(P.position));tested++;
      if(warning.at.distanceTo(B.target)>1e-6)misses.push('target moved');
    }
    return ok(!misses.length&&!outside,{tested,misses:misses.slice(0,8),outside});},
});
act3('shark-corner-leap-stays-dodgeable',{
  about:'The corner splash is warned at its full size and stays locked: swimming out or jumping above its height avoids the landing.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),A=B.arena,hits=record('damage_taken'),results=[];
    for(const dodge of ['swim','jump']){
      B.clearHazards();B.position.fromArray(A.spawn);B.floor=B.floorAt(B.position);P.position.set(A.arenaMin[0]+P.cfg.radius+.002,0,A.arenaMax[2]-P.cfg.radius-.002);P.position.y=B.floorAt(P.position);B.begin('leap');
      const w=B.warning,at=w.at.clone(),r=w.r;const warned=Math.hypot(P.position.x-at.x,P.position.z-at.z)<=r+P.cfg.radius&&w.floor.scale.x===r&&w.volume.scale.x===r&&w.volume.scale.y===w.height&&w.volume.material.progress===w.floor.material.progress;
      if(dodge==='swim')P.position.set(A.arenaMax[0]-.1,B.floorAt(V(A.arenaMax[0]-.1,0,A.arenaMin[2]+.1)),A.arenaMin[2]+.1);else P.position.y=at.y+w.height+.01;
      const was=hits.length;for(let i=0;i<150&&B.phase!=='rest';i++)B.update(1/60,P);
      results.push({dodge,warned,locked:B.target.distanceTo(at)<1e-6,hits:hits.length-was});
    }
    return ok(results.every(r=>r.warned&&r.locked&&!r.hits),{results});},
});
act3('shark-blocked-bite-does-not-mark-prey',{
  about:'Invulnerability and dodged damage do not grant the shark Prey, bleed, or a frenzy.',setup(){},
  play(){const B=sharkFight(),P=holdJelly(),{run}=G();run.iFrames=99;const at=P.position.clone(),hit=B.hit(P,at,.2,.2,3,true);
    return ok(!hit&&!B.prey&&!B.bleed&&!B.frenzy,{hit,prey:B.prey,frenzy:B.frenzy});},
});
act3('shark-combo-has-three-separate-beats',{
  about:'Bite, fin swipe and tail sweep each have their own anticipation and active pose.',setup(){},
  play(){const B=sharkFight({hurt:false});holdJelly();B.begin('combo');const beats=new Set();step(360,()=>{if(B.phase==='active')beats.add(B.beat);return B.phase==='rest';});return ok([...beats].join()==='0,1,2',{beats:[...beats]});},
});
act3('shark-dive-erupts-four-times',{
  about:'A dive shows only the fin while tracking, shields the submerged body, erupts four times and leaves four pools.',setup(){},
  play(){const B=sharkFight({hurt:false});holdJelly();const pools=spy(B,'pool');B.begin('dive');let concealed=false,shielded=false;
    step(60*16,()=>{if(B.fin.visible){concealed ||= !B.model.visible;shielded ||= B.shielded;}return B.phase==='rest';});
    return ok(pools.length===4&&concealed&&shielded&&B.repeats===4,{pools:pools.length,concealed,shielded,repeats:B.repeats});},
});
act3('shark-tornado-unlocks-at-85-percent',{
  about:'The three tornadoes are absent from the calm rotation and unlock at 85% Health; their fish are bounded.',setup(){},
  play(){const B=sharkFight({hurt:false});holdJelly();B.hp=B.maxHp*.851;const before=B.angry;B.hp=B.maxHp*.85;const after=B.angry;B.begin('tornado');
    step(600,()=>B.tornadoes.length===3);const count=B.tornadoes.length;step(120);
    return ok(!before&&after&&!SHARK_ATTACKS.calm.includes('tornado')&&SHARK_ATTACKS.angry.includes('tornado')&&count===3&&B.shots.length<=12,{before,after,count,shots:B.shots.length});},
});
act3('shark-the-jelly-never-leaves-the-arena',{
  about:'During the fight the jelly stays on the bed: shoved hard at each wall and into each corner (where two walls meet it once squeezed out and fell to the floor), or jumping high at them, it never ends up outside the arena or below the mattress (run.js keepInArena).',
  setup(){},
  play(){const B=sharkFight(),{run,player:P}=G(),A=run.stage.boss;stub(B,'update',()=>({push:null}));run.health=run.stats.health=1e9;
    const pushes={west:[-.85,9.8,-1,0],east:[.64,9.8,1,0],foot:[-.1,9.17,0,-1],head:[-.1,10.38,0,1],cornerNW:[-.88,10.42,-.7,.7],cornerNE:[.68,10.42,.7,.7],cornerSW:[-.88,9.12,-.7,-.7],cornerSE:[.68,9.12,.7,-.7]};
    const worst={};let out=-9,low=9;
    for(const [name,[x,z,dx,dz]] of Object.entries(pushes))for(const jump of [false,true]){
      P.spawn(V(x,.7,z));P.snapToGround();let o=-9;
      step(90,()=>{P.velocity.x=dx*3;P.velocity.z=dz*3;if(jump&&P.grounded)P.velocity.y=1.2;const p=P.position;o=Math.max(o,p.x-A.arenaMax[0],A.arenaMin[0]-p.x,p.z-A.arenaMax[2],A.arenaMin[2]-p.z);low=Math.min(low,p.y);});
      worst[name+(jump?'+jump':'')]=+o.toFixed(3);out=Math.max(out,o);}
    return ok(out<=0&&low>A.arenaMin[1]-.05,{out:+out.toFixed(3),low:+low.toFixed(3),worst});},
});
act3('shark-fish-circles-hurt-and-slow',{
  about:'A fish circle is wider than it was (17 cm round), and standing in one both drains Health (`dmg` a second) and slows you 30% (content/bosses.kdl pools); step out and the slow wears off.',setup(){},
  play(){const B=sharkFight(),P=holdJelly(),{run}=G(),sk=CONTENT.bosses.shark.skills.pools;B.elapsed=-1e6;
    const at=P.position.clone();B.pool(at);const r=B.pools[0].r;let hp=run.health;
    B.hazards(.1,P);const hurt=hp-run.health,slowed=run.slowHardT>0&&run.slowK===sk.slow;
    P.position.x+=r+.1;step(30);const freed=!(run.slowHardT>0);
    return ok(r===sk.radius&&r>=.17&&sk.slow===.3&&sk.dmg>=3&&hurt>0&&slowed&&freed,{r,hurt:+hurt.toFixed(3),slowK:run.slowK,slowed,freed});},
});
act3('shark-attacks-have-their-own-sounds',{
  about:'Each kind of shark attack plays its own sound: a swish as a bite or leap starts, its jaws chomping, a heavy slam where it lands or erupts, a gulp as it dives, a rising rumble before an eruption, the tornadoes howling, fish flicked out and slapping down.',setup(){},
  play(){const B=sharkFight(),P=holdJelly(),{run}=G();run.health=run.stats.health=1e6;
    const names=['sharkChomp','sharkSwish','sharkSlam','sharkDive','sharkRumble','sharkTornado','sharkFish'],heard={};for(const k of names)heard[k]=spy(sfx,k);
    for(const name of ['bite','leap','dive','tornado']){B.recover();B.stunT=0;B.begin(name,P);step(60*8,()=>B.phase==='rest');B.elapsed=-1e6;}
    step(60*3);
    const counts=Object.fromEntries(names.map(k=>[k,heard[k].length])),landed=heard.sharkFish.some(([l])=>l),flung=heard.sharkFish.some(([l])=>!l);
    return ok(names.every(k=>counts[k]>0)&&landed&&flung,{counts,landed,flung});},
});
act3('shark-pools-are-bounded-expire-and-can-be-jumped',{
  about:'Pools never exceed six, have visible fish, cannot hurt below the bed, can be jumped, and disappear after their lifetime.',setup(){},
  play(){const B=sharkFight(),P=holdJelly(),{run}=G();B.elapsed=-1e6;const at=P.position.clone();for(let i=0;i<10;i++)B.pool(at);const cap=B.pools.length;
    P.position.y=at.y+.3;let hp=run.health;B.hazards(.2,P);const jumped=run.health===hp;
    P.position.y=at.y-.4;B.hazards(.2,P);const below=run.health===hp;
    P.position.copy(at);B.hazards(.2,P);const hurts=run.health<hp,fish=B.fish.count;B.hazards(25,P);
    return ok(cap===6&&jumped&&below&&hurts&&fish>0&&!B.pools.length,{cap,jumped,below,hurts,fish});},
});
act3('shark-prey-tightens-fin-pursuit',{
  about:'Prey speeds the burrowed fin; the whole model stays hidden until the eruption is telegraphed.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.begin('dive');B.release(P);const at=B.position.clone();B.heading=Math.atan2(P.position.x-at.x,P.position.z-at.z);const heading=B.heading;
    for(let i=0;i<12;i++)B.update(1/60,P);const calm=B.position.distanceTo(at);B.position.copy(at);B.heading=heading;B.elapsed=0;B.prey=6;
    for(let i=0;i<12;i++)B.update(1/60,P);const marked=B.position.distanceTo(at);return ok(marked>calm*1.2&&B.shielded&&!B.model.visible,{calm,marked});},
});
act3('shark-ignores-stun-but-not-freeze',{
  about:'A stun is only a 0.1 s mini-stun on a boss (its clock, not its attack): a stun mid-leap leaves the shark\'s leap going and its frenzy on. A freeze still interrupts the attack, holds it still and ends its frenzy.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),{enemies}=G(),id=enemies.list.find(e=>e.proxy===B).id;B.frenzy=3;B.begin('leap');bus.emit('status_applied',{targetId:id,status:'stun',duration:1});
    for(let i=0;i<30;i++)B.update(1/60,P);const free=B.stunT===0&&B.frenzy>0&&B.state==='leap'&&B.phase!=='rest';
    bus.emit('status_applied',{targetId:id,status:'freeze',duration:1});const at=B.position.clone();
    for(let i=0;i<30;i++)B.update(1/60,P);return ok(free&&B.position.distanceTo(at)<1e-6&&!B.frenzy&&B.phase==='rest'&&B.stunT>0,{free,held:B.position.distanceTo(at),frenzy:B.frenzy,stun:B.stunT});},
});
act3('shark-bounds-and-disposal',{
  about:'Moving states stay inside the bed with room for the whole model, and clearing the boss removes all hazards.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.begin('dive');P.position.set(20,B.floor,20);let outside=false;
    step(600,()=>{const A=B.arena;outside ||= B.position.x<A.arenaMin[0]+B.bound-.001||B.position.x>A.arenaMax[0]-B.bound+.001||B.position.z<A.arenaMin[2]+B.bound-.001||B.position.z>A.arenaMax[2]-B.bound+.001;});
    B.pool(B.position);B.launchTornadoes();B.recover();B.damage(B.hp+1);return ok(!outside&&B.dying&&!B.pools.length&&!B.tornadoes.length&&!B.warning,{outside,dying:B.dying});},
});
for(const source of ['bite','eruption','pool','tornado','fish','bleed'])for(const response of ['kill','freeze'])act3(`shark-retaliation-${source}-${response}`,{
  about:`Synchronous ${response} retaliation during ${source} stops the attack safely; lethal retaliation clears every hazard.`,setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly(),{enemies}=G();B.elapsed=-1e6;
    if(source==='bite'){B.begin('bite');P.position.copy(B.warning.at);B.release(P);B.elapsed=B.skill().active*.4;}
    if(source==='eruption'){B.begin('dive');B.phase='eruption';B.elapsed=B.skill().tell;B.target.copy(P.position);}
    if(source==='pool')for(let i=0;i<3;i++)B.pool(P.position);
    if(source==='tornado'){B.position.copy(P.position);B.launchTornadoes();}
    if(source==='fish')for(let i=0;i<3;i++){B.fishShot(P.position,0);const s=B.shots.at(-1);s.to.copy(P.position);s.t=B.def.skills.tornado.flight;}
    if(source==='bleed')B.bleed=1;
    let answered=false;offs.push(bus.on('damage_taken',e=>{if(answered||e.targetId!==PLAYER||e.source!=='boss')return;answered=true;
      if(response==='kill')B.damage(B.hp+1);else bus.emit('status_applied',{targetId:enemies.list.find(e=>e.proxy===B).id,status:'freeze',duration:1});
    }));
    B.update(.01,P);
    const stopped=response==='kill'?B.dying&&!B.pools.length&&!B.tornadoes.length&&!B.shots.length&&!B.warning:B.stunT>0&&B.phase==='rest'&&!B.warning;
    return ok(answered&&stopped,{answered,stopped,phase:B.phase,pools:B.pools.length,shots:B.shots.length});},
});
act3('shark-health',{
  about:'The shark has 8000 Health in Act 3: 5000 base and 8000 after Act 3 scaling.',setup(){},play(){const B=sharkFight();return ok(CONTENT.bosses.shark.hp===5000&&B.maxHp===8000&&B.hp===B.maxHp&&B.maxHp===CONTENT.bosses.shark.hp*STAGES[2].bossHp,{base:CONTENT.bosses.shark.hp,hp:B.hp,maxHp:B.maxHp});},
});
act3('shark-force-field-is-invisible-and-the-camera-stays-level',{
  about:'The bed arena\'s force field is invisible (look.css --boss-force-field 0) but still solid and still rises with the fight: with the jelly backed against each wall and the camera facing out past it, the camera keeps the fight view\'s own angle and distance (it doesn\'t tip up), so it may stand behind the field, and no field is ever drawn.',
  setup(){},
  play(){const B=sharkFight({hurt:false}),{run,tpc}=G(),P=holdJelly();B.elapsed=-1e6;
    const fields=run.bossWalls.map(m=>m.userData.field),risen=fields.every(f=>f.userData.up&&f.scale.y>.99);
    const spots={foot:[-.1,9.15,Math.PI],head:[-.1,10.4,0],west:[-.87,9.8,-Math.PI/2],east:[.66,9.8,Math.PI/2]},out={};let drawn=false,level=true;
    for(const [name,[x,z,yaw]] of Object.entries(spots)){P.position.set(x,.65,z);P.snapToGround();tpc.snapTo(P.position);tpc.yaw=yaw;step(40,()=>{drawn||=fields.some(f=>f.visible);});
      out[name]={pitch:+tpc.viewPitch.toFixed(3),distance:+tpc.currentDistance.toFixed(3)};level&&=Math.abs(tpc.viewPitch-B.camera.pitch)<.01&&Math.abs(tpc.currentDistance-B.camera.distance)<.01;}
    const solid=run.bossWalls.every(m=>m.visible);
    return ok(risen&&!drawn&&level&&solid,{risen,drawn,level,solid,out});},
});
act3('shark-fight-camera',{
  about:'The fight view has about the Vacuum fight\'s high angle: the shark in view below the boss bar and the jelly near the middle of the screen (not pinned to its bottom edge).',setup(){},play(){const B=sharkFight({hurt:false});B.elapsed=-1e6;step(180);const {tpc}=G(),view=bossFrame(B);return ok(Number.isFinite(tpc.viewPitch)&&Number.isFinite(tpc.currentDistance)&&view.good,{view,pitch:tpc.viewPitch,distance:tpc.currentDistance});},
});
act3('attacks-every-warning-has-volume',{
  about:'Every shark, Alligator, Bull and Coffer attack has its required paired warning; all attack materials are warmed.',setup(){fresh({bubbles:false,lash:false});},play(){return everyAttack(3);},
});

act3('dendi-finishes-the-shark', {
  about: 'At 0 Health the Great White One is doomed, not dead: its attacks stop, the screen fades, Dendi appears on the bed beside it in view of the camera, and his smack is what kills it.',
  setup() {},
  play() {
    const B = sharkFight(), { run } = G(), d = window.dendi;
    if (!d) return ok(false, { dendi: null });
    B.damage(B.hp + 1);
    const doomed = B.dying && !B.dead;
    let smacked = false, onBed = false, onScreen = false, attacks = 0;
    const v = new THREE.Vector3();
    step(60 * 10, () => {
      if (B.dying) attacks = Math.max(attacks, shownWarnings().floor.length);
      if (d.state() === 'smack') smacked = true;
      if (smacked && d.group.visible) {
        const gp = d.group.position; onBed = gp.y > 0.55 && Math.hypot(gp.x - B.position.x, gp.z - B.position.z) < 0.6;
        d.group.getWorldPosition(v); v.y += 0.15; v.project(G().APT.camera); if (Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9 && v.z < 1) onScreen = true;
      }
      return B.dead && run.bossDeadT;
    });
    return ok(doomed && attacks === 0 && smacked && onBed && onScreen && B.dead && !d.group.visible, { doomed, attacks, smacked, onBed, onScreen, dead: B.dead, goneAfter: !d.group.visible });
  },
});
act3('beating-the-shark-goes-on-to-act-4', {
  about: 'Beating the Great White One opens a Legendary pick and an Attack upgrade to take into act 4, then "Act 3 complete" with the score so far and a button on to act 4, the Encore\'s concert (the run goes on: nothing posts to the Leaderboard yet).',
  setup() {},
  async play() {
    const B = sharkFight(), { run, menus } = G();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const modal = () => document.querySelector('.jf-modal');
    let posted = null;
    stub(run, 'board', { status: 'online', keepBest: () => false, post: (e) => { posted = e; return Promise.resolve({ posted: true }); } });
    B.damage(B.hp + 1);
    step(60 * 10, () => run.bossDeadT);                     // Dendi finishes it, then the run sees it beaten
    step(5);
    await wait(2400);                                     // the metamorphosis comes a moment after
    const legendary = modal()?.innerText || '';
    modal()?.querySelector('.jf-card')?.click();          // a Legendary treasure
    if (run.evolutionReveal.active) run.evolutionReveal.finish();   // a former evolution plays its portrait first
    const upgrade = modal()?.innerText || '';
    modal()?.querySelector('.jf-card')?.click();          // an Attack upgrade
    const done = modal()?.innerText || '';
    const next = [...(modal()?.querySelectorAll('button') || [])].some((b) => /On to act 4/.test(b.textContent));
    menus.close();
    return ok(/Legendary/.test(legendary) && /act 4/.test(legendary) && /Attack upgrade/.test(upgrade) && /Act 3 complete/.test(done) && next && !posted,
      { upgrade: upgrade.slice(0, 80), legendary: legendary.slice(0, 120), done: done.slice(0, 160), next, posted });
  },
});
act3('dying-starts-over-in-act-1', {
  about: 'Dying in act 3 shows the usual death screen, and trying again starts a new run in act 1, with nothing carried.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { run, menus } = G();
    const was = sessionStorage.getItem('jellyrun.act');
    let reloaded = false;
    stub(nav, 'reload', () => { reloaded = true; });
    run.die();
    await new Promise((r) => setTimeout(r, 800));
    const modal = document.querySelector('.jf-modal'), text = modal?.innerText || '';
    [...(modal?.querySelectorAll('button') || [])].find((b) => /Try again/.test(b.textContent))?.click();
    const went = JSON.parse(sessionStorage.getItem('jellyrun.act') || 'null');
    sessionStorage.setItem('jellyrun.act', was);           // this page stays on act 3
    menus.close();
    return ok(/You dried out/.test(text) && reloaded && went?.act === 1 && !went.carry, { text: text.slice(0, 60), reloaded, went });
  },
});
act3('dragonfly-comes-down-from-the-bed', {
  about: 'A dragonfly up on the bed (64 cm up) comes down after a jelly on the floor beside it: within 6 s it zigzags down to the jelly\'s height. Its darts keep it between just off the floor and a little over you, and one that starts higher than that dives back down instead of climbing away.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(1.05, 0, 9.6, 0); holdJelly(); spawn('dragonfly', V(0.4, 0.75, 9.7), { hp: 9999 }).shotCd = 99; },
  play() {
    const { enemies, player } = G(), e = enemies.list.find((x) => x.type === 'dragonfly'), start = e.pos.y;
    e.whirlCd = 99;
    let low = 9;
    step(60 * 6, () => { low = Math.min(low, e.pos.y); });
    const above = +(e.pos.y - player.position.y).toFixed(2);
    return ok(start > 0.6 && above < 0.25 && low < 0.3, { start: +start.toFixed(2), end: +e.pos.y.toFixed(2), above, lowest: +low.toFixed(2) });
  },
});


act3('big-bug-kill-leaves-no-floor-ring', {
  about: 'A big bug dying (a stag beetle, 9 cm round) bursts with no ring on the floor: floor rings are kept for Warnings and the real reach of an area hit, so a kill never draws a circle round the jelly.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(1.0, 0, 8.85, 0); spawn('beetle', near(0.25, 0), { still: true }); },
  play() {
    const { enemies, fx } = G(), e = enemies.list.find((x) => x.type === 'beetle'), rings = [];
    const ring = fx.ring.bind(fx); stub(fx, 'ring', (pos, color, radius, life) => { rings.push({ radius, color: new THREE.Color(color).getHexString() }); return ring(pos, color, radius, life); });
    bus.emit('damage_taken', { targetId: e.id, amount: 1e6, source: 'bubble' });
    step(2);
    return ok(e.dead && !rings.length, { dead: e.dead, rings });
  },
});

act3('fewer-regular-bugs', {
  about: 'Act 3 sends fewer regular bugs than before (its own spawn block, 0.187 a second, and its 0.7 multiplier: about 20% fewer than with the old 0.85), and its regular-spawn cap tops out at 14.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, enemies, player } = G(), stage = run.stage, previous = stage.bugs, realSpawn = enemies.spawn.bind(enemies);
    let count = 0;
    stub(enemies, 'spawn', () => { count++; return null; });
    stub(run, 'spawnPoint', () => player.position.clone());
    const waves = Object.getPrototypeOf(run).spawnWaves;
    const during = multiplier => {
      stage.bugs = multiplier; run.spawnAcc = 0; run.t = 60; count = 0;
      for (let i = 0; i < 3600; i++) waves.call(run, 1 / 60);
      return count;
    };
    try {
      const old = during(.85), now = during(previous);
      stage.bugs = previous; run.t = 240; run.nestsAt = null; run.spawnAcc = 1; count = 0;
      // Real enemies exercise the cap independently of the spawn-rate accumulator.
      for (let i = 0; i < 14; i++) realSpawn('dragonfly', player.position.clone());
      run.spawnAcc = 1; waves.call(run, 0);
      return ok(previous === .7 && old === 15 && now === 12 && count === 0,
        { old, now, alive: enemies.alive, blockedAtCap: count === 0 });
    } finally { stage.bugs = previous; }
  },
});
// The illusion (shark.js summon): at 75% Health (bosses.kdl illusion at) a see-through copy that only attacks
const illusionFight=(opts)=>{const B=sharkFight(opts),P=holdJelly();B.elapsed=-1e6;B.hp=B.maxHp*.74;step(60*4,()=>B.ghost.ready);return {B,P,I:B.ghost};};
act3('shark-illusion-surfaces-at-three-quarters-health',{
  about:'At 75% Health the shark summons its illusion once, and not before, beside the jelly and away from the shark: clearly see-through, with no Health, and the shark itself stays solid.',setup(){},
  play(){const B=sharkFight({hurt:false}),P=holdJelly();B.elapsed=-1e6;step(30);const early=B.ghost.summoned;
    B.hp=B.maxHp*.76;step(10);const above=B.ghost.summoned;B.hp=B.maxHp*.74;step(2);const I=B.ghost,at=I.position.clone();step(60*4,()=>I.ready);
    const ghost=I.model.rig.mat,real=B.model.rig.mat,far=at.distanceTo(B.position)>P.position.distanceTo(B.position);
    return ok(!early&&!above&&I.summoned&&I.ready&&I.holder.visible&&ghost.transparent&&ghost.opacity<.5&&!real.transparent&&ghost!==real&&I.hp===0&&far,{early,above,summoned:I.summoned,opacity:ghost.opacity,far,real:real.transparent});},
});
act3('shark-illusion-draws-no-aggro-and-takes-no-damage',{
  about:'The illusion is not an enemy: nothing aims at it, hits pass through it, and it never shows on the boss bar.',setup(){},
  play(){const {B,I}=illusionFight({hurt:false}),{enemies}=G(),bar=record('boss_health');step(30);
    const listed=enemies.list.some(e=>e.proxy===I),bars=bar.filter(b=>b.hp===0).length,hp=B.hp;
    return ok(!listed&&enemies.list.some(e=>e.proxy===B)&&bars===0&&bar.length>0&&B.hp===hp,{listed,bars});},
});
act3('shark-illusion-bites-for-the-same-damage',{
  about:'The illusion uses the shark\'s own attacks for the same damage, and the Prey and frenzy its bite earns are its own, not the shark\'s.',setup(){},
  play(){const {B,P,I}=illusionFight(),{run}=G();B.position.set(I.position.x+.5,B.position.y,I.position.z);I.recover();I.elapsed=-1e6;
    P.position.copy(I.position).add(V(0,0,.15));I.begin('bite',P);P.position.copy(I.warning.at);run.iFrames=0;const hits=record('damage_taken');
    step(120,()=>hits.some(h=>h.from==='shark-bite'));const bite=hits.find(h=>h.from==='shark-bite'),want=B.def.skills.bite.dmg;
    return ok(bite&&Math.abs(bite.amount-want)<1e-6&&I.prey>0&&I.frenzy>0&&!B.prey&&!B.frenzy,{amount:bite?.amount,want,ghostPrey:I.prey,realPrey:B.prey});},
});
act3('shark-illusion-attacks-out-of-step',{
  about:'The illusion picks its own attacks, with a longer rest, so it and the shark do not strike in lockstep.',setup(){},
  play(){const {B,I}=illusionFight({hurt:false}),starts=[[],[]];B.elapsed=0;let was=['rest','rest'];
    step(60*20,()=>{[B,I].forEach((s,k)=>{if(s.phase==='windup'&&was[k]==='rest')starts[k].push(s.state);was[k]=s.phase;});});
    const same=starts[0].slice(0,3).join()===starts[1].slice(0,3).join();
    return ok(starts[0].length>=2&&starts[1].length>=2&&!same,{shark:starts[0],illusion:starts[1]});},
});
act3('shark-illusion-goes-when-the-shark-is-beaten',{
  about:'Beating the shark takes its illusion and every hazard it left with it.',setup(){},
  play(){const {B,I}=illusionFight({hurt:false});I.pool(I.position);B.damage(B.hp+1);step(2);
    return ok(I.dead&&!I.holder.visible&&!I.pools.length&&!I.warning,{dead:I.dead,pools:I.pools.length});},
});
act3('final-health-by-act',{
  about:'The Elites and bosses end up with their set Health after each act\'s scaling: Act 2 Elites 800, the Vacuum 1200, the Great White One 8000, Act 3 Elites 1800, Act 4 Elites 3200.',setup(){},
  play(){const E=CONTENT.elites,B=CONTENT.bosses,eh=(id,act)=>Math.round(E[id].hp*STAGES[act-1].eliteHp);
    const got={soap:eh('soap',2),clock:eh('clock',2),whipper:eh('whipper',2),vacuum:B.vacuum.hp,shark:Math.round(B.shark.hp*STAGES[2].bossHp),croc:eh('croc',3),bull:eh('bull',3),coffer:eh('coffer',3),bowl:eh('bowl',4),pillow:eh('pillow',4),headphones:eh('headphones',4)};
    const want={soap:800,clock:800,whipper:800,vacuum:1200,shark:8000,croc:1800,bull:1800,coffer:1800,bowl:3200,pillow:3200,headphones:3200};
    return ok(JSON.stringify(got)===JSON.stringify(want),got);},
});

act3('new-world-health-climbs-like-the-apartment',{
  about:'The new world\'s Bosses climb in Health from act to act as the apartment\'s do, 1 : 2.5 : 8.3 : 37.5, and each of its Elites has the Health of the apartment\'s Elite it is paired with (the Lampback with the Kettle, the rest as the others of their act).',setup(){},
  play(){const E=CONTENT.elites,B=CONTENT.bosses,climb=(l)=>l.map((v)=>v/l[0]),hp=(ids)=>ids.map((id)=>E[id].hp);
    const boss=(ids,k)=>climb(ids.map((id,i)=>B[id].hp*k[i]));
    const got={bosses:boss(['tanglecrown','underbell','stillclaw','farbell'],[1,1,1,1]),home:boss(['vacuum','clog','shark','encore'],[...STAGES.slice(0,3).map((s)=>s.bossHp),STAGES[3].stageDoor.to.bossHp]),
      elites:hp(['veilcrane','loomwalker','lampback','barrowback','gloamwing','wickmother','wrackhound','saltwright','shellwarden','nightmantle','holdfast','broodkeeper']),
      homeElites:hp(['controller','mug','kettle','soap','clock','whipper','croc','bull','coffer','bowl','pillow','headphones'])};
    const near=(a,b)=>a.every((v,i)=>Math.abs(v/b[i]-1)<.01);
    return ok(near(got.bosses,got.home)&&got.elites.join()===got.homeElites.join(),got);},
});

act3('dust-drifts-in-the-moonlight', {
  readback: true,   // reads the picture back, so tests/run.mjs plays it before the stories that queue frames
  about: 'Dust drifts in the moonlight from the bedroom window (air-light.js, stage3.js motes): one draw of points that show only where the baked light grid says the moon comes through, so the room seen from the door shows some. Low graphics draws none; Reduce effects holds them still.',
  setup() { fresh({ elites: false, lash: false, bubbles: false }); tp(0.2, 0.05, 9.6, 1.57); step(10); },
  async play() {
    const { air, APT, gfx } = G(), M = air.motes, gl = APT.renderer.getContext(), cam = APT.camera;
    if (!M) return ok(false, { motes: false });
    cam.position.set(1.4, 1.2, 9.6); cam.lookAt(-1.0, 0.4, 9.8); cam.updateMatrixWorld();
    air.update(0, APT.renderer, cam);
    const shot = () => { G().batcher.sync(); gfx.render(); const a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const A = shot(); M.visible = false; const B = shot(); M.visible = true;
    let shown = 0;
    for (let i = 0; i < A.length; i += 4) if (A[i] + A[i + 1] + A[i + 2] > B[i] + B[i + 1] + B[i + 2] + 6) shown++;
    const t0 = M.material.uniforms.uTime.value;
    const calm = juice.calm; juice.calm = true; air.update(0.5, APT.renderer, cam); const held = M.material.uniforms.uTime.value === t0; juice.calm = calm;
    air.update(0.5, APT.renderer, cam); const drifts = M.material.uniforms.uTime.value > t0;
    const low = air.low; air.low = () => true; air.update(0, APT.renderer, cam); const lowHides = !M.visible; air.low = low; air.update(0, APT.renderer, cam);
    return ok(M.isPoints && shown > 20 && held && drifts && lowHides && M.visible, { shown, held, drifts, lowHides });
  },
});
act3('shark-living-motion-and-frenzy-pools', {
  about: 'The Great White One has plush bounce springs, reactive hit flinch, a sinuous stalking fin, and churning blood pools whose fins move with the whirl; Reduce effects stills the whirl, its fins and the flinch springs.',
  setup() {},
  play() {
    const B = sharkFight({ hurt: false }), P = holdJelly(), wasCalm = juice.calm;
    juice.calm = false; B.elapsed = -1e6;
    B.damage(50);
    const flinched = Math.abs(B.squashV) > 2 && Math.abs(B.headKickV) > 2 && Math.abs(B.flinchV) > 2;
    B.pool(B.position);
    step(20);
    const pool = B.pools[0];
    const clock = pool.m.material.uniforms.uTime, finAt = () => [...B.fins.instanceMatrix.array.slice(12, 15)];
    const was = clock.value, fin = finAt(); step(5);
    const whirls = clock.value > was && Math.hypot(...finAt().map((v, i) => v - fin[i])) > 0.001;
    // stalking dorsal fin banks and sways while buried
    B.begin('dive', P); B.release(P);
    let finSway = 0;
    step(25, () => { finSway = Math.max(finSway, Math.abs(B.fin.rotation.z)); });
    // Reduce effects stills vortex spin and flinch springs
    juice.calm = true;
    B.recover(); B.damage(50);
    step(1); const held = clock.value, heldFin = finAt(); step(5);
    const calmStill = B.flinch === 0 && B.headKick === 0 && B.pools.length > 0 && clock.value === held && finAt().every((v, i) => v === heldFin[i]);
    juice.calm = wasCalm;
    return ok(flinched && whirls && finSway > 0.05 && calmStill, { flinched, whirls, finSway: +finSway.toFixed(3), calmStill });
  },
});


// --- the bedroom's own look
act3('wall-postcards-take-the-room-light-not-the-wall-behind', {
  about: "The three postcards by the ink print hang a centimetre off the north wall: they read the room's light where they hang (the light grid), not the wall's baked picture right behind them, which they shadow, so they never come out as dark smudges; the wall around them keeps its picture.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), cards = [], walls = [], box = new THREE.Box3(), size = new THREE.Vector3();
    APT.root.getObjectByName('Shell')?.traverse((o) => {
      if (!o.isMesh) return;
      box.setFromObject(o).getSize(size);
      if (!o.userData.structural && Math.abs(size.x - 0.087) < 0.01 && Math.abs(size.y - 0.14) < 0.01 && size.z < 0.002) cards.push(o);
    });
    const lit = (o) => { const a = o.geometry.attributes.lightUv; let n = 0; for (let i = 0; i < a.count; i++) if (a.getX(i) >= 0) n++; return n; };
    APT.root.getObjectByName('Shell')?.traverse((o) => { if (o.isMesh && o.userData.structural && cards.length && new THREE.Box3().setFromObject(o).expandByScalar(0.02).containsPoint(new THREE.Box3().setFromObject(cards[0]).getCenter(size))) walls.push(o); });
    return ok(cards.length === 3 && cards.every((o) => lit(o) === 0) && walls.some((o) => lit(o) > 0), { cards: cards.map((o) => [o.name, lit(o)]), walls: walls.map((o) => [o.name, lit(o)]) });
  },
});
act3('bed-throw-drapes-over-the-foot-and-sides', {
  about: "The bed's knit throw is one cloth: flat on the foot third of the bed a little above the sheet, rolling over the edges and hanging down the foot and both sides in folds (no stiff panels), with the sheet hanging under it; the jelly stands on it at the throw's height.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, player } = G(), bed = APT.root.getObjectByName('Bed'), knit = [];
    bed?.traverse((o) => { if (o.isMesh && o.material.map) knit.push(o); });
    if (knit.length !== 1) return ok(false, { knit: knit.length });
    const b = new THREE.Box3().setFromObject(knit[0]), frame = new THREE.Box3().setFromObject(bed), v = new THREE.Vector3(), pos = knit[0].geometry.attributes.position;
    // how low the cloth hangs past each edge of the bed: the foot (-z) and both sides
    let foot = 1, left = 1, right = 1;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(knit[0].matrixWorld);
      if (v.z < b.min.z + 0.02) foot = Math.min(foot, v.y);
      if (v.x < b.min.x + 0.02) left = Math.min(left, v.y);
      if (v.x > b.max.x - 0.02) right = Math.min(right, v.y);
    }
    tp((b.min.x + b.max.x) / 2, b.max.y + 0.1, b.min.z + 0.3, Math.PI);
    step(20);
    const stand = player.position.y;
    return ok([foot, left, right].every((y) => y < b.max.y - 0.15) && b.max.y < 0.62 && Math.abs(stand - b.max.y) < 0.01 && b.min.z <= frame.min.z + 0.1,
      { top: +b.max.y.toFixed(3), foot: +foot.toFixed(3), left: +left.toFixed(3), right: +right.toFixed(3), stand: +stand.toFixed(3) });
  },
});
act3('camera-sees-the-jelly-in-a-corner', cameraInCorners([[1.56, 11.17, 0.6], [-1.85, 8.1, -2.3]]));
act3('camera-glides-in-before-a-wall', cameraGlide(() => cameraSpots().filter((_, i) => i % 3 === 0)));
