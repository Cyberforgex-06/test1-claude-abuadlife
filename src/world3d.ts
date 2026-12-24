// 3D campus view (default). Built procedurally from the real campus map pins in the Harmattan Afternoon style.
// Blender-made GLB buildings can later replace the generated blocks one by one without changing the game code.
import * as THREE from 'three';
import { AvatarRecipe, HAIR_COLOURS, OUTFIT_COLOURS, Place, PLACE_BY_ID, PLACES, SKIN_TONES } from '../shared/data';
import { season, wat } from '../shared/rules';
import type { MapMarker } from './map';

const C = {
  peach: 0xf0dcc0, peachShade: 0xe2c7a3, maroon: 0x6e1f2a, terracotta: 0xb5482a, glass: 0x5f86a3, white: 0xf3efe7,
  asphalt: 0x5d5955, path: 0xcdbfa8, grass: 0xa3bb6e, grassDry: 0xbfc085, trunk: 0x6b4a32, leaf: 0x4f7a3a,
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 1013904223) >>> 0) / 4294967296;
}

/** World position: x east, z = -north. */
const W = (x: number, y: number) => new THREE.Vector3(x, 0, -y);

function windowTexture(lit: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = lit ? '#000000' : '#f0dcc0';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = lit ? (i % 2 ? '#ffd88a' : '#f5c66b') : '#3e4f5c';
    g.fillRect(4 + i * 15, 22, 10, 26);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  return t;
}

interface Figure { group: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D }

function makeFigure(skin: number, hair: number, outfit: number, scale = 3.2): Figure {
  const group = new THREE.Group();
  const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const trousers = mat(0x2a1a17);
  const top = mat(outfit);
  const skinM = mat(skin);
  const legL = new THREE.Group(), legR = new THREE.Group();
  const l1 = box(0.22, 0.85, 0.22, trousers); l1.position.y = -0.42; legL.add(l1); legL.position.set(-0.13, 0.85, 0);
  const l2 = l1.clone(); legR.add(l2); legR.position.set(0.13, 0.85, 0);
  const torso = box(0.55, 0.7, 0.3, top); torso.position.y = 1.2;
  const armL = new THREE.Group(), armR = new THREE.Group();
  const a1 = box(0.16, 0.65, 0.16, top); a1.position.y = -0.3; armL.add(a1); armL.position.set(-0.37, 1.5, 0);
  const a2 = a1.clone(); armR.add(a2); armR.position.set(0.37, 1.5, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinM); head.position.y = 1.78;
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(hair));
  hairM.position.y = 1.8;
  group.add(legL, legR, torso, armL, armR, head, hairM);
  group.scale.setScalar(scale);
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { group, legL, legR, armL, armR };
}

function animateWalk(f: Figure, t: number, moving: boolean) {
  const swing = moving ? Math.sin(t * 9) * 0.6 : 0;
  f.legL.rotation.x = swing; f.legR.rotation.x = -swing;
  f.armL.rotation.x = -swing * 0.8; f.armR.rotation.x = swing * 0.8;
}

