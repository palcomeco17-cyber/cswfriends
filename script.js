const $=id=>document.getElementById(id),T=THREE,touch='ontouchstart' in window;
const show=id=>{['s1','s2','s3','s4','s5','s6','s7','s8','s11','s12'].forEach(s=>$(s).classList.toggle('h',s!=id))};

// ---------- player name ----------
const NK='csf_name',cleanName=v=>String(v||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,12);
let myName='',NM={}; // NM: key ('H' / 'P'+peerId) -> player name
try{myName=cleanName(localStorage.getItem(NK))}catch(e){}
$('ni').value=myName;
function saveName(){const n=cleanName($('ni').value);
 if(!n){$('nerr').textContent='Please enter a name first';return}
 myName=n;$('nerr').textContent='';try{localStorage.setItem(NK,n)}catch(e){}show('s2')}
$('ni').addEventListener('keydown',e=>{if(e.key=='Enter')saveName()});
const sendNames=()=>{if(typeof conns!='undefined')conns.forEach(c=>c.open&&c.send({t:'names',m:NM}))};
const showLobbyNames=()=>{const t=Object.keys(NM).map(k=>NM[k]).join(' · ');['pl','pl2'].forEach(id=>{const L=$(id);if(L)L.textContent=t})};
// team is chosen in the lobby (host: s3, friends: s12); in-game screen only picks the hero
let lobbyTeam=0,hostRdy=false,gearKept=false,liveShop=false; // gearKept: stayed alive last round -> keep weapons // hostRdy: host is ready in the buy phase
function renderLobbyTeam(){['lt','lt2'].forEach(id=>{const el=$(id);el.innerHTML='';
 [['🔵 BLUE · SWAT',0],['🔴 RED · REBELS',1]].forEach(([t,k])=>{const b=document.createElement('button');b.textContent=t;b.className=lobbyTeam==k?'on':'';b.onclick=()=>{lobbyTeam=k;renderLobbyTeam()};el.appendChild(b)})})}
renderLobbyTeam();

// ---- helpers for second-floor maps ----
// wall tuple = [x,z,w,d,h,y0]  (y0 = bottom height; default 0)
const FH=4; // second floor height
// WW: wall with windows. ax='x'|'z', wins = center offsets of the windows (3m wide, 1.3m tall)
function WW(cx,cz,len,ax,y0,wins,t=.5,h=3.5,ww=3){
 const o=[];let cur=-len/2;
 const mk=(s0,e0,yy,hh)=>{if(e0-s0>.01)o.push(ax=='x'?[cx+(s0+e0)/2,cz,e0-s0,t,hh,yy]:[cx,cz+(s0+e0)/2,t,e0-s0,hh,yy])};
 [...wins].sort((p,q)=>p-q).forEach(w=>{mk(cur,w-ww/2,y0,h);mk(w-ww/2,w+ww/2,y0,.9);mk(w-ww/2,w+ww/2,y0+2.2,h-2.2);cur=w+ww/2});
 mk(cur,len/2,y0,h);return o}
// GW: ground wall (4m) with doorways (gaps = [[start,end],...] in local coords)
function GW(cx,cz,len,ax,gaps,t=.5,h=FH){
 const o=[];let cur=-len/2;
 [...gaps].sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]-cur>.01)o.push(ax=='x'?[cx+(cur+g[0])/2,cz,g[0]-cur,t,h,0]:[cx,cz+(cur+g[0])/2,t,g[0]-cur,h,0]);cur=g[1]});
 if(len/2-cur>.01)o.push(ax=='x'?[cx+(cur+len/2)/2,cz,len/2-cur,t,h,0]:[cx,cz+(cur+len/2)/2,t,len/2-cur,h,0]);return o}
// RL: railing (1.1m) on the second floor
const RL=(x,z,w,d)=>[x,z,w,d,1.1,FH];
const SLAB=(x,z,w,d)=>({k:'s',x,z,w,d,top:FH});
const RAMP=(x,z,w,d,dir)=>({k:'r',x,z,w,d,dir,h:FH});
const mirX=a=>a.map(([x,z,w,d,h,y])=>[-x,z,w,d,h,y]);
const MAPS=[
 {n:'Dust',sky:0xe6c88a,fl:0xc9a96a,wc:0x8a6d3b,ow:0x6b5530,w:[[-8,-6,4,4,3],[8,5,5,3,3],[0,0,3,3,2],[-15,12,6,2,4],[15,-12,2,6,4],[-20,-18,4,4,3],[20,18,4,4,3],[0,-15,8,2,3],[0,15,8,2,3]]},
 {n:'Warehouse',sky:0x303844,fl:0x555a60,wc:0x9a5a2a,ow:0x444a52,w:(()=>{const a=[[0,-8,10,1.5,4],[0,8,10,1.5,4]];for(const x of[-20,-10,10,20])for(const z of[-14,0,14])a.push([x,z,3,6,3]);return a})()},
 {n:'Maze',sky:0x78a0c8,fl:0x4c6b4c,wc:0x6e7b88,ow:0x3d4650,w:[[-10,-10,20,1.5,4],[10,10,20,1.5,4],[-15,0,1.5,16,4],[15,0,1.5,16,4],[0,0,1.5,10,4],[-5,18,16,1.5,4],[5,-18,16,1.5,4],[-22,-8,6,1.5,4],[22,8,6,1.5,4]]},
 // 4) VILLA: big house in the middle, two floors, windows on all sides, ramp on the side
 {n:'Villa 🏠',sky:0x9cc4e8,fl:0x5e8a4e,wc:0xb08a5a,ow:0x4a5560,fc:0x8a8a90,
  w:[...GW(0,-8,20,'x',[[-2,2]]),...GW(0,8,20,'x',[[-2,2]]),...GW(-10,0,16,'z',[[-6.5,-3.5],[3.5,6.5]]),...GW(10,0,16,'z',[[-6.5,-3.5],[3.5,6.5]]),
   [-4,0,.5,6,FH,0],[4,0,.5,6,FH,0],
   ...WW(0,-8,20,'x',FH,[-6,6]),...WW(0,8,20,'x',FH,[-6,6]),
   ...WW(-10,-5,6,'z',FH,[0]),...WW(-10,5,6,'z',FH,[0]),...WW(10,-5,6,'z',FH,[0]),...WW(10,5,6,'z',FH,[0]),
   [-5,-3,3,.5,1.2,FH],[5,3,3,.5,1.2,FH],[0,0,.5,4,1.2,FH],
   [-18,-12,3,3,2.5,0],[18,12,3,3,2.5,0],[-18,12,3,3,2.5,0],[18,-12,3,3,2.5,0],[0,-18,6,1.5,3,0],[0,18,6,1.5,3,0],[-8,-20,3,3,2,0],[8,20,3,3,2,0]],
  f:[SLAB(0,0,20,16),RAMP(-15,0,10,4,'+x'),RAMP(15,0,10,4,'-x')],
  st:[[-20,0,-8,0],[20,0,8,0]]},
 // 5) TOWER YARD: two tall decks + a bridge in the middle (second floor), ramps from north/south
 {n:'Tower Yard 🏗',sky:0xd8a878,fl:0x9a7f5a,wc:0x7a6a58,ow:0x4a4038,fc:0x6a6e72,
  w:[RL(-22.2,0,.3,12),RL(22.2,0,.3,12),RL(-21,-6.2,2,.3),RL(-13,-6.2,6,.3),RL(21,-6.2,2,.3),RL(13,-6.2,6,.3),RL(-21,6.2,2,.3),RL(-13,6.2,6,.3),RL(21,6.2,2,.3),RL(13,6.2,6,.3),
   RL(-10.2,-4,.3,4),RL(-10.2,4,.3,4),RL(10.2,-4,.3,4),RL(10.2,4,.3,4),RL(0,-2.2,20,.3),RL(0,2.2,20,.3),
   [-16,0,3,.5,1.2,FH],[16,0,3,.5,1.2,FH],[-19,3,.5,3,1.2,FH],[19,-3,.5,3,1.2,FH],
   [0,-14,8,2,3,0],[0,14,8,2,3,0],[-5,-8,3,3,2.5,0],[5,8,3,3,2.5,0],[-26,-14,3,6,3,0],[26,14,3,6,3,0],[-26,14,3,6,3,0],[26,-14,3,6,3,0],
   [-6,0,2,2,2.5,0],[6,0,2,2,2.5,0]],
  f:[SLAB(-16,0,12,12),SLAB(16,0,12,12),SLAB(0,0,20,4),
     RAMP(-18,-11,4,10,'+z'),RAMP(-18,11,4,10,'-z'),RAMP(18,-11,4,10,'+z'),RAMP(18,11,4,10,'-z')],
  st:[[-18,-16,-18,-5],[-18,16,-18,5],[18,-16,18,-5],[18,16,18,5]]},
 // 6) FORTRESS: each team's base has a second-floor sniper deck, with windows overlooking the field below
 {n:'Fortress 🏰',sky:0x6f8fb0,fl:0x6a7a5a,wc:0x8a8478,ow:0x3a3f46,fc:0x77777c,
  w:[...WW(0,21,28,'x',FH,[-9,-3,3,9]),[-19,21,2,.5,3.5,FH],[19,21,2,.5,3.5,FH],[-20,25,.5,8,3.5,FH],[20,25,.5,8,3.5,FH],[0,29.5,40,.5,3.5,FH],
   ...WW(0,-21,28,'x',FH,[-9,-3,3,9]),[-19,-21,2,.5,3.5,FH],[19,-21,2,.5,3.5,FH],[-20,-25,.5,8,3.5,FH],[20,-25,.5,8,3.5,FH],[0,-29.5,40,.5,3.5,FH],
   [-8,24,2,2,1.2,FH],[8,24,2,2,1.2,FH],[-8,-24,2,2,1.2,FH],[8,-24,2,2,1.2,FH],
   [-10,0,4,4,3,0],[10,0,4,4,3,0],[0,-6,8,1.5,3,0],[0,6,8,1.5,3,0],[-22,-8,3,6,3,0],[22,8,3,6,3,0],[-22,8,3,6,3,0],[22,-8,3,6,3,0]],
  f:[SLAB(0,25,40,8),SLAB(0,-25,40,8),RAMP(-16,16,4,10,'+z'),RAMP(16,16,4,10,'+z'),RAMP(-16,-16,4,10,'-z'),RAMP(16,-16,4,10,'-z')],
  sp:[[[-26,26,19,28,0],[-18,18,22.5,28,FH]],[[-26,26,-28,-19,0],[-18,18,-28,-22.5,FH]]],
  ns:[[-9,22.4,0],[-3,22.4,0],[3,22.4,0],[9,22.4,0],[-9,-22.4,1],[-3,-22.4,1],[3,-22.4,1],[9,-22.4,1]],
  st:[[-16,11,-16,23],[16,11,16,23],[-16,-11,-16,-23],[16,-11,16,-23]]},
 // 7) OUTPOST: four sniper towers in the corners (2 per base), windows facing the middle
 {n:'Outpost 🗼',sky:0xb8a0c8,fl:0x7a8a6a,wc:0x8a7a6a,ow:0x403a4a,fc:0x6e6a72,
  w:[...[[-22,22,-1],[22,22,1],[-22,-22,-1],[22,-22,1]].flatMap(([cx,cz,sx])=>{const sz=cz>0?-1:1;return[
     ...WW(cx,cz+sz*5,10,'x',FH,[-2.5,2.5]),[cx+sx*5,cz,.5,10,3.5,FH],[cx,cz-sz*5,10,.5,3.5,FH],
     [cx-sx*5,cz-3.5,.5,3,3.5,FH],[cx-sx*5,cz+3.5,.5,3,3.5,FH]]}),
   [0,-10,10,1.5,3,0],[0,10,10,1.5,3,0],[-10,0,1.5,8,3,0],[10,0,1.5,8,3,0],[0,0,4,4,2.5,0],[-16,-4,3,3,2,0],[16,4,3,3,2,0],[-16,4,3,3,2,0],[16,-4,3,3,2,0]],
  f:[SLAB(-22,22,10,10),SLAB(22,22,10,10),SLAB(-22,-22,10,10),SLAB(22,-22,10,10),
     RAMP(-12,22,10,4,'-x'),RAMP(12,22,10,4,'+x'),RAMP(-12,-22,10,4,'-x'),RAMP(12,-22,10,4,'+x')],
  sp:[[[-26,26,19,28,0],[-25.5,-19,18.5,25.5,FH],[19,25.5,18.5,25.5,FH]],[[-26,26,-28,-19,0],[-25.5,-19,-25.5,-18.5,FH],[19,25.5,-25.5,-18.5,FH]]],
  ns:[[-19.5,18.4,0],[19.5,18.4,0],[-19.5,-18.4,1],[19.5,-18.4,1]],
  st:[[-7,22,-19,22],[7,22,19,22],[-7,-22,-19,-22],[7,-22,19,-22]]}
];

// Bot difficulty. spd=speed, acc=accuracy, dmg=damage/shot, rate=fire interval, react=reaction time when spotting an enemy,
// vis=view range (m), hear=hearing range (m), mem=how long they remember the last-known position (s),
// sense=1 -> acts like it "knows" where the enemy is (super hard). sk = skills (hard/super):
// share=team callouts, jmin/jrng=bunny-hop, str=strafe change, sn=sniper chance, gl/sm=grenade/smoke pcs,
// ucd=utility cooldown, err=grenade aim error (m), snCd/snD=sniper cooldown/damage
const DF={
 normal:{n:'Normal',spd:2.6,acc:.32,dmg:6,rate:1.2,react:.8,vis:38,hear:10,mem:6},
 hard:{n:'Hard',spd:3.4,acc:.55,dmg:8,rate:.85,react:.4,vis:60,hear:26,mem:14,
  sk:{share:1,jmin:2,jrng:3,str:1.6,sn:.15,gl:1,sm:1,ucd:9,err:3,snCd:2.6,snD:55}},
 super:{n:'Super Hard',spd:4.4,acc:.8,dmg:10,rate:.5,react:.15,vis:90,hear:60,mem:30,sense:1,
  sk:{share:1,jmin:.25,jrng:.6,str:.9,sn:.3,gl:2,sm:2,ucd:4,err:1.2,snCd:1.5,snD:80}}};
