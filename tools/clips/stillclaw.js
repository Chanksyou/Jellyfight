// Real Stillclaw gameplay for the vertical reel. Staged starting states in the
// isolated capture browser only; all visible attacks, movement, damage and VFX
// use the live game. No game balance changes, no generated substitute footage.
import { clip, steer } from './scenes.js';
import { G, fresh, ok, record, stub, tp } from '/src/stories/kit.js';
import { saveDeaths } from '/src/deaths.js';
import { PLAYER } from '/src/events.js';

const QUERY = '?shore=7', TAU = Math.PI * 2;
const boss = () => G().run.phase === 'boss' ? G().run.boss : null;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function begin() {
  fresh({ elites: false, hurt: true, types: 'lightning' });
  const { run, APT } = G(), x = 1.9, z = 1.6;
  tp(x, Math.max(0, APT.jungle.land.at(x, z)) + 0.01, z);
  // The fictional prior lives are a seeded example of the actual mechanic.
  saveDeaths({ n: 3, at: { shore: 3 }, by: { stillclaw: 3 }, reached: ['jungle','mire','shore'], pieces: [],
    last: [
      { t: 3, place: 'shore', by: 'stillclaw', jelly: 'lightning', look: null },
      { t: 2, place: 'shore', by: 'stillclaw', jelly: 'fire', look: null },
      { t: 1, place: 'shore', by: 'stillclaw', jelly: 'ice', look: null },
    ] });
  run.t = run.duration - 0.001;
}
function setup() {
  begin();
  Object.assign(this, { B: null, staged: false, started: false, sawTrip: false, sawAir: false,
    landed: false, waved: false, counter: false, hop: false, followup: false, grew: false,
    lightning: false, growled: false, walls: [], phaseSet: 0 });
  this.damage = record('damage_taken');
}
function hits(c) {
  return c.damage.filter(d => d.targetId === PLAYER && d.source === 'boss' && !d.drain).length;
}
function placeAhead(B, d) {
  const a = B.model.face, x = B.at.x + Math.sin(a)*d, z = B.at.z + Math.cos(a)*d;
  const k = Math.min(1, 1.1 / Math.max(0.001, Math.hypot(x,z)));
  tp(x*k, B.y0+0.01, z*k, a);
}
function wall(B, x, z, a) {
  const dx = Math.cos(a)*0.11, dz = -Math.sin(a)*0.11;
  return B.salt.put([{x:x-dx,z:z-dz},{x,z},{x:x+dx,z:z+dz}]);
}
function pose(B, pitch, distance) {
  // The fight's actual camera still follows the crab and protects visibility.
  Object.assign(B.view, {pitch,distance});
  Object.assign(B.camera, {pitch,distance});
}
function staged(c, part) {
  const B = boss();
  if (!B) return false;
  if (B.kind !== 'stillclaw') throw new Error('Expected the Salt Flats boss');
  if (!c.B) {
    c.B=B;
    stub(B,'wait',()=>{});
    stub(B,'next',()=>B.go('wait'));
    B.worn.wait=1e9;
  }
  if (B.state !== 'wait') return false;
  if (B.part < part) {
    const name=B.part===1?'wear':'grip';
    // Set the starting Health and consider prior waves already cleared.
    B.hp=B.maxHp*B.skill(name).at;
    B.swarms=B.part;
    B.go(name);
    return false;
  }
  return true;
}
function common(secs, part, more) {
  return { query:QUERY, secs, loop:false, music:false, prerollMax:35, camera:()=>({}), setup,
    piloting(){ return !!this.B && this.started; }, part, ...more };
}
function sideStep(a, dt, side=1) {
  steer(Math.cos(a)*side,-Math.sin(a)*side,undefined,0,dt);
}
function swimToward(B, dt) {
  const P=G().player.position, dx=B.at.x-P.x,dz=B.at.z-P.z;
  if (Math.hypot(dx,dz)>0.52) steer(dx,dz,undefined,0,dt);
  else steer(0,0,undefined,0,dt);
}
function dodgeSet(B,dt) {
  const A=B.A,S=B.skill('set');
  if (A.lane && A.hit-B.st<=S.lock+0.03 && A.hit-B.st>=-0.2) sideStep(A.f,dt);
  else if (B.open) swimToward(B,dt);
  else steer(0,0,undefined,0,dt);
}

clip('stillclaw-hook',common(2.4,1,{
  about:'Cold open: the giant claw comes down and the jelly dodges the warning lane.',
  ready(){
    if (!this.started) {
      if (!staged(this,1)) return false;
      const B=this.B; placeAhead(B,0.9); pose(B,0.33,1.25);
      B.go('set'); this.started=true; this.damage.length=0;
    }
    return this.B.state==='set' && this.B.st>=this.B.wind(this.B.skill('set'))-0.18;
  },
  pilot(dt){const B=this.B;if(B.state==='set')dodgeSet(B,dt);else steer(0,0,undefined,0,dt);
    this.grew ||= B.salt.standing.length>0;},
  check(){return ok(this.grew||this.B.salt.standing.length>0,{wall:this.grew, hits:hits(this)});}
}));

clip('stillclaw-rise',{
  query:QUERY, secs:3.5, loop:false, music:false, prerollMax:10,
  about:'The real hill-to-crab entrance, beginning as the ground shifts.',
  setup:begin, camera:()=>({}),
  ready(){const R=G().APT.jungle.rise;return R.on&&R.t>=1.1;},
  check(){return ok(boss()?.kind==='stillclaw',{phase:G().run.phase});}
});

