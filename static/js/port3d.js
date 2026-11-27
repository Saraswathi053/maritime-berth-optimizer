/**
 * Dual 3D Port Scene Controller — renders two simultaneous Three.js views:
 * one showing unoptimized FCFS chaos, one showing the smart optimizer.
 * Wraps Port3DScene for each canvas.
 */

class Port3DScene {
  constructor(canvas, onSelectShip) {
    this.canvas = canvas;
    this.onSelectShip = onSelectShip || null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 1, 1, 2000);
    this.camera.position.set(175, 130, 215);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minDistance = 40;
    this.controls.maxDistance = 480;
    this.controls.target.set(0, 0, 15);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.berths = [];
    this.berthVisuals = {};
    this.craneAnimators = [];
    this.shipActors = [];
    this.selectedShipId = null;
    this.currentMode = "optimized";
    this.currentSimTime = 0;

    this.buoys = [];
    this.beaconBeams = [];
    this.radarMesh = null;
    this.waterGeo = null;
    this.waterBaseY = null;
    this.nightLights = [];
    this.camAnim = null;

    this._initLights();
    this._buildSkyAndWater();
    this._buildSeaportStructures();
    this.setTheme("sunset");
    this._bindEvents();
    this._resize();
    this._animateLoop(0);
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xffedd5, 1.55);
    this.sunLight.position.set(160, 170, 120);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 220;
    this.sunLight.shadow.camera.left = -d; this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d; this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.far = 600;
    this.scene.add(this.sunLight);
    this.fillLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    this.fillLight.position.set(-140, 80, -100);
    this.scene.add(this.fillLight);
  }

  _buildSkyAndWater() {
    this.scene.fog = new THREE.FogExp2(0x0c1c33, 0.00145);
    this.waterGeo = new THREE.PlaneGeometry(1100, 1100, 60, 60);
    this.waterGeo.rotateX(-Math.PI / 2);
    const pos = this.waterGeo.attributes.position;
    this.waterBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) this.waterBaseY[i] = pos.getY(i);
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x0a3d62, roughness: 0.22, metalness: 0.55, flatShading: true });
    const water = new THREE.Mesh(this.waterGeo, this.waterMat);
    water.receiveShadow = true;
    water.position.y = -0.3;
    this.scene.add(water);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), new THREE.MeshBasicMaterial({ color: 0x031122 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -3.0;
    this.scene.add(floor);
  }

  _createTextSprite(text, bgColor = "rgba(7,18,36,0.86)", borderColor = "#38bdf8", fontSize = 24) {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    c.width = 512; c.height = 112;
    ctx.clearRect(0, 0, 512, 112);
    ctx.fillStyle = bgColor;
    this._roundRect(ctx, 12, 16, 488, 80, 18); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = borderColor;
    this._roundRect(ctx, 12, 16, 488, 80, 18); ctx.stroke();
    ctx.font = `700 ${fontSize}px Inter,sans-serif`;
    ctx.fillStyle = "#f8fafc"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 57);
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(26, 5.7, 1);
    return sp;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  _buildSeaportStructures() {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.1 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const trimY = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

    const northDeck = new THREE.Mesh(new THREE.BoxGeometry(340, 6, 115), concreteMat);
    northDeck.position.set(0, 1.0, -112); northDeck.receiveShadow = true; northDeck.castShadow = true;
    this.scene.add(northDeck);
    const northApron = new THREE.Mesh(new THREE.BoxGeometry(336, 0.3, 18), apronMat);
    northApron.position.set(0, 4.15, -64); this.scene.add(northApron);
    const northLine = new THREE.Mesh(new THREE.BoxGeometry(334, 0.12, 0.8), trimY);
    northLine.position.set(0, 4.32, -55.4); this.scene.add(northLine);

    const westPier = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 145), concreteMat);
    westPier.position.set(-165, 1.0, 14); westPier.receiveShadow = true; westPier.castShadow = true;
    this.scene.add(westPier);
    const eastPier = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 145), concreteMat);
    eastPier.position.set(165, 1.0, 14); eastPier.receiveShadow = true; eastPier.castShadow = true;
    this.scene.add(eastPier);

    const road = new THREE.Mesh(new THREE.BoxGeometry(310, 0.16, 12), asphaltMat);
    road.position.set(0, 4.1, -80); this.scene.add(road);

    // Container yard
    const cp = [0x0284c7, 0xef4444, 0xf59e0b, 0x10b981, 0x6366f1, 0xe11d48, 0x0ea5e9];
    const sm = cp.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.25 }));
    [-115,-80,-45,5,40,75,110].forEach((cx, gi) => {
      for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) {
        const sh = 1 + ((gi + r + col) % 3);
        for (let h = 0; h < sh; h++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.5, 3.2), sm[(gi+r*2+col+h)%sm.length]);
          b.position.set(cx + col * 8.4 - 8.4, 5.25 + h * 2.55, -104 - r * 5.2);
          b.castShadow = true; this.scene.add(b);
        }
      }
    });

    // Silos
    const siloMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.35 });
    const siloDom = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 16, 20), siloMat);
      s.position.set(-172, 12, -25 + i * 16); s.castShadow = true; this.scene.add(s);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.5, 20), siloDom);
      cap.position.set(-172, 21.5, -25 + i * 16); this.scene.add(cap);
    }

    // Oil tanks
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.4 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 11, 24), tankMat);
      t.position.set(172, 9.5, -22 + i * 20); t.castShadow = true; this.scene.add(t);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(7.35, 7.35, 1.3, 24), bandMat);
      band.position.set(172, 13.5, -22 + i * 20); this.scene.add(band);
    }

    // VTS Tower
    const tg = new THREE.Group(); tg.position.set(140, 4, -95);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 26, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 }));
    shaft.position.y = 13; shaft.castShadow = true; tg.add(shaft);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 6.2, 5.5, 12), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.65, roughness: 0.2 }));
    deck.position.y = 27; tg.add(deck);
    this.radarMesh = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.1, 1.3), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.6 }));
    this.radarMesh.position.y = 33; tg.add(this.radarMesh);
    const tl = this._createTextSprite("PORT CONTROL TOWER", "rgba(7,18,36,0.85)", "#38bdf8", 22);
    tl.position.set(0, 40, 0); tg.add(tl); this.scene.add(tg);

    // Breakwaters & Lighthouses
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95, flatShading: true });
    const lB = new THREE.Mesh(new THREE.BoxGeometry(115, 5.5, 14), rockMat);
    lB.position.set(-105, 1.2, 108); lB.castShadow = true; this.scene.add(lB);
    const rB = new THREE.Mesh(new THREE.BoxGeometry(115, 5.5, 14), rockMat);
    rB.position.set(105, 1.2, 108); rB.castShadow = true; this.scene.add(rB);
    this._buildLighthouse(-48, 108, 0x22c55e);
    this._buildLighthouse(48, 108, 0xef4444);

    // Channel buoys & anchorage
    for (let z = 128; z <= 235; z += 34) {
      this._buildBuoy(-26, z, 0x22c55e);
      this._buildBuoy(26, z, 0xef4444);
    }
    const ar = new THREE.Mesh(new THREE.RingGeometry(48, 50.2, 64), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.35 }));
    ar.rotation.x = -Math.PI / 2; ar.position.set(-92, 0.25, 178); this.scene.add(ar);
    const al = this._createTextSprite("SHIP WAITING QUEUE", "rgba(30,20,5,0.82)", "#fbbf24", 23);
    al.position.set(-92, 9, 178); this.scene.add(al);

    // Port lights
    [[-120,-68],[-45,-68],[35,-68],[115,-68],[-148,-10],[-148,45],[148,-10],[148,45]].forEach(([px,pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 14, 8), new THREE.MeshStandardMaterial({ color: 0x64748b }));
      pole.position.set(px, 11, pz); this.scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      bulb.position.set(px, 18.2, pz); this.scene.add(bulb);
      const pt = new THREE.PointLight(0xfde68a, 0.0, 55);
      pt.position.set(px, 17.5, pz); this.scene.add(pt); this.nightLights.push(pt);
    });
  }

  _buildLighthouse(x, z, color) {
    const g = new THREE.Group(); g.position.set(x, 3.8, z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.4, 15, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    tower.position.y = 7.5; tower.castShadow = true; g.add(tower);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 12), new THREE.MeshBasicMaterial({ color }));
    lantern.position.y = 16.2; g.add(lantern);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(7, 38, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, side: THREE.DoubleSide }));
    beam.rotation.z = Math.PI / 2; beam.position.set(19, 16.2, 0);
    const bp = new THREE.Group(); bp.add(beam); g.add(bp);
    this.beaconBeams.push(bp); this.scene.add(g);
  }

  _buildBuoy(x, z, color) {
    const g = new THREE.Group(); g.position.set(x, 0.2, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 1.8, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    base.position.y = 0.6; g.add(base);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), new THREE.MeshBasicMaterial({ color }));
    top.position.y = 2.6; g.add(top);
    this.buoys.push(g); this.scene.add(g);
  }

  _buildCrane(x, z, rotY, colorHex, count = 2) {
    const group = new THREE.Group();
    group.position.set(x, 4.1, z);
    group.rotation.y = rotY;
    const legMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const animators = [];
    const spacing = 16;
    const startOffset = -((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const crane = new THREE.Group();
      crane.position.set(startOffset + i * spacing, 0, -9);
      [[-2.5,-2.5],[2.5,-2.5],[-2.5,2.5],[2.5,2.5]].forEach(([lx,lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 17, 0.9), legMat);
        leg.position.set(lx, 8.5, lz); leg.castShadow = true; crane.add(leg);
      });
      const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 28), legMat);
      boom.position.set(0, 17.4, 7.5); boom.castShadow = true; crane.add(boom);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(2.0, 6.5, 2.0), darkMat);
      mast.position.set(0, 20.8, 0); crane.add(mast);
      const trolley = new THREE.Group();
      trolley.position.set(0, 16.3, 10);
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.8), darkMat); trolley.add(carriage);
      const cables = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.5, 0.4), new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
      cables.position.y = -3.0; trolley.add(cables);
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 2.2), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
      spreader.position.y = -5.8; trolley.add(spreader);
      crane.add(trolley); group.add(crane);
      animators.push({ trolley, cables, spreader, phaseOffset: i * 1.9 });
    }
    this.scene.add(group);
    return { group, animators };
  }

  setupPort(berths) {
    Object.values(this.berthVisuals).forEach(bv => { if (bv.root) this.scene.remove(bv.root); });
    this.berthVisuals = {};
    this.craneAnimators = [];
    this.berths = berths;

    berths.forEach(b => {
      const root = new THREE.Group();
      const padGeo = new THREE.PlaneGeometry(54, 15); padGeo.rotateX(-Math.PI / 2);
      const padMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(b.x, 0.15, b.z); pad.rotation.y = b.rotation_y; root.add(pad);

      for (let k = -20; k <= 20; k += 10) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
        if (b.rotation_y === 0) bollard.position.set(b.x + k, 4.6, -56);
        else bollard.position.set(b.x > 0 ? 137 : -137, 4.6, b.z + k);
        root.add(bollard);
      }

      const label = this._createTextSprite(`Dock ${b.id} • ${b.berth_type}`, "rgba(7,18,36,0.88)", b.color || "#38bdf8", 24);
      label.position.set(b.rotation_y === 0 ? b.x : b.x + (b.rotation_y > 0 ? -9 : 9), 27, b.rotation_y === 0 ? b.z - 8 : b.z);
      root.add(label);
      this.scene.add(root);

      const craneSet = this._buildCrane(
        b.rotation_y === 0 ? b.x : b.x + (b.rotation_y > 0 ? -12 : 12),
        b.rotation_y === 0 ? -57 : b.z, b.rotation_y,
        b.berth_type === "Oil Tanker" ? 0xfb7185 : b.berth_type === "Bulk Carrier" ? 0xf59e0b : 0x0ea5e9,
        Math.min(3, b.crane_count || 2)
      );
      this.berthVisuals[b.id] = { berth: b, root, padMat, label, craneRoot: craneSet.group, animators: craneSet.animators, activeShip: false };
    });
  }

  _createShipMesh(assignment) {
    const group = new THREE.Group();
    const len = Math.max(18, assignment.length_m * 0.135);
    const beam = Math.max(5.0, (assignment.beam_m || 34) * 0.15);
    const hullColor = new THREE.Color(assignment.color || "#0ea5e9");
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.35 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(len * 0.84, 3.2, beam), hullMat);
    hull.position.y = 1.6; hull.castShadow = true; hull.receiveShadow = true; group.add(hull);

    const bowGeo = new THREE.ConeGeometry(beam * 0.5, len * 0.22, 4);
    bowGeo.rotateY(Math.PI / 4); bowGeo.rotateZ(-Math.PI / 2);
    const bow = new THREE.Mesh(bowGeo, hullMat);
    bow.scale.set(1, 0.72, 1.38); bow.position.set(len * 0.48, 1.65, 0); bow.castShadow = true; group.add(bow);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(len * 0.85, 0.75, beam + 0.15), new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.35 }));
    stripe.position.y = 2.65; group.add(stripe);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(len * 0.14, 5.2, beam * 0.82), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    bridge.position.set(-len * 0.32, 5.5, 0); bridge.castShadow = true; group.add(bridge);

    if (assignment.ship_type === "Container") {
      const cc = [0x0ea5e9, 0xf97316, 0x10b981, 0xeab308, 0xec4899];
      for (let r = 0; r < 4; r++) for (let tier = 0; tier < 2; tier++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(len * 0.12, 1.5, beam * 0.78), new THREE.MeshStandardMaterial({ color: cc[(r+tier)%cc.length], roughness: 0.55 }));
        st.position.set(-len * 0.12 + r * (len * 0.145), 3.9 + tier * 1.55, 0); st.castShadow = true; group.add(st);
      }
    } else if (assignment.ship_type === "Oil Tanker") {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, len * 0.58, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 }));
      pipe.rotation.z = Math.PI / 2; pipe.position.set(len * 0.04, 3.6, 0); group.add(pipe);
    } else if (assignment.ship_type === "Bulk Carrier") {
      for (let h = 0; h < 3; h++) {
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(len * 0.15, 1.3, beam * 0.72), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
        hatch.position.set(-len * 0.08 + h * (len * 0.17), 3.7, 0); group.add(hatch);
      }
    } else {
      const dh = new THREE.Mesh(new THREE.BoxGeometry(len * 0.56, 2.8, beam * 0.84), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
      dh.position.set(len * 0.02, 4.4, 0); dh.castShadow = true; group.add(dh);
    }

    const ringGeo = new THREE.RingGeometry(len * 0.55, len * 0.61, 36); ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.25; group.add(ring);

    const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const wake = new THREE.Mesh(new THREE.ConeGeometry(beam * 0.85, len * 0.65, 3, 1, true), wakeMat);
    wake.rotation.x = Math.PI / 2; wake.rotation.z = Math.PI / 2;
    wake.scale.set(1, 1, 0.08); wake.position.set(-len * 0.65, 0.22, 0); group.add(wake);

    const tug = new THREE.Group();
    const tugBody = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.5, 2.6), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
    tugBody.position.y = 0.75; tug.add(tugBody);
    tug.position.set(len * 0.2, 0, beam * 0.9 + 2.5); tug.visible = false; group.add(tug);

    const label = this._createTextSprite(`${assignment.ship_id}`, "rgba(6,16,33,0.88)", assignment.color || "#38bdf8", 26);
    label.position.set(0, 10.5, 0); group.add(label);

    group.userData = { shipId: assignment.ship_id };
    group.traverse(obj => { if (obj.isMesh) obj.userData = { shipId: assignment.ship_id }; });

    return { group, ringMat, wake, tug, label, assignment };
  }

  loadSchedule(result, mode = "optimized") {
    this.currentMode = mode;
    this.shipActors.forEach(a => this.scene.remove(a.group));
    this.shipActors = [];
    const sched = mode === "fcfs" ? result.fcfs : result.optimized;
    const conflictIds = new Set();
    if (mode === "fcfs" && sched.conflicts) sched.conflicts.forEach(c => { if (c.ship_a) conflictIds.add(c.ship_a); if (c.ship_b) conflictIds.add(c.ship_b); });
    (sched.assignments || []).forEach((assign, idx) => {
      const actor = this._createShipMesh(assign);
      actor.index = idx; actor.hasConflict = conflictIds.has(assign.ship_id);
      this.scene.add(actor.group); this.shipActors.push(actor);
    });
    this.updateSimulation(this.currentSimTime);
  }

  _lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  _smooth(t) { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); }

  updateSimulation(simTimeH) {
    this.currentSimTime = simTimeH;
    const berthBusyMap = {};
    let waitSlotIdx = 0;

    this.shipActors.forEach((actor) => {
      const a = actor.assignment;
      const b = this.berthVisuals[a.berth_id]?.berth;
      if (!b) return;

      const approachDur = 1.1, tugDur = 0.45, departDur = 0.9;
      const tAppear = a.effective_arrival_h - approachDur;
      const tArrive = a.effective_arrival_h;
      const tTugStart = Math.max(tArrive, a.start_h - tugDur);
      const tDock = a.start_h, tUndock = a.end_h, tExit = a.end_h + departDur;

      const dockX = b.x, dockZ = b.z;
      const dockRot = b.rotation_y === 0 ? 0 : b.rotation_y > 0 ? Math.PI / 2 : -Math.PI / 2;
      const stageX = b.rotation_y === 0 ? b.x : b.x + (b.rotation_y > 0 ? 32 : -32);
      const stageZ = b.rotation_y === 0 ? b.z + 32 : b.z;

      const slot = waitSlotIdx;
      const col = slot % 3, row = Math.floor(slot / 3);
      const anchX = -112 + col * 24, anchZ = 160 + row * 22;

      let posX = 0, posZ = 290, rotY = Math.PI / 2;
      let isMoving = false, tugVisible = false, ringColor = 0x38bdf8;

      if (simTimeH < tAppear || simTimeH > tExit) { actor.group.visible = false; return; }
      actor.group.visible = true;

      if (simTimeH < tArrive) {
        const p = this._smooth((simTimeH - tAppear) / approachDur);
        const dX = a.wait_h > 0.35 ? anchX : -12;
        const dZ = a.wait_h > 0.35 ? anchZ : 95;
        posX = this._lerp(-14, dX, p); posZ = this._lerp(285, dZ, p);
        rotY = Math.atan2(-(posX - (-14)), -(posZ - 285)) + Math.PI / 2;
        isMoving = true; ringColor = 0x38bdf8;
      } else if (simTimeH < tTugStart) {
        waitSlotIdx++;
        const angle = simTimeH * 1.4 + actor.index * 0.9;
        posX = anchX + Math.cos(angle) * 4.0; posZ = anchZ + Math.sin(angle) * 3.0;
        rotY = -angle; isMoving = false;
        ringColor = this.currentMode === "fcfs" && actor.hasConflict ? 0xf43f5e : 0xfbbf24;
      } else if (simTimeH < tDock) {
        const p = this._smooth((simTimeH - tTugStart) / Math.max(0.01, tDock - tTugStart));
        const fromX = a.wait_h > 0.35 ? anchX : -12;
        const fromZ = a.wait_h > 0.35 ? anchZ : 95;
        if (p < 0.55) { const sp = p / 0.55; posX = this._lerp(fromX, stageX, sp); posZ = this._lerp(fromZ, stageZ, sp); rotY = Math.atan2(stageX - fromX, stageZ - fromZ) - Math.PI / 2; }
        else { const sp = (p - 0.55) / 0.45; posX = this._lerp(stageX, dockX, sp); posZ = this._lerp(stageZ, dockZ, sp); rotY = dockRot; }
        isMoving = true; tugVisible = true; ringColor = 0x22d3ee;
      } else if (simTimeH <= tUndock) {
        posX = dockX; posZ = dockZ; rotY = dockRot; isMoving = false;
        berthBusyMap[a.berth_id] = true;
        ringColor = this.currentMode === "fcfs" && actor.hasConflict ? 0xf43f5e : 0x34d399;
      } else {
        const p = this._smooth((simTimeH - tUndock) / departDur);
        if (p < 0.35) { const sp = p / 0.35; posX = this._lerp(dockX, stageX, sp); posZ = this._lerp(dockZ, stageZ, sp); rotY = dockRot; }
        else { const sp = (p - 0.35) / 0.65; posX = this._lerp(stageX, 18, sp); posZ = this._lerp(stageZ, 290, sp); rotY = -Math.PI / 2; }
        isMoving = true; tugVisible = p < 0.4; ringColor = 0xa78bfa;
      }

      actor.group.position.set(posX, 0, posZ);
      actor.group.rotation.y = rotY;
      actor.wake.visible = isMoving;
      actor.tug.visible = tugVisible;
      actor.ringMat.color.setHex(ringColor);
      actor.ringMat.opacity = actor.assignment.ship_id === this.selectedShipId ? 0.9 : 0.5;
    });

    Object.values(this.berthVisuals).forEach(bv => {
      const b = bv.berth;
      const inMaint = b.status === "offline" || (b.maintenance_start_h !== null && b.maintenance_end_h !== null && simTimeH >= b.maintenance_start_h && simTimeH <= b.maintenance_end_h);
      bv.activeShip = Boolean(berthBusyMap[b.id]);
      bv.padMat.color.setHex(inMaint ? 0xf43f5e : bv.activeShip ? 0x34d399 : 0x38bdf8);
      bv.padMat.opacity = inMaint ? 0.38 : bv.activeShip ? 0.32 : 0.14;
    });
  }

  setCameraPreset(preset) {
    const presets = {
      overview: { pos: [175, 130, 215], target: [0, 0, 15] },
      terminal: { pos: [0, 72, 48], target: [0, 4, -52] },
      anchorage: { pos: [-165, 62, 238], target: [-85, 2, 165] },
      tower: { pos: [152, 46, -65], target: [-10, 6, 15] },
    };
    if (presets[preset]) {
      const p = presets[preset];
      this.camAnim = { startPos: this.camera.position.clone(), endPos: new THREE.Vector3(...p.pos), startTarget: this.controls.target.clone(), endTarget: new THREE.Vector3(...p.target), progress: 0 };
    }
  }

  setTheme(theme) {
    if (theme === "day") {
      this.scene.background = new THREE.Color(0x164e63); this.scene.fog.color.setHex(0x164e63);
      this.waterMat.color.setHex(0x0369a1); this.sunLight.color.setHex(0xffffff); this.sunLight.intensity = 1.65; this.hemiLight.intensity = 1.05;
      this.nightLights.forEach(l => l.intensity = 0);
    } else if (theme === "night") {
      this.scene.background = new THREE.Color(0x020814); this.scene.fog.color.setHex(0x020814);
      this.waterMat.color.setHex(0x06203a); this.sunLight.color.setHex(0x60a5fa); this.sunLight.intensity = 0.55; this.hemiLight.intensity = 0.45;
      this.nightLights.forEach(l => l.intensity = 1.5);
    } else {
      this.scene.background = new THREE.Color(0x0b192e); this.scene.fog.color.setHex(0x0b192e);
      this.waterMat.color.setHex(0x083b5c); this.sunLight.color.setHex(0xffb36b); this.sunLight.intensity = 1.48; this.hemiLight.intensity = 0.85;
      this.nightLights.forEach(l => l.intensity = 0.55);
    }
  }

  _bindEvents() {
    window.addEventListener("resize", () => this._resize());
    if (this.onSelectShip) {
      this.canvas.addEventListener("click", (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.shipActors.filter(a => a.group.visible).map(a => a.group), true);
        if (hits.length > 0) { const sid = hits[0].object.userData?.shipId; if (sid) this.onSelectShip(sid); }
      });
    }
  }

  _resize() {
    const p = this.canvas.parentElement;
    if (!p) return;
    const w = p.clientWidth || 400, h = p.clientHeight || 300;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _animateLoop(nowMs) {
    requestAnimationFrame(t => this._animateLoop(t));
    const t = nowMs * 0.001;

    if (this.waterGeo) {
      const pos = this.waterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        pos.setY(i, Math.sin(x * 0.04 + t * 1.4) * 0.35 + Math.cos(z * 0.045 + t * 1.1) * 0.3);
      }
      pos.needsUpdate = true;
    }

    this.beaconBeams.forEach((b, idx) => { b.rotation.y = t * (idx === 0 ? 1.1 : -1.1); });
    if (this.radarMesh) this.radarMesh.rotation.y = t * 2.2;
    this.buoys.forEach((b, idx) => { b.position.y = 0.25 + Math.sin(t * 2.2 + idx) * 0.25; });

    Object.values(this.berthVisuals).forEach(bv => {
      bv.animators.forEach(anim => {
        if (bv.activeShip) {
          const cycle = Math.sin(t * 1.5 + anim.phaseOffset);
          anim.trolley.position.z = 11 + cycle * 6.0;
          const hoist = 0.7 + 0.3 * Math.cos(t * 2.1 + anim.phaseOffset);
          anim.spreader.position.y = -3.0 - hoist * 3.8;
          anim.cables.scale.y = hoist;
        }
      });
    });

    this.shipActors.forEach((actor, idx) => {
      if (actor.group.visible) {
        actor.group.position.y = Math.sin(t * 1.6 + idx * 0.7) * 0.16;
        actor.group.rotation.z = Math.sin(t * 1.2 + idx) * 0.015;
      }
    });

    if (this.camAnim) {
      this.camAnim.progress += 0.045;
      const s = this._smooth(this.camAnim.progress);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, s);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, s);
      if (this.camAnim.progress >= 1) this.camAnim = null;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
