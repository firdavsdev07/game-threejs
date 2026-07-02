/* ============================================================
   MINE GAME — main.js
   Three.js scene + GLTF model + custom shaders + GSAP ScrollTrigger.

   ┌─ HOW IT'S WIRED ─────────────────────────────────────────┐
   │ 1. A single <canvas> is fixed behind the whole page.     │
   │ 2. The DOM sections scroll normally on top of it.        │
   │ 3. ScrollTrigger watches each section and scrubs the     │
   │    camera / model between hand-tuned "keyframe" states.  │
   └───────────────────────────────────────────────────────────┘

   SWAPPING THE MODEL / CHANGING THEME → see notes at the very
   bottom of this file.
   ============================================================ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

gsap.registerPlugin(ScrollTrigger);

/* ============================================================
   0. CONFIG
   ============================================================ */
const IS_MOBILE = window.innerWidth < 768;

const CONFIG = {
  // Fewer particles + no post-processing on small screens.
  particleCount: IS_MOBILE ? 250 : 900,
  useBloom: !IS_MOBILE,

  // Theme colors (also mirrored in style.css custom properties).
  colors: {
    background: 0x0b0a1a,   // dark navy/purple
    gold: 0xf0b750,
    goldBright: 0xffd98a,
    blue: 0x5a7cff,
    ember: 0xffa040,
  },

  // Where the model sits during the hero (pushed right of the text
  // on desktop, centered behind text on mobile).
  heroModelX: IS_MOBILE ? 0 : 1.6,
};

/* ============================================================
   1. RENDERER / SCENE / CAMERA
   ============================================================ */
const canvas = document.getElementById('webgl');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !IS_MOBILE,
  powerPreference: 'high-performance',
});
// Cap pixel ratio at 2: rendering at 3x on phones burns battery for
// no visible gain.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.colors.background);
// Fog fades distant particles into the background for depth.
scene.fog = new THREE.Fog(CONFIG.colors.background, 8, 20);

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(0, 0.2, 4.2);
scene.add(camera);

// Neutral studio environment map → makes PBR metal (the helmet)
// actually reflect something instead of rendering near-black.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

/* ============================================================
   2. LIGHTS — dramatic two-tone rim lighting
   Gold key light from the right, cold blue fill from the left,
   like a campfire against moonlight.
   ============================================================ */
const goldLight = new THREE.DirectionalLight(CONFIG.colors.gold, 6);
goldLight.position.set(3, 1.5, 2);
scene.add(goldLight);

const blueLight = new THREE.DirectionalLight(CONFIG.colors.blue, 4);
blueLight.position.set(-3, 0.5, -1);
scene.add(blueLight);

const ambient = new THREE.AmbientLight(0x221a3a, 1.2); // faint purple base
scene.add(ambient);

/* ============================================================
   3. LOADING SCREEN — driven by a LoadingManager
   ============================================================ */
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderPercent = document.getElementById('loader-percent');

const loadingManager = new THREE.LoadingManager();
loadingManager.onProgress = (_url, loaded, total) => {
  const pct = Math.round((loaded / total) * 100);
  loaderBar.style.width = `${pct}%`;
  loaderPercent.textContent = `${pct}%`;
};

function hideLoader() {
  loaderBar.style.width = '100%';
  loaderPercent.textContent = '100%';
  setTimeout(() => loaderEl.classList.add('is-hidden'), 350);
  introAnimation();
}

/* ============================================================
   4. SHADER FILES — fetched as plain text
   (This requires serving over http://, not file://. Any static
   server works: `python3 -m http.server` or `npx serve`.)
   ============================================================ */
async function loadShaders() {
  const files = [
    'shaders/ember-vertex.glsl',
    'shaders/ember-fragment.glsl',
    'shaders/gold-vertex.glsl',
    'shaders/gold-fragment.glsl',
  ];
  const [emberVert, emberFrag, goldVert, goldFrag] = await Promise.all(
    files.map((f) => fetch(f).then((r) => r.text()))
  );
  return { emberVert, emberFrag, goldVert, goldFrag };
}

/* ============================================================
   5. EMBER PARTICLES — GPU-animated Points
   Positions are random inside a tall box; all motion happens in
   the vertex shader (see shaders/ember-vertex.glsl).
   ============================================================ */
let emberMaterial; // needs uTime updates in the tick loop