const WS=[
{id:'usp',n:'USP-S',t:0,p:0,d:25,r:.2,s:.005,mag:12,res:72,rt:1.8,kk:.012},
{id:'glock',n:'Glock-18',t:1,p:0,d:22,r:.15,s:.01,mag:20,res:120,rt:1.8,kk:.01},
{id:'mp5',n:'MP5',p:1200,d:20,r:.075,s:.04,mag:30,res:120,rt:2.1,kk:.008},
{id:'nova',n:'Nova Shotgun',p:1800,d:14,r:.9,s:.12,k:8,hm:1.5,mag:8,res:32,rt:3,kk:.05},
{id:'scout',n:'Scout',p:2000,d:75,r:1.1,s:0,mag:10,res:30,rt:2.5,kk:.05,sn:1},
{id:'ak',n:'AK-47',t:1,p:2700,d:36,r:.1,s:.02,mag:30,res:90,rt:2.5,kk:.02},
{id:'m4',n:'M4A1',t:0,p:3100,d:32,r:.09,s:.015,mag:30,res:90,rt:2.3,kk:.014},
{id:'awp',n:'AWP',p:4750,d:100,r:1.5,s:0,mag:5,res:20,rt:3.5,kk:.07,sn:1},
{id:'knife',n:'Knife',p:0,d:50,r:.55,s:0,mag:0,res:0,rt:0,kk:.015,hm:1,knife:1}].map(w=>({k:1,hm:3,...w}));
const WD=Object.fromEntries(WS.map(w=>[w.id,w]));
// gun parts: [w,h,d,x,y,z,color,rotX]; mz=muzzle z; rh/lh=hand z
const GP={
 usp:{p:[[.06,.07,.3,0,0,-.15,0x3a3a40],[.05,.12,.07,0,-.09,-.04,0x1a1a1a,.2],[.03,.03,.04,0,.045,-.29,0x111111]],mz:-.33,rh:-.05,lh:-.08},
 glock:{p:[[.06,.07,.28,0,0,-.14,0x222222],[.05,.12,.07,0,-.09,-.04,0x1a1a1a,.2]],mz:-.3,rh:-.05,lh:-.08},
 mp5:{p:[[.07,.1,.4,0,0,-.2,0x1c1c1c],[.03,.03,.25,0,.01,-.52,0x111111],[.04,.2,.06,0,-.14,-.2,0x222222],[.06,.07,.22,0,-.01,.1,0x1c1c1c],[.06,.1,.18,0,-.07,-.38,0x2a2a2a]],mz:-.66,rh:-.03,lh:-.4},
 nova:{p:[[.07,.1,.45,0,0,-.2,0x2a2a2a],[.035,.035,.8,0,.03,-.62,0x111111],[.06,.06,.3,0,-.05,-.5,0x5a3a1a],[.06,.1,.3,0,-.02,.18,0x5a3a1a]],mz:-1.03,rh:-.03,lh:-.5},
 ak:{p:[[.07,.1,.5,0,0,-.2,0x2a2a2a],[.03,.03,.45,0,.02,-.65,0x111111],[.07,.06,.32,0,-.01,-.48,0x7a4a20],[.06,.2,.08,0,-.15,-.15,0x222222,.3],[.06,.1,.3,0,-.04,.2,0x7a4a20]],mz:-.9,rh:-.03,lh:-.45},
 m4:{p:[[.07,.11,.5,0,0,-.2,0x1c1c1c],[.03,.03,.4,0,.02,-.65,0x111111],[.065,.07,.3,0,0,-.5,0x222222],[.05,.2,.07,0,-.15,-.12,0x1a1a1a],[.06,.1,.3,0,-.01,.2,0x1c1c1c],[.04,.04,.15,0,.08,-.2,0x111111]],mz:-.86,rh:-.03,lh:-.45},
 awp:{p:[[.07,.11,.6,0,0,-.25,0x2c4a2c],[.03,.03,.7,0,.02,-.95,0x111111],[.05,.05,.3,0,.095,-.3,0x111111],[.06,.12,.35,0,-.01,.22,0x2c4a2c]],mz:-1.3,rh:-.03,lh:-.55},
 scout:{p:[[.06,.1,.55,0,0,-.22,0x3a3a2a],[.03,.03,.6,0,.02,-.85,0x111111],[.05,.05,.3,0,.095,-.28,0x111111],[.06,.11,.3,0,-.01,.2,0x3a3a2a]],mz:-1.15,rh:-.03,lh:-.5},
 knife:{p:[[.02,.05,.3,0,0,-.22,0xd0d4d8],[.04,.045,.13,0,-.01,-.03,0x222222]],mz:-.4,rh:-.04,lh:.06}};
const HERO=[
 [{n:'Alpha',d:'SWAT assault - helmet + vest',cl:0x1c2b4a,vs:0x22262b,hd:'helmet',hc:0x2b3a4a},{n:'Bravo',d:'Marine - cap + tactical vest',cl:0x2d4059,vs:0x445566,hd:'cap',hc:0x2d4059},{n:'Ghost',d:'Black ops - mask + goggles',cl:0x14161a,vs:0x1b1e22,hd:'mask',hc:0x111111}],
 [{n:'Viper',d:'Rebel - red bandana',cl:0x6b2a1a,vs:0x3a2a1a,hd:'bandana',hc:0xb02020},{n:'Bear',d:'Desert fighter - beanie',cl:0x6b5a3a,vs:0x4a4030,hd:'beanie',hc:0x2a2a2a},{n:'Shadow',d:'Assassin - black mask',cl:0x262626,vs:0x4a1c1c,hd:'mask',hc:0x111111}]];
let map=0,diff='normal',tm=[2,2],fill=true,wm='all'; // wm = weapon mode: all | sn (sniper only) | kn (knife only)
// tm = team sizes [Blue,Red]; fill = bots fill empty slots
const modeStr=()=>tm[0]+'v'+tm[1];
const MAXR=10,HK='csf_history';let round=1,score=[0,0],rend=false;
let scoped=false,lastHit={},dead={},klog=[],kfeed=[],kfS='',ST={},dmgBy={},panel=false,logOpen=false,editing=false,LK='csf_layout',LAY={},layBak='';
try{LAY=JSON.parse(localStorage.getItem(LK))||{}}catch(e){}
const CT={fb:90,sw:60,rl:56,sp:60,kn:52,jp:64,gl:52,sm:52,cr:56,sd:52,sh:52,jb:120},CC=Object.keys(CT);
const EX=['hp','bl','sc','kf','hb','st']; // HUD items that can also be moved (anchored by their center)
const ALLE=CC.concat(EX);
const defC=id=>{const W=innerWidth,H=innerHeight,s=CT[id],R={fb:[24,40],sw:[34,150],rl:[114,120],sp:[34,225],kn:[114,190],jp:[124,40],gl:[194,120],sm:[194,185],cr:[198,50],sd:[262,56]};
 if(id=='jb')return[100/W,1-100/H];if(id=='sh')return[.5,70/H];const[r,b]=R[id];return[1-(r+s/2)/W,1-(b+s/2)/H]};
const place=id=>{const e=$(id);
 if(EX.includes(id)){const q=LAY[id];if(q){e.style.left=q[0]*innerWidth+'px';e.style.top=q[1]*innerHeight+'px';e.style.right='auto';e.style.bottom='auto';e.style.transform='translate(-50%,-50%)'}else['left','top','right','bottom','transform'].forEach(p=>e.style[p]='');return}
 const s=CT[id],c=LAY[id]||defC(id);e.style.left=(c[0]*innerWidth-s/2)+'px';e.style.top=(c[1]*innerHeight-s/2)+'px';e.style.right='auto';e.style.bottom='auto'};
const placeAll=()=>ALLE.forEach(place);
const jc=()=>{const c=LAY.jb||defC('jb');return[c[0]*innerWidth,c[1]*innerHeight]};
const setKnob=()=>{const m=Math.hypot(joy.x,joy.y),k=m>1?1/m:1;$('jk').style.transform='translate('+joy.x*k*35+'px,'+joy.y*k*35+'px)'};
let dragId=null;
ALLE.forEach(id=>{const e=$(id);
 e.addEventListener('pointerdown',ev=>{if(!editing)return;dragId=id;e.setPointerCapture&&e.setPointerCapture(ev.pointerId);ev.preventDefault()});
 e.addEventListener('pointermove',ev=>{if(!editing||dragId!=id)return;LAY[id]=[Math.max(.04,Math.min(.96,ev.clientX/innerWidth)),Math.max(.06,Math.min(.94,ev.clientY/innerHeight))];place(id)});
 e.addEventListener('pointerup',()=>{if(dragId==id)dragId=null})});
const logText=a=>{let last=0;const o=[];a.forEach(x=>{const m=x.match(/^R(\d+) /);if(m){if(+m[1]!=last){o.push('— Round '+m[1]+' —');last=+m[1]}o.push(x.slice(m[0].length))}else o.push(x)});return o.join('\n')};
const selfK=()=>isHost?'H':'P'+(peer&&peer.id),sv=k=>ST[k]||{k:0,a:0,d:0},ASSIST=20;
const bump=(k,f)=>{(ST[k]||(ST[k]={k:0,a:0,d:0}))[f]++};
function reg(v,from,w,d){lastHit[v]={a:from,w};const m=dmgBy[v]||(dmgBy[v]={});m[from]=(m[from]||0)+d}
function roster(){const R=[{key:selfK(),team:myTeam}];for(const id in rp)R.push({key:id=='h'?'H':'P'+id,team:rp[id].team});bots.forEach((b,i)=>R.push({key:'B'+i,team:b.team}));return R}
const rank=(a,b)=>b.k-a.k||b.a-a.a||a.d-b.d;
const sbRows=()=>roster().map(e=>({key:e.key,team:e.team,n:nm(e.key),...sv(e.key)}));
function mvpOf(w){const R=sbRows().filter(r=>w==0||w==1?r.team==w:1).sort(rank);return R[0]&&(R[0].k||R[0].a)?R[0]:null}
function renderSB(el,mk){el.textContent='';el.className='sb';const R=sbRows(),me=selfK();
 [0,1].forEach(t=>{const c=document.createElement('div');c.className='tm';
  const h=document.createElement('div');h.className='th';h.textContent=(t?'🔴 RED':'🔵 BLUE')+' · '+score[t];c.appendChild(h);
  const add=(a,cls)=>{const r=document.createElement('div');r.className='row '+cls;a.forEach(v=>{const x=document.createElement('span');x.textContent=v;r.appendChild(x)});c.appendChild(r)};
  add(['Player','K','A','D'],'hd');
  R.filter(r=>r.team==t).sort(rank).forEach(r=>add([(r.key==mk?'⭐ ':'')+r.n.replace(/^(🔵|🔴)/,''),r.k,r.a,r.d],(r.key==me?'me ':'')+(r.key==mk?'mvp':'')));
  el.appendChild(c)})}
const histDetail=x=>{const o=[];if(x.mvp)o.push('⭐ MVP: '+x.mvp);if(x.sb&&x.sb.length)[0,1].forEach(t=>{o.push((t?'🔴 RED':'🔵 BLUE')+'  (K/A/D)');x.sb.filter(r=>r.t==t).forEach(r=>o.push('  '+r.n+'  '+r.k+'/'+r.a+'/'+r.d))});if(x.kl&&x.kl.length){o.push('');o.push(logText(x.kl))}return o.join('\n')||'No details'};
function refreshLog(){$('sc9').textContent='🔵 '+score[0]+' - '+score[1]+' 🔴 · Round '+round+'/'+MAXR;renderSB($('sb9'))}
function releaseTouch(){fire=false;jid=null;lid=null;fid=null;joy={x:0,y:0};setKnob()}
// History is a non-blocking overlay: game keeps running, joystick/buttons keep working while it's open
function toggleLog(){if(editing||panel)return;if(logOpen)return closeLog();logOpen=true;$('s9').classList.remove('h');refreshLog()}
function closeLog(){logOpen=false;$('s9').classList.add('h')}
$('hb').addEventListener('pointerdown',e=>{e.preventDefault();toggleLog()});
function openSet(){if(editing)return;closeLog();panel=true;$('bsur').classList.toggle('h',!running);$('bext').classList.toggle('h',!running);if(running)releaseTouch();$('s10').classList.remove('h');document.exitPointerLock&&document.exitPointerLock()}
function closeP(){panel=false;closeLog();$('s10').classList.add('h')}
const ctlShow=()=>{CC.forEach(k=>{if(k!='sp'&&k!='sh')$(k).classList.toggle('h',!(touch||editing))});if(!running)$('sp').classList.toggle('h',!editing);$('sh').classList.toggle('h',!(running||editing))};
const EXS={hp:'❤ 100 · USP-S 12/72',bl:'You: 🔵  |  🔵 2 vs 🔴 2',sc:'🔵 0 - 0 🔴 · Round 1/10',kf:'🔵You [AK-47] ➜ 🔴Bot1'};let sampled=[];
function startEdit(){editing=true;panel=false;layBak=JSON.stringify(LAY);closeP();panel=false;if(running)releaseTouch();
 if(!running){show('none');$('hud').classList.remove('h')}
 $('hud').classList.add('ed');$('eb').classList.remove('h');CC.forEach(k=>$(k).classList.remove('h'));
 sampled=[];for(const k in EXS)if(!$(k).textContent){$(k).textContent=EXS[k];sampled.push(k)}
 placeAll()}
function endEdit(){editing=false;dragId=null;
 sampled.forEach(k=>{$(k).textContent=k=='kf'?kfS:''});sampled=[];if(running)updSc();$('hud').classList.remove('ed');$('eb').classList.add('h');ctlShow();placeAll();
 if(!running){$('hud').classList.add('h');show('s1')}}
function saveEdit(){try{localStorage.setItem(LK,JSON.stringify(LAY))}catch(e){}endEdit()}
function cancelEdit(){try{LAY=JSON.parse(layBak)||{}}catch(e){LAY={}}endEdit()}
function resetLay(){LAY={};try{localStorage.removeItem(LK)}catch(e){}placeAll()}
async function goLandscape(){ // fullscreen + lock orientation (Android Chrome). iOS can't lock: ask to rotate manually.
 try{const el=document.documentElement;if(!document.fullscreenElement&&el.requestFullscreen)await el.requestFullscreen({navigationUI:'hide'})}catch(e){}
 try{await screen.orientation.lock('landscape');toast('🔄 Landscape ON')}
 catch(e){toast(innerWidth>innerHeight?'🔄 Already landscape':'🔄 Turn on auto-rotate and rotate your phone sideways')}}
{const eb=$('eb');let dg=null;  // drag the edit bar (Save / Reset / Cancel) out of the way
 eb.addEventListener('pointerdown',ev=>{if(ev.target.closest('button'))return;const r=eb.getBoundingClientRect();dg=[ev.clientX-r.left,ev.clientY-r.top];eb.style.transform='none';eb.style.left=r.left+'px';eb.style.top=r.top+'px';eb.setPointerCapture&&eb.setPointerCapture(ev.pointerId);ev.preventDefault()});
 eb.addEventListener('pointermove',ev=>{if(!dg)return;eb.style.left=Math.max(0,Math.min(innerWidth-eb.offsetWidth,ev.clientX-dg[0]))+'px';eb.style.top=Math.max(0,Math.min(innerHeight-eb.offsetHeight,ev.clientY-dg[1]))+'px'});
 const up=()=>{dg=null};eb.addEventListener('pointerup',up);eb.addEventListener('pointercancel',up)}
function jump(){if(running&&!buy&&!panel&&!editing&&me.hp>0){if(me.sl){me.am={dx:me.sl.dx,dz:me.sl.dz,v:slideV(me.sl.t)};me.sl=null;me.slc=.5}if(me.pr){me.pr=0;return}if((me.y||0)<=gh(me.x,me.z,me.y||0)+.05)me.vy=5.2}}
const zs=()=>scoped?.3:1;
const toggleScope=()=>{if(wp().sn&&me.hp>0&&rl<=0&&!buy)scoped=!scoped};
function nm(k){const c=k[0],i=k.slice(1),self=isHost?'H':'P'+(peer&&peer.id);let t,n;
 if(c=='B'){t=bots[i]&&bots[i].team;n='Bot'+(+i+1)}
 else if(c=='H'){t=isHost?myTeam:rp.h&&rp.h.team;n=NM.H||'Host'}
 else{t=k==self?myTeam:rp[i]&&rp[i].team;n=NM[k]||'P'+i.slice(-3)}
 return(t?'🔴':'🔵')+(k==self?'You':n)}
