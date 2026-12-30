import { bus } from '../events.js';
import { CONFIG } from '../config.js';
import { sfx as sfxOf0 } from '../sfx.js';
import { G, give, holdJelly, near, ok, record, roachAt, setupFight, spy, step, story, stub } from './kit.js';
const six=['discoBall','bubbleBath','cottonBall','bathSalt','rubberDuck','handMirror'];
const alive=L=>Object.values(L.pools).flat().filter(p=>p.alive);
function ready(...ids){setupFight({hurt:true,bubbles:false,lash:false});give(...ids);holdJelly();G().run.S.dodge=0;}
function center(){const {player}=G();return player.position.clone().setY(player.position.y+CONFIG.player.height*.5);}

story('treasure-feel-more/bath-prepares-without-delaying-eight-bubbles',{
  setup(){ready('bubbleBath');},
  play(){const {run}=G(),g=run.gadgets;let prepared=false;step(181,()=>{prepared ||= g.bathReady.visible;return run.bubbles.list.length;});
    const b=run.bubbles.list,dirs=b.map(b=>Math.atan2(b.vel.z,b.vel.x)).sort((a,b)=>a-b);
    const spaced=dirs.length===8&&dirs.slice(1).every((a,i)=>Math.abs(a-dirs[i]-Math.PI/4)<1e-6);
    return ok(prepared&&spaced&&!g.bathReady.visible&&b.every(b=>b.dmg===run.S.bubbleDamage*run.mods.timed[0].effects[0].dmg),{prepared,count:b.length,spaced,hidden:!g.bathReady.visible});},
});
story('treasure-feel-more/disco-one-echo-and-no-miss-contact',{
  setup(){ready();roachAt(.08,0);roachAt(.15,0);G().run.mods.bubbles.echo={dmg:.4,onKill:false};},
  play(){const {run,enemies}=G(),B=run.bubbles,L=run.gadgets.looks,[a,b]=enemies.list;const source=B.blow(center(),a,{size:1,dmg:10,pierce:1});source.hit.add(a);source.m.position.copy(enemies.center(a));B.pop(source,a,run.S,run.mods);
    const child=B.list.find(b=>b.child),spawn=!!child&&child.dmg===4&&child.target===b&&alive(L).some(p=>p.kind==='crystal');
    L.reset();if(child){child.m.position.copy(enemies.center(b));child.hit.add(b);B.pop(child,b,run.S,run.mods);}
    const hit=alive(L).some(p=>p.kind==='crystal'),count=B.list.filter(b=>b.child).length;L.reset();const miss=B.blow(center(),a,{size:1,dmg:10,pierce:1,child:true});B.pop(miss,null,run.S,run.mods);
    return ok(spawn&&hit&&count===1&&!alive(L).length,{spawn,hit,count,missQuiet:!alive(L).length});},
});
story('treasure-feel-more/cotton-full-area-and-original-sphere',{
  setup(){ready('cottonBall');roachAt(.06,0);roachAt(.5,0);},
  play(){const {run,enemies,player}=G(),L=run.gadgets.looks,[a,b]=enemies.list,Q=run.mods.landingShockwave,log=record('damage_taken');b.pos.copy(player.position);b.pos.y+=Q.radius+.1;
    run.shockwave(player.position.clone(),Q.radius,run.power*Q.dmg,0xffffff);const hits=log.filter(d=>d.source==='shockwave');
    return ok(hits.length===1&&hits[0].targetId===a.id&&hits[0].amount===run.power*Q.dmg&&L.pools.foam.some(p=>p.alive)&&L.pools.arc.some(p=>p.alive&&p.size.x===Q.radius),{hits:hits.map(d=>d.targetId),foam:L.pools.foam.length});},
});
story('treasure-feel-more/salt-queued-chain-and-real-neighbor-contact',{
  setup(){ready('bathSalt');roachAt(.1,0);roachAt(.125,0);roachAt(.6,0);},
  play(){const {run,enemies}=G(),L=run.gadgets.looks,[a,b]=enemies.list,log=record('damage_taken');
    // Kill through the bus so onKill retains its ordinary deferred queue.
    bus.emit('damage_taken',{targetId:a.id,amount:99999,source:'story'});
    const queued=run.bursts.length===1&&log.filter(d=>d.source==='burst').length===0;
    step(1);const hits=log.filter(d=>d.source==='burst');
    return ok(queued&&hits.length===1&&hits[0].targetId===b.id&&hits[0].amount===run.power*run.mods.burstOnKill.dmg&&L.pools.crystal.some(p=>p.alive),{queued,hits:hits.map(d=>d.targetId),crystals:L.pools.crystal.length});},
});
story('treasure-feel-more/duck-cooldown-and-confirmed-recoil',{
  setup(){ready('rubberDuck');roachAt(.05,0);roachAt(.5,0);},
  play(){const {run}=G(),L=run.gadgets.looks,log=record('damage_taken');run.iFrames=0;run.hit(1);const [near,far]=G().enemies.list,first=near.stunT>0&&!(far.stunT>0),lines=L.pools.rod.filter(p=>p.alive).length;near.stunT=0;run.iFrames=0;run.hit(1);
    return ok(first&&lines===1&&!(near.stunT>0)&&log.filter(d=>d.source==='squeak').length===1,{first,lines,again:near.stunT});},
});
story('treasure-feel-more/mirror-ready-block-attacker-and-expiry',{
  setup(){ready('handMirror');roachAt(.2,0);},
  play(){const {run,enemies}=G(),g=run.gadgets,log=record('damage_taken');step(1);const ready=g.mirrorReady.visible,shards=g.mirrorShards.visible,hp=run.health;run.iFrames=0;run.hit(3,enemies.list[0].id);step(1);
    const block=run.health===hp&&g.mirrorSheen.visible&&g.mirrorShell.visible&&!g.mirrorReady.visible&&log.some(d=>d.source==='reflect'&&d.amount===run.power*run.mods.reflect.dmg)&&g.looks.pools.rod.some(p=>p.alive);
    step(65);const expired=!g.mirrorSheen.visible&&!g.mirrorShell.visible&&!g.mirrorReady.visible;run.reflectAt=run.t;run.iFrames=0;g.looks.reset();run.hit(2);step(1);
    const environmental=run.health===hp&&!g.looks.pools.rod.some(p=>p.alive)&&log.filter(d=>d.source==='reflect').length===1;
    g.animate(1,false);const hidden=!g.mirrorSheen.visible&&!g.mirrorShards.visible&&!g.mirrorShell.visible;g.reset();return ok(ready&&shards&&block&&expired&&environmental&&hidden,{ready,shards,block,expired,environmental,hidden});},
});
story('treasure-feel-more/prepared-capped-quiet-and-reset',{
  setup(){ready(...six);roachAt(.06,0);},
  play(){const {run,GAME,APT,fx}=G(),g=run.gadgets,L=g.looks;GAME.render();const n=APT.renderer.info.programs.length;
    run.bubbles.ring(center(),8,1,run.S,run.mods);run.shockwave(G().player.position.clone(),.2,5,0xffffff);run.burst(center());run.hit(1,G().enemies.list[0].id);step(3);GAME.render();const shaders=APT.renderer.info.programs.length-n;
    stub(fx,'reducedMotion',{matches:true});L.reset();g.bursts.squeak(center(),.1);L.salt(center(),.03);g.orbit=1;g.mirrorState(center(),false,true);const q=g.mirrorSheen.quaternion.clone();g.orbit=2;g.mirrorState(center(),false,true);const quiet=q.equals(g.mirrorSheen.quaternion)&&L.pools.arc.filter(p=>p.alive).length===2&&L.pools.crystal.filter(p=>p.alive).length===2;
    for(let i=0;i<80;i++){L.salt(center(),.03);L.cushion(center(),.2);L.echo(center(),.01);}const capped=Object.entries(L.pools).every(([k,p])=>p.length<=L.caps[k]);
    g.animate(2,false);const expired=!alive(L).length;g.reset();return ok(shaders===0&&quiet&&capped&&expired&&!g.bathReady.visible&&!g.mirrorReady.visible,{shaders,quiet,capped,expired});},
});



