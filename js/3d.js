/* 6/B RUN · self-contained WebGL runner mode (procedural meshes + animation). */
(() => {
  'use strict';
  const wrap = document.getElementById('wrap');
  if (!wrap) return;
  const prefKey = 'sixb_view3d';
  let enabled = false;
  try { enabled = localStorage.getItem(prefKey) === '1'; } catch (_) {}

  const choice = document.createElement('button');
  choice.id = 'view3dToggle'; choice.className = 'mode-chip';
  choice.type = 'button';
  const menuBottom = document.querySelector('.menu-bottom');
  const modeChip = document.getElementById('modeChip');
  if (menuBottom && modeChip) modeChip.insertAdjacentElement('afterend', choice);
  function paintChoice() {
    choice.textContent = enabled ? 'GÖRÜNÜM: 3D ✓' : 'GÖRÜNÜM: 2D';
    choice.classList.toggle('view3d-on', enabled);
  }
  paintChoice();
  choice.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(prefKey, enabled ? '1' : '0'); } catch (_) {}
    paintChoice();
  });

  const canvas = document.createElement('canvas');
  canvas.id = 'poci3dCanvas';
  const style = document.createElement('style');
  style.textContent = `
    #poci3dCanvas{position:absolute;inset:0;width:100%;height:100%;display:none;z-index:5;touch-action:none}
    #wrap.poci3d-running #poci3dCanvas{display:block}
    #wrap.poci3d-running>#c{visibility:hidden}
    #poci3dHud{position:absolute;inset:0;z-index:25;display:none;pointer-events:none;color:#fff}
    #wrap.poci3d-running #poci3dHud{display:block}
    #poci3dHud .p3top{position:absolute;top:2.5%;left:4%;right:4%;display:flex;justify-content:space-between;align-items:center}
    #poci3dHud .p3pill{background:#08142ed9;border:1px solid #ffffff30;border-radius:999px;padding:.55em .9em;font-size:clamp(12px,2.6cqh,22px);text-shadow:0 2px 3px #000}
    #poci3dHud .p3pause{pointer-events:auto;border:1px solid #ffd23f99;background:#101d3dea;color:#ffd23f;border-radius:50%;width:2.7em;height:2.7em;font-size:clamp(13px,2.8cqh,23px);font-weight:900}
    #poci3dHud .p3controls{position:absolute;left:5%;right:5%;bottom:2.4%;display:flex;justify-content:space-between;gap:2%;pointer-events:auto}
    #poci3dHud .p3controls button{touch-action:none;flex:1;height:7.2cqh;min-height:40px;border-radius:16px;border:2px solid #8da8ff99;background:#0c1b42b8;color:white;font:900 clamp(12px,2.5cqh,20px) Arial,sans-serif;letter-spacing:.04em}
    #poci3dHud .p3controls button:nth-child(2){border-color:#ffd23f;background:#bd8200aa;color:#fff5cd}
    #poci3dCard{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#050914aa;pointer-events:auto}
    #poci3dCard[hidden]{display:none}
    #poci3dCard .p3panel{width:80%;padding:7% 6%;border-radius:25px;text-align:center;background:linear-gradient(160deg,#172859f5,#091128f5);border:2px solid #ffd23f;box-shadow:0 12px 45px #000b}
    #poci3dCard h2{font-size:clamp(24px,5.5cqh,48px);color:#ffd23f;margin:0 0 .4em}
    #poci3dCard p{font-size:clamp(15px,3cqh,26px);color:#dbe5ff;margin:0 0 1.2em}
    #poci3dCard button{display:block;width:100%;margin:.65em auto 0;padding:.8em;border:0;border-radius:999px;background:linear-gradient(#ffd84a,#f0a800);color:#141d3a;font:900 clamp(15px,3.3cqh,28px) Arial,sans-serif}
    #poci3dCard button.secondary{background:linear-gradient(#2b4bb0,#16265e);color:#fff;border:1px solid #6488ff}
    .view3d-on{color:#8dffb0!important;border-color:#66df91!important}
  `;
  document.head.appendChild(style);
  wrap.appendChild(canvas);
  const hud = document.createElement('div'); hud.id = 'poci3dHud';
  hud.innerHTML = `<div class="p3top"><span class="p3pill" id="p3distance">0 m</span><button class="p3pause" id="p3pause" aria-label="Duraklat">Ⅱ</button><span class="p3pill">6/B&nbsp; <b id="p3coins">0</b></span></div>
    <div class="p3controls"><button data-p3="left">SOL</button><button data-p3="jump">ZIPLA</button><button data-p3="slide">KAY</button><button data-p3="right">SAĞ</button></div>
    <div id="poci3dCard" hidden><div class="p3panel" id="p3panel"></div></div>`;
  wrap.appendChild(hud);

  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { choice.disabled = true; choice.title = 'Bu tarayıcı WebGL desteği sunmuyor'; return; }
  const vsrc = `attribute vec3 aPos;attribute vec3 aNormal;uniform mat4 uMvp;uniform mat4 uModel;varying vec3 vN;varying vec3 vP;void main(){vec4 w=uModel*vec4(aPos,1.0);vP=w.xyz;vN=mat3(uModel)*aNormal;gl_Position=uMvp*vec4(aPos,1.0);}`;
  const fsrc = `precision mediump float;uniform vec3 uColor;varying vec3 vN;varying vec3 vP;void main(){vec3 n=normalize(vN);vec3 l=normalize(vec3(-.38,.82,.42));float d=max(dot(n,l),0.0);float hemi=.34+.58*d;float fog=clamp((length(vP.xz)-24.0)/42.0,0.0,.55);vec3 c=uColor*hemi;c=mix(c,vec3(.035,.055,.105),fog);gl_FragColor=vec4(c,1.0);}`;
  function shader(type, src) { const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s; }
  const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vsrc));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fsrc));gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc={pos:gl.getAttribLocation(prog,'aPos'),normal:gl.getAttribLocation(prog,'aNormal'),mvp:gl.getUniformLocation(prog,'uMvp'),model:gl.getUniformLocation(prog,'uModel'),color:gl.getUniformLocation(prog,'uColor')};
  function makeMesh(vertices,indices,normals){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);const n=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),gl.STATIC_DRAW);const e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);return {b,n,e,count:indices.length};}
  function cube(){const p=[],n=[],ix=[];const q=[[-1,-1,1,0,0,1],[1,-1,1,0,0,1],[1,1,1,0,0,1],[-1,1,1,0,0,1],[1,-1,-1,0,0,-1],[-1,-1,-1,0,0,-1],[-1,1,-1,0,0,-1],[1,1,-1,0,0,-1],[-1,-1,-1,-1,0,0],[-1,-1,1,-1,0,0],[-1,1,1,-1,0,0],[-1,1,-1,-1,0,0],[1,-1,1,1,0,0],[1,-1,-1,1,0,0],[1,1,-1,1,0,0],[1,1,1,1,0,0],[-1,1,1,0,1,0],[1,1,1,0,1,0],[1,1,-1,0,1,0],[-1,1,-1,0,1,0],[-1,-1,-1,0,-1,0],[1,-1,-1,0,-1,0],[1,-1,1,0,-1,0],[-1,-1,1,0,-1,0]];for(const a of q){p.push(...a.slice(0,3));n.push(...a.slice(3));}for(let f=0;f<6;f++){let k=f*4;ix.push(k,k+1,k+2,k,k+2,k+3)}return makeMesh(p,ix,n);}
  function sphere(rows=10,cols=14){const p=[],n=[],ix=[];for(let y=0;y<=rows;y++){const v=y/rows,phi=v*Math.PI;for(let x=0;x<=cols;x++){const u=x/cols,th=u*Math.PI*2;const a=Math.sin(phi)*Math.cos(th),b=Math.cos(phi),c=Math.sin(phi)*Math.sin(th);p.push(a,b,c);n.push(a,b,c);}}for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let a=y*(cols+1)+x,b=a+cols+1;ix.push(a,a+1,b,a+1,b+1,b)}return makeMesh(p,ix,n);}
  function cyl(rows=12){const p=[],n=[],ix=[];for(let y=0;y<2;y++)for(let i=0;i<=rows;i++){const t=i/rows*Math.PI*2,x=Math.cos(t),z=Math.sin(t);p.push(x,y?1:-1,z);n.push(x,0,z)}for(let i=0;i<rows;i++){let a=i,b=i+rows+1;ix.push(a,b,a+1,a+1,b,b+1)}return makeMesh(p,ix,n);}
  const meshes={cube:cube(),sphere:sphere(),cyl:cyl()};
  const id=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
  function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far),m=new Float32Array(16);m[0]=f/aspect;m[5]=f;m[10]=(far+near)*nf;m[11]=-1;m[14]=2*far*near*nf;return m;}
  function lookAt(eye,at,up){let z=norm(sub(eye,at)),x=norm(cross(up,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
  function sub(a,b){return a.map((v,i)=>v-b[i]);}function dot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0);}function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}function norm(a){const l=Math.hypot(...a)||1;return a.map(v=>v/l);}
  function tr(x,y,z){const m=id();m[12]=x;m[13]=y;m[14]=z;return m;}function sc(x,y,z){const m=id();m[0]=x;m[5]=y;m[10]=z;return m;}function ry(a){const m=id(),c=Math.cos(a),s=Math.sin(a);m[0]=c;m[2]=-s;m[8]=s;m[10]=c;return m;}function rx(a){const m=id(),c=Math.cos(a),s=Math.sin(a);m[5]=c;m[6]=s;m[9]=-s;m[10]=c;return m;}
  function draw(mesh,pos,size,color,rot=0,tilt=0){const model=mul(mul(mul(tr(pos[0],pos[1],pos[2]),ry(rot)),rx(tilt)),sc(size[0],size[1],size[2]));gl.uniformMatrix4fv(loc.model,false,model);gl.uniformMatrix4fv(loc.mvp,false,mul(vp,model));gl.uniform3fv(loc.color,color);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.n);gl.enableVertexAttribArray(loc.normal);gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.e);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);}
  const C={navy:[.06,.10,.22],blue:[.12,.28,.68],gold:[1,.72,.06],white:[.9,.91,.94],skin:[.78,.48,.32],hair:[.11,.075,.07],shirt:[.02,.63,.13],red:[.52,.045,.06],red2:[.3,.025,.04],floor:[.20,.24,.31],wall:[.12,.17,.27],dark:[.045,.06,.10],orange:[1,.31,.045],green:[.09,.55,.2]};
  let vp=id(),state=null,last=performance.now(),phase=0,sceneDistance=0;
  function ell(p,s,c,r=0){draw(meshes.sphere,p,s,c,r);}function box(p,s,c,r=0){draw(meshes.cube,p,s,c,r);}function rod(a,b,r,c){const mid=a.map((v,i)=>(v+b[i])/2),d=sub(b,a),len=Math.hypot(...d),yaw=Math.atan2(d[0],d[2]),tilt=Math.atan2(Math.hypot(d[0],d[2]),d[1]);
    // Y-oriented capsule made from a slim shaft and spherical joints.
    draw(meshes.cyl,mid,[r,len*.5,r],c,yaw,tilt);draw(meshes.sphere,mid,[r,len*.53,r],c,yaw,tilt);ell(a,[r,r,r],c);ell(b,[r,r,r],c);}
  function actor(x,z,now,hero=false){const bob=hero?Math.abs(Math.sin(phase*2))*.09:Math.sin(now*3+x)*.035;const hip=hero?0:0, base=bob+(hero?state.jumpY:0);
    // Blue 6/B runner with a bright green shirt, head, hair and readable face.
    const skin=hero?C.skin:[.72,.40,.29];const shirt=hero?C.shirt:C.red;const legSwing=hero?Math.sin(phase)*.30:Math.sin(now*2.4+x)*.10,armSwing=-legSwing*1.15;
    ell([x,1.02+base,z],[.29,.37,.20],shirt);box([x,.82+base,z-.015],[.48,.13,.38],hero?C.blue:C.navy);
    for(const s of [-1,1]){const hx=x+s*.13;rod([hx,.83+base,z],[hx+s*legSwing*.42,.43+base,z+legSwing*.16],.09,hero?C.blue:C.dark);rod([hx+s*legSwing*.42,.43+base,z+legSwing*.16],[hx+s*legSwing,.09+base,z+legSwing*.28],.075,hero?C.blue:C.dark);ell([hx+s*legSwing,.08+base,z+legSwing*.28+.06],[.12,.075,.20],C.dark);
      const sx=x+s*.21;rod([sx,1.24+base,z],[sx+s*armSwing*.35,1.0+base,z-.01],.07,shirt);rod([sx+s*armSwing*.35,1.0+base,z-.01],[x-s*.02,1.02+base,z-.14],.055,skin);}
    ell([x,1.62+base,z],[.245,.29,.22],skin);ell([x,1.83+base,z-.01],[.245,.12,.23],C.hair);
    ell([x,1.67+base,z-.205],[.16,.08,.026],skin);for(const s of [-1,1])ell([x+s*.075,1.67+base,z-.27],[.024,.026,.018],C.dark);
    ell([x,1.55+base,z-.198],[.032,.018,.012],C.red);
  }
  function environment(time){box([0,-.28,-25],[3.35,.25,45],C.floor);box([-3.55,1.9,-24],[.22,2.2,44],C.wall);box([3.55,1.9,-24],[.22,2.2,44],C.wall);box([0,3.95,-24],[3.7,.18,44],C.dark);
    // classroom lockers stream past the player and make the depth easy to read
    for(let i=0;i<10;i++){const z=2-((i*5.4+time*11)%54);for(const s of [-1,1]){const x=s*3.24;box([x,1.35,z],[.25,1.1,2.35],i%2?C.red:C.red2);box([x-s*.14,1.38,z],[.025,.82,1.82],C.red);box([x-s*.115,1.4,z],[.025,.08,1.58],C.red2);ell([x-s*.12,1.35,z-.65],[.035,.04,.04],C.gold);}}
    for(const z of [-6,-18,-30,-42]){box([-1.1,.015,z],[.035,.01,5],C.white);box([1.1,.015,z],[.035,.01,5],C.white);}
  }
  function paintRunner(now){const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.6),W=Math.max(1,Math.floor(w*dpr)),H=Math.max(1,Math.floor(h*dpr));if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(.035,.055,.105,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const x=state.lane*1.55;const eye=[x*.32,3.6,7.1],at=[x*.12,1.0,-8];vp=mul(perspective(Math.PI/3.1,W/H,.1,100),lookAt(eye,at,[0,1,0]));
    environment(state.distance);
    // distant classroom door and overhead light panels
    for(let i=0;i<5;i++){let z=-18-i*12;box([0,3.72,z],[.48,.055,1.4],[.72,.79,.95]);}
    const lx=state.lane*1.55;actor(lx,0,now,true);
    for(const o of state.objects){if(o.z>3||o.z< -55)continue;const ox=o.lane*1.55,z=o.z;if(o.kind==='coin'){ell([ox,.72+Math.sin(now*5+o.seed)*.08,z],[.27,.27,.09],C.gold,now*2);ell([ox,.72+Math.sin(now*5+o.seed)*.08,z-.10],[.12,.12,.025],C.orange,now*2);}else if(o.kind==='cone'){draw(meshes.cyl,[ox,.38,z],[.27,.40,.27],C.orange);box([ox,.08,z],[.37,.09,.37],C.white);}else if(o.kind==='barrier'){box([ox,.55,z],[.64,.55,.4],C.gold);box([ox,.56,z-.22],[.62,.2,.04],C.red);}else if(o.kind==='locker'){box([ox,.82,z],[.62,.82,.48],C.red);ell([ox+.21,.82,z-.26],[.035,.05,.03],C.gold);}else if(o.kind==='low'){box([ox,.35,z],[.72,.34,.55],C.blue);box([ox,.56,z],[.72,.07,.55],C.gold);}else{actor(ox,z,now,false);}}
  }
  function resize(){const r=wrap.getBoundingClientRect();canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';}
  const card=document.getElementById('poci3dCard'),panel=document.getElementById('p3panel');
  function showCard(title,body,buttons){panel.innerHTML=`<h2>${title}</h2><p>${body}</p>`+buttons.map((b,i)=>`<button class="${i?'secondary':''}" data-card="${b.id}">${b.label}</button>`).join('');card.hidden=false;panel.querySelectorAll('[data-card]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.card==='resume'){state.paused=false;card.hidden=true;}else if(b.dataset.card==='restart')start();else home();}));}
  function syncHud(){document.getElementById('p3distance').textContent=Math.floor(state.distance)+' m';document.getElementById('p3coins').textContent=state.coins;const dist=document.getElementById('dist'),cn=document.getElementById('cn');if(dist)dist.textContent=Math.floor(state.distance)+' m';if(cn)cn.textContent=state.coins;}
  function start(){state={lane:0,distance:0,coins:0,objects:[],speed:12,spawn:0,jumpY:0,jumpV:0,slide:0,paused:false,dead:false};sceneDistance=0;phase=0;card.hidden=true;wrap.classList.add('poci3d-running');document.getElementById('splash')?.classList.add('out');document.getElementById('menu')?.classList.remove('on');document.getElementById('over')?.classList.remove('on');document.getElementById('hud')?.classList.add('on');const touch=document.getElementById('touch');if(touch)touch.style.display='none';last=performance.now();}
  function home(){state=null;card.hidden=true;wrap.classList.remove('poci3d-running');document.getElementById('hud')?.classList.remove('on');document.getElementById('menu')?.classList.add('on');document.getElementById('over')?.classList.remove('on');}
  function end(){state.dead=true;const best=Number(localStorage.getItem('sixb_3dbest')||0);const score=Math.floor(state.distance);if(score>best)localStorage.setItem('sixb_3dbest',String(score));try{const p=JSON.parse(localStorage.getItem('sixb_prof')||'{}');p.wallet=(p.wallet||0)+state.coins;localStorage.setItem('sixb_prof',JSON.stringify(p));}catch(_){}showCard('YAKALANDIN!',`${score} metre koştun · ${state.coins} tane 6/B topladın`,[{id:'restart',label:'TEKRAR OYNA'},{id:'home',label:'ANA MENÜ'}]);}
  function act(which){if(!state||state.dead||state.paused)return;if(which==='left')state.lane=Math.max(-1,state.lane-1);if(which==='right')state.lane=Math.min(1,state.lane+1);if(which==='jump'&&state.jumpY===0&&!state.slide)state.jumpV=7.5;if(which==='slide')state.slide=.62;}
  function spawn(){const lane=Math.floor(Math.random()*3)-1,roll=Math.random();if(roll<.44){for(let i=0;i<4;i++)state.objects.push({kind:'coin',lane,z:-38-i*1.35,seed:Math.random()*10});return;}const kind=roll<.62?'cone':roll<.78?'barrier':roll<.9?'low':roll<.97?'locker':'runner';state.objects.push({kind,lane,z:-38,seed:Math.random()*10});}
  function tick(now){requestAnimationFrame(tick);resize();if(!state||!wrap.classList.contains('poci3d-running'))return;const dt=Math.min(.04,(now-last)/1000||0);last=now;if(!state.paused&&!state.dead){state.distance+=state.speed*dt;state.speed=Math.min(20,12+state.distance*.006);phase+=dt*state.speed*1.4;state.slide=Math.max(0,state.slide-dt);if(state.jumpV){state.jumpY=Math.max(0,state.jumpY+state.jumpV*dt);state.jumpV-=19*dt;if(state.jumpY===0)state.jumpV=0;}state.spawn-=dt;if(state.spawn<=0){spawn();state.spawn=.92+Math.random()*.52;}for(let i=state.objects.length-1;i>=0;i--){const o=state.objects[i];o.z+=state.speed*dt;if(o.kind==='coin'&&o.z>-.35&&o.z<.5&&o.lane===state.lane){state.coins++;state.objects.splice(i,1);continue;}if(o.kind!=='coin'&&o.z>-.15&&o.z<.42&&o.lane===state.lane){const safe=(o.kind==='low'&&state.jumpY>.58)||((o.kind==='barrier'||o.kind==='runner')&&state.slide>.2);if(!safe){syncHud();end();break;}}if(o.z>2.2)state.objects.splice(i,1);}syncHud();}paintRunner(now/1000);}
  requestAnimationFrame(tick);
  window.addEventListener('keydown',e=>{if(!state||!wrap.classList.contains('poci3d-running'))return;const map={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',ArrowDown:'slide',KeyS:'slide'};if(map[e.code]){e.preventDefault();act(map[e.code]);}if(e.code==='Escape'&&!state.dead){state.paused=!state.paused;state.paused?showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]):(card.hidden=true);}},true);
  document.getElementById('p3pause').addEventListener('click',()=>{if(!state||state.dead)return;state.paused=true;showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]);});
  hud.querySelectorAll('[data-p3]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();act(b.dataset.p3);});});
  let pointer=null;canvas.addEventListener('pointerdown',e=>{pointer=[e.clientX,e.clientY];});canvas.addEventListener('pointerup',e=>{if(!pointer)return;const dx=e.clientX-pointer[0],dy=e.clientY-pointer[1];pointer=null;if(Math.abs(dx)>24)act(dx<0?'left':'right');else if(Math.abs(dy)>24)act(dy<0?'jump':'slide');});
  function intercept(id,fn){const el=document.getElementById(id);if(el)el.addEventListener('click',e=>{if(!enabled)return;e.preventDefault();e.stopImmediatePropagation();fn();},true);}
  intercept('play',start);intercept('again',start);intercept('home',home);intercept('pause',()=>{if(!state||state.dead)return;state.paused=true;showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]);});
})();