function renderKF(){const x=kfeed.filter(e=>now-e.t<7).slice(-5).map(e=>e.s).join('\n');if(x!=kfS){kfS=x;$('kf').textContent=x}}
function addKill(k,v,w,r,as){if(v==selfK())myKiller={k,w,t:now};if(k)bump(k,'k');bump(v,'d');(as||[]).forEach(a=>bump(a,'a'));const x='R'+r+' '+(k?nm(k)+(w?' ['+w+']':'')+' ➜ ':'☠ ')+nm(v);klog.push(x);if(klog.length>200)klog.shift();kfeed.push({t:now,s:x});if(kfeed.length>20)kfeed.shift();renderKF();if(logOpen)refreshLog()}
function emitKill(k,v,w,as){addKill(k,v,w,round,as);conns.forEach(c=>c.open&&c.send({t:'kill',k,v,w,r:round,as}))}
function trackKills(){
 const f=(key,hp)=>{if(hp>0){delete dead[key];return}if(dead[key])return;dead[key]=1;const l=lastHit[key];if(l&&l.a){const dm=dmgBy[key]||{},as=Object.keys(dm).filter(x=>x!=l.a&&dm[x]>=ASSIST);delete lastHit[key];delete dmgBy[key];emitKill(l.a,key,l.w,as)}};
 f('H',me.hp);for(const id in rp)f('P'+id,rp[id].hp);bots.forEach((b,i)=>f('B'+i,b.hp));
}
const getHist=()=>{try{return JSON.parse(localStorage.getItem(HK))||[]}catch(e){return[]}};
function saveHist(w){try{const h=getHist();h.unshift({d:Date.now(),map:MAPS[map].n,mode:modeStr(),diff,team:myTeam,w,sc:score.slice(),host:isHost,kl:klog.slice(-120),sb:sbRows().map(r=>({n:r.n,t:r.team,k:r.k,a:r.a,d:r.d})),mvp:(()=>{const m=mvpOf(w);return m?m.n+' '+m.k+'/'+m.a+'/'+m.d:''})()});localStorage.setItem(HK,JSON.stringify(h.slice(0,30)))}catch(e){}}
function showHist(){const h=getHist(),L=$('hl');L.innerHTML=h.length?'':'No history yet';
 h.forEach(x=>{const r=x.w==2?'🤝 Draw':x.w==x.team?'🏆 Win':'💀 Loss',d=document.createElement('div');
  d.textContent=r+' · '+x.sc[x.team]+'-'+x.sc[1-x.team]+' · '+x.map+' · '+(typeof x.mode=='string'?x.mode:x.mode+'v'+x.mode)+(x.host?' · '+DF[x.diff].n:'')+' · '+new Date(x.d).toLocaleString()+' ▾';
  const k=document.createElement('div');k.style.cssText='display:none;font-size:12px;opacity:.85;white-space:pre-wrap;padding:4px 0 0 8px';
  k.textContent=histDetail(x);d.style.cursor='pointer';d.onclick=()=>k.style.display=k.style.display=='none'?'block':'none';d.appendChild(k);L.appendChild(d)});show('s8')}
const updSc=()=>{$('sc').textContent='🔵 '+score[0]+' - '+score[1]+' 🔴 · Round '+round+'/'+MAXR;if(logOpen)refreshLog()};
const roundMsg=(w,fin)=>{$('rm').textContent=(w==myTeam?'✅ Round won ':'❌ Round lost ')+round+(fin?' (last)':'');updSc()};
function newRound(){
 svCancel();round++;rend=false;$('rm').textContent='';fire=false;lastHit={};dead={};dmgBy={};scoped=false;clearFx();rec=[];myKiller=null;endDeath();
 bots.forEach(b=>{const s=spawnPos(b.team);b.x=s[0];b.z=s[1];b.y=s[2]||0;b.hp=100;b.cd=1+Math.random();botKit(b)});
 for(const id in rp)rp[id].hp=100;
 loseGearIfDead();me.hp=100;conns.forEach(c=>c.open&&c.send({t:'nr',r:round}));updSc();toShop(myTeam);
}
function btns(el,items,cur,cb){$(el).innerHTML='';items.forEach(([k,t])=>{const b=document.createElement('button');b.textContent=t;b.className=cur()==k?'on':'';b.onclick=()=>{cb(k);[...$(el).children].forEach(c=>c.className='');b.className='on'};$(el).appendChild(b)})}
btns('wmd',[['all','🔫 All weapons'],['sn','🔭 Sniper only'],['kn','🔪 Knife only']],()=>wm,k=>wm=k);
btns('maps',MAPS.map((m,i)=>[i,m.n]),()=>map,k=>map=k);
const updSum=()=>{const e=$('msum');if(e)e.textContent=modeStr()+(fill?' · bots fill empty slots':' · no extra bots (only 1 bot if there is no opponent)')};
btns('mb',[1,2,3,4,5].map(n=>[n,'🔵 '+n]),()=>tm[0],k=>{tm[0]=k;updSum()});
btns('mr',[1,2,3,4,5].map(n=>[n,'🔴 '+n]),()=>tm[1],k=>{tm[1]=k;updSum()});
btns('mf',[[1,'🤖 Add bots'],[0,'🚫 No bots']],()=>fill?1:0,k=>{fill=!!k;updSum()});updSum();
btns('dfs',Object.entries(DF).map(([k,v])=>[k,v.n]),()=>diff,k=>diff=k);

// ---------- 3D ----------
const scene=new T.Scene(),cam=new T.PerspectiveCamera(75,1,.1,100),ren=new T.WebGLRenderer({antialias:true});
ren.setPixelRatio(Math.min(devicePixelRatio,2));document.body.prepend(ren.domElement);
cam.rotation.order='YXZ';scene.add(cam);
scene.add(new T.HemisphereLight(0xffffff,0x555555,1));
const dl=new T.DirectionalLight(0xffffff,.6);dl.position.set(10,30,10);scene.add(dl);
const MC={},mat=c=>MC[c]||(MC[c]=new T.MeshLambertMaterial({color:c}));
const gun=new T.Group();gun.position.set(.25,-.22,-.5);cam.add(gun);
function rs(){ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();placeAll()}rs();onresize=rs;
let mg,bg,solids=[],walls=[],floors=[];
function loadMap(i){
 [mg,bg].forEach(g=>g&&scene.remove(g));mg=new T.Group();bg=new T.Group();scene.add(mg,bg);solids=[];walls=[];floors=[];
 const M=MAPS[i];scene.background=new T.Color(M.sky);scene.fog=new T.Fog(M.sky,20,75);
 const fl=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshLambertMaterial({color:M.fl}));fl.rotation.x=-Math.PI/2;mg.add(fl);
 [[0,-30,62,2,6],[0,30,62,2,6],[-30,0,2,62,6],[30,0,2,62,6],...M.w].forEach(([x,z,w,d,h,y0],k)=>{
  y0=y0||0;const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:k<4?M.ow:M.wc}));
  m.position.set(x,y0+h/2,z);mg.add(m);walls.push(m);solids.push({x,z,w,d,y0,top:y0+h})});
 (M.f||[]).forEach(f=>{ // second-floor slab / ramp
  const mt=new T.MeshLambertMaterial({color:M.fc||0x777777});let m;
  if(f.k=='s'){m=new T.Mesh(new T.BoxGeometry(f.w,.4,f.d),mt);m.position.set(f.x,f.top-.2,f.z)}
  else{const dr=f.dir,hz=dr[1]=='x',L=hz?f.w:f.d,sl=Math.atan2(f.h,L),len=Math.hypot(L,f.h);
   m=new T.Mesh(new T.BoxGeometry(hz?len:f.w,.3,hz?f.d:len),mt);m.position.set(f.x,f.h/2-.15,f.z);
   if(hz)m.rotation.z=dr[0]=='+'?sl:-sl;else m.rotation.x=dr[0]=='+'?-sl:sl}
  mg.add(m);walls.push(m);floors.push(f)});
}
// gh: floor height (ground/slab/ramp) at x,z for an entity at y. nr=true -> not a ramp (bots)
function gh(x,z,y,nr){let h=0;for(const f of floors){if(nr&&f.k=='r')continue;if(Math.abs(x-f.x)>f.w/2||Math.abs(z-f.z)>f.d/2)continue;
  let t=f.top;if(f.k=='r'){const d=f.dir[1]=='x'?(f.dir[0]=='+'?(x-(f.x-f.w/2))/f.w:((f.x+f.w/2)-x)/f.w):(f.dir[0]=='+'?(z-(f.z-f.d/2))/f.d:((f.z+f.d/2)-z)/f.d);t=f.h*Math.max(0,Math.min(1,d))}
  if(t<=y+.65&&t>h)h=t}return h}
function col(p,r){const py=p.y||0;for(const s of solids){if(py>=s.top-.5||py+1.8<=s.y0)continue;const cx=Math.max(s.x-s.w/2,Math.min(p.x,s.x+s.w/2)),cz=Math.max(s.z-s.d/2,Math.min(p.z,s.z+s.d/2));
 const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);if(d<r){if(d<1e-4)p.x+=r;else{p.x+=dx/d*(r-d);p.z+=dz/d*(r-d)}}}}
const rc=new T.Raycaster();
function los(a,b){const d=new T.Vector3().subVectors(b,a),L=d.length();rc.set(a,d.normalize());rc.far=L;return rc.intersectObjects(walls).length==0}

// ---------- game state ----------
// team 0 = 🔵 (host), team 1 = 🔴
let inv={prim:null,armor:false,money:5000},cur=0,buy=false,buyT=0,ph=0,pickTeam=0,pickHero=0,confirmed=false,heroT=0,myHero=0,pv=null,am={},rl=0,flt=0,isHost=true,running=false,peer=null,hostConn=null,conns=[],rp={},rm={},bots=[],me={x:0,z:25,hp:100},myTeam=0,yaw=0,pitch=0,fire=false,fcd=0,flash=0,now=0;
const dmgMe=d=>{if(me.hp>0){me.hp-=d*(inv.armor?.5:1);flash=.5;sfx('hurt')}};
// Round 2+: spawn is random inside the team's base (ground or second floor), and a spot is picked that is
// not visible from the enemy base. zone = [x0,x1,z0,z1,y]. A map can define M.sp = [team0 zones, team1 zones]
function spawnZones(t){const M=MAPS[map];if(M&&M.sp)return M.sp[t];return[t?[-26,26,-28,-19,0]:[-26,26,19,28,0]]}
function spawnOK(x,z,y){
 for(const s of solids)if(y+1.8>s.y0&&y<s.top-.3&&Math.abs(x-s.x)<s.w/2+.8&&Math.abs(z-s.z)<s.d/2+.8)return false;
 if(y<1){for(const f of floors)if(f.k=='r'&&Math.abs(x-f.x)<f.w/2+.8&&Math.abs(z-f.z)<f.d/2+.8)return false}
 else if(gh(x,z,y)<y-.05)return false;
 return true}
function spawnPos(t){
 const fb=[(Math.random()-.5)*20,t?-25:25,0];if(round<2||!MAPS[map])return fb;
 const Z=spawnZones(t),EZ=spawnZones(1-t),samp=[],rz=z=>[z[0]+Math.random()*(z[1]-z[0]),z[2]+Math.random()*(z[3]-z[2])];
 for(let i=0;i<6;i++){const z=EZ[i%EZ.length],p=rz(z);samp.push(new T.Vector3(p[0],1.4+z[4],p[1]))}
 let best=null,bs=1e9;
 for(let k=0;k<24;k++){const z=Z[Math.floor(Math.random()*Z.length)],p=rz(z),y=z[4];if(!spawnOK(p[0],p[1],y))continue;
  const a=new T.Vector3(p[0],1.5+y,p[1]);let v=0;for(const q of samp)if(los(a,q))v++;
  if(v<bs){bs=v;best=[p[0],p[1],y]}if(v==0)break}
 return best||fb}
function soldier(team,hero,ud){
 const H=HERO[team||0][hero||0],g=new T.Group(),tc=team?0xcc2222:0x2266ff,skin=0xd9a77f;
 const add=(w,h,d,x,y,z,c,hd)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.userData=hd?{...ud,h:1}:ud;g.add(m);return m};
 const ball=(r,y,z,c,sy)=>{const m=new T.Mesh(new T.SphereGeometry(r,10,10),mat(c));m.position.set(0,y,z);m.scale.y=sy||1;m.userData={...ud,h:1};g.add(m)};
 add(.22,.8,.26,-.13,.45,0,H.cl);add(.22,.8,.26,.13,.45,0,H.cl);
 add(.24,.1,.34,-.13,.05,.03,0x111111);add(.24,.1,.34,.13,.05,.03,0x111111);
 add(.56,.6,.3,0,1.15,0,H.cl);add(.6,.46,.34,0,1.2,0,H.vs);add(.22,.08,.03,0,1.32,.18,tc);
 add(.14,.08,.22,-.35,1.4,0,tc);add(.14,.08,.22,.35,1.4,0,tc);
 add(.13,.13,.5,-.24,1.18,.3,H.cl);add(.13,.13,.5,.2,1.2,.32,H.cl);
 add(.08,.08,.1,-.24,1.18,.58,skin);add(.08,.08,.1,.12,1.2,.4,skin);
 add(.07,.1,.75,.1,1.22,.55,0x1a1a1a);add(.03,.03,.3,.1,1.25,1.05,0x111111);
 ball(.15,1.67,0,skin);
 if(H.hd=='helmet')ball(.18,1.73,0,H.hc,.75);
 else if(H.hd=='beanie')ball(.17,1.76,0,H.hc,.7);
 else if(H.hd=='cap'){add(.32,.07,.34,0,1.8,.02,H.hc,1);add(.28,.02,.14,0,1.78,.2,H.hc,1)}
 else if(H.hd=='bandana'){add(.31,.07,.31,0,1.77,0,H.hc,1);add(.3,.1,.3,0,1.6,0,H.hc,1)}
 else{add(.31,.18,.31,0,1.63,0,H.hc,1);add(.3,.06,.04,0,1.7,.15,0x222222,1)}
 bg.add(g);return g}
function botKit(b){ // loadout + role + tactic per round
 const SK=DF[diff].sk;b.y=b.y||0;b.vy=0;b.jt=1+Math.random()*2;b.st=0;b.sd=1;b.rt=0;b.ucd=2+Math.random()*3;
 b.role=wm=='sn'?'sn':wm=='kn'?'rf':(SK&&Math.random()<SK.sn?'sn':'rf');b.gl=SK&&b.role=='rf'&&wm=='all'?SK.gl:0;b.sm=SK&&wm=='all'?SK.sm:0;
 b.last=null;b.path=[];b.pt=0;b.gx=1e9;b.gz=1e9;b.pg=null;b.pgt=0;b.rc=0;b.ws=false;b.vt=Math.random()*.12;b.vis=null;
 b.sns=Math.random();b.via=null;b.fl=0;b.hold=8;b.tac=['rush','flank','lurk'][(b.i||0)%3];
 b.nest=null;b.cl=0;b.dn=0;b.stx=0;
 const MM=MAPS[map];if(b.role=='sn'&&MM&&MM.ns){const L=MM.ns.filter(n=>n[2]==b.team);const rk=bots.filter(o=>o!==b&&o.team==b.team&&o.i<b.i&&o.role=='sn').length;if(L.length&&rk<L.length){const n=L[rk];b.nest=n;b.x=n[0];b.z=n[1];b.y=FH;b.gl=0;b.sm=0}}
 return b}
const mkBot=(i,x,z,team,hero,y)=>botKit({i,team,hero,m:soldier(team,hero,{i}),x,z,y:y||0,ry:0,hp:100,cd:1+Math.random()});
function updRemotes(){
 for(const id in rp){const p=rp[id];if(!rm[id])rm[id]=soldier(p.team,p.hero,{pid:id});rm[id].position.set(p.x,p.y||0,p.z);rm[id].rotation.y=p.ry+Math.PI;rm[id].scale.set(1,p.cr?.4:1,p.cr?1.5:1);rm[id].visible=p.hp>0}
 for(const id in rm)if(!rp[id]){bg.remove(rm[id]);delete rm[id]}
}
const alive=t=>(myTeam==t&&me.hp>0?1:0)+Object.values(rp).filter(p=>p.team==t&&p.hp>0).length+bots.filter(b=>b.team==t&&b.hp>0).length;