function createEmbers(shaders) {
  const count = CONFIG.particleCount;
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const speeds = new Float32Array(count);
  const offsets = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * 14; // x
    positions[i * 3 + 1] = (Math.random() - 0.5) * 12; // y (wrap range)
    positions[i * 3 + 2] = (Math.random() - 0.5) * 10; // z
    scales[i] = 0.4 + Math.random() * 1.2;
    speeds[i] = 0.15 + Math.random() * 0.45;
    offsets[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 1));

  emberMaterial = new THREE.ShaderMaterial({
    vertexShader: shaders.emberVert,
    fragmentShader: shaders.emberFrag,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uSize: { value: 45 },
      uColor: { value: new THREE.Color(CONFIG.colors.ember) },
    },
    transparent: true,
    depthWrite: false,               // embers shouldn't occlude each other
    blending: THREE.AdditiveBlending, // overlapping embers get brighter
  });

  const points = new THREE.Points(geometry, emberMaterial);
  scene.add(points);
  return points;
}

/* ============================================================
   6. THE 3D MODEL
   modelGroup — moved/rotated by ScrollTrigger (scroll journey)
   modelInner — spins slowly on Y (idle animation), so the idle
                spin and the scroll rotation never fight.
   ============================================================ */
const modelGroup = new THREE.Group();
const modelInner = new THREE.Group();
modelGroup.add(modelInner);
modelGroup.position.x = CONFIG.heroModelX;
scene.add(modelGroup);

let goldMaterial = null; // set if we use the procedural fallback

function fitAndCenter(object, targetSize = 2.2) {
  // Center the model on its bounding-box middle and scale it so its
  // largest dimension equals targetSize world units.
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = targetSize / Math.max(size.x, size.y, size.z);
  object.scale.setScalar(scale);
  object.position.sub(center.multiplyScalar(scale));
}

function createFallbackModel(shaders) {
  // FALLBACK PATH: used when the .glb fails to load (offline, 404…).
  // A torus knot in the custom "molten gold" shader reads as a
  // mystical golden artifact and needs zero external assets.
  console.warn('[MineGame] GLB failed to load — using procedural fallback.');
  goldMaterial = new THREE.ShaderMaterial({
    vertexShader: shaders.goldVert,
    fragmentShader: shaders.goldFrag,
    uniforms: {
      uTime: { value: 0 },
      uColorBase: { value: new THREE.Color(0x3a2a10) },
      uColorRim: { value: new THREE.Color(CONFIG.colors.goldBright) },
      uColorCool: { value: new THREE.Color(CONFIG.colors.blue) },
    },
  });
  const mesh = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.7, 0.24, 220, 36),
    goldMaterial
  );
  modelInner.add(mesh);
}

function loadModel(shaders) {
  return new Promise((resolve) => {
    const gltfLoader = new GLTFLoader(loadingManager);
    gltfLoader.load(
      // ── SWAP YOUR MODEL HERE ──
      // e.g. 'assets/models/box.glb' for the treasure-chest-style
      // alternative, or your own export from Blender.
      'assets/models/helmet.glb',
      (gltf) => {
        const model = gltf.scene;
        fitAndCenter(model);
        // Slight tilt so the rim lights rake across the face.
        model.rotation.x = 0.15;
        modelInner.add(model);
        resolve();
      },
      undefined, // per-file progress already covered by LoadingManager
      () => {
        createFallbackModel(shaders);
        resolve();
      }
    );
  });
}

/* ============================================================
   7. POST-PROCESSING — Bloom
   Threshold 0.85 means only pixels brighter than ~0.85 glow:
   the shader veins/embers (pushed past 1.0) and specular hits
   on the gold, not the whole scene.
   ============================================================ */
let composer = null;
let bloomPass = null;

if (CONFIG.useBloom) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.9,  // strength
    0.7,  // radius
    0.85  // luminance threshold
  );
  composer.addPass(bloomPass);
}

/* ============================================================
   8. SCROLL-DRIVEN CAMERA JOURNEY (GSAP ScrollTrigger)

   Pattern: one ScrollTrigger per section, each scrubbing the
   camera + model toward that section's "keyframe" state.
   `scrub: 1` means the tween lags ~1s behind the scrollbar,
   which is what gives the buttery cinematic feel.

   Because consecutive triggers tween the SAME properties,
   GSAP hands control from one to the next automatically as
   their scroll ranges are entered.
   ============================================================ */
