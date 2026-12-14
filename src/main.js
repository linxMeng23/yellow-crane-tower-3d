import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTower } from './tower.js';
import { createLandscape } from './landscape.js';
import { createLife } from './life.js';
import { createAtmosphere } from './atmosphere.js';
import { makeSky } from './sky.js';
import { createPeople } from './people.js';
import { filmPose,filmDuration } from './cinema.js';
import { presets, timeModes, nextView, flightPose } from './state.js';
import { views } from './content.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const container = $('#scene');
const status = $('#scene-status');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const reselect = $$('[data-view]');
const modeSelect = $$('[data-time]');
const tourButton = $('#tour');
const dialog = $('#about-dialog');
const filmDialog=$('#film-dialog');
const filmVideo=$('#film-video');
const captureMode=import.meta.env.DEV && new URLSearchParams(location.search).has('record');
let index = 0, mode = 'dawn', tour = false, tourAt = Infinity, flight, colorFlight;
let stopped = false, interactive = false, needsDraw = true;
let lastDraw = 0, paintInterval = 1000/45, lastShadow = -Infinity;
let scene, renderer, cam, controls, sun, hemi, sky, life, atmosphere, people, land, observer, frameID;
let cinemaStart=null,cinemaMode=null;
let opening=null, scenePaused=reduced.matches, motionTime=0, lastMotion=0;
function describe(i) {
  const value = views[i];
  $('#view-name').textContent = value.name;
  $('#view-description').textContent = value.description;
  reselect.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  document.documentElement.dataset.view = String(i);
}
function pose() {
  return { position: cam.position.toArray(), target: controls.target.toArray() };
}
function snap(p) {
  cam.position.fromArray(p.position);
  controls.target.fromArray(p.target);
  controls.update();
  needsDraw = true;
}
function selectView(i, animate = true) {
  if (i < 0 || i >= presets.length) return;
  opening = null;
  stopCinema();
  const previous = index;
  index = i;
  describe(i);
  if (!interactive) return;
  const dest = presets[i];
  if (!animate || reduced.matches) {
    flight = undefined;
    snap(dest);
  } else {
    flight = { from: pose(), dest, started: performance.now(), duration: 1900, overhead: i === 2 || previous === 2 };
  }
}
function applyTimeColors(c) {
  renderer.toneMappingExposure = c.exposure;
  scene.fog.color.set(c.fog);
  sky.material.uniforms.top.value.set(c.top);
  sky.material.uniforms.horizon.value.set(c.horizon);
  sky.material.uniforms.sunColor.value.set(c.sun);
  sun.color.set(c.sun);
  sun.position.fromArray(c.sunPos);
  sky.material.uniforms.sunDir.value.copy(sun.position).normalize();
  hemi.color.set(c.hemi);
  hemi.groundColor.set(c.ground);
  sun.intensity = c.intensity;
  hemi.intensity = c.fill;
  atmosphere?.light(c);
  const now=performance.now();
  if (renderer.shadowMap.enabled && (!colorFlight || now-lastShadow>180)) { renderer.shadowMap.needsUpdate=true;lastShadow=now; }
  needsDraw = true;
}
function mixWeather(a, b, e) {
  const out = {};
  for (const k of ['top','horizon','fog','sun','hemi','ground']) out[k] = new THREE.Color(a[k]).lerp(new THREE.Color(b[k]),e);
  for (const k of ['intensity','fill','exposure']) out[k] = THREE.MathUtils.lerp(a[k],b[k],e);
  out.sunPos = a.sunPos.map((x,i)=>THREE.MathUtils.lerp(x,b.sunPos[i],e));
  return out;
}
function selectTime(k) {
  if (!timeModes[k]) return;
  const before = colorFlight?.current ?? timeModes[mode];
  mode = k;
  document.documentElement.dataset.time = k;
  modeSelect.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.time === k)));
  if (!interactive) return;
  if (reduced.matches) { colorFlight = undefined;applyTimeColors(timeModes[k]); }
  else colorFlight = { a: before, b: timeModes[k], start: performance.now(), current: before };
}
function setTour(enabled) {
  if(enabled && cinemaStart!==null)selectView(index,false);
  tour = Boolean(enabled && interactive);
  tourButton.setAttribute('aria-pressed', String(tour));
  const label = tourButton.querySelector('[data-tour-label]');
  if (label) label.textContent = tour ? '暂停漫游' : '自动漫游';
  else tourButton.textContent = tour ? '暂停漫游' : '自动漫游';
  tourAt = tour ? performance.now() + 7200 : Infinity;
}
function hideStatus() {
  status.hidden = true;
}
function unavailable() {
  stopped = true;
  interactive = false;
  setTour(false);
  tourButton.disabled = true;
  container.classList.add('no-webgl');
  document.documentElement.classList.add('no-webgl');
  status.textContent = '3D 未能启动。仍可浏览四处景点的说明。';
  status.hidden = false;
}
function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h || !renderer) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, innerWidth < 720 ? 1.35 : 1.65));
  renderer.setSize(w,h,false);
  cam.aspect=w/h;
  // Widen on phones enough to fit the building, without excessive fisheye.
  cam.fov = w/h < .83 ? 57 : w/h < 1.14 ? 50 : 43;
  cam.updateProjectionMatrix();
  needsDraw = true;
}
function animateScene(t) {
  sky.material.uniforms.time.value=t;
  life.update(t,true);
  atmosphere.update(t,true);
  land?.userData.updateFoliage?.(t);
  people.update(t);
}
function drawCinema(t) {
  const shot=filmPose(t);
  if(cinemaMode!==shot.mode){applyTimeColors(timeModes[shot.mode]);cinemaMode=shot.mode;}
  renderer.toneMappingExposure=timeModes[shot.mode].exposure*Math.max(0,1-shot.fade);
  cam.position.fromArray(shot.position);
  cam.lookAt(...shot.target);
  sky.position.copy(cam.position);
  animateScene(t);
  renderer.render(scene,cam);
  return shot;
}
function stopCinema() {
  if(cinemaStart===null)return;
  cinemaStart=null;
  cinemaMode=null;
  document.documentElement.classList.remove('live-cinema');
  applyTimeColors(timeModes[mode]);
  describe(index);
}
function playRealTimeFilm() {
  if(!interactive)return;
  if(filmDialog.open)filmDialog.close();
  setTour(false);
  opening=null;flight=colorFlight=undefined;
  cinemaStart=performance.now();
  cinemaMode=null;
  document.documentElement.classList.add('live-cinema');
}
function start() {
  renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:captureMode});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const canvas=renderer.domElement;
  // Kept low for phones and under software WebGL, but retain a static shadow map.
  const debug=renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const backend=debug?renderer.getContext().getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
  const software=/swiftshader|llvmpipe|software/i.test(backend);
  paintInterval = 1000/(software ? 25 : 45);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  canvas.setAttribute('aria-label','黄鹤楼互动三维景观。使用下方按钮切换取景。');
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();unavailable();},{once:true});
  container.append(canvas);
  scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0xdac3ab,.00355);
  cam=new THREE.PerspectiveCamera(43,1,.34,1000);
  controls=new OrbitControls(cam, canvas);
  controls.enableDamping=!reduced.matches&&!software; controls.dampingFactor=.075;
  controls.minDistance=9; controls.maxDistance=290;
  controls.maxPolarAngle=1.81; controls.minPolarAngle=.07;
  controls.enablePan=false;
  controls.addEventListener('start',()=>{if(tour)setTour(false);flight=undefined;opening=null;stopCinema();});
  controls.addEventListener('change',()=>{needsDraw=true;});
  canvas.addEventListener('dblclick',()=>{setTour(false);selectView(index);});
  hemi=new THREE.HemisphereLight();
  sun=new THREE.DirectionalLight();
  sun.castShadow=true;
  sun.shadow.mapSize.set(software||innerWidth<720?1024:1536,software||innerWidth<720?1024:1536);
  Object.assign(sun.shadow.camera,{left:-43,right:43,bottom:-49,top:57,near:2,far:270});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.055;
  sun.shadow.radius=1.65;
  sun.shadow.bias=-.00027;
  sun.target.position.set(0,15,0);
  sky=makeSky();
  land=createLandscape();
  const tower=createTower();
  life=createLife();
  atmosphere=createAtmosphere(land);
  people=createPeople();
  scene.add(hemi,sun,sun.target,sky,land,tower,life.group,atmosphere.group,people.group);
  // Geometry materials retain their own cast settings; all opaque surroundings can receive the static map.
  land.traverse(o=>{if(o.isMesh&&!o.material?.transparent)o.receiveShadow=true;});
  tower.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  interactive=true;
  applyTimeColors(timeModes[mode]);
  selectView(index,false);
  observer=new ResizeObserver(resize);
  observer.observe(container);
  resize();
  if (!scenePaused) { opening=performance.now(); snap({position:[8,4,55],target:[0,21,0]}); }
  renderer.render(scene,cam);
  hideStatus();
  document.documentElement.dataset.ready='true';
  if(captureMode){
    globalThis.renderHhlFrame=t=>{drawCinema(t);return canvas.toDataURL('image/jpeg',.93);};
  } else frameID=requestAnimationFrame(draw);
}
function draw(now) {
  if(stopped) return;
  frameID=requestAnimationFrame(draw);
  if (document.hidden || now-lastDraw<paintInterval) return;
  if(cinemaStart!==null){
    const t=(now-cinemaStart)/1000;
    if(t>=filmDuration){stopCinema();selectView(index,false);}
    else{
      const shot=drawCinema(t);
      if($('#view-description').textContent!==shot.caption){
        $('#view-name').textContent='江城四景';
        $('#view-description').textContent=shot.caption;
      }
      lastDraw=now;
      return;
    }
  }
  if(opening!==null){
    const p=Math.min(1,(now-opening)/4200);
    const shot=flightPose({position:[8,4,55],target:[0,21,0]},presets[0],p);
    shot.position[1]+=9*Math.sin(Math.PI*p);snap(shot);
    if(p>=1)opening=null;
  }
  if(tour && now>=tourAt){selectView(nextView(index));tourAt=now+7200;}
  if(flight) {
    const p=THREE.MathUtils.clamp((now-flight.started)/flight.duration,0,1);
    const shot=flightPose(flight.from,flight.dest,p);
    if(flight.overhead) shot.position[1]+=Math.sin(Math.PI*p)*28;
    snap(shot);
    if(p>=1)flight=undefined;
  }
  if(colorFlight) {
    const u=Math.min(1,(now-colorFlight.start)/820);
    const e=u*u*(3-2*u);
    colorFlight.current=mixWeather(colorFlight.a,colorFlight.b,e);
    applyTimeColors(colorFlight.current);
    if(u>=1){colorFlight=undefined;renderer.shadowMap.needsUpdate=true;}
  }
  if(controls.update())needsDraw=true;
  const animated = !scenePaused;
  if(animated && lastMotion)motionTime+=Math.min(125,now-lastMotion)/1000;
  lastMotion=now;
  if(animated || needsDraw) {
    animateScene(motionTime);
    sky.position.copy(cam.position);
    renderer.render(scene,cam);
    lastDraw=now;
    needsDraw=false;
  }
}
reselect.forEach(b=>b.addEventListener('click',()=>{setTour(false);selectView(Number(b.dataset.view));}));
modeSelect.forEach(b=>b.addEventListener('click',()=>{if(cinemaStart!==null)selectView(index,false);selectTime(b.dataset.time);}));
tourButton.addEventListener('click',()=>setTour(!tour));
$('#reset').addEventListener('click',()=>{setTour(false);selectView(0);selectTime('dawn');});
$('#about').addEventListener('click',()=>{stopCinema();setTour(false);dialog.showModal();});
$('#intro-replay').addEventListener('click',()=>{dialog.close();playRealTimeFilm();});
$('#film-live').addEventListener('click',playRealTimeFilm);
$('#film').addEventListener('click',()=>{
  if(location.protocol==='file:' && interactive) {playRealTimeFilm();return;}
  stopCinema();setTour(false);opening=null;
  $('#film-status').textContent='';
  if(!filmVideo.getAttribute('src')){
    filmVideo.src = new URL('./film.mp4?v=mandarin1',document.baseURI).href;
    const track = document.createElement('track');
    track.kind='subtitles';track.srclang='zh';track.label='中文诗句';
    track.src=new URL('./film.vtt?v=mandarin1',document.baseURI).href;track.default=true;filmVideo.append(track);
  }
  filmDialog.showModal();
  filmVideo.play().catch(()=>{});
});
filmVideo.addEventListener('error',()=>{
  if(!filmDialog.open)return;
  if(interactive&&!reduced.matches)playRealTimeFilm();
  else $('#film-status').textContent='短片未加载，请稍后再试。';
});
filmDialog.addEventListener('close',()=>filmVideo.pause());

