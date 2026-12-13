/* 6/B RUN 3D mode. The playable character, school hall, and obstacles are
   authored Blender GLB assets; this module loads and animates those assets. */
(() => {
  'use strict';
  const wrap=document.getElementById('wrap');
  const prefKey='sixb_view3d';
  let enabled=false;
  try{enabled=localStorage.getItem(prefKey)==='1';}catch(_){}

  const playerCanvas=document.createElement('canvas');playerCanvas.id='poci3dCanvas';
  const uiStyle=document.createElement('style');
  uiStyle.textContent=`
    #poci3dCanvas{position:absolute;inset:0;width:100%;height:100%;display:none;z-index:5;touch-action:none}
    #wrap.poci3d-running #poci3dCanvas{display:block} #wrap.poci3d-running>#c{visibility:hidden}
    #poci3dHud{position:absolute;inset:0;z-index:25;display:none;pointer-events:none;color:white}
    #wrap.poci3d-running #poci3dHud{display:block}
    #poci3dHud .p3top{position:absolute;top:2.5%;left:4%;right:4%;display:flex;justify-content:space-between;align-items:center}
    #poci3dHud .p3pill{background:#08142ed9;border:1px solid #ffffff30;border-radius:999px;padding:.55em .9em;font-size:clamp(12px,2.6cqh,22px);text-shadow:0 2px 3px #000}
    #poci3dHud .p3pause{pointer-events:auto;border:1px solid #ffd23f99;background:#101d3dea;color:#ffd23f;border-radius:50%;width:2.7em;height:2.7em;font-size:clamp(13px,2.8cqh,23px);font-weight:900}
    #poci3dHud .p3controls{position:absolute;left:5%;right:5%;bottom:2.4%;display:flex;justify-content:space-between;gap:2%;pointer-events:auto}
    #poci3dHud .p3controls button{touch-action:none;flex:1;height:7.2cqh;min-height:40px;border-radius:16px;border:2px solid #8da8ff99;background:#0c1b42b8;color:white;font:900 clamp(12px,2.5cqh,20px) Arial,sans-serif;letter-spacing:.04em}
    #poci3dHud .p3controls button:nth-child(2){border-color:#ffd23f;background:#bd8200aa;color:#fff5cd}
    #poci3dCard{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#050914aa;pointer-events:auto}
    #poci3dCard[hidden]{display:none} #poci3dCard .p3panel{width:80%;padding:7% 6%;border-radius:25px;text-align:center;background:linear-gradient(160deg,#172859f5,#091128f5);border:2px solid #ffd23f;box-shadow:0 12px 45px #000b}
    #poci3dCard h2{font-size:clamp(24px,5.5cqh,48px);color:#ffd23f;margin:0 0 .4em}
    #poci3dCard p{font-size:clamp(15px,3cqh,26px);color:#dbe5ff;margin:0 0 1.2em}
    #poci3dCard button{display:block;width:100%;margin:.65em auto 0;padding:.8em;border:0;border-radius:999px;background:linear-gradient(#ffd84a,#f0a800);color:#141d3a;font:900 clamp(15px,3.3cqh,28px) Arial,sans-serif}
    #poci3dCard button.secondary{background:linear-gradient(#2b4bb0,#16265e);color:white;border:1px solid #6488ff}
    #view3dToggle.view3d-on{color:#8dffb0!important;border-color:#66df91!important}`;
  document.head.appendChild(uiStyle);wrap.appendChild(playerCanvas);
  const hud=document.createElement('div');hud.id='poci3dHud';hud.innerHTML=`
    <div class="p3top"><span class="p3pill" id="p3distance">0 m</span><button class="p3pause" id="p3pause" aria-label="Duraklat">Ⅱ</button><span class="p3pill">6/B&nbsp; <b id="p3coins">0</b></span></div>
    <div class="p3controls"><button data-p3="left">SOL</button><button data-p3="jump">ZIPLA</button><button data-p3="slide">KAY</button><button data-p3="right">SAĞ</button></div>
    <div id="poci3dCard" hidden><div class="p3panel" id="p3panel"></div></div>`;
  wrap.appendChild(hud);

  let THREE=null,GLTFLoader=null,renderer=null,scene=null,camera=null,runner=null,mixer=null,runAction=null;
  let hallSegments=[],props={},readyPromise=null,state=null,phase=0,last=performance.now(),pointer=null;
  const card=document.getElementById('poci3dCard'),panel=document.getElementById('p3panel');
  function updateButton(){const button=document.getElementById('view3dToggle');if(!button)return;const label=enabled?'3D KOŞU: AÇIK':'3D KOŞU: KAPALI';if(button.textContent!==label)button.textContent=label;button.classList.toggle('view3d-on',enabled);}
  updateButton();
  const settingsObserver=new MutationObserver(updateButton);
  settingsObserver.observe(document.body,{childList:true,subtree:true});

  async function ensureAssets(){
    if(readyPromise)return readyPromise;
    readyPromise=(async()=>{
      try{
        const [three,loaderMod]=await Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js')]);
        THREE=three;GLTFLoader=loaderMod.GLTFLoader;
        renderer=new THREE.WebGLRenderer({canvas:playerCanvas,antialias:true,alpha:false,powerPreference:'high-performance'});
        renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;
        renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
        scene=new THREE.Scene();scene.background=new THREE.Color(0x252b39);scene.fog=new THREE.Fog(0x252b39,35,78);
        camera=new THREE.PerspectiveCamera(52,1,.1,110);
        scene.add(new THREE.HemisphereLight(0xcadfff,0x35303a,2.0));
        const key=new THREE.DirectionalLight(0xffe4c1,3.0);key.position.set(-4,9,5);scene.add(key);
        const fill=new THREE.DirectionalLight(0xb6ccff,1.25);fill.position.set(5,4,-8);scene.add(fill);
        const loader=new GLTFLoader();
        const [runnerGltf,hallGltf,propGltf]=await Promise.all([
          loader.loadAsync('./assets/models/runner.glb'),loader.loadAsync('./assets/models/school_hall.glb'),loader.loadAsync('./assets/models/school_props.glb')
        ]);
        runner=runnerGltf.scene;runner.name='Authored school runner';runner.scale.setScalar(1.0);runner.rotation.y=Math.PI;
        runner.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
        scene.add(runner);
        mixer=new THREE.AnimationMixer(runner);
        const clip=runnerGltf.animations.find(a=>/sprint|run/i.test(a.name))||runnerGltf.animations[0];
        if(clip){runAction=mixer.clipAction(clip);runAction.setLoop(THREE.LoopRepeat,Infinity);runAction.play();}
        const sourceHall=hallGltf.scene;sourceHall.updateMatrixWorld(true);
        for(let i=0;i<4;i++){const segment=sourceHall.clone(true);segment.position.z=-i*24;scene.add(segment);hallSegments.push(segment);}
        const sourceProps=propGltf.scene;sourceProps.updateMatrixWorld(true);
        const makeGroup=(match)=>{const g=new THREE.Group();sourceProps.traverse(o=>{if(o.isMesh&&match(o.name)){const c=o.clone();c.matrixAutoUpdate=false;c.matrix.copy(o.matrixWorld);c.matrix.decompose(c.position,c.quaternion,c.scale);c.matrixAutoUpdate=true;g.add(c);}});return g;};
        props.locker=makeGroup(n=>n.startsWith('Locker_'));
        props.cone=makeGroup(n=>n.startsWith('Traffic_Cone')||n.startsWith('Cone_'));
        props.bench=makeGroup(n=>n.startsWith('Bench_'));
        props.overhead=makeGroup(n=>n.startsWith('Overhead_'));
        props.coin=makeGroup(n=>n.startsWith('Coin_6B'));
        props.door=makeGroup(n=>n.startsWith('Door_'));
        if(!props.locker.children.length||!props.cone.children.length||!props.bench.children.length||!props.coin.children.length)throw Error('GLB prop meshes were not found');
        resize();return true;
      }catch(err){readyPromise=null;console.error('3D GLB loading failed',err);throw err;}
    })();
    return readyPromise;
  }

  async function selectView(){
    enabled=!enabled;try{localStorage.setItem(prefKey,enabled?'1':'0');}catch(_){}updateButton();
    if(enabled){const button=document.getElementById('view3dToggle');if(button){button.disabled=true;button.textContent='3D MODELLER YÜKLENİYOR…';}try{await ensureAssets();}catch(_){enabled=false;try{localStorage.setItem(prefKey,'0');}catch(__){}showCard('3D AÇILAMADI','Model dosyaları yüklenemedi. İnternet bağlantısını kontrol et.',[{id:'home',label:'ANA MENÜ'}]);wrap.classList.add('poci3d-running');}finally{const current=document.getElementById('view3dToggle');if(current)current.disabled=false;updateButton();}}
  }
  document.addEventListener('click',e=>{const button=e.target.closest?.('#view3dToggle');if(!button)return;e.preventDefault();e.stopImmediatePropagation();selectView();},true);

  function showCard(title,body,buttons){panel.innerHTML=`<h2>${title}</h2><p>${body}</p>`+buttons.map((b,i)=>`<button class="${i?'secondary':''}" data-card="${b.id}">${b.label}</button>`).join('');card.hidden=false;panel.querySelectorAll('[data-card]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.card==='resume'){state.paused=false;card.hidden=true;}else if(b.dataset.card==='restart')start();else home();}));}
  function syncHud(){const d=Math.floor(state.distance);document.getElementById('p3distance').textContent=d+' m';document.getElementById('p3coins').textContent=state.coins;const dist=document.getElementById('dist'),cn=document.getElementById('cn');if(dist)dist.textContent=d+' m';if(cn)cn.textContent=state.coins;}
  async function start(){try{await ensureAssets();}catch(_){return;}for(const o of state?.objects||[])scene.remove(o);state={lane:0,distance:0,coins:0,objects:[],speed:11.5,spawn:0,jumpY:0,jumpV:0,slide:0,paused:false,dead:false};phase=0;card.hidden=true;runner.position.set(0,0,0);runner.scale.setScalar(1);runner.rotation.y=Math.PI;runner.visible=true;for(let i=0;i<hallSegments.length;i++)hallSegments[i].position.z=-i*24;runAction?.reset().play();wrap.classList.add('poci3d-running');document.getElementById('splash')?.classList.add('out');document.getElementById('menu')?.classList.remove('on');document.getElementById('over')?.classList.remove('on');document.getElementById('hud')?.classList.add('on');const touch=document.getElementById('touch');if(touch)touch.style.display='none';last=performance.now();}
  function home(){for(const o of state?.objects||[])scene?.remove(o);state=null;card.hidden=true;wrap.classList.remove('poci3d-running');if(runner)runner.visible=false;document.getElementById('hud')?.classList.remove('on');document.getElementById('menu')?.classList.add('on');document.getElementById('over')?.classList.remove('on');}
  function end(){state.dead=true;const score=Math.floor(state.distance);const best=Number(localStorage.getItem('sixb_3dbest')||0);if(score>best)localStorage.setItem('sixb_3dbest',String(score));try{const p=JSON.parse(localStorage.getItem('sixb_prof')||'{}');p.wallet=(p.wallet||0)+state.coins;localStorage.setItem('sixb_prof',JSON.stringify(p));}catch(_){}showCard('YAKALANDIN!',`${score} metre koştun · ${state.coins} tane 6/B topladın`,[{id:'restart',label:'TEKRAR OYNA'},{id:'home',label:'ANA MENÜ'}]);}
  function act(move){if(!state||state.dead||state.paused)return;if(move==='left')state.lane=Math.max(-1,state.lane-1);if(move==='right')state.lane=Math.min(1,state.lane+1);if(move==='jump'&&state.jumpY===0&&!state.slide)state.jumpV=7.6;if(move==='slide')state.slide=.62;}
  function spawn(){const lane=Math.floor(Math.random()*3)-1,r=Math.random();if(r<.45){for(let i=0;i<4;i++){const mesh=props.coin.clone(true);mesh.position.set(lane*1.55,1.05,-35-i*1.4);mesh.scale.setScalar(.72);mesh.userData={kind:'coin',lane,seed:Math.random()*8};scene.add(mesh);state.objects.push(mesh);}return;}const kind=r<.60?'cone':r<.74?'bench':r<.88?'locker':'overhead';const mesh=props[kind].clone(true);mesh.position.set(lane*1.55,0,-35);mesh.scale.setScalar(kind==='locker'?.92:kind==='bench'?.95:kind==='overhead'?.92:1.08);mesh.userData={kind,lane};scene.add(mesh);state.objects.push(mesh);}
  function resize(){if(!renderer||!camera)return;const r=wrap.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
  window.addEventListener('resize',resize,{passive:true});
  function frame(now){requestAnimationFrame(frame);if(!state||!wrap.classList.contains('poci3d-running')||!renderer)return;const dt=Math.min(.045,(now-last)/1000||0);last=now;
    if(!state.paused&&!state.dead){state.distance+=state.speed*dt;state.speed=Math.min(19,11.5+state.distance*.006);phase+=dt*state.speed*1.25;state.slide=Math.max(0,state.slide-dt);if(state.jumpV){state.jumpY=Math.max(0,state.jumpY+state.jumpV*dt);state.jumpV-=19*dt;if(state.jumpY===0)state.jumpV=0;}if(mixer)mixer.update(dt*1.55);const px=state.lane*1.55;runner.position.x=px;runner.position.y=state.jumpY;runner.scale.set(1,state.slide ? .62 : 1,1);
      camera.position.set(px*.28,3.15,6.1);camera.lookAt(px*.14,1.0,-8.4);
      for(const s of hallSegments){s.position.z+=state.speed*dt;if(s.position.z>24)s.position.z-=96;}
      state.spawn-=dt;if(state.spawn<=0){spawn();state.spawn=.95+Math.random()*.5;}
      for(let i=state.objects.length-1;i>=0;i--){const o=state.objects[i];o.position.z+=state.speed*dt;if(o.userData.kind==='coin'){o.rotation.y+=dt*2.6;o.position.y=1.05+Math.sin(now*.004+o.userData.seed)*.09;if(o.position.z>-.55&&o.position.z<.48&&o.userData.lane===state.lane){scene.remove(o);state.objects.splice(i,1);state.coins++;continue;}}else if(o.position.z>-.25&&o.position.z<.48&&o.userData.lane===state.lane){const k=o.userData.kind;const safe=(k==='cone'||k==='bench')&&state.jumpY>.5||k==='overhead'&&state.slide>.2;if(!safe){end();break;}}if(o.position.z>3){scene.remove(o);state.objects.splice(i,1);}}
      syncHud();
    }else if(mixer&&!state.dead)mixer.update(0);
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);

  window.addEventListener('keydown',e=>{if(!state||!wrap.classList.contains('poci3d-running'))return;const map={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',ArrowDown:'slide',KeyS:'slide'};if(map[e.code]){e.preventDefault();act(map[e.code]);}if(e.code==='Escape'&&!state.dead){state.paused=!state.paused;state.paused?showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]):(card.hidden=true);}},true);
  document.getElementById('p3pause').addEventListener('click',()=>{if(!state||state.dead)return;state.paused=true;showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]);});
  hud.querySelectorAll('[data-p3]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();act(b.dataset.p3);}));
  playerCanvas.addEventListener('pointerdown',e=>{pointer=[e.clientX,e.clientY];});
  playerCanvas.addEventListener('pointerup',e=>{if(!pointer)return;const dx=e.clientX-pointer[0],dy=e.clientY-pointer[1];pointer=null;if(Math.abs(dx)>24)act(dx<0?'left':'right');else if(Math.abs(dy)>24)act(dy<0?'jump':'slide');});
  function intercept(id,fn){const el=document.getElementById(id);if(el)el.addEventListener('click',e=>{if(!enabled)return;e.preventDefault();e.stopImmediatePropagation();fn();},true);}
  intercept('play',start);intercept('again',start);intercept('home',home);intercept('pause',()=>{if(!state||state.dead)return;state.paused=true;showCard('DURAKLATILDI','Biraz soluklan.',[{id:'resume',label:'DEVAM'},{id:'home',label:'ANA MENÜ'}]);});
})();

