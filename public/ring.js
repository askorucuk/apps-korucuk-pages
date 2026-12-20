// Home page: three apps on a ring, shown on the device the visitor picks: phone, foldable or tablet. Markup and content come from scripts/build.mjs.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const art = {
  swipe: '<rect x="11" y="12" width="20" height="26" rx="5" opacity=".3"/><g class="a-swipe"><rect x="11" y="10" width="20" height="26" rx="5" fill="currentColor" fill-opacity=".2"/><path d="M16 23l4 4 7-8"/></g>',
  calendar: '<rect x="9" y="12" width="30" height="27" rx="6"/><path d="M9 20h30M17 8v7M31 8v7"/><circle class="a-hop" cx="17" cy="26" r="2.6" fill="currentColor" stroke="none"/><rect class="a-drop" x="21" y="30" width="13" height="5" rx="2.5" fill="currentColor" stroke="none"/>',
  sync: '<g class="a-spin"><path d="M13 21a12 12 0 0 1 21-5M35 27a12 12 0 0 1-21 5"/><path d="M34 9v8h-8M14 39v-8h8"/></g>',
  draw: '<path d="M24 7v34" stroke-dasharray="3 4" opacity=".6"/><path class="a-draw" pathLength="1" d="M20 11C8 15 7 31 19 38"/><path class="a-draw" pathLength="1" d="M28 11c12 4 13 20 1 27"/>',
  score: '<circle cx="24" cy="24" r="16" opacity=".25"/><circle class="a-ring" pathLength="1" cx="24" cy="24" r="16"/><path class="a-pop" fill="currentColor" stroke="none" d="M24 15l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z"/>',
  podium: '<rect class="a-bar" x="9" y="22" width="8" height="17" rx="2"/><rect class="a-bar" style="animation-delay:.2s" x="20" y="11" width="8" height="28" rx="2"/><rect class="a-bar" style="animation-delay:.4s" x="31" y="27" width="8" height="12" rx="2"/>',
  loops: '<circle cx="18" cy="24" r="11" opacity=".25"/><circle cx="30" cy="24" r="11" opacity=".25"/><circle class="a-ring" pathLength="1" cx="18" cy="24" r="11"/><circle class="a-ring" style="animation-delay:.6s" pathLength="1" cx="30" cy="24" r="11"/>',
  water: '<clipPath id="drop"><path d="M24 8c6 9 12 15 12 22a12 12 0 0 1-24 0c0-7 6-13 12-22z"/></clipPath><g clip-path="url(#drop)"><path class="a-wave" fill="currentColor" fill-opacity=".45" stroke="none" d="M-24 28q6-4 12 0t12 0 12 0 12 0 12 0 12 0v20h-72z"/></g><path d="M24 8c6 9 12 15 12 22a12 12 0 0 1-24 0c0-7 6-13 12-22z"/>',
  spark: '<path class="a-pop" fill="currentColor" stroke="none" d="M22 8c1.5 9 4 11.5 13 13-9 1.5-11.5 4-13 13-1.5-9-4-11.5-13-13 9-1.5 11.5-4 13-13z"/><path class="a-pop" style="animation-delay:.7s" fill="currentColor" stroke="none" d="M36 29c.6 4 1.8 5.2 6 6-4.2.8-5.4 2-6 6-.6-4-1.8-5.2-6-6 4.2-.8 5.4-2 6-6z"/>'
};
const icon = (name) => `<i><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[name]}</svg></i>`;
// The page's own markup is the data: the same list is shown when the ring cannot run.
const apps = [...document.querySelectorAll(".ring-app")].map((el) => ({
  id: el.dataset.app, name: el.dataset.name, accent: el.dataset.accent, line: el.dataset.line,
  video: el.dataset.video, poster: el.dataset.poster, from: el.dataset.from, fromDark: el.dataset.fromDark,
  slogan: el.querySelector(".ring-slogan").textContent,
  intro: el.querySelector(".ring-intro").innerHTML,
  facts: [...el.querySelectorAll(".ring-facts li")].map((li) => [li.dataset.art, li.querySelector("b").textContent, li.querySelector("span").textContent])
}));
const N = apps.length, STEP = (Math.PI * 2) / N, HOLD = 11, R = 1.75;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s) => document.querySelector(s), root = document.documentElement;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
// From here on WebGL exists, so the plain list can make way for the ring.
root.classList.remove("ring-wait");
root.classList.add("ring-on");
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
$(".air").after(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
const key = new THREE.DirectionalLight(0xffffff, 0.8);
key.position.set(-3, 5, 4);
scene.add(key);

const flatRing = (radius, tube, opacity) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 16, 220), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.3, transparent: opacity < 1, opacity }));
  m.rotation.x = Math.PI / 2;
  m.position.set(0, 0.06, -R);
  scene.add(m);
  return m;
};
const rings = [flatRing(R, 0.045, 1), flatRing(R + 0.45, 0.01, 0.6), flatRing(R - 0.45, 0.007, 0.6)];