function startGame(mi,df,md,w2){wm=w2||'all';
 map=mi;round=1;score=[0,0];rend=false;$('rm').textContent='';updSc();lastHit={};dead={};dmgBy={};ST={};klog=[];kfeed=[];kfS='';scoped=false;$('kf').textContent='';
 tm=md;diff=df;loadMap(mi);clearFx();rec=[];myKiller=null;dth=null;$('kc').classList.add('h');bots=[];rm={};pv=null;me={x:0,z:25,hp:100};yaw=0;pitch=0;myTeam=0;myHero=0;closeLog();
 if(isHost){for(const id in rp){rp[id].hp=100;rp[id].ok=false}}else rp={};
 ['s1','s2','s3','s4','s5','s12'].forEach(s=>$(s).classList.add('h'));$('hud').classList.remove('h');
 CC.forEach(k=>$(k).classList.toggle('h',!touch));$('sh').classList.remove('h');setKnob();$('dd').textContent='';
 ph=1;buy=true;pickTeam=lobbyTeam;pickHero=0;confirmed=false;heroT=25;running=true;openHero();
}
function hostStart(){NM.H=myName;sendNames();startGame(map,diff,tm.slice(),wm);conns.forEach(c=>c.send({t:'start',map,diff,tm,wm}))}
function openHero(){$('s7').classList.remove('h');$('cf').disabled=false;$('wt2').textContent=isHost?'⏱ 25s':'';renderHero()}
function showPv(){pv&&bg.remove(pv);pv=soldier(pickTeam,pickHero,{});pv.position.set(0,0,23.2)}
function renderHero(){
 const hr=$('hr');hr.innerHTML='';$('ht').textContent='CHOOSE YOUR HERO · '+(pickTeam?'🔴 RED':'🔵 BLUE');
 const mk=(el,t,on,f)=>{const b=document.createElement('button');b.textContent=t;b.className=on?'on':'';b.disabled=confirmed;b.onclick=f;el.appendChild(b)};
 HERO[pickTeam].forEach((h,k)=>mk(hr,h.n,pickHero==k,()=>{pickHero=k;renderHero()}));
 $('hn').textContent=HERO[pickTeam][pickHero].d;showPv();
}
function confirmPick(){
 confirmed=true;myTeam=pickTeam;myHero=pickHero;$('cf').disabled=true;$('wt2').textContent='Waiting for others...';renderHero();
 if(isHost)checkPicks();else if(hostConn&&hostConn.open)hostConn.send({t:'pick',team:pickTeam,hero:pickHero});
}
function checkPicks(){if(ph==1&&confirmed&&conns.every(c=>rp[c.peer]&&rp[c.peer].ok))finalizeTeams()}
function finalizeTeams(){
 if(ph!=1)return;if(!confirmed){myTeam=pickTeam;myHero=pickHero}
 const cnt=[0,0],mv=t=>{if(cnt[t]>=tm[t])t=1-t;cnt[t]++;return t};
 myTeam=mv(myTeam);for(const c of conns)rp[c.peer].team=mv(rp[c.peer].team);
 const nb=[0,0];for(let t=0;t<2;t++){const want=fill?tm[t]-cnt[t]:(cnt[t]?0:1); // no fill: only 1 bot if the team has no humans
  for(let k=0;k<want;k++){const s=spawnPos(t);nb[t]++;bots.push(mkBot(bots.length,s[0],s[1],t,Math.floor(Math.random()*3),s[2]))}}
 conns.forEach(c=>c.send({t:'shop',team:rp[c.peer].team}));toShop(myTeam);
}
function toShop(team){
 myTeam=team;const sp=spawnPos(team);me.x=sp[0];me.z=sp[1];me.y=sp[2]||0;me.vy=0;me.pr=0;me.sl=null;me.am=null;me.slc=0;yaw=team?Math.PI:0;
 $('s7').classList.add('h');pv&&bg.remove(pv);pv=null;
 if(isHost){hostRdy=false;for(const id in rp)rp[id].rdy=false}
 // Round 2+: if the weapon is already picked, no need for the shop - just wait for the others and play
 if(round>1&&gearKept&&(wm=='kn'||inv.prim))skipShop();else openShop();
}
function skipShop(){
 if(liveShop){liveShop=false;panel=false}
 am={};cur=wm=='kn'?2:1;rl=0;buy=true;ph=2;buyT=15;setGun();$('s6').classList.add('h');
 $('rm').textContent='✅ Weapon ready · waiting for others...';
 if(isHost){hostRdy=true;checkGo()}else if(hostConn&&hostConn.open)hostConn.send({t:'rdy'});
}
// host starts the round as soon as everybody is ready (the 15s timer still starts it if someone is slow)
function checkGo(){if(isHost&&ph==2&&buy&&hostRdy&&conns.every(c=>rp[c.peer]&&rp[c.peer].rdy))endBuy()}
function endGame(w){if(!running)return;running=false;document.exitPointerLock&&document.exitPointerLock();closeP();if(editing)endEdit();$('hud').classList.add('h');scoped=false;cam.fov=75;cam.updateProjectionMatrix();
 const ms=w==-1?'🔌 Host disconnected':w==2?'🤝 DRAW':w==myTeam?'🏆 YOU BEAT THE ENEMY!':'💀 YOU WERE DEFEATED';
 $('ov').innerHTML=ms+'<br><small>'+score[myTeam]+' - '+score[1-myTeam]+'</small>';
 {const m=mvpOf(w==2||w==-1?-1:w);renderSB($('sb4'),m&&m.key);$('mv4').textContent=m?'⭐ MVP: '+m.n+' · '+m.k+' kills · '+m.a+' assists · '+m.d+' deaths':''}
 if(w!=-1)saveHist(w);show('s4')}

// ---------- network ----------
function hurt(id,d,from,w){reg(id=='h'?'H':'P'+id,from,w,d);if(id=='h')dmgMe(d);else{const c=conns.find(c=>c.peer==id);c&&c.open&&c.send({t:'dmg',d})}}
// ---- surrender / exit (in-game, from Settings) ----
// Surrender = team vote: majority of the team's HUMAN players must agree -> the team loses the current ROUND only (match continues)
let SV={},SVcd=[0,0];
const teamHumans=t=>{const L=[];if(myTeam==t)L.push('h');for(const id in rp)if(rp[id].team==t)L.push(id);return L};
const svName=k=>nm(k=='h'?'H':'P'+k);
function svSend(t,msg){const v=SV[t]?SV[t].voters:[];if(v.includes('h'))svUi(msg);conns.forEach(c=>v.includes(c.peer)&&c.open&&c.send(msg))}
function svState(t){const s=SV[t],n=s.voters.length;return{t:'sv',st:'open',by:svName(s.by),y:Object.keys(s.yes),nn:Object.keys(s.no),n,need:Math.floor(n/2)+1,left:Math.max(0,Math.ceil(15-(now-s.t0)))}}
function svEnd(t,res){const s=SV[t];if(!s)return;const v=s.voters,m={t:'sv',st:'end',res};delete SV[t];
 if(v.includes('h'))svUi(m);conns.forEach(c=>v.includes(c.peer)&&c.open&&c.send(m));
 if(res==1){if(ph==0&&!rend)endRound(1-t)}else if(res==0)SVcd[t]=now+45}
function svCheck(t){const s=SV[t];if(!s)return;const n=s.voters.length,need=Math.floor(n/2)+1,y=Object.keys(s.yes).length,no=Object.keys(s.no).length;
 if(y>=need)svEnd(t,1);else if(no>n-need)svEnd(t,0);else svSend(t,svState(t))}
function svStart(t,by){
 const say=m=>{if(by=='h')toast(m);else{const c=conns.find(c=>c.peer==by);c&&c.open&&c.send({t:'svr',m})}};
 if(!running||ph!=0||rend)return say('🏳 You can only surrender during a round');
 if(SV[t])return say('🏳 A vote is already running');
 if(now<SVcd[t])return say('🏳 Wait '+Math.ceil(SVcd[t]-now)+'s before another vote');
 SV[t]={by,yes:{[by]:1},no:{},voters:teamHumans(t),t0:now};svCheck(t)}
function svVote(t,key,v){const s=SV[t];if(!s||!s.voters.includes(key))return;delete s.yes[key];delete s.no[key];(v?s.yes:s.no)[key]=1;svCheck(t)}
function svTick(){for(const t in SV){const s=SV[t];if(now-s.t0>15)svEnd(+t,0);else{const l=Math.ceil(15-(now-s.t0));if(l!=s.l){s.l=l;svSend(+t,svState(+t))}}}}
function svCancel(){for(const t in SV)svEnd(+t,2)}
function svUi(d){const e=$('sv');
 if(d.st=='end'){e.classList.add('h');if(d.res==1)toast('🏳 Team surrendered the round');else if(d.res==0)toast('🏳 Surrender vote failed');return}
 const k=isHost?'h':(peer&&peer.id),mine=d.y.includes(k)?1:d.nn.includes(k)?0:null;
 $('svt').textContent='🏳 '+d.by+' wants to surrender this round · ✔ '+d.y.length+'  ✖ '+d.nn.length+' / '+d.n+' (need '+d.need+') · '+d.left+'s';
 $('svy').classList.toggle('h',mine!=null);$('svn').classList.toggle('h',mine!=null);e.classList.remove('h')}
function svCast(v){if(isHost)svVote(myTeam,'h',v);else if(hostConn&&hostConn.open)hostConn.send({t:'svote',v})}
function surrender(){if(!running)return;if(!confirm('🏳 Start a team vote to surrender this round?'))return;closeP();
 if(isHost)svStart(myTeam,'h');else if(hostConn&&hostConn.open)hostConn.send({t:'sstart'})}
function exitGame(){if(!running)return;if(!confirm('🚪 Exit the game and go back to the menu?'))return;closeP();
 if(isHost)conns.forEach(c=>c.open&&c.send({t:'end',w:-1,sc:score}));          // friends get "Host disconnected"
 else try{hostConn&&hostConn.close()}catch(e){}
 setTimeout(()=>location.reload(),isHost?250:50)}
function leaveRoom(){
 // Only before the game starts: close all connections and free the room code
 const hc=hostConn;hostConn=null;
 try{hc&&hc.close()}catch(e){}
 conns.forEach(c=>{try{c.close()}catch(e){}});
 conns=[];rp={};NM={};
 try{peer&&peer.destroy()}catch(e){}
 peer=null;
 $('js').textContent='';$('code').textContent='...';$('pc').textContent='0';$('pl').textContent='';
}
function mkRoom(){
 isHost=true;NM={H:myName};showLobbyNames();show('s3');const code=Math.floor(1000+Math.random()*9000);$('code').textContent='...';
 $('md').textContent=modeStr();$('pc').textContent='0 / '+(tm[0]+tm[1]-1);
 try{peer=new Peer('csf'+code)}catch(e){$('code').textContent='No internet';return}
 peer.on('open',()=>$('code').textContent=code);
 peer.on('error',e=>$('code').textContent='Error: '+e.type+' (you can still Start vs bots)');
 peer.on('connection',c=>{
  if(running||conns.length>=tm[0]+tm[1]-1){c.on('open',()=>c.close());return}
  c.on('open',()=>{conns.push(c);rp[c.peer]={x:0,z:25,ry:0,hp:100,team:1,hero:0,ok:false};$('pc').textContent=conns.length+' / '+(tm[0]+tm[1]-1)});
  c.on('data',d=>{
   if(d.t=='p'&&rp[c.peer])Object.assign(rp[c.peer],{x:d.x,z:d.z,ry:d.ry,hp:d.hp,cr:d.cr,y:d.y||0});
   else if(d.t=='sstart'&&rp[c.peer])svStart(rp[c.peer].team,c.peer);
   else if(d.t=='svote'&&rp[c.peer])svVote(rp[c.peer].team,c.peer,d.v);
   else if(d.t=='exp'||d.t=='smk'||d.t=='gr'||d.t=='shot'||d.t=='bsh')fxRecv(d,c);
   else if(d.t=='name'){const n=cleanName(d.n);if(n&&rp[c.peer]){NM['P'+c.peer]=n;showLobbyNames();sendNames()}}
   else if(d.t=='rdy'&&rp[c.peer]){rp[c.peer].rdy=true;checkGo()}
   else if(d.t=='pick'&&rp[c.peer]){Object.assign(rp[c.peer],{team:d.team,hero:d.hero,ok:true});checkPicks()}
   else if(d.t=='hit'&&bots[d.i]&&bots[d.i].hp>0){bots[d.i].hp-=d.d;reg('B'+d.i,'P'+c.peer,d.w,d.d)}
   else if(d.t=='phit'&&(d.id=='h'?me.hp>0:rp[d.id]&&rp[d.id].hp>0))hurt(d.id,d.d,'P'+c.peer,d.w)});
  c.on('close',()=>{conns=conns.filter(x=>x!=c);delete rp[c.peer];delete NM['P'+c.peer];showLobbyNames();sendNames();checkGo();$('pc').textContent=conns.length+' / '+(tm[0]+tm[1]-1)});
 });
}
function joinRoom(){
 const code=$('ci').value.trim();if(code.length!=4){$('js').textContent='Enter the 4-digit code';return}
 isHost=false;$('js').textContent='Connecting...';peer=new Peer();
 peer.on('error',e=>$('js').textContent='Error: '+e.type);
 peer.on('open',()=>{hostConn=peer.connect('csf'+code,{reliable:true});
  hostConn.on('open',()=>{$('js').textContent='';renderLobbyTeam();show('s12');hostConn.send({t:'name',n:myName})});
  hostConn.on('data',d=>{
   if(d.t=='names'&&d.m){NM=d.m;showLobbyNames()}
   else if(d.t=='start')startGame(d.map,d.diff,d.tm||[2,2],d.wm);
   else if(d.t=='shop')toShop(d.team);
   else if(d.t=='dmg')dmgMe(d.d);
   else if(d.t=='end'){if(d.sc)score=d.sc;endGame(d.w)}
   else if(d.t=='rw'){score=d.sc;round=d.r;rend=true;roundMsg(d.w,d.fin)}
   else if(d.t=='nr'){round=d.r;rend=false;fire=false;$('rm').textContent='';loseGearIfDead();me.hp=100;updSc();toShop(myTeam)}
   else if(d.t=='go')endBuy();
   else if(d.t=='kill')addKill(d.k,d.v,d.w,d.r,d.as);
   else if(d.t=='sv')svUi(d);
   else if(d.t=='svr')toast(d.m);
   else if(d.t=='exp'||d.t=='smk'||d.t=='gr'||d.t=='shot'||d.t=='bsh')fxRecv(d,null);
   else if(d.t=='s'&&running){
    if(bots.length!=d.b.length){bots.forEach(b=>bg.remove(b.m));bots=d.b.map((s,i)=>mkBot(i,s[0],s[1],s[4],s[5]))}
    d.b.forEach((s,i)=>{const b=bots[i];b.x=s[0];b.z=s[1];b.ry=s[2];b.hp=s[3];b.y=s[6]||0});
    const nr={};for(const id in d.p)if(id!=peer.id){const p=d.p[id];nr[id]={x:p[0],z:p[1],ry:p[2],hp:p[3],team:p[4],hero:p[5],cr:p[6],y:p[7]||0}}rp=nr;
   }});
  hostConn.on('close',()=>{if(!hostConn)return;if(running)endGame(-1);else{$('js').textContent='Host closed the room';show('s2')}});
 });
}
function net(){
 if(isHost){if(!conns.length||ph==1)return;const p={h:[me.x,me.z,yaw,me.hp,myTeam,myHero,lowP(),+(me.y||0).toFixed(2)]};for(const id in rp)p[id]=[rp[id].x,rp[id].z,rp[id].ry,rp[id].hp,rp[id].team,rp[id].hero,rp[id].cr?1:0,+(rp[id].y||0).toFixed(2)];
  const s={t:'s',b:bots.map(b=>[b.x,b.z,b.ry,b.hp,b.team,b.hero,+(b.y||0).toFixed(2)]),p};conns.forEach(c=>c.open&&c.send(s))}
 else if(hostConn&&hostConn.open)hostConn.send({t:'p',x:me.x,z:me.z,ry:yaw,hp:me.hp,cr:lowP(),y:+(me.y||0).toFixed(2)});
}