export class World3D {
  selected: string | null = null;
  current: string | null = null;
  home: string | null = null;
  marker: MapMarker | null = null;
  onSelect: (placeId: string | null) => void = () => {};

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 1, 4000);
  private sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private hemi = new THREE.HemisphereLight(0xdfe9f5, 0x8a7a55, 1.1);
  private buildings: THREE.Object3D[] = [];
  private doors = new Map<string, THREE.Vector3>();
  private windowMats: THREE.MeshLambertMaterial[] = [];
  private ground!: THREE.Mesh;
  private player!: Figure;
  private npcs: Array<{ f: Figure; from: THREE.Vector3; to: THREE.Vector3; t: number; speed: number }> = [];
  private ringSel: THREE.Mesh;
  private ringCur: THREE.Mesh;
  private labels: HTMLDivElement;
  private labelEls = new Map<string, HTMLDivElement>();
  private dist = 85;
  private azimuth = Math.PI * 0.25;
  private polar = 1.0;
  private target = new THREE.Vector3();
  private playerPos = new THREE.Vector3();
  private pointers = new Map<number, { x: number; y: number }>();
  private dragged = 0;
  private pinch = 0;
  private running = true;
  private clock = new THREE.Clock();
  private lastLight = 0;
  private raycaster = new THREE.Raycaster();
  private sunDir = new THREE.Vector3(0.3, 1, 0.2).normalize();

  constructor(private canvas: HTMLCanvasElement, private wrap: HTMLElement, avatar: AvatarRecipe, private lowPower: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5));
    this.renderer.shadowMap.enabled = !lowPower;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = !lowPower;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -160; sc.right = sc.top = 160; sc.near = 10; sc.far = 900;
    this.sun.shadow.bias = -0.0008;

    this.buildGround();
    this.buildRoads();
    for (const p of PLACES) this.buildPlace(p);
    this.buildTrees();
    this.buildPeople(avatar);

    const ring = (colour: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(20, 23.5, 48), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.25; m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.ringSel = ring(C.terracotta);
    this.ringCur = ring(0x4f7a3a);

    this.labels = document.createElement('div');
    this.labels.className = 'labels3d';
    wrap.appendChild(this.labels);

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.pointers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.updateLighting(new Date());
    this.loop();
  }

  // ------------------------------------------------------------ public API (same as the 2D map)
  centreOn(placeId: string) {
    const p = PLACE_BY_ID[placeId];
    if (p && !this.marker) { this.playerPos.copy(this.doorOf(p.id)); this.target.copy(this.playerPos); }
    this.dist = 85; this.polar = 1.0;
  }

  zoom(f: number) {
    this.dist = Math.max(25, Math.min(900, this.dist / f));
  }

  draw() {
    // Rendering runs continuously; this just keeps the selection rings in sync.
    const place = (id: string | null) => (id ? PLACE_BY_ID[id] : undefined);
    const s = place(this.selected), c = place(this.current);
    this.ringSel.visible = Boolean(s); if (s) this.ringSel.position.set(s.x, 0.25, -s.y);
    this.ringCur.visible = Boolean(c) && c !== s; if (c) this.ringCur.position.set(c.x, 0.2, -c.y);
  }

  setTime(now: Date) {
    if (now.getTime() - this.lastLight > 30_000) this.updateLighting(now);
  }

  dispose() {
    this.running = false;
    this.labels.remove();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------ world building
  private buildGround() {
    const dry = season(new Date()) === 'harmattan';
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2000), new THREE.MeshLambertMaterial({ color: dry ? C.grassDry : C.grass }));
    g.rotation.x = -Math.PI / 2; g.position.set(100, 0, 165); g.receiveShadow = true;
    this.ground = g;
    this.scene.add(g);
  }

  private buildRoads() {
    // Connect every place to its two nearest neighbours: a believable path network between the real pins.
    const edges = new Set<string>();
    for (const a of PLACES) {
      const near = PLACES.filter((b) => b !== a).map((b) => ({ b, d: Math.hypot(a.x - b.x, a.y - b.y) })).sort((p, q) => p.d - q.d).slice(0, 2);
      for (const { b } of near) edges.add([a.id, b.id].sort().join('|'));
    }
    const list = [...edges].map((e) => e.split('|').map((id) => PLACE_BY_ID[id]));
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), new THREE.MeshLambertMaterial({ color: C.asphalt }), list.length);
    const kerb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.2, 1), new THREE.MeshLambertMaterial({ color: 0xe9e4da }), list.length * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([a, b], i) => {
      const pa = W(a.x, a.y), pb = W(b.x, b.y);
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const len = pa.distanceTo(pb);
      q.setFromAxisAngle(up, Math.atan2(-(pb.z - pa.z), pb.x - pa.x));
      m.compose(mid.clone().setY(0.06), q, new THREE.Vector3(len, 1, 7));
      mesh.setMatrixAt(i, m);
      for (const side of [-1, 1]) {
        const off = new THREE.Vector3(0, 0, side * 3.9).applyQuaternion(q);
        m.compose(mid.clone().add(off).setY(0.1), q, new THREE.Vector3(len, 1, 0.5));
        kerb.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m);
      }
    });
    mesh.receiveShadow = true;
    this.scene.add(mesh, kerb);
  }

  private nearestGap(p: Place) {
    let d = Infinity;
    for (const o of PLACES) if (o !== p) d = Math.min(d, Math.hypot(o.x - p.x, o.y - p.y));
    return d;
  }

  private walls(w: number, d: number, floors: number, colour = C.peach): THREE.Mesh {
    const h = floors * 3.6;
    const day = windowTexture(false), lit = windowTexture(true);
    day.repeat.set(Math.max(1, Math.round(w / 6)), floors);
    lit.repeat.copy(day.repeat);
    const mat = new THREE.MeshLambertMaterial({ map: day, color: colour === C.peach ? 0xffffff : colour, emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: 0 });
    this.windowMats.push(mat);
    const roofMat = new THREE.MeshLambertMaterial({ color: C.peachShade });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, roofMat, roofMat, mat, mat]);
    mesh.position.y = h / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  private hipRoof(w: number, d: number, top: number, colour = C.terracotta) {
    const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    geo.rotateY(Math.PI / 4); // square base aligned with the walls, side length 1
    const r = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colour, flatShading: true }));
    r.scale.set(w + 2.4, Math.min(w, d) * 0.32, d + 2.4);
    r.position.y = top + r.scale.y / 2;
    r.castShadow = true;
    return r;
  }

  private gableRoof(w: number, d: number, top: number, colour = C.terracotta) {
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 1, 0), new THREE.Vector2(d / 2 + 1, 0), new THREE.Vector2(0, d * 0.35)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w + 2, bevelEnabled: false });
    geo.translate(0, 0, -(w + 2) / 2);
    const r = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colour, flatShading: true }));
    r.rotation.y = Math.PI / 2;
    r.position.y = top;
    r.castShadow = true;
    return r;
  }

  private pilasters(w: number, d: number, h: number) {
    const n = Math.max(2, Math.round(w / 7));
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, h, 0.7), new THREE.MeshLambertMaterial({ color: C.maroon }), n * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / (n - 1)) * i;
      m.makeTranslation(x, h / 2, d / 2 + 0.3); inst.setMatrixAt(i * 2, m);
      m.makeTranslation(x, h / 2, -d / 2 - 0.3); inst.setMatrixAt(i * 2 + 1, m);
    }
    inst.castShadow = true;
    return inst;
  }

  private block(g: THREE.Group, w: number, d: number, floors: number, roof: 'hip' | 'gable' | 'flat', opts: { glass?: boolean; colour?: number; pilasters?: boolean } = {}) {
    const h = floors * 3.6;
    g.add(this.walls(w, d, floors, opts.colour));
    if (opts.pilasters !== false && floors > 1) g.add(this.pilasters(w, d, h));
    if (roof === 'hip') g.add(this.hipRoof(w, d, h));
    if (roof === 'gable') g.add(this.gableRoof(w, d, h));
    if (opts.glass) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, h * 0.92, 0.8), new THREE.MeshLambertMaterial({ color: C.glass, emissive: 0x1c3346, emissiveIntensity: 0.3 }));
      glass.position.set(0, h * 0.48, d / 2 + 0.5);
      g.add(glass);
    }
  }

  private buildPlace(p: Place) {
    const g = new THREE.Group();
    const s = Math.max(0.35, Math.min(1, this.nearestGap(p) / 46));
    const r = hash(p.id);
    switch (p.id) {
      case 'whiterock': {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 40, 24), new THREE.MeshLambertMaterial({ color: C.white }));
        tower.position.y = 20; tower.castShadow = true; g.add(tower);
        const wingL = new THREE.Group(); this.block(wingL, 30, 16, 4, 'flat', { colour: C.white, pilasters: false }); wingL.position.x = -22; g.add(wingL);
        const wingR = new THREE.Group(); this.block(wingR, 30, 16, 4, 'flat', { colour: C.white, pilasters: false }); wingR.position.x = 22; g.add(wingR);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 1.2, 24), new THREE.MeshLambertMaterial({ color: C.terracotta })); cap.position.y = 40.6; g.add(cap);
        break;
      }
      case 'ptcf': {
        this.block(g, 48 * s, 34 * s, 3, 'hip', { pilasters: true });
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.8, 32), new THREE.MeshLambertMaterial({ color: C.white }));
        disc.rotation.x = Math.PI / 2; disc.position.set(0, 7, (34 * s) / 2 + 0.8); g.add(disc);
        for (const side of [-1, 1]) {
          const stairs = new THREE.Mesh(new THREE.BoxGeometry(4, 5, 12), new THREE.MeshLambertMaterial({ color: 0xd9d4cc }));
          stairs.position.set(side * 10, 2.5, (34 * s) / 2 + 6); stairs.rotation.y = side * 0.35; g.add(stairs);
        }
        break;
      }
      case 'planetarium': {
        this.block(g, 26, 26, 1, 'flat', { pilasters: false });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: C.white }));
        dome.position.y = 3.6; dome.castShadow = true; g.add(dome);
        break;
      }
      case 'hangar': {
        const arc = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 44, 24, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0xa9b3b8, side: THREE.DoubleSide }));
        arc.rotation.z = Math.PI / 2; arc.rotation.y = Math.PI / 2; arc.castShadow = true; g.add(arc);
        break;
      }
      case 'helipad': {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.4, 32), new THREE.MeshLambertMaterial({ color: 0x55524f }));
        pad.position.y = 0.2; g.add(pad);
        const h = new THREE.Mesh(new THREE.TorusGeometry(10, 0.6, 4, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        h.rotation.x = -Math.PI / 2; h.position.y = 0.45; g.add(h);
        break;
      }
      case 'gate': {
        for (const side of [-1, 1]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 4), new THREE.MeshLambertMaterial({ color: C.white }));
          pillar.position.set(side * 12, 6, 0); pillar.castShadow = true; g.add(pillar);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 4.5), new THREE.MeshLambertMaterial({ color: C.maroon }));
        beam.position.y = 13; g.add(beam);
        break;
      }
      case 'pavilion': {
        const field = new THREE.Mesh(new THREE.PlaneGeometry(105, 68), new THREE.MeshLambertMaterial({ color: 0x5e8f3e }));
        field.rotation.x = -Math.PI / 2; field.position.y = 0.15; field.receiveShadow = true; g.add(field);
        const stand = new THREE.Group(); this.block(stand, 60, 10, 2, 'gable', { pilasters: false }); stand.position.z = -42; g.add(stand);
        break;
      }
      case 'tdc': {
        this.block(g, 56, 36, 3, 'gable', { pilasters: true });
        const court = new THREE.Mesh(new THREE.PlaneGeometry(28, 15), new THREE.MeshLambertMaterial({ color: 0xb5482a }));
        court.rotation.x = -Math.PI / 2; court.position.set(0, 0.16, 32); g.add(court);
        break;
      }
      default: {
        const glass = ['ict', 'col-sms', 'col-eng', 'clinsci'].includes(p.id);
        if (p.kind === 'hostel') this.block(g, 62 * s, 16 * s, 4, 'hip', {});
        else if (p.kind === 'academic') this.block(g, 46 * s, 26 * s, glass ? 5 : 4, 'hip', { glass });
        else if (p.kind === 'medical') this.block(g, 56 * s, 28 * s, 4, 'hip', { colour: C.white, glass: true });
        else if (p.kind === 'food') this.block(g, 28 * s, 18 * s, 1, 'gable', {});
        else if (p.kind === 'worship') this.block(g, 34 * s, 22 * s, 2, 'gable', { pilasters: true });
        else if (p.kind === 'shop') this.block(g, 36 * s, 22 * s, 1, 'flat', {});
        else this.block(g, 18 * s, 14 * s, 2, 'hip', {});
      }
    }
    g.position.copy(W(p.x, p.y));
    g.rotation.y = (r < 0.5 ? 0 : Math.PI / 2) + (r - 0.5) * 0.3;
    const box = new THREE.Box3().setFromObject(g);
    const depth = (box.max.z - box.min.z + box.max.x - box.min.x) / 4;
    const door = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).multiplyScalar(Math.min(40, depth + 7));
    this.doors.set(p.id, W(p.x, p.y).add(door));
    g.userData.placeId = p.id;
    g.traverse((o) => { o.userData.placeId = p.id; });
    this.buildings.push(g);
    this.scene.add(g);
  }

  private buildTrees() {
    const rand = rng(1234);
    const spots: THREE.Vector3[] = [];
    const clear = (x: number, y: number) => PLACES.every((p) => Math.hypot(p.x - x, p.y - y) > 34);
    while (spots.length < 520) {
      const x = -560 + rand() * 1320, y = -640 + rand() * 940;
      if (clear(x, y)) spots.push(W(x, y));
    }
    const n = spots.length;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 6, 6), new THREE.MeshLambertMaterial({ color: C.trunk }), n);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    spots.forEach((p, i) => {
      const columnar = rand() < 0.18; // Ashoka-style trees
      const size = 0.7 + rand() * 0.8;
      m.compose(p.clone().setY(3 * size), q, new THREE.Vector3(size, size, size));
      trunks.setMatrixAt(i, m);
      const crownScale = columnar ? new THREE.Vector3(2.2, 8, 2.2).multiplyScalar(size) : new THREE.Vector3(6, 4.5, 6).multiplyScalar(size);
      m.compose(p.clone().setY(6 * size + crownScale.y * 0.6), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6), crownScale);
      crowns.setMatrixAt(i, m);
      crowns.setColorAt(i, col.setHSL(0.24 + rand() * 0.06, 0.35 + rand() * 0.15, 0.27 + rand() * 0.1));
    });
    trunks.castShadow = crowns.castShadow = true;
    this.scene.add(trunks, crowns);
  }

  private buildPeople(avatar: AvatarRecipe) {
    const hex = (s: string) => parseInt(s.slice(1), 16);
    this.player = makeFigure(hex(SKIN_TONES[avatar.skin] ?? SKIN_TONES[4]), hex(HAIR_COLOURS[avatar.hairColour] ?? HAIR_COLOURS[0]), hex(OUTFIT_COLOURS[avatar.outfit] ?? OUTFIT_COLOURS[0]));
    this.scene.add(this.player.group);
    const rand = rng(99);
    for (let i = 0; i < 28; i++) {
      const f = makeFigure(hex(SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)]), hex(HAIR_COLOURS[Math.floor(rand() * 3)]), hex(OUTFIT_COLOURS[Math.floor(rand() * OUTFIT_COLOURS.length)]));
      const a = PLACES[Math.floor(rand() * PLACES.length)], b = PLACES[Math.floor(rand() * PLACES.length)];
      this.npcs.push({ f, from: this.doorOf(a.id), to: this.doorOf(b.id), t: rand(), speed: 2.5 + rand() * 2 });
      this.scene.add(f.group);
    }
  }

  private doorOf(id: string): THREE.Vector3 {
    const p = PLACE_BY_ID[id];
    return (this.doors.get(id) ?? W(p.x, p.y)).clone();
  }

  /** Where the player stands: at a building's entrance, or along the path while walking. */
  private playerSpot(m: MapMarker): THREE.Vector3 {
    let nearest: Place | null = null;
    for (const p of PLACES) if (Math.hypot(p.x - m.x, p.y - m.y) < 0.5) nearest = p;
    if (nearest) return this.doorOf(nearest.id);
    return W(m.x, m.y).add(new THREE.Vector3(0, 0, 12));
  }

  // ------------------------------------------------------------ lighting from real West Africa Time
  private updateLighting(now: Date) {
    this.lastLight = now.getTime();
    const t = wat(now);
    const hours = t.hour + t.minute / 60;
    const dayFrac = (hours - 6.3) / 12.4; // roughly sunrise 6:20, sunset 18:40
    const harmattan = season(now) === 'harmattan';
    let skyTop: THREE.Color, intensity: number, night: number;
    if (dayFrac > 0 && dayFrac < 1) {
      const elev = Math.sin(Math.PI * dayFrac);
      const az = Math.PI * dayFrac; // east to west
      this.sunDir.set(Math.cos(az) * 400, 60 + elev * 420, -120).normalize();
      intensity = 0.6 + elev * 2.0;
      const warm = 1 - elev;
      this.sun.color.setRGB(1, 0.93 - warm * 0.25, 0.82 - warm * 0.4);
      skyTop = new THREE.Color().setRGB(0.62 + warm * 0.25, 0.74 - warm * 0.05, 0.86 - warm * 0.25);
      if (harmattan) skyTop.lerp(new THREE.Color(0xe8dcc4), 0.35);
      night = 0;
    } else {
      this.sunDir.set(-200, 300, 200).normalize();
      this.sun.color.set(0x9fb2d8);
      intensity = 0.35;
      skyTop = new THREE.Color(0x0f1b2e);
      night = 1;
    }
    this.sun.intensity = intensity;
    this.hemi.intensity = night ? 0.45 : 1.1;
    this.hemi.color.set(night ? 0x3a4b6e : 0xdfe9f5);
    this.scene.background = skyTop;
    this.scene.fog = new THREE.Fog(skyTop, harmattan ? 260 : 450, harmattan ? 1100 : 1700);
    for (const m of this.windowMats) m.emissiveIntensity = night ? 0.9 : 0;
  }

  // ------------------------------------------------------------ input
  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    this.dragged = 0;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  private move(e: PointerEvent) {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const now = this.local(e);
    this.pointers.set(e.pointerId, now);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch) this.zoom(d / this.pinch);
      this.pinch = d;
      this.dragged += 10;
      return;
    }
    const dx = now.x - prev.x, dy = now.y - prev.y;
    this.dragged += Math.abs(dx) + Math.abs(dy);
    this.azimuth -= dx * 0.008;
    this.polar = Math.max(0.35, Math.min(1.35, this.polar - dy * 0.005));
  }

  private up(e: PointerEvent) {
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    this.pinch = 0;
    if (this.dragged < 8) this.pick(p.x, p.y);
  }

  private pick(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1), this.camera);
    const hit = this.raycaster.intersectObjects(this.buildings, true)[0];
    this.select(hit?.object.userData.placeId ?? null);
  }

  private select(id: string | null) {
    this.selected = id;
    this.onSelect(id);
    this.draw();
  }

  // ------------------------------------------------------------ frame loop
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (!this.running) return;
    if (!document.body.contains(this.canvas)) { this.dispose(); return; }
    requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    // Player follows the game's marker position (travel is driven by the server's timings).
    if (this.marker) {
      const want = this.playerSpot(this.marker);
      const moving = want.distanceTo(this.playerPos) > 0.05;
      if (moving) {
        const dir = want.clone().sub(this.playerPos);
        this.player.group.rotation.y = Math.atan2(dir.x, dir.z);
      }
      this.playerPos.lerp(want, moving ? Math.min(1, dt * 8) : 1);
      animateWalk(this.player, t, moving);
    }
    this.player.group.position.copy(this.playerPos);

    for (const n of this.npcs) {
      const len = n.from.distanceTo(n.to) || 1;
      n.t += (n.speed * dt) / len;
      if (n.t >= 1) {
        n.from = n.to;
        const p = PLACES[Math.floor(Math.random() * PLACES.length)];
        n.to = this.doorOf(p.id);
        n.t = 0;
      }
      const pos = n.from.clone().lerp(n.to, n.t);
      n.f.group.position.copy(pos);
      n.f.group.rotation.y = Math.atan2(n.to.x - n.from.x, n.to.z - n.from.z);
      animateWalk(n.f, t + n.speed, true);
    }

    this.target.lerp(this.playerPos, Math.min(1, dt * 4));
    const off = new THREE.Vector3(
      Math.sin(this.polar) * Math.sin(this.azimuth), Math.cos(this.polar), Math.sin(this.polar) * Math.cos(this.azimuth),
    ).multiplyScalar(this.dist);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target.x, this.target.y + 4, this.target.z);

    this.sun.target.position.copy(this.target);
    this.sun.position.copy(this.target).addScaledVector(this.sunDir, 420);

    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  };

  private updateLabels() {
    const r = this.canvas.getBoundingClientRect();
    const cand = PLACES.map((p) => ({ p, d: W(p.x, p.y).distanceTo(this.camera.position) }))
      .filter((c) => c.d < this.dist * 3.2 || c.p.id === this.selected || c.p.id === this.current)
      .sort((a, b) => a.d - b.d)
      .slice(0, 14);
    const keep = new Set<string>();
    for (const { p } of cand) {
      const v = W(p.x, p.y).setY(p.kind === 'hostel' || p.kind === 'academic' ? 22 : 12).project(this.camera);
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue;
      keep.add(p.id);
      let el = this.labelEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'label3d';
        el.textContent = p.name;
        el.addEventListener('click', () => this.select(p.id));
        this.labels.appendChild(el);
        this.labelEls.set(p.id, el);
      }
      el.classList.toggle('sel', p.id === this.selected);
      el.classList.toggle('home', p.id === this.home);
      el.style.transform = `translate(${((v.x + 1) / 2) * r.width}px, ${((1 - v.y) / 2) * r.height}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of this.labelEls) if (!keep.has(id)) { el.remove(); this.labelEls.delete(id); }
  }
}

