import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTower } from './tower.js';
import { createLandscape } from './landscape.js';
import { createLife } from './life.js';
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
let index = 0, mode = 'dawn', tour = false, tourAt = Infinity, flight, colorFlight;
let stopped = false, interactive = false, needsDraw = true;
let lastDraw = 0, paintInterval = 1000/45, lastShadow = -Infinity;
let scene, renderer, cam, controls, sun, hemi, sky, life, observer, frameID;
const initialized = performance.now();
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
function eveningSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {top:{value:new THREE.Color()},horizon:{value:new THREE.Color()},sunColor:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3()}},
    vertexShader:`varying vec3 vDir;void main() { vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 vDir; uniform vec3 top,horizon,sunColor,sunDir;
      void main(){
        vec3 d=normalize(vDir);
        float y=max(0.,d.y), toward=max(0.,dot(d,sunDir));
        vec3 col=mix(horizon,top,smoothstep(0.,.76,y));
        col+=sunColor*(.08*pow(toward,10.)+.26*pow(toward,155.)+.62*smoothstep(.99932,.99962,toward));
        vec2 p=d.xz/max(.08,y+.16);
        float w=(sin(p.x*2.8+p.y*2.6)+.64*cos(p.x*5.2-p.y*4.9+.4)+.38*sin(p.x*12.3+p.y*7.7));
        float veil=smoothstep(.83,1.75,w)*smoothstep(.024,.17,y)*.31;
        col=mix(col,mix(vec3(.70,.71,.70),sunColor*.92,pow(toward,5.)),veil);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(685, 28, 14),mat);
  sphere.frustumCulled = false;
  sphere.renderOrder=-3;
  return sphere;
}
function start() {
  renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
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
  controls.addEventListener('start',()=>{if(tour)setTour(false);flight=undefined;});
  controls.addEventListener('change',()=>{needsDraw=true;});
  canvas.addEventListener('dblclick',()=>{setTour(false);selectView(index);});
  hemi=new THREE.HemisphereLight();
  sun=new THREE.DirectionalLight();
  sun.castShadow=true;
  sun.shadow.mapSize.set(software||innerWidth<720?1024:1536,software||innerWidth<720?1024:1536);
  Object.assign(sun.shadow.camera,{left:-43,right:43,bottom:-49,top:57,near:2,far:270});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.075;
  sun.shadow.bias=-.00027;
  sun.target.position.set(0,15,0);
  sky=eveningSky();
  const land=createLandscape();
  const tower=createTower();
  life=createLife();
  scene.add(hemi,sun,sun.target,sky,land,tower,life.group);
  // Geometry materials retain their own cast settings; all opaque surroundings can receive the static map.
  land.traverse(o=>{if(o.isMesh&&!o.material?.transparent)o.receiveShadow=true;});
  tower.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  interactive=true;
  applyTimeColors(timeModes[mode]);
  selectView(index,false);
  observer=new ResizeObserver(resize);
  observer.observe(container);
  resize();
  renderer.render(scene,cam);
  hideStatus();
  document.documentElement.dataset.ready='true';
  frameID=requestAnimationFrame(draw);
}
function draw(now) {
  if(stopped) return;
  frameID=requestAnimationFrame(draw);
  if (document.hidden || now-lastDraw<paintInterval) return;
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
  const animated = !reduced.matches;
  if(animated || needsDraw) {
    life.update((now-initialized)/1000,animated);
    sky.position.copy(cam.position);
    renderer.render(scene,cam);
    lastDraw=now;
    needsDraw=false;
  }
}
reselect.forEach(b=>b.addEventListener('click',()=>{setTour(false);selectView(Number(b.dataset.view));}));
modeSelect.forEach(b=>b.addEventListener('click',()=>selectTime(b.dataset.time)));
tourButton.addEventListener('click',()=>setTour(!tour));
$('#reset').addEventListener('click',()=>{setTour(false);selectView(0);selectTime('dawn');});
$('#about').addEventListener('click',()=>{setTour(false);dialog.showModal();});
document.addEventListener('keydown',e=>{
  if (dialog.open || /input|select|textarea/i.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (/^[1-4]$/.test(e.key)) { e.preventDefault();setTour(false);selectView(Number(e.key)-1); }
  if(e.key.toLowerCase()==='r'){ setTour(false);selectView(0);selectTime('dawn'); }
});
reduced.addEventListener('change',()=>{
  if(controls)controls.enableDamping=!reduced.matches && paintInterval<30;
  if (reduced.matches && interactive) {selectView(index,false);selectTime(mode);setTour(false);}
  needsDraw=true;
});
document.addEventListener('visibilitychange',()=>{needsDraw=true;});
addEventListener('pagehide',e=>{
  if(e.persisted)return;
  stopped=true;cancelAnimationFrame(frameID);observer?.disconnect();controls?.dispose();life?.dispose?.();renderer?.dispose();
}, {once:true});
describe(index);
selectTime(mode);
requestAnimationFrame(()=>{
 try{start();} catch(error) {console.warn('WebGL unavailable:',error);unavailable();}
});