// ---------- bot navigation (grid A*) ----------
const NC=1.5,NN=40,NO=-30;let NAV=null;
function navBuild(){
 const g=[],free=[];
 for(let i=0;i<NN;i++){g[i]=[];for(let j=0;j<NN;j++){const x=NO+(i+.5)*NC,z=NO+(j+.5)*NC;let bl=false;
  for(const s of solids)if(s.y0<1&&Math.abs(x-s.x)<s.w/2+.75&&Math.abs(z-s.z)<s.d/2+.75){bl=true;break}
  if(!bl)for(const f of floors)if(f.k=='r'&&Math.abs(x-f.x)<f.w/2&&Math.abs(z-f.z)<f.d/2){bl=true;break}
  g[i][j]=bl;if(!bl)free.push([x,z])}}
 NAV={s:solids,g,free}}
function navPath(x0,z0,x1,z1){
 if(!NAV||NAV.s!==solids)navBuild();
 const g=NAV.g,cl=v=>Math.max(0,Math.min(NN-1,Math.floor((v-NO)/NC)));
 const fix=(i,j)=>{if(!g[i][j])return[i,j];for(let r=1;r<6;r++)for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++){const u=i+a,v=j+c;if(u>=0&&v>=0&&u<NN&&v<NN&&!g[u][v])return[u,v]}return[i,j]};
 const[si,sj]=fix(cl(x0),cl(z0)),[ei,ej]=fix(cl(x1),cl(z1));
 if(si==ei&&sj==ej)return[[x1,z1]];
 const key=(i,j)=>i*NN+j,gs=new Float32Array(NN*NN).fill(1e9),from=new Int16Array(NN*NN).fill(-1),closed=new Uint8Array(NN*NN);
 const open=[[si,sj,0]];gs[key(si,sj)]=0;let found=false;
 while(open.length){
  let bi=0;for(let k=1;k<open.length;k++)if(open[k][2]<open[bi][2])bi=k;
  const[i,j]=open.splice(bi,1)[0],k0=key(i,j);if(closed[k0])continue;closed[k0]=1;
  if(i==ei&&j==ej){found=true;break}
  for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++){
   if(!a&&!c)continue;const u=i+a,v=j+c;if(u<0||v<0||u>=NN||v>=NN||g[u][v])continue;
   if(a&&c&&(g[i+a][j]||g[i][j+c]))continue; // no corner-cutting
   const k1=key(u,v),n=gs[k0]+(a&&c?1.414:1);
   if(n<gs[k1]){gs[k1]=n;from[k1]=k0;open.push([u,v,n+Math.hypot(ei-u,ej-v)])}}}
 if(!found)return[[x1,z1]];
 const p=[],ks=key(si,sj);let k=key(ei,ej);
 while(k!=ks&&k>=0){p.push([NO+(Math.floor(k/NN)+.5)*NC,NO+(k%NN+.5)*NC]);k=from[k]}
 p.reverse();p.push([x1,z1]);return p}
function goTo(b,gx,gz){ // unit direction toward the goal along the path (avoids walls)
 if(b.pt<=0||Math.hypot(gx-b.gx,gz-b.gz)>3){b.path=navPath(b.x,b.z,gx,gz);b.gx=gx;b.gz=gz;b.pt=.5+Math.random()*.3}
 while(b.path.length>1&&Math.hypot(b.path[0][0]-b.x,b.path[0][1]-b.z)<.9)b.path.shift();
 const w=b.path[0]||[gx,gz],dx=w[0]-b.x,dz=w[1]-b.z,d=Math.hypot(dx,dz)||1;return[dx/d,dz/d]}

// ---------- bots (host) ----------
// Normal: patrols/searches, hears nearby (10m), remembers last-seen, slow reaction, no utility.
// Hard:   longer sight/hearing, team callouts (share info), bunny-hop, sniper role, grenade + smoke.
// Super:  "knows" the enemy position (sense), reacts fast, rush/flank/lurk tactics, grenades even
//         without line-of-sight (thrown at last-known), smoke cover, focus-fire on the weakest, retreat when low hp.
const INT=[null,null];
function ubots(dt){
 const D=DF[diff],SK=D.sk,VR=wm=='sn'?Math.max(D.vis,70):D.vis,SNP={normal:{cd:3,d:70},hard:{cd:2.2,d:85},super:{cd:1.5,d:100}};
 if(!NAV||NAV.s!==solids)navBuild();
 const E=[{id:'h',k:'h',x:me.x,z:me.z,y:me.y||0,hp:me.hp,team:myTeam,cr:lowP()}];
 for(const id in rp)E.push({id,k:id,...rp[id]});
 bots.forEach((b,i)=>E.push({id:'b',k:'b'+i,bi:i,x:b.x,z:b.z,y:b.y||0,hp:b.hp,team:b.team}));
 const al=E.filter(e=>e.hp>0);
 for(const b of bots){
  if(b.hp<=0)continue;
  const foes=al.filter(e=>e.team!=b.team);if(!foes.length)continue;
  b.ucd-=dt;b.rt-=dt;b.st-=dt;b.jt-=dt;b.cd-=dt;b.vt-=dt;b.sns-=dt;b.pgt-=dt;b.pt-=dt;
  // --- vision (throttled to keep it light) ---
  if(b.vt<=0){b.vt=.12;const bp=new T.Vector3(b.x,1.5+(b.y||0),b.z);let best=null,bs=1e9;
   for(const e of foes){const d=Math.hypot(e.x-b.x,e.z-b.z);if(d>VR)continue;const tp=new T.Vector3(e.x,1.4+(e.y||0),e.z);
    if(los(bp,tp)&&!inSmoke(bp,tp)){const sc=d-(D.sense?(100-e.hp)*.12:0);if(sc<bs){bs=sc;best={k:e.k}}}}
   b.vis=best}
  let t=null,bd=1e9;
  if(b.vis){t=foes.find(e=>e.k==b.vis.k)||null;if(t)bd=Math.hypot(t.x-b.x,t.z-b.z);else b.vis=null}
  const see=!!t;
  if(see&&!b.ws)b.rc=D.react*(.7+Math.random()*.6);
  b.ws=see;if(see)b.rc-=dt;
  // --- memorya / dungog / sense ---
  if(see){b.last={x:t.x,z:t.z,y:t.y||0,t:now};if(SK&&SK.share)INT[b.team]={x:t.x,z:t.z,y:t.y||0,t:now}}
  else{
   for(const e of foes){if(Math.hypot(e.x-b.x,e.z-b.z)<D.hear&&Math.random()<dt*1.5){const er=D.sense?2:7;b.last={x:e.x+(Math.random()-.5)*er,z:e.z+(Math.random()-.5)*er,y:e.y||0,t:now};break}}
   if(D.sense&&b.sns<=0){b.sns=1+Math.random()*.6;let n=null,nd=1e9;
    for(const e of foes){const d=Math.hypot(e.x-b.x,e.z-b.z);if(d<nd){nd=d;n=e}}
    if(n){const er=nd<30?1:5;b.last={x:n.x+(Math.random()-.5)*er,z:n.z+(Math.random()-.5)*er,y:n.y||0,t:now}}}
   else if(SK&&SK.share&&INT[b.team]&&now-INT[b.team].t<4&&(!b.last||b.last.t<INT[b.team].t-1))b.last={...INT[b.team]};
  }
  const known=b.last&&now-b.last.t<D.mem,sn=b.role=='sn';
  const g0=gh(b.x,b.z,b.y,!(b.cl||b.y>1)),air=b.y>g0+.05,ST=(MAPS[map]&&MAPS[map].st)||[];
  let dx=0,dz=0,sp=D.spd,face=true,dir=null,og=null;
  // --- ramp: hard/super bots go up/down to the second floor ---
  if(ST.length&&!b.nest&&b.rt<=0&&!see&&(SK||b.y>2.5||b.cl||b.dn)){
   const tUp=known&&(b.last.y||0)>2,hi=b.y>2.5,near=(k)=>{let q=0,m=1e9;ST.forEach((s,i)=>{const d=Math.hypot(s[k]-b.x,s[k+1]-b.z);if(d<m){m=d;q=i}});return q};
   if(b.cl){const s=ST[b.stx];dir=[s[2],s[3]];if(b.y>3.4&&Math.hypot(s[2]-b.x,s[3]-b.z)<3)b.cl=0}
   else if(b.dn){const s=ST[b.stx];dir=[s[0],s[1]];if(b.y<.8||Math.hypot(s[0]-b.x,s[1]-b.z)<1.2)b.dn=0}
   else if(hi){if(tUp)dir=[b.last.x,b.last.z];else{b.stx=near(2);const s=ST[b.stx];dir=[s[2],s[3]];if(Math.hypot(s[2]-b.x,s[3]-b.z)<1.5)b.dn=1}}
   else if(tUp&&SK){b.stx=near(0);const s=ST[b.stx];if(Math.hypot(s[0]-b.x,s[1]-b.z)<3.2)b.cl=1;else og=[s[0],s[1]]}
  }
  if(b.rt>0){ // retreat behind the smoke
   [dx,dz]=goTo(b,b.x*.5,b.team?-25:25);if(see){b.ry=Math.atan2(t.x-b.x,t.z-b.z);face=false}
  }else if(see){
   b.ry=Math.atan2(t.x-b.x,t.z-b.z);face=false;
   const fx=Math.sin(b.ry),fz=Math.cos(b.ry),rx=fz,rz=-fx;let mv;
   if(wm=='kn')mv=1;
   else if(sn)mv=bd<28?-.8:(bd>65?.6:0);
   else if(!SK)mv=bd>12?.8:(bd<5?-.6:0);
   else if(b.tac=='lurk')mv=bd>20?.3:(bd<8?-.5:0);
   else mv=bd>14?.8:(bd<6?-.7:.15);
   if(b.st<=0){b.sd=Math.random()<.5?-1:1;b.st=.4+Math.random()*(SK?SK.str:2)}
   const s=SK?b.sd*(sn?.25:.9):Math.sin(now*1.3+b.i*2)*.6;
   dx=fx*mv+rx*s;dz=fz*mv+rz*s;
  }else if(dir){
   const ddx=dir[0]-b.x,ddz=dir[1]-b.z,dd=Math.hypot(ddx,ddz)||1;dx=ddx/dd;dz=ddz/dd;
  }else if(known){
   let gx=b.last.x,gz=b.last.z;if(og){gx=og[0];gz=og[1]}const ld=Math.hypot(gx-b.x,gz-b.z);
   if(SK&&b.tac=='flank'&&!b.via&&now>b.fl&&ld>25){ // flank: go around the side
    b.via={x:Math.max(-24,Math.min(24,b.x+(b.i%2?1:-1)*18)),z:(b.z+gz)/2};b.fl=now+15}
   if(b.via){if(Math.hypot(b.via.x-b.x,b.via.z-b.z)<4)b.via=null;else{gx=b.via.x;gz=b.via.z}}
   if(SK&&b.tac=='lurk'&&b.hold>0&&ld<12){b.hold-=dt} // ambush: hold position briefly
   else{[dx,dz]=goTo(b,gx,gz)}
   if(ld<3)b.last.t=-1e9; // arrived, nobody here -> search
   // utility: grenade at last-known (super), smoke cover while advancing
   if(b.ucd<=0&&SK){
    if(D.sense&&b.gl>0&&now-b.last.t<3&&ld>8&&ld<30){b.gl--;botNade(b,b.last,SK.err);b.ucd=SK.ucd}
    else if(b.sm>0&&ld>18&&ld<45&&Math.random()<dt){b.sm--;botSmoke(b,Math.sin(b.ry),Math.cos(b.ry),4);b.ucd=SK.ucd}}
  }else{ // search/patrol toward the enemy side
   if(!b.pg||Math.hypot(b.pg[0]-b.x,b.pg[1]-b.z)<2.5||b.pgt<=0){
    const sg=b.team?1:-1;let p=null;
    for(let k=0;k<10;k++){p=NAV.free[Math.floor(Math.random()*NAV.free.length)];if(p[1]*sg>-8&&Math.random()<.85)break}
    b.pg=p;b.pgt=8}
   [dx,dz]=goTo(b,b.pg[0],b.pg[1]);sp*=.85;
  }
  if(b.nest){dx=0;dz=0}
  if(face&&(dx||dz))b.ry=Math.atan2(dx,dz);
  // --- bunny-hop (hard/super, not sniper) ---
  if(SK&&!sn&&!b.nest&&!b.cl&&!b.dn&&b.y<=g0+.01&&b.jt<=0&&(see||(known&&bd<60))){b.vy=5.2;b.jt=SK.jmin+Math.random()*SK.jrng}
  b.vy-=14*dt;b.y+=b.vy*dt;{const g1=gh(b.x+dx*sp*dt,b.z+dz*sp*dt,b.y,!(b.cl||b.y>1));if(b.y<=g1){b.y=g1;b.vy=0}}
  const spm=sp*(air?1.12:1);b.x+=dx*spm*dt;b.z+=dz*spm*dt;col(b,.5);
  // --- pusil ---
  if(see&&b.rc<=0&&bd<(wm=='kn'?2.8:sn?VR:45)&&b.cd<=0){
   let hp,dm,w=null;const SNS=wm=='sn'?SNP[diff]:(SK?{cd:SK.snCd,d:SK.snD}:null);
   if(wm=='kn'){b.cd=.6+Math.random()*.4;hp=Math.min(.95,D.acc+.35);dm=D.dmg*4;w='Knife'}
   else if(sn&&SNS){b.cd=SNS.cd*(.9+Math.random()*.3);hp=D.acc*.8;dm=SNS.d;w='Sniper'}
   else{b.cd=D.rate*(.7+Math.random()*.6);hp=D.acc*Math.max(.3,1-bd/50);dm=D.dmg}
   if(air)hp*=.75;if(t.cr)hp*=.55;
   {const k=wm=='kn'?'knife':sn?'awp':(b.team?'ak':'m4');sfx(k,b.x,b.z);fxSend({t:'bsh',x:b.x,z:b.z,k})}
   if(Math.random()<hp){if(t.id=='b'){bots[t.bi].hp-=dm;reg('B'+t.bi,'B'+b.i,w,dm)}else hurt(t.id,dm,'B'+b.i,w)}}
  // --- utility when the enemy is seen ---
  if(see&&SK&&b.ucd<=0){
   if(b.sm>0&&b.hp<50&&bd<40){b.sm--;botSmoke(b,Math.sin(b.ry),Math.cos(b.ry),3);b.rt=3.5;b.ucd=SK.ucd}
   else if(b.gl>0&&bd>8&&bd<32){b.gl--;botNade(b,t,SK.err);b.ucd=SK.ucd}}
 }
}
function botSmoke(b,sx,cz,d){const x=b.x+sx*d,z=b.z+cz*d;addSmoke(x,1.3,z);fxSend({t:'smk',x,y:1.3,z})}
function botNade(b,t,err){sfx('gl',b.x,b.z);
 const sy=1.5+(b.y||0),dx=t.x+(Math.random()-.5)*err-b.x,dz=t.z+(Math.random()-.5)*err-b.z,h=Math.hypot(dx,dz)||1,vh=18,tt=h/vh,g=10,
  v=new T.Vector3(dx/h*vh,(.9-sy+.5*g*tt*tt)/tt,dz/h*vh),m=new T.Mesh(prjGeo,mat(0x222222));
 m.position.set(b.x,sy,b.z);bg.add(m);prj.push({type:'gl',m,v,g,t:4,own:b});
 fxSend({t:'gr',x:b.x,y:sy,z:b.z,vx:v.x,vy:v.y,vz:v.z,g})}
