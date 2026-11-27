/**
 * scene3d.js — Three.js 3-D port scene  (v2 — full simulation)
 * ==============================================================
 * Animated harbour with water, berths, animated cranes, container
 * yard, lighthouse, control tower, breakwater, ship lifecycle
 * (arrive → anchor → dock → load → depart), progress bars, wakes.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/* ── palette ─────────────────────────────────────────────── */
const C = {
  container: 0x38bdf8, bulk: 0xa78bfa, tanker: 0xfb923c, general: 0x4ade80,
  berth: 0x334155, water: 0x0c4a6e, crane: 0xfbbf24, concrete: 0x475569,
  building: 0x1e293b, lighthouse: 0xf1f5f9, red: 0xff4444, green: 0x22c55e,
};

/* ── PortScene ───────────────────────────────────────────── */
export class PortScene {
  constructor(container) {
    this.container = container;
    this.ships = {};
    this.berthMeshes = {};
    this.berthSlots = {};
    this.craneParts = {};     // berthId → { boom, cable, hook }
    this.craneActive = {};    // berthId → bool
    this.progressBars = {};   // shipId → { bar, bg, sprite }
    this.wakes = {};          // shipId → trail points
    this.activeAnims = [];
    this.clock = new THREE.Clock();
    this.speed = 1;
    this.paused = false;
    this._onResize = this._handleResize.bind(this);
  }

