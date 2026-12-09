import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildAvenueScene } from './sceneBuilder.js';
import { FallingLeavesSystem } from './leaves.js';

// Mood presets (Overcast after rain matches the uploaded photo!)
const MOODS = {
  overcast: {
    skyZenith: new THREE.Color('#c8d9e6'),
    skyHorizon: new THREE.Color('#eef1ea'),
    fogColor: new THREE.Color('#e2dfc8'),
    fogDensity: 0.0115,
    sunDir: new THREE.Vector3(-0.22, 0.72, -0.65).normalize(),
    sunColor: new THREE.Color('#fff4cf'),
    shadowTint: new THREE.Color('#8e7f48'),
    hemiSky: 0xe6eff5,
    hemiGround: 0x7c6a46,
    hemiIntensity: 1.05,
    dirIntensity: 1.15,
    sunbeamOpacity: 0.045,
  },
  afternoon: {
    skyZenith: new THREE.Color('#63a4d8'),
    skyHorizon: new THREE.Color('#f7e8c4'),
    fogColor: new THREE.Color('#ebd79e'),
    fogDensity: 0.0105,
    sunDir: new THREE.Vector3(-0.42, 0.56, -0.71).normalize(),
    sunColor: new THREE.Color('#ffe28a'),
    shadowTint: new THREE.Color('#7f6934'),
    hemiSky: 0xcfe8ff,
    hemiGround: 0x8f7138,
    hemiIntensity: 1.0,
    dirIntensity: 1.55,
    sunbeamOpacity: 0.085,
  },
  sunset: {
    skyZenith: new THREE.Color('#5c6f9c'),
    skyHorizon: new THREE.Color('#f7ae6e'),
    fogColor: new THREE.Color('#e6a96c'),
    fogDensity: 0.0125,
    sunDir: new THREE.Vector3(-0.28, 0.24, -0.93).normalize(),
    sunColor: new THREE.Color('#ffb259'),
    shadowTint: new THREE.Color('#6e4b3a'),
    hemiSky: 0xffcfa0,
    hemiGround: 0x6b462e,
    hemiIntensity: 0.9,
    dirIntensity: 1.65,
    sunbeamOpacity: 0.11,
  },
};

// Camera presets
const CAMERA_PRESETS = {
  classic: {
    pos: new THREE.Vector3(0.15, 2.35, 16.5),
    target: new THREE.Vector3(0.0, 3.2, -22.0),
    stroll: false,
  },
  stroll: {
    pos: new THREE.Vector3(0.0, 2.1, 14.0),
    target: new THREE.Vector3(0.0, 2.9, -24.0),
    stroll: true,
  },
  canopy: {
    pos: new THREE.Vector3(0.4, 1.85, 6.0),
    target: new THREE.Vector3(-0.3, 9.2, -12.0),
    stroll: false,
  },
  puddle: {
    pos: new THREE.Vector3(-1.35, 0.65, 12.8),
    target: new THREE.Vector3(0.3, 2.1, -24.0),
    stroll: false,
  },
};

const container = document.getElementById('canvas-container');

// Renderer setup (mobile-friendly pixel ratio & antialiasing)
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// Scene & Camera
const scene = new THREE.Scene();
const initialMood = MOODS.overcast;
scene.fog = new THREE.FogExp2(initialMood.fogColor, initialMood.fogDensity);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.15, 320);
camera.position.copy(CAMERA_PRESETS.classic.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.target.copy(CAMERA_PRESETS.classic.target);
controls.maxPolarAngle = Math.PI * 0.51; // stay above the wet asphalt
controls.minDistance = 2.0;
controls.maxDistance = 58.0;
controls.update();

// Shared shader uniforms
const sharedUniforms = {
  uTime: { value: 0 },
  uWindStrength: { value: 0.9 },
  uGust: { value: 0 },
  uSunDir: { value: initialMood.sunDir.clone() },
  uSunColor: { value: initialMood.sunColor.clone() },
  uShadowTint: { value: initialMood.shadowTint.clone() },
  uFogColor: { value: initialMood.fogColor.clone() },
  uFogDensity: { value: initialMood.fogDensity },
  uSkyZenith: { value: initialMood.skyZenith.clone() },
  uSkyHorizon: { value: initialMood.skyHorizon.clone() },
  uSunbeamOpacity: { value: initialMood.sunbeamOpacity },
};

// Studio Ghibli warm-cool lighting rig
const hemiLight = new THREE.HemisphereLight(
  initialMood.hemiSky,
  initialMood.hemiGround,
  initialMood.hemiIntensity
);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(initialMood.sunColor, initialMood.dirIntensity);
dirLight.position.copy(initialMood.sunDir).multiplyScalar(60);
scene.add(dirLight);

// Build avenue & falling Ginkgo leaves
const avenue = buildAvenueScene(scene, sharedUniforms);
const leavesSystem = new FallingLeavesSystem(scene, sharedUniforms);
if (isMobile) {
  leavesSystem.setDensity(800);
  const densitySlider = document.getElementById('slider-density');
  const densityVal = document.getElementById('val-density');
  if (densitySlider) densitySlider.value = '800';
  if (densityVal) densityVal.textContent = '800';
}

// Smooth camera transition state
let camTransition = null;
let strollMode = false;
let strollPhase = 0;

function setCameraPreset(name) {
  const preset = CAMERA_PRESETS[name];
  if (!preset) return;
  strollMode = preset.stroll;
  if (strollMode) {
    strollPhase = 0;
  }
  camTransition = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    endPos: preset.pos.clone(),
    endTarget: preset.target.clone(),
    t: 0,
  };
}

// Smooth mood transition target
let targetMood = initialMood;
function setMood(name) {
  if (!MOODS[name]) return;
  targetMood = MOODS[name];
}