const blur = document.createElement("canvas");
blur.width = blur.height = 256;
const bx = blur.getContext("2d"), grad = bx.createRadialGradient(128, 128, 0, 128, 128, 128);
grad.addColorStop(0, "rgba(45,40,80,.30)");
grad.addColorStop(1, "rgba(45,40,80,0)");
bx.fillStyle = grad;
bx.fillRect(0, 0, 256, 256);
const shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blur), transparent: true, depthWrite: false });

// A rectangle whose left and right corners can be rounded differently (for the two halves of the foldable).
const rounded = (w, h, rl, rr = rl) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + rl, y);
  s.lineTo(x + w - rr, y); s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr); s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rl, y + h); s.quadraticCurveTo(x, y + h, x, y + h - rl);
  s.lineTo(x, y + rl); s.quadraticCurveTo(x, y, x + rl, y);
  return s;
};
const PH = 2.88, PW = 1.34, MID = 1.7, FRONT = 0.5, FACE = FRONT + 0.083, HINGE = 0.085;
// Screen size, corner radius, frame and the scale a device has while it waits.
const DEVICES = {
  phone: { sw: PW, sh: PH, r: 0.23, rim: 0.06, body: 0.27, rest: 0.78 },
  tablet: { sw: 2.06, sh: 2.74, r: 0.11, rim: 0.17, body: 0.19, rest: 0.55 },
  fold: { sw: 2.66, sh: 2.36, r: 0.14, rim: 0.08, body: 0.18, rest: 0.74 }
};
const slab = (shape) => {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 10, curveSegments: 28 });
  geo.center();
  return geo;
};
// A flat screen; `shift` places it and picks which part of the picture it carries.
const pane = (w, h, rl, rr, shift = 0, total = w) => {
  const geo = new THREE.ShapeGeometry(rounded(w, h, rl, rr), 24);
  geo.translate(shift, 0, 0);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / total + 0.5, p.getY(i) / h + 0.5);
  return geo;
};
const shell = new THREE.MeshPhysicalMaterial({ color: 0xe9e7ee, metalness: 0.55, roughness: 0.26, clearcoat: 1 });
const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// What a phone shows while it waits: logo, name and one sentence, in either theme.
async function splash(app, dark, sw = PW, sh = PH, island = true) {
  const W = Math.round(sw * 500), H = Math.round(sh * 500), dy = H / 2 - 720, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");
  const [icon] = await Promise.all([image(`/icons/${app.id}.png`), document.fonts.load('700 70px "Plus Jakarta Sans"'), document.fonts.load('500 34px "Plus Jakarta Sans"')]);
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, `color-mix(in srgb, ${app.accent} ${dark ? 30 : 16}%, ${dark ? "#1b1b28" : "#fff"})`);
  bg.addColorStop(1, `color-mix(in srgb, ${app.accent} ${dark ? 14 : 34}%, ${dark ? "#1b1b28" : "#fff"})`);
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  if (island) {
    x.fillStyle = dark ? "#05050a" : "#1d1f2b";
    x.beginPath(); x.roundRect(W / 2 - 100, 34, 200, 56, 28); x.fill();
  }
  x.save();
  x.beginPath(); x.roundRect(W / 2 - 135, 430 + dy, 270, 270, 64); x.clip();
  x.drawImage(icon, W / 2 - 135, 430 + dy, 270, 270);
  x.restore();
  x.textAlign = "center";
  x.fillStyle = dark ? "#f4f2fd" : "#232636";
  x.font = '700 70px "Plus Jakarta Sans", sans-serif';
  x.fillText(app.name, W / 2, 810 + dy);
  x.fillStyle = dark ? "#c3c1da" : "#4d5166";
  x.font = '500 34px "Plus Jakarta Sans", sans-serif';
  let line = "", y = 882 + dy;
  for (const word of app.line.split(" ")) {
    if (x.measureText(line + word).width > Math.min(W, 800) - 130) { x.fillText(line.trim(), W / 2, y); line = ""; y += 52; }
    line += word + " ";
  }
  x.fillText(line.trim(), W / 2, y);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