// Treasure juice plan, task 1: Pop Rocks and Toy Rocket show their whole flight
story('treasure-feel-more/pop-rocks-fuse-heats-and-crackles',{
  about:'Pop Rocks: a stuck bomb is a cluster of candy crystals that heats toward white and throws fizz sparks as its fuse runs out, then goes off in 3 staggered pops (1 when calm), each throwing candy flecks; the damage is all in the first and unchanged.',
  setup(){ready('popRocks');roachAt(.12,0);},
  play(){const {run,enemies,fx}=G(),g=run.gadgets,L=g.looks,e=enemies.list[0];e.hp=e.maxHp=1000;const home=e.pos.clone();
    const glows=spy(fx.glow,'emit'),pops=spy(L,'pop'),log=record('damage_taken');
    g.attachBomb(e,5,.6,.05);const b=g.stickyBombs[0],cluster=!!b&&b.mesh.geometry.attributes.position.count>=72;
    step(25,()=>{e.pos.copy(home);return false;});const hot=b.mesh.userData.color.distanceTo?.(g.bombColor)??Math.hypot(b.mesh.userData.color.r-g.bombColor.r,b.mesh.userData.color.g-g.bombColor.g,b.mesh.userData.color.b-g.bombColor.b);
    const sparks=glows.filter(a=>a[0]===b.mesh.position).length,riding=b.mesh.position.y>b.pos.y;
    step(20,()=>{e.pos.copy(home);return !g.stickyBombs.length&&pops.length>=3;});
    const hits=log.filter(d=>d.source==='bomb-treasure'),flecks=L.pools.crystal.filter(p=>p.alive).length;
    stub(fx,'reducedMotion',{matches:true});pops.length=0;g.attachBomb(e,5,.05,.05);step(8,()=>{e.pos.copy(home);return false;});const calmPops=pops.length;
    return ok(cluster&&riding&&hot>.05&&sparks>=2&&hits.length===1&&hits[0].amount===5&&flecks>=3&&calmPops===1,{cluster,riding,hot:+hot.toFixed(3),sparks,hits:hits.length,flecks,calmPops});},
});
story('treasure-feel-more/toy-rocket-flares-trails-and-bursts',{
  about:'Toy Rocket: the rocket is a two-tone toy rocket (body, nose, fins) that leaves with a flare, trails an exhaust glow and smoke as it flies (none on Low), and bursts on the bug with sparks thrown on the way it was flying; its damage is unchanged.',
  setup(){ready('toyRocket');roachAt(.25,.05);},
  play(){const {run,enemies,fx,player}=G(),g=run.gadgets,e=enemies.list[0];e.hp=e.maxHp=1000;const home=e.pos.clone();
    const glows=spy(fx.glow,'emit'),log=record('damage_taken');
    const launched=g.launchRocket(center(),player.facing,7,.6,8,2),r=g.rockets[0],twoTone=!!r?.mesh.geometry.attributes.color;
    const flare=glows.length>=2;glows.length=0;
    step(6,()=>{e.pos.copy(home);return false;});const trail=glows.filter(a=>a[1]===g.rocketColor).length;
    step(120,()=>{e.pos.copy(home);return log.some(d=>d.source==='missile-treasure');});
    const hits=log.filter(d=>d.source==='missile-treasure'),sparks=glows.filter(a=>a[7]===.6).length;
    stub(fx,'low',()=>true);glows.length=0;g.launchRocket(center(),player.facing,7,.6,8,2);glows.length=0;step(6,()=>{e.pos.copy(home);return false;});const lowTrail=glows.length;
    return ok(launched&&twoTone&&flare&&trail>=3&&hits.length===1&&hits[0].amount===7&&sparks>=6&&lowTrail===0,{launched,twoTone,flare,trail,hits:hits.length,sparks,lowTrail});},
});