// Interactive mouse breeze raycasting onto an invisible horizontal/slanted wind plane
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const windPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.8);
const intersectPt = new THREE.Vector3();
let pointerTimeout = null;

window.addEventListener('pointermove', (e) => {
  pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  if (raycaster.ray.intersectPlane(windPlane, intersectPt)) {
    // Clamp distance so breeze affects nearby foreground/midground leaves
    if (intersectPt.distanceTo(camera.position) < 42) {
      leavesSystem.setCursorWorld(intersectPt, true);
    }
  }
  clearTimeout(pointerTimeout);
  pointerTimeout = setTimeout(() => {
    leavesSystem.setCursorWorld(null, false);
  }, 180);
});

// Spacebar triggers a magical autumn gust
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    leavesSystem.triggerGust();
  }
});

// UI bindings
document.querySelectorAll('#camera-presets .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#camera-presets .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    setCameraPreset(btn.dataset.preset);
  });
});

document.querySelectorAll('#mood-presets .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mood-presets .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    setMood(btn.dataset.mood);
  });
});

const sliderWind = document.getElementById('slider-wind');
const valWind = document.getElementById('val-wind');
sliderWind.addEventListener('input', () => {
  const v = parseFloat(sliderWind.value);
  sharedUniforms.uWindStrength.value = v;
  valWind.textContent = v.toFixed(1);
});

const sliderDensity = document.getElementById('slider-density');
const valDensity = document.getElementById('val-density');
sliderDensity.addEventListener('input', () => {
  const v = parseInt(sliderDensity.value, 10);
  leavesSystem.setDensity(v);
  valDensity.textContent = String(v);
});

document.getElementById('btn-gust').addEventListener('click', () => {
  leavesSystem.triggerGust();
});

document.getElementById('btn-toggle-ui').addEventListener('click', () => {
  document.body.classList.toggle('ui-hidden');
});

// NHK TV broadcast-style clock (HH:MM)
const clockHoursEl = document.getElementById('clock-hours');
const clockMinutesEl = document.getElementById('clock-minutes');

function updateNhkClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  if (clockHoursEl && clockHoursEl.textContent !== hh) {
    clockHoursEl.textContent = hh;
  }
  if (clockMinutesEl && clockMinutesEl.textContent !== mm) {
    clockMinutesEl.textContent = mm;
  }
}

updateNhkClock();
setInterval(updateNhkClock, 1000);

// Stop auto-stroll if user manually grabs OrbitControls
controls.addEventListener('start', () => {
  camTransition = null;
  if (strollMode) {
    strollMode = false;
  }
});

// Resize handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Dismiss loading screen once first frame is ready
const loadingScreen = document.getElementById('loading-screen');
requestAnimationFrame(() => {
  setTimeout(() => loadingScreen.classList.add('hidden'), 260);
});

// Main animation loop
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  sharedUniforms.uTime.value = elapsed;

  // Smoothly interpolate lighting & atmosphere mood
  const lerpRate = Math.min(1, dt * 2.8);
  sharedUniforms.uSkyZenith.value.lerp(targetMood.skyZenith, lerpRate);
  sharedUniforms.uSkyHorizon.value.lerp(targetMood.skyHorizon, lerpRate);
  sharedUniforms.uFogColor.value.lerp(targetMood.fogColor, lerpRate);
  sharedUniforms.uSunColor.value.lerp(targetMood.sunColor, lerpRate);
  sharedUniforms.uShadowTint.value.lerp(targetMood.shadowTint, lerpRate);
  sharedUniforms.uSunDir.value.lerp(targetMood.sunDir, lerpRate).normalize();
  sharedUniforms.uFogDensity.value = THREE.MathUtils.lerp(
    sharedUniforms.uFogDensity.value,
    targetMood.fogDensity,
    lerpRate
  );
  sharedUniforms.uSunbeamOpacity.value = THREE.MathUtils.lerp(
    sharedUniforms.uSunbeamOpacity.value,
    targetMood.sunbeamOpacity,
    lerpRate
  );

  scene.fog.color.copy(sharedUniforms.uFogColor.value);
  scene.fog.density = sharedUniforms.uFogDensity.value;
  hemiLight.color.lerp(new THREE.Color(targetMood.hemiSky), lerpRate);
  hemiLight.groundColor.lerp(new THREE.Color(targetMood.hemiGround), lerpRate);
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, targetMood.hemiIntensity, lerpRate);
  dirLight.color.copy(sharedUniforms.uSunColor.value);
  dirLight.intensity = THREE.MathUtils.lerp(dirLight.intensity, targetMood.dirIntensity, lerpRate);
  dirLight.position.copy(sharedUniforms.uSunDir.value).multiplyScalar(60);

  // Camera preset transition
  if (camTransition) {
    camTransition.t += dt * 1.15;
    const ease = 1 - Math.pow(1 - Math.min(camTransition.t, 1), 3);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, ease);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, ease);
    if (camTransition.t >= 1) camTransition = null;
  } else if (strollMode) {
    // Gentle Miyazaki stroll down the golden Ginkgo tunnel
    strollPhase += dt * 0.14;
    const zPos = 14.5 - ((strollPhase * 12.0) % 42.0);
    const swayX = Math.sin(elapsed * 0.45) * 0.45;
    const bobY = 2.08 + Math.sin(elapsed * 1.8) * 0.04;
    camera.position.set(swayX, bobY, zPos);
    controls.target.set(swayX * 0.5, 3.0, zPos - 26.0);
  }

  controls.update();
  avenue.update(dt, elapsed);
  leavesSystem.update(dt, elapsed);

  renderer.render(scene, camera);
}

animate();