let autoplay = true, held = false;
const isDark = () => root.dataset.theme === "dark";
const soundIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>`;
function setSound(video, button, on) {
  video.muted = !on;
  button.setAttribute("aria-pressed", on);
  button.querySelector("span").textContent = on ? "Mute" : "Play with sound";
}
// Screen materials and their light and dark pictures.
const skins = [], painted = new Map(), pending = [];
const paint = (app, sw, sh, island) => {
  const id = `${app.id}:${sw}:${sh}`;
  if (painted.has(id)) return painted.get(id);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const skin = { material, faces: [] };
  skins.push(skin);
  const ready = Promise.all([splash(app, false, sw, sh, island), splash(app, true, sw, sh, island)]);
  pending.push(ready);
  ready.then((t) => {
    skin.faces = t;
    material.map = t[+isDark()];
    material.needsUpdate = true;
  });
  painted.set(id, material);
  return material;
};

// The foldable while shut: the outline the single slab takes on the way to or from it.
const SHUT = { sw: DEVICES.fold.sw / 2, sh: DEVICES.fold.sh, r: 0.14, rim: 0.08, body: 0.18 };
const outline = (kind) => (kind === "fold" ? SHUT : DEVICES[kind]);
const picture = (app, kind) => {
  const d = outline(kind);
  return paint(app, d.sw, d.sh, kind !== "tablet");
};

function buildFold(app) {
  const d = DEVICES.fold, g = new THREE.Group();
  const half = d.sw / 2, out = half + d.rim / 2;
  const hinge = new THREE.Group(), leaf = new THREE.Group();
  leaf.position.z = HINGE;
  const inner = paint(app, d.sw, d.sh, false);
  const right = new THREE.Mesh(slab(rounded(out, d.sh + d.rim, 0.02, d.body)), shell);
  right.position.x = out / 2;
  const rightScreen = new THREE.Mesh(pane(half, d.sh, 0.001, d.r, half / 2, d.sw), inner);
  rightScreen.position.z = 0.083;
  const left = new THREE.Mesh(slab(rounded(out, d.sh + d.rim, d.body, 0.02)), shell);
  left.position.set(-out / 2, 0, -HINGE);
  const leftScreen = new THREE.Mesh(pane(half, d.sh, d.r, 0.001, -half / 2, d.sw), inner);
  leftScreen.position.z = 0.083 - HINGE;
  // The outer screen, seen while the device is shut.
  const cover = new THREE.Mesh(pane(half - 0.06, d.sh - 0.06, d.r, d.r), picture(app, "fold"));
  cover.position.set(-half / 2, 0, -0.083 - HINGE);
  cover.rotation.y = Math.PI;
  leaf.add(left, leftScreen, cover);
  hinge.add(right, rightScreen, leaf);
  g.add(hinge);
  const fold = (open) => {
    leaf.rotation.y = (1 - open) * Math.PI;
    hinge.position.x = (-half / 2) * (1 - open);
  };
  fold(0);
  return { g, fold, inner };
}

const FORMS = [
  ["phone", "Phone", '<rect x="7" y="3" width="10" height="18" rx="2.6"/><path d="M11 6h2"/>'],
  ["fold", "Foldable", '<rect x="3" y="5" width="18" height="14" rx="2.6"/><path d="M12 5v14" stroke-dasharray="2 2"/>'],
  ["tablet", "Tablet", '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/>']
];
let mode = (() => { try { return localStorage.getItem("mk-device"); } catch { return null; } })();
if (!DEVICES[mode]) mode = "phone";

// One slot on the ring per app. A single slab serves as phone, tablet and open foldable;
// the two hinged halves appear only while a foldable is shut or moving.
const wear = (p, key, dims, material) => {
  if (p.worn !== key) {
    p.body.geometry.dispose();
    p.glass.geometry.dispose();
    p.body.geometry = slab(rounded(dims.sw + dims.rim, dims.sh + dims.rim, dims.body));
    p.glass.geometry = pane(dims.sw, dims.sh, dims.r, dims.r);
    p.worn = key;
  }
  p.glass.material = material;
  p.solo.visible = true;
  if (p.model) p.model.g.visible = false;
};
const halves = (p, open) => {
  if (!p.model) {
    p.model = buildFold(p.app);
    p.model.g.traverse((o) => (o.userData.phone = p.g));
    p.g.add(p.model.g);
  }
  p.model.g.visible = true;
  p.model.fold(open);
  p.solo.visible = false;
};
// Moves a slot towards the chosen device and, for a foldable, opens it at the front.
function reshape(p, front, dt) {
  const want = front > 0.9 ? 1 : 0;
  if (calm) {
    p.kind = mode;
    p.phase = "idle";
    p.unfold = mode === "fold" ? want : 0;
  }
  if (p.phase === "idle" && p.kind !== mode) {
    p.phase = p.kind === "fold" && p.unfold > 0 ? "close" : "morph";
    p.goal = mode;
    p.t = 0;
  }
  p.spin = 0;
  if (p.phase === "close") {
    p.unfold = THREE.MathUtils.clamp(p.unfold - dt / 0.5, 0, 1);
    if (p.unfold === 0) { p.phase = "morph"; p.goal = mode; p.t = 0; }
  }
  if (p.phase === "morph") {
    p.t = THREE.MathUtils.clamp(p.t + dt / 0.9, 0, 1);
    const k = p.t * p.t * (3 - 2 * p.t), a = outline(p.kind), b = outline(p.goal), dims = {};
    for (const n of ["sw", "sh", "r", "rim", "body"]) dims[n] = a[n] + (b[n] - a[n]) * k;
    // The picture changes while the back is towards us.
    wear(p, `${p.kind}>${p.goal}:${p.t}`, dims, picture(p.app, k < 0.5 ? p.kind : p.goal));
    p.spin = (k % 1) * Math.PI * 2;
    p.blend = k;
    if (p.t === 1) { p.kind = p.goal; p.phase = "idle"; p.unfold = 0; p.spin = 0; }
    return;
  }
  if (p.kind !== "fold") return wear(p, p.kind, DEVICES[p.kind], picture(p.app, p.kind));
  if (p.phase === "idle" && !calm) p.unfold = THREE.MathUtils.clamp(p.unfold + (want ? dt / 0.9 : -dt / 0.5), 0, 1);
  // Fully open it is one flat piece, with no line across the screen or the frame.
  if (p.unfold === 1) wear(p, "open", DEVICES.fold, paint(p.app, DEVICES.fold.sw, DEVICES.fold.sh, false));
  else halves(p, p.unfold * p.unfold * (3 - 2 * p.unfold));
}

const phones = apps.map((app) => {
  const g = new THREE.Group(), face = new THREE.Object3D(), solo = new THREE.Group();
  // `face` marks where the screen is, so the page layer can be pinned to it.
  face.position.z = 0.083;
  const body = new THREE.Mesh(new THREE.BufferGeometry(), shell), glass = new THREE.Mesh(new THREE.BufferGeometry());
  glass.position.z = 0.083;
  solo.add(body, glass);
  g.add(face, solo);
  g.traverse((o) => (o.userData.phone = g));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(g, shadow);
  // The front phone's screen: logo, name, then the way in.
  const screen = document.createElement("div");
  screen.className = "screen";
  screen.style.setProperty("--a", app.accent);
  screen.innerHTML = `<i></i><img src="/icons/${app.id}.png" alt=""><strong>${app.name}</strong><video ${app.video ? `src="${app.video}"` : ""} ${app.poster ? `poster="${app.poster}"` : ""} muted loop playsinline preload="metadata" aria-label="${app.name} video"></video><button class="sound" type="button" aria-pressed="false">${soundIcon}<span>Play with sound</span></button><button class="enter" type="button">Explore</button>`;
  screen.dataset.app = app.id;
  screen.dataset.device = mode;
  const video = screen.querySelector("video");
  video.muted = true;
  video.onclick = () => enter(apps.indexOf(app));
  // An app without a video can show a picture in its place (the poster), with no sound button.
  if (!app.video) { video.hidden = !app.poster; screen.querySelector(".sound").hidden = true; }
  const sound = screen.querySelector(".sound");
  sound.onclick = () => {
    const on = video.muted;
    setSound(video, sound, on);
    if (on) { video.currentTime = 0; video.play().catch(() => {}); }
  };
  sound.onpointerenter = () => (held = true);
  sound.onpointerleave = () => (held = false);
  const button = screen.querySelector(".enter");
  button.onclick = () => enter(apps.indexOf(app));
  button.onpointerenter = () => (held = true);
  button.onpointerleave = () => (held = false);
  document.body.append(screen);
  return { app, g, face, solo, body, glass, shadow, screen, video, sound, kind: mode, phase: "idle", t: 0, unfold: 0, spin: 0, reveal: 0, playing: false, timer: 0 };
});

function theme(mode) {
  root.dataset.theme = mode;
  const dark = mode === "dark";
  scene.environmentIntensity = dark ? 0.55 : 1;
  key.intensity = dark ? 1.1 : 0.8;
  rings.forEach((r) => r.material.color.set(dark ? 0x8f8cc0 : 0xffffff));
  shell.color.set(dark ? 0x55546a : 0xe9e7ee);
  shadowMat.opacity = dark ? 0.55 : 1;
  skins.forEach((skin) => {
    if (skin.faces.length) skin.material.map = skin.faces[+dark];
  });
}
const stored = (() => { try { return localStorage.getItem("mk-theme"); } catch { return null; } })();
theme(stored || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
// The new theme grows out of the button as a circle while the button turns.
const revealTheme = (button, swap) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
  button.animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(180deg) scale(.72)" }, { transform: "rotate(360deg) scale(1)" }], { duration: 650, easing: "cubic-bezier(.45,0,.2,1)" });
  if (!document.startViewTransition) return swap();
  const box = button.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(swap).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.45,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
    );
  }, () => {});
};
$(".theme").onclick = () => {
  const next = isDark() ? "light" : "dark";
  try { localStorage.setItem("mk-theme", next); } catch {}
  revealTheme($(".theme"), () => theme(next));
};

const switcher = document.createElement("div");
switcher.className = "forms";
switcher.setAttribute("role", "group");
switcher.setAttribute("aria-label", "Show the apps on");
for (const [id, label, drawing] of FORMS) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.setAttribute("aria-pressed", id === mode);
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${drawing}</svg><span>${label}</span>`;
  b.onclick = () => {
    mode = id;
    since = 0;
    switcher.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    try { localStorage.setItem("mk-device", id); } catch {}
  };
  switcher.append(b);
}
document.body.append(switcher);