clip('stillclaw-charge',common(4.5,1,{
  about:'Bait the Sidle into a standing salt wall and attack its exposed belly.',
  ready(){
    if(!this.staged){
      if(!staged(this,1))return false;
      const B=this.B;placeAhead(B,0.8);pose(B,0.48,1.3);
      const P=G().player.position,a=Math.atan2(P.x-B.at.x,P.z-B.at.z);
      this.walls=[wall(B,B.at.x+Math.sin(a)*0.45,B.at.z+Math.cos(a)*0.45,a)];
      this.staged=true;
    }
    if(this.walls[0].k<0.95)return false;
    if(!this.started){this.B.go('sidle');this.started=true;this.damage.length=0;}
    return true;
  },
  pilot(dt){
    const B=this.B,A=B.A;
    this.sawTrip ||= (B.model.want.tipped||0)>0.7;
    if(B.open){this.openHp??=B.hp;this.counter ||= B.hp<this.openHp;swimToward(B,dt);}
    else if(B.state==='sidle'&&A.lane&&A.go-B.st<=B.skill('sidle').lock+0.03)sideStep(A.way,dt);
    else steer(0,0,undefined,0,dt);
  },
  check(){return ok(this.sawTrip&&!this.walls[0].on,{tripped:this.sawTrip,wallBroken:!this.walls[0].on,counter:this.counter,hits:hits(this)});}
}));

clip('stillclaw-wake',common(2.9,1,{
  about:'Phase two: three of the player’s past jellies wake on the shell.',
  ready(){
    if(!staged(this,1))return false;
    const B=this.B;placeAhead(B,1.0);pose(B,0.55,1.25);
    B.hp=B.maxHp*B.skill('wear').at;B.swarms=1;
    B.go('wear');this.started=true;return true;
  },
  pilot(){steer(0,0,undefined,0,0);},
  check(){const B=this.B;return ok(B.part===2&&B.worn.jellies.every(j=>j.awake)&&B.worn.dead.length===3,
    {part:B.part,awake:B.worn.jellies.filter(j=>j.awake).length,pastLives:B.worn.dead.map(d=>d.jelly)});}
}));

clip('stillclaw-chaos',common(3.5,2,{
  about:'A worn Lightning Jelly chains across the salt, then Growl shatters it.',
  ready(){
    if(!this.staged){
      if(!staged(this,2))return false;
      const B=this.B;placeAhead(B,0.88);pose(B,0.52,1.3);
      const f=B.model.face;
      this.walls=[-1.25,0.55,1.8].map(o=>{
        const a=f+o;return wall(B,B.at.x+Math.sin(a)*0.8,B.at.z+Math.cos(a)*0.8,a);
      });
      this.staged=true;
    }
    if(this.walls.some(q=>q.k<0.95))return false;
    if(!this.started){
      const W=this.B.worn,j=W.jellies.find(j=>j.name==='lightning'&&!j.dead);
      if(!j)throw Error('Past Lightning Jelly missing');
      W.begin('lightning',j);this.started=true;this.damage.length=0;
    }
    return true;
  },
  pilot(dt){
    const B=this.B,P=G().player.position,W=B.worn;
    this.lightning ||= !!W.cast?.lanes?.length;
    if(!this.growled&&this.filmT>=0.85){B.go('growl');this.growled=true;}
    const a=Math.atan2(P.x-B.at.x,P.z-B.at.z);
    sideStep(a,dt);
  },
  check(){return ok(this.lightning&&this.growled&&this.walls.every(q=>!q.on),
    {chain:this.lightning,growl:this.growled,broken:this.walls.filter(q=>!q.on).length,hits:hits(this)});}
}));

clip('stillclaw-drop',common(6.2,3,{
  about:'Drop In: escape the landing circle, hop the expanding shockwave, and fight back. End on live gameplay.',
  ready(){
    if(!staged(this,3))return false;
    const B=this.B;placeAhead(B,0.72);pose(B,0.38,1.25);B.worn.stop();B.worn.wait=1e9;
    B.go('leap');this.started=true;this.damage.length=0;return true;
  },
  pilot(dt){
    const B=this.B,{player,input}=G(),P=player.position,A=B.A,S=B.skill('leap');
    this.sawAir ||= B.away;
    this.landed ||= this.sawAir&&!B.away&&B.state==='leap'&&B.st>1.6;
    if(B.state==='leap'){
      // Select the single-jump variant, leaving all timings and collision rules intact.
      if(A.from===0)A.more=false;
      const hit=B.wind(S)+S.rises+S.hunts3+S.lock;
      if(!this.landed&&B.st>=hit-S.lock){
        const a=Math.atan2(P.x,P.z);sideStep(a,dt);
      }else if(this.landed){
        const wave=B.waves.all.find(w=>Math.abs(Math.hypot(P.x-w.x,P.z-w.z)-w.r)<0.16);
        this.waved ||= B.waves.all.length>0;
        if(wave&&player.grounded&&!this.hop){input.jumpQueued=true;this.hop=true;}
        if(B.open){this.openHp??=B.hp;this.counter ||= B.hp<this.openHp;}
        if(this.hop)swimToward(B,dt);else steer(0,0,undefined,0,dt);
      }else steer(0,0,undefined,0,dt);
    }else if(B.state==='wait'&&this.landed&&!this.followup){B.go('set');this.followup=true;}
    else if(B.state==='set')dodgeSet(B,dt);
  },
  check(){return ok(this.sawAir&&this.landed&&this.waved,
    {airborne:this.sawAir,landed:this.landed,wave:this.waved,jumpQueued:this.hop,counter:this.counter,hits:hits(this)});}
}));