function setupScrollJourney() {
  const defaults = { scrub: 1, invalidateOnRefresh: true };

  // ── Scene 1 → 2: leaving the hero, camera pulls back and the
  //    model slides to the LEFT edge to make room for feature cards.
  gsap.timeline({
    scrollTrigger: {
      trigger: '#features',
      start: 'top bottom',  // when features enters the viewport
      end: 'top top',       // until it fills the viewport
      ...defaults,
    },
  })
    .to(camera.position, { x: 0, y: 0.6, z: 6.5 }, 0)
    .to(modelGroup.position, { x: IS_MOBILE ? 0 : -2.4, y: -0.3 }, 0)
    .to(modelGroup.rotation, { y: Math.PI * 0.5, z: 0.15 }, 0);

  // ── Scene 2 → 3: descending into "How to Play" — camera dives
  //    down as if going deeper into the mine; model drifts overhead.
  gsap.timeline({
    scrollTrigger: {
      trigger: '#how-to-play',
      start: 'top bottom',
      end: 'top top',
      ...defaults,
    },
  })
    .to(camera.position, { x: 0.5, y: -0.8, z: 7.5 }, 0)
    .to(camera.rotation, { x: 0.12 }, 0)
    .to(modelGroup.position, { x: IS_MOBILE ? 0 : -3, y: 2.2 }, 0)
    .to(modelGroup.rotation, { y: Math.PI * 1.1 }, 0);

  // ── Scenes 4–5: stats & testimonials — model retreats far into
  //    the fog so the DOM content owns the screen.
  gsap.timeline({
    scrollTrigger: {
      trigger: '#stats',
      start: 'top bottom',
      endTrigger: '#testimonials',
      end: 'top center',
      ...defaults,
    },
  })
    .to(camera.position, { x: 0, y: 0, z: 9 }, 0)
    .to(camera.rotation, { x: 0 }, 0)
    .to(modelGroup.position, { x: 0, y: 0, z: -6 }, 0);

  // ── Final CTA: the model RETURNS, front and center, glowing hard.
  const finalTl = gsap.timeline({
    scrollTrigger: {
      trigger: '#final-cta',
      start: 'top bottom',
      end: 'center center',
      ...defaults,
    },
  })
    .to(camera.position, { x: 0, y: 0.1, z: 4.6 }, 0)
    // Park the model ABOVE the CTA text (y up, pushed slightly back)
    // so the glow crowns the headline instead of covering it.
    .to(modelGroup.position, { x: 0, y: 1.25, z: -1.6 }, 0)
    .to(modelGroup.rotation, { y: Math.PI * 2, z: 0 }, 0);

  // Crank bloom strength as the finale approaches → "glowing intensely".
  // (1.4 is already dramatic; past ~1.8 the model blows out to white.)
  if (bloomPass) {
    finalTl.to(bloomPass, { strength: 1.4 }, 0);
  }
}

/* ============================================================
   9. DOM SCROLL ANIMATIONS (cards, tablets, counters)
   ============================================================ */
function setupDomAnimations() {
  // Feature cards: fade + rise, staggered as the grid scrolls in.
  gsap.to('.feature-card', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    stagger: 0.12,
    ease: 'power2.out',
    scrollTrigger: { trigger: '.features__grid', start: 'top 80%' },
  });
  gsap.set('.feature-card', { y: 40 }); // starting offset (opacity:0 is in CSS)

  // Stone tablets: same treatment, slightly heavier feel.
  gsap.to('.step-tablet', {
    opacity: 1,
    y: 0,
    duration: 0.9,
    stagger: 0.15,
    ease: 'power3.out',
    scrollTrigger: { trigger: '.steps', start: 'top 80%' },
  });
  gsap.set('.step-tablet', { y: 60 });

  // Stat counters: count from 0 when the stats grid becomes visible.
  document.querySelectorAll('.stat__value').forEach((el) => {
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix ?? '';
    const compact = el.dataset.format === 'compact';
    const fmt = compact
      ? new Intl.NumberFormat('en', { notation: 'compact' }) // 1000000 → "1M"
      : new Intl.NumberFormat('en');                          // 10000 → "10,000"

    const counter = { value: 0 };
    gsap.to(counter, {
      value: target,
      duration: 2,
      ease: 'power2.out',
      scrollTrigger: { trigger: '#stats', start: 'top 75%' },
      onUpdate: () => {
        el.textContent = fmt.format(Math.round(counter.value)) + suffix;
      },
    });
  });
}

/* ============================================================
   10. TESTIMONIAL CAROUSEL (plain JS, no library)
   ============================================================ */
function setupCarousel() {
  const track = document.getElementById('carousel-track');
  const dotsWrap = document.getElementById('carousel-dots');
  const slides = track.children.length;
  let index = 0;
  let timer;

  for (let i = 0; i < slides; i++) {
    const dot = document.createElement('button');
    dot.className = 'carousel__dot' + (i === 0 ? ' is-active' : '');
    dot.setAttribute('aria-label', `Testimonial ${i + 1}`);
    dot.addEventListener('click', () => goTo(i));
    dotsWrap.appendChild(dot);
  }

  function goTo(i) {
    index = (i + slides) % slides;
    track.style.transform = `translateX(-${index * 100}%)`;
    dotsWrap.querySelectorAll('.carousel__dot').forEach((d, di) => {
      d.classList.toggle('is-active', di === index);
    });
    restartTimer();
  }

  function restartTimer() {
    clearInterval(timer);
    timer = setInterval(() => goTo(index + 1), 5000); // auto-advance
  }

  document.getElementById('carousel-prev').addEventListener('click', () => goTo(index - 1));
  document.getElementById('carousel-next').addEventListener('click', () => goTo(index + 1));
  restartTimer();
}