const copy = $(".intro .swap"), facts = $(".facts"), veil = $(".veil");
const tabs = apps.map((app, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", app.name);
  b.innerHTML = `<img src="/icons/${app.id}.png" alt="">`;
  b.onclick = () => { autoplay = false; go(i); };
  $("nav").append(b);
  return b;
});

let pos = -0.4, target = 0, active = -1, since = 0, drag = null, moved = 0, open = false, leaving = false, dive = 0;
const mod = (n) => ((n % N) + N) % N;
function go(i) {
  let d = mod(i - mod(Math.round(target)));
  if (d > N / 2) d -= N;
  target = Math.round(target) + d;
  since = 0;
}
function write(app) {
  root.style.setProperty("--accent", app.accent);
  $(".title").innerHTML = `<p class="slogan">${app.slogan}</p><h2>${app.name}</h2>`;
  copy.innerHTML = app.intro;
  facts.innerHTML = app.facts.map(([name, title, text], n) => `<div class="fact" style="--n:${n}">${icon(name)}<div><b>${title}</b><p>${text}</p></div></div>`).join("");
}
function show(i) {
  const first = active === -1;
  active = i;
  since = 0;
  tabs.forEach((t, n) => t.setAttribute("aria-current", n === i));
  if (first) { write(apps[i]); return size(); }
  document.body.classList.add("turning");
  setTimeout(() => { write(apps[active]); size(); document.body.classList.remove("turning"); }, 280);
}
// Explore: the camera dives into the phone, then the app's own page takes over.
function enter(i) {
  go(i);
  write(apps[i]);
  veil.style.setProperty("--from", apps[i].from);
  veil.style.setProperty("--from-dark", apps[i].fromDark);
  open = true;
}
function arrive() {
  const app = apps[mod(Math.round(target))];
  leaving = true;
  try { sessionStorage.setItem("mk-enter", "1"); } catch {}
  location.href = `/${app.id}/`;
}
// Coming back with the browser's Back button finds the ring as it was.
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  open = leaving = false;
  dive = since = 0;
});
function fromHash() {
  const i = apps.findIndex((a) => "#" + a.id === location.hash);
  if (i >= 0) { autoplay = false; go(i); }
}
addEventListener("hashchange", fromHash);
facts.onpointermove = (e) => {
  const card = e.target.closest(".fact");
  facts.querySelectorAll(".fact").forEach((c) => (c.style.transform = ""));
  if (!card || calm) return;
  const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
  card.style.transform = `perspective(700px) rotateY(${x * 14}deg) rotateX(${-y * 16}deg) scale(1.03)`;
};
facts.onpointerleave = () => facts.querySelectorAll(".fact").forEach((c) => (c.style.transform = ""));
document.querySelectorAll(".side").forEach((s) => {
  s.onpointerenter = () => (held = true);
  s.addEventListener("pointerleave", () => (held = false));
});
addEventListener("keydown", (e) => {
  if (open) return;
  if (e.key === "ArrowRight") go(mod(Math.round(target) + 1));
  if (e.key === "ArrowLeft") go(mod(Math.round(target) - 1));
});