function botBlast(p,b){ // bot grenade: damages enemies of the bot's team
 const w='Grenade',D=95,from='B'+b.i;
 if(myTeam!=b.team&&me.hp>0){const d=dmgAt(p,me.x,(lowP()?.3:.9)+(me.y||0),me.z,D);if(d>0)hurt('h',d,from,w)}
 for(const id in rp){const q=rp[id];if(q.hp>0&&q.team!=b.team){const d=dmgAt(p,q.x,(q.cr?.3:.9)+(q.y||0),q.z,D);if(d>0)hurt(id,d,from,w)}}
 bots.forEach((o,j)=>{if(o.hp>0&&o.team!=b.team){const d=dmgAt(p,o.x,.9+(o.y||0),o.z,D);if(d>0){o.hp-=d;reg('B'+j,from,w,d)}}})}
function endRound(w){ // w = winning team of this round
 if(rend)return;const fin=round>=MAXR;rend=true;score[w]++;svCancel();
 conns.forEach(c=>c.open&&c.send({t:'rw',w,sc:score,r:round,fin}));roundMsg(w,fin);
 setTimeout(()=>{if(!running)return;
  if(fin){const win=score[0]==score[1]?2:score[0]>score[1]?0:1;conns.forEach(c=>c.open&&c.send({t:'end',w:win,sc:score}));endGame(win)}
  else newRound()},3000);
}
function chk(){
 if(ph!=0||rend||!running)return;
 const a=alive(0),b=alive(1);if(a&&b)return;
 endRound(a?0:1);
}

// ---------- weapons & shop ----------
const wp=()=>cur==2?WD.knife:cur==1&&inv.prim?WD[inv.prim]:WD[myTeam?'glock':'usp'];
const WA=()=>am[wp().id]||(am[wp().id]={m:wp().mag,r:wp().res});
function reload(){const W=wp(),a=WA();if(rl>0||a.r<=0||a.m>=W.mag)return;rl=W.rt;scoped=false;sfx('reload')}
function setCur(c){if(wm=='kn')c=2;else if(wm=='sn'&&c==0)c=1;if(c==1&&!inv.prim)return;if(cur!=c)sfx('swap');cur=c;rl=0;scoped=false;setGun()}
const swap=()=>{const o=wm=='kn'?[2]:wm=='sn'?[1,2]:(inv.prim?[1,0,2]:[0,2]);setCur(o[(o.indexOf(cur)+1)%o.length])};
function setGun(){
 const W=wp(),G=GP[W.id];gun.clear();
 G.p.forEach(([w,h,d,x,y,z,c,rx])=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);if(rx)m.rotation.x=rx;gun.add(m)});
 const b=(w,h,d,x,y,z,c,ry)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);if(ry)m.rotation.y=ry;gun.add(m)};
 b(.06,.06,.09,.0,-.1,G.rh,0xd9a77f);b(.08,.08,.4,.03,-.14,G.rh+.28,0x2a3a2a);
 b(.06,.06,.09,-.02,-.06,G.lh,0xd9a77f);b(.08,.08,.4,-.1,-.12,G.lh+.3,0x2a3a2a,.3);
 const fl=new T.Mesh(new T.BoxGeometry(.12,.12,.04),new T.MeshBasicMaterial({color:0xffcc33}));fl.position.set(0,.01,G.mz);fl.visible=false;gun.userData.fl=fl;gun.add(fl);
}
function openShop(){if(liveShop){liveShop=false;panel=false}$('rd').textContent='✅ Ready';inv={prim:wm=='sn'?'scout':null,armor:false,money:wm=='sn'?3000:5000,gl:0,sm:0};am={};cur=wm=='kn'?2:wm=='sn'?1:0;rl=0;buy=true;ph=2;buyT=15;setGun();$('rd').disabled=false;$('wt').textContent=isHost?'⏱ 15s':'Choose a weapon';$('s6').classList.remove('h');renderShop()}
function renderShop(){
 $('mny').textContent='$'+inv.money;const L=$('wl');L.innerHTML='';
 const add=(t,on,f)=>{const b=document.createElement('button');b.innerHTML=t;b.className=on?'on':'';b.onclick=f;L.appendChild(b)};
 WS.filter(w=>w.p&&(w.t==null||w.t==myTeam)&&wm!='kn'&&(wm!='sn'||w.sn)).forEach(w=>add(w.n+(w.sn?' 🔭x4':'')+'<br><small>$'+w.p+' · '+w.d+(w.k>1?'x'+w.k:'')+' dmg · '+w.mag+' rounds</small>',inv.prim==w.id,()=>buyW(w.id)));
 add('🛡 Kevlar Vest<br><small>$650 · -50% dmg</small>',inv.armor,()=>{if(inv.armor){inv.armor=false;inv.money+=650}else if(inv.money>=650){inv.armor=true;inv.money-=650}renderShop()});
 if(wm=='all')add('💣 Grenade Launcher<br><small>$'+GLP+' · '+GLN+'pc · splash dmg</small>',inv.gl>0,()=>{if(inv.gl){inv.gl=0;inv.money+=GLP}else if(inv.money>=GLP){inv.gl=GLN;inv.money-=GLP}renderShop()});
 if(wm=='all')add('💨 Smoke Grenade<br><small>$'+SMP+' · '+SMN+'pc · blocks bot vision</small>',inv.sm>0,()=>{if(inv.sm){inv.sm=0;inv.money+=SMP}else if(inv.money>=SMP){inv.sm=SMN;inv.money-=SMP}renderShop()});
}
function buyW(id){
 const w=WD[id];
 if(inv.prim==id){if(wm=='sn')return;inv.money+=w.p;delete am[id];inv.prim=null;cur=0}
 else{const rf=inv.prim?WD[inv.prim].p:0;if(inv.money+rf<w.p)return;inv.money+=rf-w.p;if(inv.prim)delete am[inv.prim];inv.prim=id;cur=1}
 rl=0;setGun();renderShop();
}
function endBuy(){buy=false;ph=0;$('s6').classList.add('h');$('rm').textContent='';if(isHost)conns.forEach(c=>c.send({t:'go'}))}
function readyBtn(){if(liveShop){closeShop();return}
$('rd').disabled=true;$('wt').textContent='Waiting for others...';if(isHost){hostRdy=true;checkGo()}else if(hostConn&&hostConn.open)hostConn.send({t:'rdy'})}


// ---------- in-game shop: open anytime, but only while inside your own base ----------
function inBase(){const Z=spawnZones(myTeam),m=2.5;return Z.some(z=>me.x>=z[0]-m&&me.x<=z[1]+m&&me.z>=z[2]-m&&me.z<=z[3]+m)}
function loseGearIfDead(){gearKept=me.hp>0;if(!gearKept){inv={prim:wm=='sn'?'scout':null,armor:false,money:wm=='sn'?3000:5000,gl:0,sm:0};am={}}}
let ntT=0;
function toast(t){const e=$('nt');e.textContent=t;e.classList.remove('h');clearTimeout(ntT);ntT=setTimeout(()=>e.classList.add('h'),1800)}
function toggleLiveShop(){
 if(!running||editing)return;
 if(liveShop)return closeShop();
 if(panel||buy||ph!=0||rend)return;
 if(me.hp<=0)return toast('💀 You are dead - you can buy next round');
 if(!inBase())return toast('🛒 Shop works only inside your base');
 liveShop=true;panel=true;releaseTouch();
 $('wt').textContent='🛒 Base shop · weapons are ready to use right away';$('rd').textContent='✖ Close';$('rd').disabled=false;
 $('s6').classList.remove('h');renderShop();document.exitPointerLock&&document.exitPointerLock()}
function closeShop(){if(!liveShop)return;liveShop=false;panel=false;$('s6').classList.add('h')}
$('sh').addEventListener('click',()=>{if(!touch)toggleLiveShop()});

// ---------- grenade launcher, smoke, crawl ----------
const GLN=2,SMN=2,GLP=1200,SMP=300,SMR=3,SMLIFE=16;
let prj=[],smk=[],fxl=[],gcd=0,camH=1.6;
const prjGeo=new T.SphereGeometry(.13,8,8),smGeo=new T.SphereGeometry(1.6,12,10),bmGeo=new T.SphereGeometry(1,12,10);
function clearFx(){[...prj,...smk,...fxl].forEach(o=>bg&&bg.remove(o.m));prj=[];smk=[];fxl=[]}
function addBoom(x,y,z){sfx('boom',x,z);const m=new T.Mesh(bmGeo,new T.MeshBasicMaterial({color:0xffa830,transparent:true,opacity:.9}));m.position.set(x,y,z);bg.add(m);fxl.push({m,t:0})}
function addSmoke(x,y,z){sfx('smoke',x,z);
 const g=new T.Group(),mt=new T.MeshBasicMaterial({color:0xd0d3d8,transparent:true,opacity:.93,side:T.DoubleSide,depthWrite:false});
 for(let i=0;i<8;i++){const s=new T.Mesh(smGeo,mt);s.position.set((Math.random()-.5)*2.6,(Math.random()-.2)*1.4,(Math.random()-.5)*2.6);g.add(s)}
 const cy=Math.max(1.2,Math.min(2,y));g.position.set(x,cy,z);g.scale.setScalar(.01);bg.add(g);smk.push({m:g,mt,x,y:cy,z,t:0})}
const segHit=(a,b,s)=>{const d=new T.Vector3().subVectors(b,a),L2=d.lengthSq();let t=L2?((s.x-a.x)*d.x+(s.y-a.y)*d.y+(s.z-a.z)*d.z)/L2:0;t=Math.max(0,Math.min(1,t));
 const dx=a.x+d.x*t-s.x,dy=a.y+d.y*t-s.y,dz=a.z+d.z*t-s.z;return dx*dx+dy*dy+dz*dz<SMR*SMR};
const inSmoke=(a,b)=>smk.some(s=>s.t>.4&&s.t<SMLIFE-1&&segHit(a,b,s));
function fxSend(m){if(isHost)conns.forEach(c=>c.open&&c.send(m));else if(hostConn&&hostConn.open)hostConn.send(m)}
function fxRecv(d,from){
 if(d.t=='exp')addBoom(d.x,d.y,d.z);else if(d.t=='smk')addSmoke(d.x,d.y,d.z);
 else if(d.t=='shot'){const q=rp[d.id];if(q)sfx(d.w,q.x,q.z)}
 else if(d.t=='bsh')sfx(d.k,d.x,d.z);
 else{sfx('gl',d.x,d.z);const m=new T.Mesh(prjGeo,mat(0x222222));m.position.set(d.x,d.y,d.z);bg.add(m);prj.push({type:'gl',m,v:new T.Vector3(d.vx,d.vy,d.vz),g:d.g,t:4,vis:1})} // visual only
 if(isHost)conns.forEach(c=>c!==from&&c.open&&c.send(d))}
const dmgAt=(p,x,y,z,D)=>{const d=Math.hypot(x-p.x,y-p.y,z-p.z);return d>=6||!los(p,new T.Vector3(x,y,z))?0:Math.round(D*(1-d/6))};
function blast(p){ // damage from MY grenade only; each client reports hits like normal bullets
 const D=110,w='Grenade',dm=(x,y,z)=>dmgAt(p,x,y,z,D);
 bots.forEach((b,i)=>{if(b.hp<=0||b.team==myTeam)return;const d=dm(b.x,.9+(b.y||0),b.z);if(d>0){if(isHost){b.hp-=d;reg('B'+i,'H',w,d)}else if(hostConn&&hostConn.open)hostConn.send({t:'hit',i,d,w})}});
 for(const id in rp){const q=rp[id];if(q.hp<=0||q.team==myTeam)continue;const d=dm(q.x,(q.cr?.3:.9)+(q.y||0),q.z);if(d>0){if(isHost)hurt(id,d,'H',w);else if(hostConn&&hostConn.open)hostConn.send({t:'phit',id,d,w})}}
 const s=dm(me.x,(lowP()?.3:.9)+(me.y||0),me.z);if(s>0)dmgMe(s*.35)}
function detonate(type,pt,own){
 if(type=='sm'){addSmoke(pt.x,pt.y,pt.z);fxSend({t:'smk',x:pt.x,y:pt.y,z:pt.z})}
 else{addBoom(pt.x,pt.y,pt.z);fxSend({t:'exp',x:pt.x,y:pt.y,z:pt.z});own?botBlast(pt,own):blast(pt)}}
function shootPrj(type){
 const d=new T.Vector3(),gl=type=='gl';cam.getWorldDirection(d);if(!gl){d.y+=.25;d.normalize()}
 const m=new T.Mesh(prjGeo,mat(gl?0x222222:0x8a8f96));m.position.copy(cam.position).addScaledVector(d,.8);bg.add(m);
 const v=d.multiplyScalar(gl?26:14),g=gl?10:16;prj.push({type,m,v,g,t:gl?3:2.2});
 if(gl)fxSend({t:'gr',x:m.position.x,y:m.position.y,z:m.position.z,vx:v.x,vy:v.y,vz:v.z,g})}
function launchGL(){if(!running||buy||panel||editing||me.hp<=0||inv.gl<=0||gcd>0)return;inv.gl--;gcd=.7;sfx('gl');shootPrj('gl')}
function throwSmoke(){if(!running||buy||panel||editing||me.hp<=0||inv.sm<=0||gcd>0)return;inv.sm--;gcd=.5;sfx('throw');shootPrj('sm')}
function toggleCrawl(){if(!running||buy||panel||editing||me.hp<=0||me.sl||(me.y||0)>gh(me.x,me.z,me.y||0)+.05)return;me.pr=me.pr?0:1}
// COD-style tactical slide: burst of speed that decays, low camera, slight steering, jump cancels and keeps momentum
const SLD=.95,SLV=11.5,slideV=t=>SLV*Math.pow(Math.max(0,1-t/SLD),1.4),lowP=()=>me.pr||me.sl?1:0;
function startSlide(){
 if(!running||buy||panel||editing||me.hp<=0||me.pr||me.sl||(me.slc||0)>0||(me.y||0)>gh(me.x,me.z,me.y||0)+.05)return;
 const f=-joy.y+(K.KeyW?1:0)-(K.KeyS?1:0),s=joy.x+(K.KeyD?1:0)-(K.KeyA?1:0);if(Math.hypot(f,s)<.3)return;
 const dx=Math.cos(yaw)*s-Math.sin(yaw)*f,dz=-Math.sin(yaw)*s-Math.cos(yaw)*f,l=Math.hypot(dx,dz)||1;me.sl={t:0,dx:dx/l,dz:dz/l};sfx('slide')}