document.addEventListener('keydown',e=>{
  if (dialog.open || filmDialog.open || /input|select|textarea/i.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
  if(e.key==='Escape' && cinemaStart!==null){stopCinema();selectView(index,false);}
  if (/^[1-4]$/.test(e.key)) { e.preventDefault();setTour(false);selectView(Number(e.key)-1); }
  if(e.key.toLowerCase()==='r'){ setTour(false);selectView(0);selectTime('dawn'); }
});
function motionState(){
 const b=$('#motion-toggle');
 b.setAttribute('aria-pressed',String(scenePaused));
 b.textContent=scenePaused?'恢复场景动态':'暂停场景动态';
}
$('#motion-toggle').addEventListener('click',()=>{scenePaused=!scenePaused;opening=null;needsDraw=true;motionState();});
motionState();
reduced.addEventListener('change',()=>{
  if(controls)controls.enableDamping=!reduced.matches && paintInterval<30;
  scenePaused=reduced.matches;motionState();
  if (reduced.matches && interactive) {selectView(index,false);selectTime(mode);setTour(false);}
  needsDraw=true;
});
document.addEventListener('visibilitychange',()=>{needsDraw=true;});
addEventListener('pagehide',e=>{
  if(e.persisted)return;
  stopped=true;cancelAnimationFrame(frameID);observer?.disconnect();controls?.dispose();life?.dispose?.();people?.dispose?.();sky?.material.dispose();renderer?.dispose();
}, {once:true});
describe(index);
selectTime(mode);
requestAnimationFrame(()=>{
 try{start();} catch(error) {console.warn('WebGL unavailable:',error);unavailable();}
});