const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), el = renderer.domElement;
const pick = (e) => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  const hit = ray.intersectObjects(phones.map((p) => p.g), true)[0];
  return hit ? phones.findIndex((p) => p.g === hit.object.userData.phone) : -1;
};
el.onpointerdown = (e) => { drag = e.clientX; moved = 0; el.setPointerCapture(e.pointerId); };
el.onpointermove = (e) => {
  if (drag === null) { el.style.cursor = pick(e) >= 0 ? "pointer" : "grab"; return; }
  const dx = e.clientX - drag;
  drag = e.clientX;
  moved += Math.abs(dx);
  target -= dx / 260;
};
el.onpointerup = (e) => {
  drag = null;
  target = Math.round(target);
  since = 0;
  if (moved >= 6) return;
  const i = pick(e);
  if (i < 0) return;
  if (i !== active) go(i);
  else enter(i);
};
el.onpointercancel = () => { drag = null; target = Math.round(target); };

// Where the front phone's screen sits, in pixels. The camera stays level, so that
// screen is a true rectangle and the front layer can be laid over it.
const half = Math.tan(THREE.MathUtils.degToRad(15));
let view;
function size() {
  const W = innerWidth, H = innerHeight;
  const split = H <= 520 && W > H && W >= 560, narrow = !split && W <= 1150, wide = !split && !narrow;
  document.body.classList.toggle("wide", wide);
  document.body.classList.toggle("split", split);
  renderer.setSize(W, H);
  camera.aspect = W / H;
  const titleBottom = () => $(".title").offsetTop + $(".title").offsetHeight;
  let h, x = W / 2, y, spread = 1, base = 340;
  if (narrow) {
    const top = titleBottom() + 10;
    h = Math.min(Math.max(H - 330, 230), H * 0.5, (W * 0.64 * PH) / PW);
    y = top + h / 2;
    base = 290;
  } else if (split) {
    h = H - 76;
    x = W * 0.23;
    y = 52 + h / 2;
    base = 280;
    spread = 0.6;
  } else {
    const left = $(".intro").getBoundingClientRect().right, right = $(".facts").getBoundingClientRect().left;
    x = (left + right) / 2;
    root.style.setProperty("--stage-x", `${x}px`);
    const top = titleBottom() + 16;
    h = Math.min(H - top - 88, 640);
    y = top + h / 2;
    // Pixels per world unit where the two waiting phones stand.
    const unit = H / 2 / ((FACE + (PH * H) / (2 * half * h) + 1.5 * R) * half);
    spread = THREE.MathUtils.clamp(((right - left) / 2 - 24 - 0.66 * unit) / (R * 0.866 * unit), 0.5, 1.15);
  }
  if (!wide) root.style.setProperty("--stage-x", "50%");
  root.style.setProperty("--rail-top", `${y + h / 2 + 12}px`);
  rings.forEach((r) => (r.scale.x = spread));
  view = { W, H, h, x, y, spread, base };
  // Wider devices shrink until they fit the space the front one has.
  view.room = wide ? $(".facts").getBoundingClientRect().left - $(".intro").getBoundingClientRect().right - 24 : split ? W * 0.44 : W * 0.84;
  if (wide) view.room *= 0.62;
}