function updFx(dt){
 for(let i=prj.length-1;i>=0;i--){
  const p=prj[i],pos=p.m.position;p.v.y-=p.g*dt;p.t-=dt;
  const seg=p.v.clone().multiplyScalar(dt),L=seg.length(),n=pos.clone().add(seg);let hp=null;
  if(L>0){rc.set(pos,seg.clone().normalize());rc.far=L+.1;const h=rc.intersectObjects(walls)[0];if(h)hp=h.point.clone().addScaledVector(seg,-.15/L)}
  if(!hp&&n.y<=.12){n.y=.12;hp=n}
  if(!hp&&p.type=='gl'&&!p.own&&!p.vis){const near=(x,z)=>Math.hypot(x-n.x,z-n.z)<.7&&n.y<1.9;
   if(bots.some(b=>b.hp>0&&b.team!=myTeam&&near(b.x,b.z))||Object.values(rp).some(q=>q.hp>0&&q.team!=myTeam&&near(q.x,q.z)))hp=n}
  if(!hp&&p.t<=0)hp=n;
  if(hp){bg.remove(p.m);prj.splice(i,1);if(!p.vis)detonate(p.type,hp,p.own)}else pos.copy(n)}
 for(let i=fxl.length-1;i>=0;i--){const f=fxl[i];f.t+=dt;f.m.scale.setScalar(.6+f.t*9);f.m.material.opacity=Math.max(0,.9*(1-f.t/.45));
  if(f.t>.45){bg.remove(f.m);f.m.material.dispose();fxl.splice(i,1)}}
 for(let i=smk.length-1;i>=0;i--){const s=smk[i];s.t+=dt;s.m.scale.setScalar(Math.min(1,.01+s.t/.8));s.mt.opacity=.93*Math.max(0,Math.min(1,(SMLIFE-s.t)/2));
  if(s.t>=SMLIFE){bg.remove(s.m);s.mt.dispose();smk.splice(i,1)}}
}

// ---------- input ----------
const K={};let joy={x:0,y:0},jid=null,jo,lid=null,lp,fid=null;
onkeydown=e=>{K[e.code]=1;if(e.code=='Digit1')setCur(1);if(e.code=='Digit2')setCur(0);if(e.code=='Digit3')setCur(2);if(e.code=='Space')jump();if(e.code=='KeyH'&&running&&!e.repeat)toggleLog();if(e.code=='KeyQ')swap();if(e.code=='KeyR')reload();if(e.code=='KeyB'&&!e.repeat)toggleLiveShop();
 if(dth){if(e.code=='KeyX')skipKc();if(e.code=='ArrowRight')specNext(1);if(e.code=='ArrowLeft')specNext(-1)}
 if(e.code=='KeyG')launchGL();if(e.code=='KeyV')throwSmoke();if(e.code=='KeyC'&&!e.repeat)toggleCrawl();if(e.code=='KeyZ'&&!e.repeat)startSlide()};onkeyup=e=>K[e.code]=0;
ren.domElement.onclick=()=>{if(!touch&&running)ren.domElement.requestPointerLock()};
onmousemove=e=>{if(document.pointerLockElement){yaw-=e.movementX*.002*zs();pitch=Math.max(-1.4,Math.min(1.4,pitch-e.movementY*.002*zs()))}};
onmousedown=e=>{if(!document.pointerLockElement)return;if(e.button==2)toggleScope();else fire=true};onmouseup=e=>{if(e.button!=2)fire=false};oncontextmenu=e=>e.preventDefault();
const cl=v=>Math.max(-1,Math.min(1,v));
addEventListener('touchstart',e=>{if(!running||buy||editing||panel)return;for(const t of e.changedTouches){
 const bt=t.target.closest&&t.target.closest('.cc,#s9,#hb,#st,#kc,#sv'),id=bt?bt.id:t.target.id;
 if(id=='sw')swap();
 else if(id=='rl')reload();
 else if(id=='sp')toggleScope();
 else if(id=='kn')setCur(cur==2?(inv.prim?1:0):2);
 else if(id=='fb'){fire=true;fid=t.identifier}
 else if(id=='jp')jump();
 else if(id=='gl')launchGL();
 else if(id=='sm')throwSmoke();
 else if(id=='cr')toggleCrawl();
 else if(id=='sd')startSlide();
 else if(id=='sh')toggleLiveShop();
 else if(id=='hb'||id=='st'||id=='s9'||id=='kc'||id=='sv'){}
 else if(jid==null&&Math.hypot(t.clientX-jc()[0],t.clientY-jc()[1])<95){jid=t.identifier;jo=jc();joy.x=cl((t.clientX-jo[0])/50);joy.y=cl((t.clientY-jo[1])/50);setKnob()}
 else if(lid==null){lid=t.identifier;lp=[t.clientX,t.clientY]}}});
addEventListener('touchmove',e=>{for(const t of e.changedTouches){
 if(t.identifier==jid){joy.x=cl((t.clientX-jo[0])/50);joy.y=cl((t.clientY-jo[1])/50);setKnob()}
 else if(t.identifier==lid){yaw-=(t.clientX-lp[0])*.006*zs();pitch=Math.max(-1.4,Math.min(1.4,pitch-(t.clientY-lp[1])*.006*zs()));lp=[t.clientX,t.clientY]}}});
addEventListener('touchend',e=>{for(const t of e.changedTouches){
 if(t.identifier==jid){jid=null;joy={x:0,y:0};setKnob()}else if(t.identifier==lid)lid=null;else if(t.identifier==fid){fid=null;fire=false}}});

function shoot(){
 const W=wp(),a=WA();if(me.hp<=0||fcd>0||rl>0)return;
 if(!W.knife){if(a.m<=0){if(a.r<=0){fcd=.25;sfx('dry')}reload();return}a.m--}
 fcd=W.r;sfx(W.id);fxSend({t:'shot',id:isHost?'h':(peer&&peer.id),w:W.id});if(W.knife){gun.position.z=-.8;gun.rotation.x=-.7}else{gun.position.z=-.4;gun.rotation.x=.08;flt=.05}pitch=Math.min(1.4,pitch+W.kk);
 const ts=bots.filter(b=>b.hp>0&&b.team!=myTeam).flatMap(b=>b.m.children);
 for(const id in rm)if(rp[id]&&rp[id].hp>0&&rp[id].team!=myTeam)ts.push(...rm[id].children);
 const all=ts.concat(walls),dealt={};
 const sp=W.sn&&!scoped?.08:W.s;
 for(let n=0;n<W.k;n++){
  rc.setFromCamera({x:(Math.random()-.5)*sp,y:(Math.random()-.5)*sp},cam);rc.far=W.knife?2.8:80;
  const h=rc.intersectObjects(all)[0];if(!h)continue;
  const u=h.object.userData,key=u.i!=null?'b'+u.i:u.pid!=null?'p'+u.pid:null;if(!key)continue;
  (dealt[key]=dealt[key]||{u,d:0}).d+=W.d*(u.h?W.hm:1);
 }
 if(Object.keys(dealt).length)sfx('hit');
 for(const k in dealt){const {u,d}=dealt[k];
  if(u.i!=null){if(isHost){bots[u.i].hp-=d;reg('B'+u.i,'H',W.n,d)}else if(hostConn&&hostConn.open)hostConn.send({t:'hit',i:u.i,d,w:W.n})}
  else if(isHost)hurt(u.pid,d,'H',W.n);else if(hostConn&&hostConn.open)hostConn.send({t:'phit',id:u.pid,d,w:W.n})}
}
function move(dt){
 if(me.hp<=0)return;
 const f=-joy.y+(K.KeyW?1:0)-(K.KeyS?1:0),s=joy.x+(K.KeyD?1:0)-(K.KeyA?1:0),mag=Math.hypot(f,s),L=Math.max(1,mag),
  ix=Math.cos(yaw)*s-Math.sin(yaw)*f,iz=-Math.sin(yaw)*s-Math.cos(yaw)*f,gnd=(me.y||0)<=gh(me.x,me.z,me.y||0)+.05;
 me.slc=(me.slc||0)-dt;
 if(me.sl){
  const S=me.sl;S.t+=dt;const v=slideV(S.t);
  if(mag>.2){const il=Math.hypot(ix,iz)||1,b=Math.min(1,dt*2.5);S.dx=S.dx*(1-b)+ix/il*b;S.dz=S.dz*(1-b)+iz/il*b;const n=Math.hypot(S.dx,S.dz)||1;S.dx/=n;S.dz/=n}
  const ox=me.x,oz=me.z;me.x+=S.dx*v*dt;me.z+=S.dz*v*dt;col(me,.4);
  if(S.t>=SLD||!gnd||(S.t>.15&&Math.hypot(me.x-ox,me.z-oz)<v*dt*.3)){me.sl=null;me.slc=.8}
 }else{
  const v=(me.pr?2.64:7.2)*dt/L;me.x+=ix*v;me.z+=iz*v;   // +20% speed (was 6 / 2.2)
  if(me.am){if(gnd&&(me.vy||0)<=0)me.am=null;else{me.x+=me.am.dx*me.am.v*dt;me.z+=me.am.dz*me.am.v*dt;me.am.v*=Math.max(0,1-.5*dt)}}
  col(me,.4)}
 me.vy=(me.vy||0)-14*(dt);me.y=(me.y||0)+me.vy*dt;const gg=gh(me.x,me.z,me.y);if(me.y<=gg){me.y=gg;me.vy=0}
}

// ---------- killcam (7s replay of how you died) + spectate teammates ----------
let rec=[],recAcc=0,dth=null,myKiller=null;
const lerpN=(a,b,t)=>a+(b-a)*t,lerpA=(a,b,t)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d*t};
function recSnap(dt){ // snapshot of everyone every 0.05s, keeps last ~9s
 recAcc+=dt;if(recAcc<.05)return;recAcc=0;
 const s={t:now,m:[me.x,me.y||0,me.z,yaw,1,lowP()],b:bots.map(b=>[b.x,b.y||0,b.z,b.ry+Math.PI,b.hp>0?1:0,0]),p:{}};
 for(const id in rp){const q=rp[id];s.p[id]=[q.x,q.y||0,q.z,q.ry,q.hp>0?1:0,q.cr?1:0]}
 rec.push(s);while(rec.length&&now-rec[0].t>9)rec.shift()}
function snapAt(T){let i=rec.length-1;while(i>0&&rec[i].t>T)i--;const a=rec[i],b=rec[Math.min(i+1,rec.length-1)];return[a,b,b.t>a.t?Math.min(1,Math.max(0,(T-a.t)/(b.t-a.t))):0]}
function ent(sn,key){ // interpolated [x,y,z,yaw,alive,crawl] of one entity ('M' = me)
 const[a,b,f]=sn;let u,v;
 if(key=='M'){u=a.m;v=b.m}else if(key[0]=='B'){u=a.b[+key.slice(1)];v=b.b[+key.slice(1)]}else{u=a.p[key];v=b.p[key]}
 if(!u||!v)return null;return[lerpN(u[0],v[0],f),lerpN(u[1],v[1],f),lerpN(u[2],v[2],f),lerpA(u[3],v[3],f),u[4],u[5]]}
const pk=k=>k[0]=='B'?k:k=='H'?(isHost?'M':'h'):(k=='P'+(peer&&peer.id)?'M':k.slice(1)); // killer key -> snapshot key
function applyRp(T){
 const sn=snapAt(T);
 bots.forEach((b,i)=>{const e=ent(sn,'B'+i);if(e){b.m.position.set(e[0],e[1],e[2]);b.m.rotation.y=e[3]-Math.PI;b.m.visible=!!e[4]}});
 for(const id in rm){const e=ent(sn,id);if(e){rm[id].position.set(e[0],e[1],e[2]);rm[id].rotation.y=e[3]+Math.PI;rm[id].scale.set(1,e[5]?.4:1,e[5]?1.5:1);rm[id].visible=!!e[4]}}
 if(dth.gm){const e=ent(sn,'M');if(e){dth.gm.position.set(e[0],e[1],e[2]);dth.gm.rotation.y=e[3]+Math.PI;dth.gm.scale.set(1,e[5]?.4:1,e[5]?1.5:1)}}
 return sn}
function chase(x,y,z,yw,dist){const q={x:x+Math.sin(yw)*dist,z:z+Math.cos(yw)*dist};col(q,.35);cam.position.set(q.x,y+1.9,q.z);cam.rotation.set(-.12,yw,0)}
const specList=()=>{const L=[];bots.forEach((b,i)=>{if(b.hp>0&&b.team==myTeam)L.push({k:'B'+i,x:b.x,y:b.y||0,z:b.z,yw:b.ry+Math.PI})});
 for(const id in rp){const q=rp[id];if(q.hp>0&&q.team==myTeam)L.push({k:id=='h'?'H':'P'+id,x:q.x,y:0,z:q.z,yw:q.ry})}return L};
function kcUi(){const kc=dth&&dth.mode=='kc',sp=dth&&dth.mode=='sp';$('kc').classList.toggle('h',!(kc||sp));$('kxx').classList.toggle('h',!kc);$('kpv').classList.toggle('h',!sp);$('knx').classList.toggle('h',!sp)}
function endDeath(){if(dth&&dth.gm)bg.remove(dth.gm);dth=null;$('kc').classList.add('h')}
function skipKc(){if(!dth||dth.mode!='kc')return;if(dth.gm){bg.remove(dth.gm);dth.gm=null}dth.mode='sp';dth.tk=null;kcUi()}
function specNext(dir){if(!dth||dth.mode!='sp')return;const L=specList();if(!L.length)return;let i=L.findIndex(o=>o.k==dth.tk);i=i<0?0:(i+dir+L.length)%L.length;dth.tk=L[i].k;dth.snap=1}
function deathTick(dt){ // returns true when it controls the camera
 if(me.hp>0||buy||ph==1){if(dth)endDeath();return false}
 if(!dth)dth={t0:now,k:null,w:null,mode:'w',T:0,td:0,gm:null,tk:null};
 const d=dth;
 if(!d.k&&myKiller&&myKiller.t>d.t0-1.5){d.k=myKiller.k;d.w=myKiller.w}
 if(d.mode=='w'){
  if(!(d.k||now-d.t0>.7))return false;           // brief wait for the kill info
  const key=d.k&&pk(d.k);
  if(key&&key!='M'&&rec.length>2){
   const td=rec[rec.length-1].t,first=rec.find(s=>td-s.t<=6)||rec[0];d.T=first.t;d.td=td;d.key=key;
   if(ent(snapAt(d.T),key)){d.mode='kc';d.gm=soldier(myTeam,myHero,{})}else d.mode='sp'}
  else d.mode='sp';
  kcUi()}
 if(d.mode=='kc'){
  d.T+=dt;const T=Math.min(d.T,d.td),sn=applyRp(T),e=ent(sn,d.key);
  if(d.gm)d.gm.visible=d.T<d.td;
  if(!e||d.T>d.td+1){skipKc();return deathTick(0)}
  chase(e[0],e[1],e[2],e[3],2.6);
  $('kt').textContent='☠ '+nm(d.k)+(d.w?' ['+d.w+']':'')+' · KILLCAM '+Math.max(0,Math.ceil(d.td+1-d.T))+'s';
  return true}
 const L=specList();let o=L.find(x=>x.k==d.tk);if(!o&&L.length){o=L[0];d.tk=o.k;d.snap=1}
 if(!o){$('kt').textContent='No teammates alive';chase(me.x,0,me.z,now*.3,4);return true}
 if(d.snap){d.sx=o.x;d.sy=o.y;d.sz=o.z;d.sw=o.yw;d.snap=0}
 const f=Math.min(1,12*dt);d.sx=lerpN(d.sx,o.x,f);d.sy=lerpN(d.sy,o.y,f);d.sz=lerpN(d.sz,o.z,f);d.sw=lerpA(d.sw,o.yw,f);
 chase(d.sx,d.sy,d.sz,d.sw,3);
 $('kt').textContent='👁 Spectate: '+nm(o.k);return true}