/* ============================================================
   11. INTRO ANIMATION — plays once the loader hides
   ============================================================ */
function introAnimation() {
  gsap.from(modelGroup.scale, {
    x: 0.6, y: 0.6, z: 0.6,
    duration: 1.6,
    ease: 'power3.out',
  });
  gsap.from('.hero__content > *', {
    opacity: 0,
    y: 30,
    duration: 0.9,
    stagger: 0.12,
    ease: 'power2.out',
    delay: 0.2,
  });
}

/* ============================================================
   12. POINTER PARALLAX — subtle camera sway toward the cursor
   (applied as an offset in the tick loop so it never fights
   the ScrollTrigger tweens on camera.position itself)
   ============================================================ */
const pointer = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;  // -1 … 1
  pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
});

/* ============================================================
   13. RESIZE
   ============================================================ */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  if (emberMaterial) {
    emberMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
  }
});

/* ============================================================
   14. RENDER LOOP
   ============================================================ */
const startTime = performance.now();
const parallax = new THREE.Vector2(); // smoothed pointer offset

function tick() {
  const elapsed = (performance.now() - startTime) / 1000; // seconds

  // Idle spin — on the INNER group (see section 6 for why).
  modelInner.rotation.y = elapsed * 0.25;
  // Gentle bob.
  modelInner.position.y = Math.sin(elapsed * 0.8) * 0.08;

  // Advance shader clocks.
  if (emberMaterial) emberMaterial.uniforms.uTime.value = elapsed;
  if (goldMaterial) goldMaterial.uniforms.uTime.value = elapsed;

  // Smoothed pointer parallax (lerp = laggy, cinematic follow).
  parallax.x += (pointer.x * 0.15 - parallax.x) * 0.05;
  parallax.y += (-pointer.y * 0.1 - parallax.y) * 0.05;
  // Applied to the group's rotation, not camera position, so it
  // stacks cleanly on top of the ScrollTrigger camera tweens.
  modelGroup.rotation.x = parallax.y * 0.4;

  camera.lookAt(modelGroup.position.x * 0.3 + parallax.x, parallax.y, 0);

  if (composer) composer.render();
  else renderer.render(scene, camera);

  requestAnimationFrame(tick);
}

/* ============================================================
   15. CLEANUP — dispose GPU resources when leaving the page.
   Not strictly needed for a full page unload, but this is the
   pattern to reuse if you ever mount/unmount this scene inside
   an SPA route.
   ============================================================ */
function disposeScene() {
  scene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        // Dispose any textures hanging off the material.
        Object.values(m).forEach((v) => {
          if (v && v.isTexture) v.dispose();
        });
        m.dispose();
      });
    }
  });
  renderer.dispose();
  if (composer) composer.dispose();
}
window.addEventListener('pagehide', disposeScene);

/* ============================================================
   16. BOOT
   ============================================================ */
(async function init() {
  try {
    const shaders = await loadShaders();
    createEmbers(shaders);
    await loadModel(shaders);
  } catch (err) {
    console.error('[MineGame] init error:', err);
  }
  hideLoader();
  setupScrollJourney();
  setupDomAnimations();
  setupCarousel();
  tick();
})();

/* ============================================================
   ─── CUSTOMIZATION NOTES ────────────────────────────────────

   SWAP THE 3D MODEL
   1. Drop your .glb into assets/models/ (export from Blender
      with compression on; keep it under ~5 MB for fast loads).
   2. Change the path in loadModel() (search "SWAP YOUR MODEL").
   3. fitAndCenter() auto-scales any model to ~2.2 world units,
      so most models will just work. If yours faces the wrong
      way, add `model.rotation.y = Math.PI` after fitAndCenter.
   4. The downloaded box.glb (animated treasure chest) is already
      in assets/models/ — to use its opening animation, create an
      AnimationMixer from gltf.animations and update it in tick().

   CHANGE THE THEME COLORS
   • 3D side: edit CONFIG.colors at the top of this file
     (background, rim lights, ember tint).
   • Fallback shader: the three uColor* uniforms in
     createFallbackModel() — uColorBase is the metal body,
     uColorRim feeds the bloom (keep it bright), uColorCool is
     the opposite rim. E.g. for an "ice" theme try
     base #102035, rim #9fd8ff, cool #f0b750.
   • CSS side: the custom properties at the top of style.css.
   • Bloom: raise UnrealBloomPass strength (2nd arg) for more
     glow, lower the threshold (4th arg) to make more of the
     scene bloom.
   ────────────────────────────────────────────────────────────
   ============================================================ */