story('treasure-feel-more/toy-rocket-lifts-off-big',{
  about:'Toy Rocket: drawn 3x its true size, it lifts off straight up for 0.4 s before the homing starts (nothing to hit while it climbs), flies at 0.5 m/s, and still reaches the bug; its damage and hit size are unchanged.',
  setup(){ready('toyRocket');roachAt(.25,.05);},
  play(){const {run,enemies,player}=G(),g=run.gadgets,e=enemies.list[0];e.hp=e.maxHp=1000;const home=e.pos.clone();
    const log=record('damage_taken');
    const y0=center().y;g.launchRocket(center(),player.facing,7,.5,8,3.2);const r=g.rockets[0],big=r.mesh.scale.x>=3;
    step(12,()=>{e.pos.copy(home);return false;});const climbed=r.pos.y-y0,early=log.length===0;
    step(240,()=>{e.pos.copy(home);return log.some(d=>d.source==='missile-treasure');});
    const hits=log.filter(d=>d.source==='missile-treasure');
    return ok(big&&climbed>.04&&early&&hits.length===1&&hits[0].amount===7,{big,climbed,early,hits:hits.length});},
});

// Treasure juice plan, task 5: the Damp Sponge and the Houseplant
story('treasure-feel-more/sponge-shows-squishes-and-drips',{
  about:'Damp Sponge: a sponge prop sits by your base only while the healing zone is open, squishing gently (still when calm), and mint droplets rise every 0.18 s (none on Low); the healing is unchanged.',
  setup(){ready('dampSponge');},
  play(){const {run,fx}=G(),g=run.gadgets,glows=spy(fx.glow,'emit');
    step(90);const early=g.sponge.visible;
    step(75);const shown=g.sponge.visible,s1=g.sponge.scale.y;step(8);const squish=Math.abs(g.sponge.scale.y-s1)>1e-5;
    const drops=glows.filter(a=>a[1]===g.healColor).length;
    stub(fx,'reducedMotion',{matches:true});step(2);const q1=g.sponge.scale.y;step(8);const calm=Math.abs(g.sponge.scale.y-q1)<1e-9;
    stub(fx,'low',()=>true);glows.length=0;step(60);const low=glows.filter(a=>a[1]===g.healColor).length;
    return ok(!early&&shown&&squish&&drops>=4&&calm&&low===0,{early,shown,squish,drops,calm,low});},
});
story('treasure-feel-more/houseplant-sprout-blooms-and-fades',{
  about:'Houseplant: each XP drop blooms a leaf sprout at your feet that fades in about 0.45 s, with leaf-green and gold motes (none on Low) and a bell pulse; the 3 XP is unchanged.',
  setup(){ready('houseplant');},
  play(){const {run,fx}=G(),g=run.gadgets,glows=spy(fx.glow,'emit'),p0=run.purse;
    let fired=false;step(60*10,()=>{fired||=g.sprout.visible;return false;});const gained=run.purse-p0;
    const motes=glows.filter(a=>a[1]===g.leafColor||a[1]===g.goldColor).length;
    step(40);const gone=!g.sprout.visible;
    stub(fx,'low',()=>true);glows.length=0;g.fire({kind:'xp',xp:0},{feet:G().player.position.clone(),center:center(),power:1});const low=glows.length;
    return ok(gained===3&&fired&&motes>=6&&gone&&low===0&&g.sproutT===0,{gained,fired,motes,gone,low});},
});
// Treasure juice plan, task 4: Dustpan and Leftover Meatball pickups
story('treasure-feel-more/dustpan-and-meatball-meshes',{
  about:'Dustpan and Leftover Meatball: the dust bunny and the meatball are their own shapes (not the Health crumb heart), a waiting meatball sends up steam wisps (none on Low or Reduce effects), and picking each up flares with a burst, a bell pulse and its sound; the buffs and Health are unchanged.',
  setup(){setupFight({bubbles:false,lash:false});give('dustpan','meatball');},
  play(){const {run,player,fx}=G(),real=Math.random,crumbVerts=run.crumbs.geo.attributes.position.count,dv=run.left.dust.geo.attributes.position.count,mv=run.left.meatball.geo.attributes.position.count;
    const shapes=dv!==crumbVerts&&mv!==crumbVerts&&dv!==mv&&!!run.left.meatball.geo.attributes.color;
    run.growCount[run.mods.leaves.find(L=>L.every).event]=9;Math.random=()=>.001;bus.emit('enemy_killed',{type:'roach',pos:near(.06,0,.02),floor:player.position.y,r:.02,xp:1});Math.random=real;
    const dust=run.left.dust.list[0],meat=run.left.meatball.list[0],glows=spy(fx.glow,'emit');
    step(60);const steam=glows.length;
    stub(fx,'low',()=>true);glows.length=0;step(60);const lowSteam=glows.length;
    const bursts=spy(fx,'burst'),pulses=spy(player.avatar,'pulse'),sounds=[spy(sfxOf0,'dustSweep'),spy(sfxOf0,'snackChomp')],arcs=spy(run.gadgets.looks,'arc');
    run.health=10;player.position.x=dust.pos.x;player.position.z=dust.pos.z;step(20);player.position.x=meat.pos.x;player.position.z=meat.pos.z;step(20);
    const flare=bursts.length>=2&&pulses.length>=2&&sounds.every(s=>s.length===1)&&arcs.length>=2;
    return ok(shapes&&steam>=1&&steam<=6&&lowSteam===0&&flare&&Math.abs(run.health-13)<.05,{shapes,dv,mv,crumbVerts,steam,lowSteam,bursts:bursts.length,pulses:pulses.length,arcs:arcs.length,health:run.health});},
});