// Stretches a w×h element onto any four points, so a screen can follow its phone as it turns.
function pin(el, w, h, [p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.transform = `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}
const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]], point = new THREE.Vector3();
addEventListener("resize", size);
size();
fromHash();

const clock = new THREE.Clock(), smooth = (x) => x * x * (3 - 2 * x), lerp = THREE.MathUtils.lerp;
let time = 0;
// The loading cover goes once every screen is painted and a couple of frames have been drawn.
Promise.allSettled(pending).then(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))).then(() => root.classList.remove("ring-boot"));
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  time += dt;
  if (drag === null && !held && !calm && !open && autoplay && phones.every((p) => p.video.muted)) since += dt;
  if (since > HOLD) { target = Math.round(target) + 1; since = 0; }
  pos += (target - pos) * (calm ? 1 : 1 - Math.pow(0.02, dt));
  const settled = !open && dive === 0 && drag === null && Math.abs(target - pos) < 0.012;
  if (settled) pos = target;
  dive = calm ? +open : THREE.MathUtils.clamp(dive + (open ? dt : -dt) / 1.1, 0, 1);
  const d = smooth(dive);
  const now = mod(Math.round(pos));
  if (!open && now !== active) show(now);
  veil.style.opacity = THREE.MathUtils.smoothstep(d, 0.6, 1);
  if (open && dive === 1 && !leaving) arrive();

  // Mid-turn the phones draw in, so they never sweep under the text on either side.
  const between = pos - Math.floor(pos), tuck = 1 - 1.4 * between * (1 - between);
  phones.forEach((p, i) => {
    let a = (i - pos) * STEP;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const front = smooth(Math.max(0, 1 - Math.abs(a) / STEP));
    reshape(p, front, dt);
    const bob = calm ? 0 : Math.sin(time * 0.9 + i * 2) * 0.035 * (1 - front);
    p.g.position.set(Math.sin(a) * R * view.spread * tuck, MID + bob, Math.cos(a) * R - R + front * FRONT);
    // Each device waits small and grows to the size that fits as it comes forward.
    const scaleOf = (kind) => lerp(DEVICES[kind].rest, Math.min(1, view.room / ((DEVICES[kind].sw + DEVICES[kind].rim) * (view.h / PH))), front);
    const morphing = p.phase === "morph";
    p.g.scale.setScalar(morphing ? lerp(scaleOf(p.kind), scaleOf(p.goal), p.blend) : scaleOf(p.kind));
    p.g.rotation.set(0, -Math.sign(a) * (1 - front) * 0.45 + p.spin, 0);
    p.shadow.position.set(p.g.position.x, 0.01, p.g.position.z);
    const wide = morphing
      ? lerp(outline(p.kind).sw, outline(p.goal).sw, p.blend)
      : p.kind === "fold" ? SHUT.sw * (1 + p.unfold) : DEVICES[p.kind].sw;
    p.shadow.scale.set((p.g.scale.x * wide) / PW, p.g.scale.x, 1);
    p.front = front;
  });

  // Level camera; the picture is shifted (not the camera turned) to place the front screen.
  const { W, H } = view;
  const z = FACE + (PH * H) / (2 * half * view.h);
  const camY = MID + 0.75 * (1 - d);
  camera.position.set(0, camY, lerp(z, 3.4, d));
  camera.lookAt(0, camY, 0);
  const py = H / 2 - ((MID - camY) / ((camera.position.z - FACE) * half)) * (H / 2);
  camera.setViewOffset(W, H, lerp(W / 2 - view.x, 0, d), lerp(py - view.y, 0, d), W, H);
  if (dive < 1) renderer.render(scene, camera);

  // Each screen rides on its phone and fades in step with it coming forward.
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  // The layer stays on while the camera dives, so we travel into the screen.
  const inward = 1 - THREE.MathUtils.smoothstep(d, 0.55, 0.9);
  phones.forEach((p, i) => {
    const screen = p.screen;
    // The page layer leaves while a device changes shape and comes back once it has.
    const ready = p.phase === "idle" && p.kind === mode && (p.kind !== "fold" || p.unfold === 1);
    p.reveal = calm ? +ready : THREE.MathUtils.clamp(p.reveal + (ready ? dt / 0.3 : -dt / 0.15), 0, 1);
    const shown = smooth(THREE.MathUtils.clamp((p.front - 0.34) / 0.32, 0, 1)) * smooth(p.reveal) * inward;
    const { sw, sh, r } = DEVICES[p.kind], width = (sw / PW) * view.base;
    if (screen.dataset.device !== p.kind) screen.dataset.device = p.kind;
    const seen = shown > 0.01;
    screen.style.visibility = seen ? "visible" : "hidden";
    screen.style.opacity = shown;
    screen.style.zIndex = i === active ? 1 : 0;
    screen.style.borderRadius = `${(r / sw) * width}px`;
    if (p.front > 0.75 && ready) screen.classList.add("go");
    else if (!seen) screen.classList.remove("go");
    // The video starts once the logo has moved out of its way.
    const playing = p.front > 0.75 && ready && !open;
    if (playing !== p.playing) {
      p.playing = playing;
      clearTimeout(p.timer);
      if (playing && !calm && !navigator.connection?.saveData) p.timer = setTimeout(() => p.video.play().catch(() => {}), 1300);
      else { p.video.pause(); setSound(p.video, p.sound, false); }
    }
    screen.classList.toggle("live", seen && settled && i === active);
    if (!seen) return;
    pin(screen, width, (width * sh) / sw, corners.map(([cx, cy]) => {
      p.face.localToWorld(point.set((cx * sw) / 2, (cy * sh) / 2, 0)).project(camera);
      return { x: ((point.x + 1) / 2) * W, y: ((1 - point.y) / 2) * H };
    }));
  });
});