// ---------- sound: procedural WebAudio (no audio files needed) ----------
const AU={ctx:null,m:null,sg:null,mg:null,nb:null,sfx:1,mus:1,vs:.8,vm:.5};
try{const q=JSON.parse(localStorage.getItem('csf_snd'));if(q)Object.assign(AU,q)}catch(e){}
const saveSnd=()=>{try{localStorage.setItem('csf_snd',JSON.stringify({sfx:AU.sfx,mus:AU.mus,vs:AU.vs,vm:AU.vm}))}catch(e){}};
const applyVol=()=>{if(!AU.ctx)return;AU.sg.gain.value=AU.sfx?AU.vs:0;AU.mg.gain.value=AU.mus?AU.vm*.45:0};
function sndUi(){$('bsfx').textContent='🔊 Sound: '+(AU.sfx?'ON':'OFF');$('bmus').textContent='🎵 Music: '+(AU.mus?'ON':'OFF');$('vsfx').value=Math.round(AU.vs*100);$('vmus').value=Math.round(AU.vm*100)}
function togSnd(k){AU[k]=AU[k]?0:1;applyVol();saveSnd();sndUi();if(k=='sfx'&&AU.sfx)sfx('ak')}
function setVol(k,v){AU[k]=v/100;applyVol();saveSnd()}
function audioInit(){
 if(AU.ctx){if(AU.ctx.state=='suspended'&&!document.hidden)AU.ctx.resume();return}
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=AU.ctx=new C(),lim=c.createDynamicsCompressor();
  lim.connect(c.destination);AU.m=c.createGain();AU.m.connect(lim);AU.sg=c.createGain();AU.sg.connect(AU.m);AU.mg=c.createGain();AU.mg.connect(AU.m);
  AU.nb=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=AU.nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  applyVol();startMusic()}catch(e){AU.ctx=null}}
['pointerdown','touchstart','keydown'].forEach(ev=>addEventListener(ev,audioInit,{passive:true}));
document.addEventListener('visibilitychange',()=>{if(AU.ctx){if(document.hidden)AU.ctx.suspend();else AU.ctx.resume()}});
function nz(o,t,dur,p){const c=AU.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=AU.nb;s.loop=true;
 f.type=p.t||'lowpass';f.frequency.setValueAtTime(p.f0,t);if(p.f1)f.frequency.exponentialRampToValueAtTime(p.f1,t+dur);f.Q.value=p.q||1;
 g.gain.setValueAtTime(p.g,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(o);s.start(t,Math.random());s.stop(t+dur+.03)}
function tn(o,t,dur,p){const c=AU.ctx,os=c.createOscillator(),g=c.createGain();os.type=p.w||'sine';os.frequency.setValueAtTime(p.f0,t);if(p.f1)os.frequency.exponentialRampToValueAtTime(p.f1,t+dur);
 g.gain.setValueAtTime(p.g,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);os.connect(g);g.connect(o);os.start(t);os.stop(t+dur+.03)}
function pad(o,t,dur,f,g){const c=AU.ctx,os=c.createOscillator(),gn=c.createGain();os.type='triangle';os.frequency.value=f;
 gn.gain.setValueAtTime(.0001,t);gn.gain.linearRampToValueAtTime(g,t+dur*.3);gn.gain.linearRampToValueAtTime(.0001,t+dur);os.connect(gn);gn.connect(o);os.start(t);os.stop(t+dur+.05)}
function outNode(x,z,vol){ // volume falls off with distance, panned left/right relative to where you look
 const c=AU.ctx;let v=vol,pan=0;
 if(x!=null){const dx=x-me.x,dz=z-me.z,d=Math.hypot(dx,dz);v=vol/(1+d/10);if(v<.03)return null;pan=Math.max(-1,Math.min(1,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(d||1)))*.8}
 const g=c.createGain();g.gain.value=v;if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(AU.sg)}else g.connect(AU.sg);return g}
const SND={
 usp:{v:.8,f:(o,t)=>{nz(o,t,.07,{t:'bandpass',f0:2500,q:.8,g:.55});tn(o,t,.09,{f0:200,f1:70,g:.75});nz(o,t+.02,.12,{f0:900,g:.15})}},                        // suppressed: soft "thup"
 glock:{v:.9,f:(o,t)=>{nz(o,t,.08,{t:'highpass',f0:2600,f1:1200,g:.9});tn(o,t,.07,{w:'sawtooth',f0:600,f1:150,g:.28});tn(o,t,.09,{f0:180,f1:70,g:.65})}},      // sharp crack
 mp5:{v:.8,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:3200,q:.7,g:.8});tn(o,t,.05,{w:'square',f0:520,f1:160,g:.25});tn(o,t,.06,{f0:150,f1:60,g:.6})}},         // light rattle
 ak:{v:1,f:(o,t)=>{nz(o,t,.16,{f0:5000,f1:600,g:.9});tn(o,t,.14,{w:'sawtooth',f0:230,f1:70,g:.4});tn(o,t,.18,{f0:110,f1:40,g:.85});nz(o,t+.05,.3,{f0:800,g:.12})}}, // heavy, bassy
 m4:{v:.95,f:(o,t)=>{nz(o,t,.11,{t:'highpass',f0:3600,f1:1300,g:.7});tn(o,t,.1,{w:'square',f0:390,f1:110,g:.26});tn(o,t,.12,{f0:130,f1:50,g:.55})}},        // crisp
 nova:{v:1.1,f:(o,t)=>{nz(o,t,.32,{f0:3500,f1:300,g:1});tn(o,t,.32,{f0:90,f1:30,g:.95});nz(o,t+.04,.2,{t:'highpass',f0:1500,g:.3});
   nz(o,t+.45,.04,{t:'bandpass',f0:1500,q:2,g:.4});nz(o,t+.6,.05,{t:'bandpass',f0:1100,q:2,g:.45})}},                                                  // boom + pump "chk-chk"
 scout:{v:1,f:(o,t)=>{nz(o,t,.12,{t:'highpass',f0:3200,f1:1000,g:.8});tn(o,t,.22,{f0:170,f1:50,g:.7});nz(o,t+.15,.35,{f0:1200,g:.16});nz(o,t+.55,.04,{t:'bandpass',f0:1800,q:3,g:.35})}},
 awp:{v:1.3,f:(o,t)=>{nz(o,t,.06,{t:'highpass',f0:2500,g:.9});nz(o,t,.5,{f0:6000,f1:200,g:1});tn(o,t,.55,{f0:75,f1:25,g:1.1});nz(o,t+.12,.9,{f0:700,g:.25});
   nz(o,t+.8,.05,{t:'bandpass',f0:1200,q:3,g:.4});nz(o,t+1,.06,{t:'bandpass',f0:1700,q:3,g:.45})}},                                                    // huge boom + echo + bolt
 knife:{v:.9,f:(o,t)=>{nz(o,t,.2,{t:'bandpass',f0:800,f1:2600,q:2,g:.9});tn(o,t,.1,{f0:1900,f1:2700,g:.1})}},
 dry:{v:.8,f:(o,t)=>{nz(o,t,.03,{t:'highpass',f0:3000,g:.8});tn(o,t,.03,{w:'square',f0:900,g:.2})}},
 reload:{v:.7,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:900,q:2,g:.4});tn(o,t,.05,{w:'square',f0:300,f1:200,g:.14});
   nz(o,t+.55,.06,{t:'bandpass',f0:1200,q:2,g:.5});tn(o,t+.55,.07,{f0:160,f1:80,g:.35});nz(o,t+1.1,.04,{t:'highpass',f0:2200,g:.4})}},
 swap:{v:.7,f:(o,t)=>{nz(o,t,.05,{t:'highpass',f0:2000,g:.7});tn(o,t,.05,{w:'square',f0:700,f1:500,g:.12})}},
 gl:{v:1,f:(o,t)=>{tn(o,t,.2,{f0:230,f1:50,g:.9});nz(o,t,.16,{f0:1500,f1:200,g:.6});tn(o,t+.03,.08,{w:'square',f0:900,f1:300,g:.08})}},       // launcher "thunk"
 throw:{v:.8,f:(o,t)=>{nz(o,t,.2,{t:'bandpass',f0:500,f1:1300,q:1.2,g:.9})}},
 boom:{v:1.5,f:(o,t)=>{tn(o,t,.95,{f0:115,f1:26,g:1.2});nz(o,t,1.1,{f0:2500,f1:120,g:1.1});nz(o,t+.05,.25,{t:'highpass',f0:3000,g:.5});nz(o,t+.1,.9,{f0:200,g:.4})}}, // explosion
 smoke:{v:.9,f:(o,t)=>{tn(o,t,.12,{f0:300,f1:120,g:.4});nz(o,t,.55,{t:'bandpass',f0:1200,f1:500,q:.7,g:.5});nz(o,t+.1,1.6,{t:'highpass',f0:3000,g:.1})}},     // pop + hiss
 hurt:{v:1,f:(o,t)=>{tn(o,t,.16,{f0:170,f1:60,g:.8});nz(o,t,.1,{f0:900,g:.4})}},
 hit:{v:.7,f:(o,t)=>{tn(o,t,.05,{w:'square',f0:1900,g:.25});tn(o,t+.045,.05,{w:'square',f0:2600,g:.2})}},
 slide:{v:.8,f:(o,t)=>{nz(o,t,.75,{t:'bandpass',f0:650,f1:280,q:.5,g:.9})}}};
function sfx(n,x,z){
 if(!AU.ctx||!AU.sfx||AU.ctx.state!='running')return;const R=SND[n];if(!R)return;
 try{const o=outNode(x,z,R.v);if(o)R.f(o,AU.ctx.currentTime+.005)}catch(e){}}
// ---- music: calm pad in the menu, driving beat in-game (Am - F - C - G) ----
const CH=[[110,[220,261.63,329.63]],[87.31,[174.61,220,261.63]],[130.81,[261.63,329.63,392]],[98,[196,246.94,293.66]]],MBPM=108,ARP=[0,1,2,1,0,2,1,2];
let muT=null,muStep=0,muNext=0;
function startMusic(){if(muT||!AU.ctx)return;muNext=AU.ctx.currentTime+.1;muStep=0;muT=setInterval(musicTick,120)}
function musicTick(){const c=AU.ctx;if(!c||c.state!='running')return;
 if(!AU.mus||muNext<c.currentTime-.3)muNext=c.currentTime+.05;if(!AU.mus)return;
 while(muNext<c.currentTime+.45){try{musicStep(muStep,muNext)}catch(e){}muNext+=60/MBPM/4;muStep++}}
function musicStep(i,t){
 const o=AU.mg,bar=(i>>4)&3,st=i&15,[root,tri]=CH[bar],act=running,sd=60/MBPM/4;
 if(act){
  if(st==0||st==8||(st==10&&bar&1))tn(o,t,.22,{f0:140,f1:40,g:.9});
  if(st==4||st==12){nz(o,t,.14,{t:'bandpass',f0:1800,q:.8,g:.4});tn(o,t,.08,{w:'triangle',f0:200,f1:120,g:.22})}
  if(st%2==0)nz(o,t,.04,{t:'highpass',f0:7000,g:st%4==2?.2:.1});
  if([0,3,6,8,11,14].includes(st))tn(o,t,.2,{w:'square',f0:root,g:.2});
  if(st%2==0)tn(o,t,.22,{w:'triangle',f0:tri[ARP[(st>>1)&7]%3]*2,g:.1});
  if(st==0)tri.forEach(f=>pad(o,t,sd*16,f,.05))
 }else{
  if(st==0){tri.forEach(f=>pad(o,t,sd*16,f,.09));tn(o,t,1.2,{f0:root,g:.28})}
  if(st==8)tn(o,t,.9,{f0:root,g:.18});
  if(st%4==0)tn(o,t,.7,{f0:tri[ARP[(st>>2)&7]%3]*2,g:.07})}}
sndUi();

// ---------- loop ----------
let last=performance.now(),acc=0;
function loop(t){
 requestAnimationFrame(loop);const dt=Math.min((t-last)/1000,.05);last=t;now=t/1000;
 if(running){
  if(!buy)move(dt);fcd-=dt;gcd-=dt;updFx(dt);camH+=((me.pr?.55:me.sl?.95:1.6)-camH)*Math.min(1,10*dt);
  $('glc').textContent=inv.gl;$('smc').textContent=inv.sm;$('gl').classList.toggle('z',!inv.gl);$('sm').classList.toggle('z',!inv.sm);$('cr').classList.toggle('on',!!me.pr);$('sd').classList.toggle('on',!!me.sl);$('sd').classList.toggle('z',!me.sl&&(me.slc||0)>0);{const ok=me.hp>0&&inBase();$('sh').classList.toggle('z',!ok);if(liveShop&&!ok)closeShop()}if(fire&&!buy)shoot();gun.position.z+=(-.5-gun.position.z)*10*dt;gun.rotation.x*=Math.max(0,1-12*dt);
  if(rl>0){rl-=dt;if(rl<=0){const W=wp(),a=WA(),t=Math.min(W.mag-a.m,a.r);a.m+=t;a.r-=t}}
  if(gun.userData.fl)gun.userData.fl.visible=flt>0;flt-=dt;
  {const W=wp();if(scoped&&(!W.sn||me.hp<=0||buy||ph==1))scoped=false;const tf=scoped?21.7:75+(me.sl?7:0);if(cam.fov!=tf){cam.fov=scoped||Math.abs(cam.fov-tf)<.1?tf:cam.fov+(tf-cam.fov)*Math.min(1,12*dt);cam.updateProjectionMatrix()}
   $('sco').classList.toggle('h',!scoped);$('cx').classList.toggle('h',scoped||!!dth);if(!editing)$('sp').classList.toggle('h',!(touch&&W.sn))}
  if(ph==1&&isHost){heroT-=dt;$('wt2').textContent=confirmed?'Waiting for others...':'⏱ '+Math.max(0,Math.ceil(heroT))+'s';if(heroT<=0)finalizeTeams()}
  if(ph==2&&isHost){buyT-=dt;$('wt').textContent='⏱ '+Math.max(0,Math.ceil(buyT))+'s';if(buyT<=0)endBuy()}
  if(isHost&&!buy)ubots(dt);
  bots.forEach(b=>{b.m.position.set(b.x,b.y||0,b.z);b.m.rotation.y=b.ry;b.m.visible=b.hp>0});
  if(ph!=1)updRemotes();
  acc+=dt;if(acc>.05){acc=0;net();renderKF()}
  if(isHost&&!buy){trackKills();chk();svTick()}
  if(me.hp>0&&!buy&&ph==0)recSnap(dt);
  if(!deathTick(dt)){cam.position.set(me.x,camH+(me.y||0),me.z);cam.rotation.set(pitch,yaw,0)}
  gun.visible=ph!=1&&!scoped&&!dth;
  if(ph==1){cam.position.set(0,1.4,26.5);cam.rotation.set(-.05,0,0);if(pv)pv.rotation.y=Math.sin(now*.8)*.7}
  flash=Math.max(0,flash-dt);$('fl').style.opacity=flash;
  $('hp').textContent='❤ '+Math.max(0,Math.round(me.hp))+(inv.armor?' 🛡':'')+' · '+wp().n+(wp().knife?'':' '+(rl>0?'🔄':WA().m+'/'+WA().r))+(!touch&&inv.gl?' 💣'+inv.gl:'')+(!touch&&inv.sm?' 💨'+inv.sm:'')+(me.pr?' 🧎':'')+(me.sl?' 🛷':'');
  $('bl').textContent=(myTeam?'You: 🔴':'You: 🔵')+'  |  🔵 '+alive(0)+' vs 🔴 '+alive(1);
  $('dd').textContent='';
 }else{cam.position.set(0,12,0);cam.rotation.set(-.4,now*.2,0)}
 ren.render(scene,cam);
}
loadMap(0);requestAnimationFrame(loop);