  /* ═══════════════════════════════════════════════════════ */
  /*  INIT                                                   */
  /* ═══════════════════════════════════════════════════════ */
  init() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x070d1a);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x070d1a, 0.0018);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 1200);
    this.camera.position.set(-30, 90, 150);
    this.camera.lookAt(0, 0, 10);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2.15;
    this.controls.minDistance = 40;
    this.controls.maxDistance = 300;
    this.controls.target.set(0, 0, 10);

    /* lights */
    this.scene.add(new THREE.AmbientLight(0x6688aa, 0.5));
    const moon = new THREE.DirectionalLight(0xddeeff, 0.9);
    moon.position.set(80, 100, 50);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.left = -120; moon.shadow.camera.right = 120;
    moon.shadow.camera.top = 120;   moon.shadow.camera.bottom = -120;
    this.scene.add(moon);
    this.scene.add(new THREE.DirectionalLight(0x5577aa, 0.3).translateZ(-40));
    // warm accent from lighthouse direction
    const warm = new THREE.PointLight(0xff9944, 0.4, 200);
    warm.position.set(-90, 25, -20);
    this.scene.add(warm);

    this._createSky();
    this._createWater();
    this._createBreakwater();
    this._createContainerYard();
    this._createControlTower();
    this._createLighthouse();
    this._createAnchorBuoys();

    window.addEventListener("resize", this._onResize);
    this._tick();
  }

  dispose() {
    window.removeEventListener("resize", this._onResize);
    cancelAnimationFrame(this._raf);
    this.renderer.dispose();
  }

  /* ═══════════════════════════════════════════════════════ */
  /*  STATIC SCENERY                                         */
  /* ═══════════════════════════════════════════════════════ */

  _createSky() {
    const geo = new THREE.SphereGeometry(500, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec3 vPos; void main(){ vPos=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vPos;
        void main(){
          float h=normalize(vPos).y;
          vec3 lo=vec3(0.03,0.05,0.14);
          vec3 hi=vec3(0.06,0.10,0.24);
          vec3 col=mix(lo,hi,smoothstep(-0.1,0.6,h));
          float star=step(0.9985,fract(sin(dot(vPos.xz,vec2(12.9898,78.233)))*43758.5453));
          col+=star*0.7*step(0.15,h);
          gl_FragColor=vec4(col,1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(geo, mat));
  }

  _createWater() {
    const geo = new THREE.PlaneGeometry(600, 600, 160, 160);
    geo.rotateX(-Math.PI / 2);
    this._waterGeo = geo;
    const mat = new THREE.MeshPhongMaterial({
      color: C.water, transparent: true, opacity: 0.78,
      shininess: 120, specular: 0x222233,
    });
    this._water = new THREE.Mesh(geo, mat);
    this._water.position.y = -1;
    this._water.receiveShadow = true;
    this.scene.add(this._water);
  }

  _animateWater(t) {
    const p = this._waterGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i,
        Math.sin(x * 0.04 + t * 0.7) * 0.7 +
        Math.cos(z * 0.06 + t * 0.5) * 0.5 +
        Math.sin((x + z) * 0.025 + t * 0.4) * 0.4);
    }
    p.needsUpdate = true;
    this._waterGeo.computeVertexNormals();
  }

  _createBreakwater() {
    const mat = new THREE.MeshPhongMaterial({ color: 0x374151 });
    // curved breakwater
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 0.4 - Math.PI * 0.2;
      const r = 110;
      const block = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 4), mat);
      block.position.set(Math.sin(angle) * r - 50, 0.5, Math.cos(angle) * r + 40);
      block.rotation.y = -angle;
      block.castShadow = true;
      this.scene.add(block);
    }
  }

  _createContainerYard() {
    const colors = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xf97316, 0x8b5cf6];
    const mat = colors.map(c => new THREE.MeshPhongMaterial({ color: c }));
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 12; col++) {
        const stack = Math.floor(Math.random() * 3) + 1;
        for (let s = 0; s < stack; s++) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, 2.2, 2),
            mat[(row + col + s) % mat.length]
          );
          box.position.set(-40 + col * 7, 1.1 + s * 2.3, -55 - row * 4);
          box.castShadow = true;
          this.scene.add(box);
        }
      }
    }
    // yard floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(90, 0.3, 24),
      new THREE.MeshPhongMaterial({ color: 0x1e293b })
    );
    floor.position.set(2, -0.1, -65);
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  _createControlTower() {
    const mat = new THREE.MeshPhongMaterial({ color: 0x1e3a5f });
    const matGlass = new THREE.MeshPhongMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.5, shininess: 200,
    });
    // base
    const base = new THREE.Mesh(new THREE.BoxGeometry(10, 20, 10), mat);
    base.position.set(70, 10, -55);
    base.castShadow = true;
    this.scene.add(base);
    // glass top
    const top = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), matGlass);
    top.position.set(70, 23, -55);
    this.scene.add(top);
    // antenna
    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 8, 6),
      new THREE.MeshPhongMaterial({ color: 0xaaaaaa })
    );
    ant.position.set(70, 30, -55);
    this.scene.add(ant);
    // label
    const lbl = this._makeLabel("Port Control");
    lbl.position.set(70, 32, -55);
    this.scene.add(lbl);
  }

  _createLighthouse() {
    const mat = new THREE.MeshPhongMaterial({ color: C.lighthouse });
    const matRed = new THREE.MeshPhongMaterial({ color: 0xef4444 });
    // tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 22, 12), mat);
    tower.position.set(-100, 11, 0);
    tower.castShadow = true;
    this.scene.add(tower);
    // red band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2, 12), matRed);
    band.position.set(-100, 20, 0);
    this.scene.add(band);
    // lantern
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 12, 8),
      new THREE.MeshPhongMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 0.5 })
    );
    lantern.position.set(-100, 23, 0);
    this.scene.add(lantern);
    // rotating beam
    this._lighthouseBeam = new THREE.SpotLight(0xffdd88, 2, 180, 0.15, 0.5, 1);
    this._lighthouseBeam.position.set(-100, 23, 0);
    this._lighthouseBeam.target.position.set(-50, 0, 50);
    this.scene.add(this._lighthouseBeam);
    this.scene.add(this._lighthouseBeam.target);
    // base rocks
    for (let i = 0; i < 8; i++) {
      const rock = new THREE.Mesh(
        new THREE.SphereGeometry(2 + Math.random() * 2, 6, 5),
        new THREE.MeshPhongMaterial({ color: 0x374151 })
      );
      const a = (i / 8) * Math.PI * 2;
      rock.position.set(-100 + Math.cos(a) * 5, 0.5, Math.sin(a) * 5);
      rock.scale.y = 0.5;
      this.scene.add(rock);
    }
  }

  _createAnchorBuoys() {
    const mat = new THREE.MeshPhongMaterial({ color: 0xef4444, emissive: 0x440000 });
    this._anchorPositions = [];
    for (let i = 0; i < 6; i++) {
      const x = -50 + i * 20;
      const z = 80;
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), mat);
      buoy.position.set(x, 0.5, z);
      this.scene.add(buoy);
      this._anchorPositions.push({ x, z });
      // label
      const lbl = this._makeLabel("⚓");
      lbl.position.set(x, 3, z);
      lbl.scale.set(4, 1, 1);
      this.scene.add(lbl);
    }
    // "Anchorage Zone" label
    const zone = this._makeLabel("— Anchorage Zone —");
    zone.position.set(0, 5, 80);
    zone.scale.set(18, 3, 1);
    this.scene.add(zone);
  }

  /* ═══════════════════════════════════════════════════════ */
  /*  BERTHS + CRANES                                        */
  /* ═══════════════════════════════════════════════════════ */

  createBerths(berths) {
    const sx = -((berths.length - 1) * 32) / 2;
    berths.forEach((b, i) => {
      const x = sx + i * 32;
      const z = -28;
      this.berthSlots[b.id] = { x, z };

      // platform
      const pf = new THREE.Mesh(
        new THREE.BoxGeometry(28, 2, 20),
        new THREE.MeshPhongMaterial({ color: C.berth })
      );
      pf.position.set(x, 0.5, z);
      pf.receiveShadow = true;
      pf.castShadow = true;
      this.scene.add(pf);
      this.berthMeshes[b.id] = pf;

      // fenders (rubber bumpers)
      for (let fi = -2; fi <= 2; fi++) {
        const fender = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.3, 2, 6),
          new THREE.MeshPhongMaterial({ color: 0x111111 })
        );
        fender.position.set(x + fi * 5, 1.5, z + 10);
        fender.rotation.x = Math.PI / 2;
        this.scene.add(fender);
      }

      // bollards
      for (let bi = -1; bi <= 1; bi++) {
        const bol = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.5, 1.6, 8),
          new THREE.MeshPhongMaterial({ color: 0x94a3b8 })
        );
        bol.position.set(x + bi * 9, 2, z + 9.5);
        this.scene.add(bol);
      }

      // crane (animated)
      this._buildCrane(b.id, x, z - 7);

      // berth label
      const lbl = this._makeLabel(b.name);
      lbl.position.set(x, 7, z);
      this.scene.add(lbl);

      // status light (green = available)
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 8, 8),
        new THREE.MeshPhongMaterial({ color: C.green, emissive: C.green, emissiveIntensity: 0.6 })
      );
      light.position.set(x + 12, 3, z + 9);
      this.scene.add(light);
      this.berthMeshes[b.id]._statusLight = light;
    });

    // quay wall
    const quay = new THREE.Mesh(
      new THREE.BoxGeometry(berths.length * 32 + 24, 5, 3),
      new THREE.MeshPhongMaterial({ color: 0x1e293b })
    );
    quay.position.set(0, 0, -17);
    quay.castShadow = true;
    this.scene.add(quay);
  }

  _buildCrane(berthId, x, z) {
    const mat = new THREE.MeshPhongMaterial({ color: C.crane });
    const matDark = new THREE.MeshPhongMaterial({ color: 0xb45309 });

    // legs
    for (const dx of [-4, 4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 26, 1.2), mat);
      leg.position.set(x + dx, 13, z);
      leg.castShadow = true;
      this.scene.add(leg);
    }
    // cross beam
    const cross = new THREE.Mesh(new THREE.BoxGeometry(10, 1.5, 1.5), mat);
    cross.position.set(x, 25, z);
    this.scene.add(cross);

    // boom (animated — pivots around Y)
    const boomGroup = new THREE.Group();
    boomGroup.position.set(x, 25.5, z);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 0.8), mat);
    boom.position.x = 6; // offset so rotation swings over water
    boomGroup.add(boom);
    // trolley on boom
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1.5), matDark);
    trolley.position.set(12, -0.8, 0);
    boomGroup.add(trolley);
    // cable
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 14, 4),
      matDark
    );
    cable.position.set(12, -8, 0);
    boomGroup.add(cable);
    // hook/spreader
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 1.5), matDark);
    spreader.position.set(12, -15, 0);
    boomGroup.add(spreader);

    this.scene.add(boomGroup);
    this.craneParts[berthId] = { group: boomGroup, trolley, cable, spreader };
    this.craneActive[berthId] = false;
  }

  startCrane(berthId) { this.craneActive[berthId] = true; this._setBerthLight(berthId, 0xfbbf24); }
  stopCrane(berthId)  { this.craneActive[berthId] = false; this._setBerthLight(berthId, C.green); }

  _setBerthLight(berthId, color) {
    const m = this.berthMeshes[berthId];
    if (m && m._statusLight) {
      m._statusLight.material.color.setHex(color);
      m._statusLight.material.emissive.setHex(color);
    }
  }

  _animateCranes(t) {
    for (const [bid, active] of Object.entries(this.craneActive)) {
      const parts = this.craneParts[bid];
      if (!parts) continue;
      if (active) {
        // swing boom slightly
        parts.group.rotation.y = Math.sin(t * 0.4) * 0.12;
        // trolley moves along boom
        const tx = 6 + Math.sin(t * 0.7) * 6;
        parts.trolley.position.x = tx;
        parts.cable.position.x = tx;
        parts.spreader.position.x = tx;
        // cable length varies
        const cl = 12 + Math.sin(t * 1.2) * 3;
        parts.cable.scale.y = cl / 14;
        parts.cable.position.y = -cl / 2 - 0.5;
        parts.spreader.position.y = -cl - 1;
      }
    }
  }

  /* ═══════════════════════════════════════════════════════ */
  /*  SHIPS                                                  */
  /* ═══════════════════════════════════════════════════════ */

  createShips(ships) {
    ships.forEach((s, i) => {
      const mesh = this._buildShip(s);
      // start off-screen (horizon)
      mesh.position.set(-200 - i * 15, 0, 120 + i * 8);
      mesh.visible = false;
      mesh.userData = { shipData: s, state: "hidden" };
      this.scene.add(mesh);
      this.ships[s.id] = { mesh, data: s };
    });
  }

  _buildShip(s) {
    const g = new THREE.Group();
    const len = this._shipLen(s);
    const wid = len * 0.22;
    const h = len * 0.09;
    const color = C[s.ship_type] || 0x888888;

    // hull
    const shape = new THREE.Shape();
    shape.moveTo(-len / 2, -wid / 2);
    shape.lineTo(-len / 2, wid / 2);
    shape.lineTo(len / 2 - len * 0.2, wid / 2);
    shape.lineTo(len / 2, 0);
    shape.lineTo(len / 2 - len * 0.2, -wid / 2);
    shape.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    hullGeo.rotateX(-Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo,
      new THREE.MeshPhongMaterial({ color, flatShading: false }));
    hull.position.y = h * 0.4;
    hull.castShadow = true;
    g.add(hull);

    // waterline stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.95, h * 0.15, wid * 1.01),
      new THREE.MeshPhongMaterial({ color: 0x1e293b })
    );
    stripe.position.y = h * 0.15;
    g.add(stripe);

    // bridge
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.15, h * 1.8, wid * 0.5),
      new THREE.MeshPhongMaterial({ color: 0xf1f5f9 }));
    bridge.position.set(-len * 0.33, h * 1.6, 0);
    bridge.castShadow = true;
    g.add(bridge);
    // bridge windows
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.155, h * 0.5, wid * 0.52),
      new THREE.MeshPhongMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 }));
    win.position.set(-len * 0.33, h * 2.2, 0);
    g.add(win);

    // smokestack
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(wid * 0.07, wid * 0.09, h * 1.2, 8),
      new THREE.MeshPhongMaterial({ color: 0x374151 }));
    stack.position.set(-len * 0.38, h * 2.0, 0);
    g.add(stack);

    // deck containers
    if (s.ship_type === "container") {
      const cols = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xf97316];
      const rows = Math.min(6, Math.ceil(len / 4));
      for (let r = 0; r < rows; r++) {
        const stk = Math.floor(Math.random() * 2) + 1;
        for (let si = 0; si < stk; si++) {
          for (let c = -1; c <= 1; c++) {
            const box = new THREE.Mesh(
              new THREE.BoxGeometry(len * 0.07, h * 0.6, wid * 0.2),
              new THREE.MeshPhongMaterial({ color: cols[(r + c + si + 5) % cols.length] }));
            box.position.set(-len * 0.05 + r * len * 0.095, h * 1.0 + si * h * 0.65, c * wid * 0.26);
            g.add(box);
          }
        }
      }
    } else if (s.ship_type === "tanker") {
      // deck pipes
      for (let pi = 0; pi < 4; pi++) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(wid * 0.03, wid * 0.03, len * 0.7, 6),
          new THREE.MeshPhongMaterial({ color: 0x94a3b8 }));
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(len * 0.05, h * 0.9, -wid * 0.25 + pi * wid * 0.17);
        g.add(pipe);
      }
    }

    // name label
    const lbl = this._makeLabel(s.name);
    lbl.position.set(0, h * 3.5, 0);
    lbl.scale.set(10, 2.5, 1);
    g.add(lbl);

    return g;
  }

  _shipLen(s) { return Math.max(10, s.length / 18); }

  /* ── ship lifecycle animations ─────────────────────── */

  /** Ship appears from the horizon and sails to the anchorage zone. */
  spawnShip(shipId, anchorIdx) {
    const e = this.ships[shipId];
    if (!e) return;
    e.mesh.visible = true;
    e.mesh.userData.state = "arriving";
    const ap = this._anchorPositions[anchorIdx % this._anchorPositions.length];
    this._queueAnim(e.mesh, new THREE.Vector3(ap.x, 0, ap.z), () => {
      e.mesh.userData.state = "anchored";
    });
  }

  /** Move anchored ship to its assigned berth. */
  dockShip(shipId, berthId, onDone) {
    const e = this.ships[shipId];
    const slot = this.berthSlots[berthId];
    if (!e || !slot) return;
    e.mesh.userData.state = "docking";
    this._setBerthLight(berthId, 0x38bdf8);
    this._queueAnim(e.mesh, new THREE.Vector3(slot.x, 0, slot.z + 13), () => {
      e.mesh.userData.state = "docked";
      if (onDone) onDone();
    });
  }

  /** Ship departs to the horizon. */
  departShip(shipId, onDone) {
    const e = this.ships[shipId];
    if (!e) return;
    e.mesh.userData.state = "departing";
    const tx = 160 + Math.random() * 40;
    const tz = 100 + Math.random() * 40;
    this._queueAnim(e.mesh, new THREE.Vector3(tx, 0, tz), () => {
      e.mesh.userData.state = "departed";
      if (onDone) onDone();
    });
  }

  /* ── progress bars ─────────────────────────────────── */
  showProgress(shipId) {
    const e = this.ships[shipId];
    if (!e) return;
    const sprite = this._createProgressSprite();
    sprite.position.set(0, this._shipLen(e.data) * 0.09 * 4.5, 0);
    e.mesh.add(sprite);
    this.progressBars[shipId] = sprite;
  }

  updateProgress(shipId, pct) {
    const sprite = this.progressBars[shipId];
    if (!sprite) return;
    this._drawProgressSprite(sprite, pct);
  }

  hideProgress(shipId) {
    const sprite = this.progressBars[shipId];
    if (!sprite) return;
    sprite.parent.remove(sprite);
    delete this.progressBars[shipId];
  }

  _createProgressSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 48;
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(14, 2.5, 1);
    sprite._canvas = canvas;
    sprite._tex = tex;
    this._drawProgressSprite(sprite, 0);
    return sprite;
  }

  _drawProgressSprite(sprite, pct) {
    const c = sprite._canvas;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 48);
    // bg
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.roundRect(4, 8, 248, 32, 8); ctx.fill();
    // bar bg
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.roundRect(10, 14, 236, 20, 6); ctx.fill();
    // bar fill
    const grad = ctx.createLinearGradient(10, 0, 246, 0);
    grad.addColorStop(0, "#00d4aa"); grad.addColorStop(1, "#38bdf8");
    ctx.fillStyle = grad;
    ctx.roundRect(10, 14, 236 * Math.min(pct, 1), 20, 6); ctx.fill();
    // text
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Loading ${Math.round(pct * 100)}%`, 128, 30);
    sprite._tex.needsUpdate = true;
  }

  /* ── berth highlights ──────────────────────────────── */
  highlightBerth(berthId, color = 0x00d4aa) {
    const m = this.berthMeshes[berthId];
    if (m) m.material.emissive.setHex(color);
  }
  clearBerthHighlights() {
    Object.values(this.berthMeshes).forEach(m => m.material.emissive.setHex(0));
  }

  /* ── reset everything ──────────────────────────────── */
  resetAll() {
    this.activeAnims = [];
    Object.values(this.ships).forEach(({ mesh }) => {
      mesh.visible = false;
      mesh.position.set(-200, 0, 150);
      mesh.userData.state = "hidden";
    });
    Object.keys(this.craneActive).forEach(bid => { this.craneActive[bid] = false; });
    Object.keys(this.progressBars).forEach(sid => this.hideProgress(sid));
    this.clearBerthHighlights();
    Object.keys(this.berthMeshes).forEach(bid => this._setBerthLight(bid, C.green));
  }

  /* ═══════════════════════════════════════════════════════ */
  /*  ANIMATION ENGINE                                       */
  /* ═══════════════════════════════════════════════════════ */

  _queueAnim(mesh, target, onDone) {
    this.activeAnims.push({ mesh, target, onDone });
  }

  _processAnims(dt) {
    const finished = [];
    for (let i = 0; i < this.activeAnims.length; i++) {
      const a = this.activeAnims[i];
      const dir = a.target.clone().sub(a.mesh.position);
      const dist = dir.length();
      if (dist < 0.8) {
        a.mesh.position.copy(a.target);
        finished.push(i);
        if (a.onDone) a.onDone();
      } else {
        dir.normalize();
        const spd = Math.min(dist, 50 * dt);
        a.mesh.position.addScaledVector(dir, spd);
        const angle = Math.atan2(dir.x, dir.z);
        a.mesh.rotation.y += (angle - a.mesh.rotation.y) * 0.06;
      }
    }
    for (let i = finished.length - 1; i >= 0; i--)
      this.activeAnims.splice(finished[i], 1);
  }

  _tick() {
    this._raf = requestAnimationFrame(() => this._tick());
    if (this.paused) { this.controls.update(); this.renderer.render(this.scene, this.camera); return; }

    const dt = Math.min(this.clock.getDelta(), 0.05) * this.speed;
    const t = this.clock.getElapsedTime();

    this._animateWater(t);
    this._animateCranes(t);

    // lighthouse beam rotation
    if (this._lighthouseBeam) {
      const a = t * 0.3;
      this._lighthouseBeam.target.position.set(
        -100 + Math.cos(a) * 80, 0, Math.sin(a) * 80);
    }

    // ship bob
    Object.values(this.ships).forEach(({ mesh }) => {
      if (!mesh.visible) return;
      mesh.position.y = Math.sin(t * 1.1 + mesh.position.x * 0.07) * 0.35;
      mesh.rotation.z = Math.sin(t * 0.8 + mesh.position.z * 0.05) * 0.012;
      mesh.rotation.x = Math.cos(t * 0.6 + mesh.position.x * 0.04) * 0.008;
    });

    // anchor buoy bob
    // (buoys already in scene at fixed positions, just let water move them visually)

    this._processAnims(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _handleResize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /* ── utils ─────────────────────────────────────────── */
  _makeLabel(text) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 64;
    const ctx = c.getContext("2d");
    ctx.font = "bold 30px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 44);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const s = new THREE.Sprite(mat);
    s.scale.set(16, 2, 1);
    return s;
  }
}