// Treasure juice plan, task 9: micro-juice on the Pedometer, the grow-on-kills milestones, and attack-scale's volleys
story('treasure-feel-more/pedometer-steps-sparkle-and-pulse',{
  about:'Pedometer: each 2 m swum gives a cyan sparkle at the jelly\'s feet and a small bell squeeze with the "+1 XP"; no sparkle on Low; the XP is unchanged.',
  setup(){setupFight({bubbles:false,lash:false});give('pedometer');},
  play(){const {run,player,fx}=G(),x0=player.position.x;step(2);
    const glows=spy(fx.glow,'emit'),pulses=spy(player.avatar,'pulse');const p0=run.purse;
    for(let i=0;i<42;i++){player.position.x=x0+(i%2?0:0.1);step(1);}
    const swum=run.purse-p0,sparks=glows.filter(a=>a[2]===0.016&&a[4]===0.25).length,squeezes=pulses.filter(a=>a[0]===0.12).length;
    stub(fx,'low',()=>true);glows.length=0;
    for(let i=0;i<42;i++){player.position.x=x0+(i%2?0.1:0);step(1);}
    const lowSparks=glows.filter(a=>a[2]===0.016).length;
    return ok(swum===2*run.mods.distanceXp.xp&&sparks===2&&squeezes===2&&lowSparks===0,{swum,sparks,squeezes,lowSparks});},
});
story('treasure-feel-more/milestone-burst-and-chime',{
  about:'grow-on-kills milestones (Bandage here): on each stat gain, a mint-gold burst at the bell, a bell squeeze and a small level-up chime; none of the glow on Low; the stat gain is unchanged.',
  setup(){setupFight({bubbles:false,lash:false});give('bandage');},
  play(){const {run,player,fx}=G(),kill=()=>bus.emit('enemy_killed',{type:'roach',pos:near(0.05,0,0.02),floor:G().player.position.y,r:0.02,xp:1});
    const glows=spy(fx.glow,'emit'),pulses=spy(player.avatar,'pulse'),chimes=spy(sfxOf0,'xp');
    const max0=run.S.health;for(let i=0;i<17;i++)kill();const before=pulses.filter(a=>a[0]===0.22).length;
    kill();const milestone=pulses.filter(a=>a[0]===0.22).length,burst=glows.filter(a=>a[4]===0.3&&a[5]===0.9).length,chime=chimes.some(a=>a[0]===3&&a[1]===false);
    stub(fx,'low',()=>true);glows.length=0;for(let i=0;i<18;i++)kill();const lowBurst=glows.filter(a=>a[4]===0.3).length;
    return ok(before===0&&milestone===1&&burst===1&&chime&&lowBurst===0&&run.S.health>=max0+2,{before,milestone,burst,chime,lowBurst,health:run.S.health});},
});
story('treasure-feel-more/metronome-recoil-and-sewing-sparks',{
  about:'attack-scale volleys: a Metronome (Fire rate under 0.75x) volley recoils the bell harder and rings a gold-white ring at the mouth; a Sewing Machine (over 1.5x) volley throws 3 crisp sparks at the mouth (none on Low); the damage and Fire rate are unchanged.',
  setup(){setupFight({types:'normal',bubbles:false,lash:false});roachAt(0,-0.15);step(2);},
  play(){const {run,player,fx}=G(),B=run.bubbles,at=()=>G().player.position.clone().setY(G().player.position.y+0.04);
    give('metronome');step(1);
    const pulses=spy(player.avatar,'pulse'),arcs=spy(run.gadgets.looks,'arc'),glows=spy(fx.glow,'emit');
    const volleyed=B.volley(at(),run.S,run.mods);
    const recoil=pulses.some(a=>a[0]===0.35),ring=arcs.some(a=>a[1]===0.04),metroSparks=glows.filter(a=>a[2]===0.006).length;
    setupFight({types:'normal',bubbles:false,lash:false});roachAt(0,-0.15);step(2);give('sewingMachine');step(1);
    const G2=G(),B2=G2.run.bubbles,glows2=spy(G2.fx.glow,'emit'),pulses2=spy(G2.player.avatar,'pulse'),arcs2=spy(G2.run.gadgets.looks,'arc');
    const volleyed2=B2.volley(G2.player.position.clone().setY(G2.player.position.y+0.04),G2.run.S,G2.run.mods);
    const sparks=glows2.filter(a=>a[2]===0.006&&a[4]===0.12).length,quietSewing=!pulses2.some(a=>a[0]===0.35)&&!arcs2.length;
    stub(G2.fx,'low',()=>true);glows2.length=0;B2.volley(G2.player.position.clone().setY(G2.player.position.y+0.04),G2.run.S,G2.run.mods);const lowSparks=glows2.filter(a=>a[2]===0.006).length;
    return ok(volleyed&&volleyed2&&recoil&&ring&&metroSparks===0&&sparks===3&&quietSewing&&lowSparks===0,{volleyed,volleyed2,recoil,ring,metroSparks,sparks,quietSewing,lowSparks});},
});
