import Phaser from 'phaser';
import { Exploration } from './exploration';
import { FogLayer } from './fog';
import { NavGrid } from './navigation';
import { BOAT_KEYS, BOAT_SCALE, createBoatTextures, createBottleTexture, createWreckTexture, createFoamTexture, createSeaTexture, forgottenTexture, islandTexture, labelStyle } from './textures';
import { addClimate, CLIMATE_RADIUS, createWeatherTextures, type Climate } from './weather';
import { dockOf, ISLAND_RADIUS, WORLD, WRECK_RANGE, type BottleMark, type ForgottenMark, type Point, type Wreck, type WorldBridge, type WorldInit, type WorldIsland } from './world';

/** L'Île Oubliée est plus petite qu'une île de métier. */
const FORGOTTEN_SCALE = 0.8;
const FORGOTTEN_R = ISLAND_RADIUS * FORGOTTEN_SCALE;
const DEPTH = { sea: 0, halo: 2, foam: 8, island: 10, boat: 20, weather: 25, clouds: 27, labels: 30, marker: 15, fog: 40, unknown: 42 };
/** Autour des îles ouvertes dès le départ, la carte est déjà dessinée : on sait où aller. */
const HOME_RADIUS = 480;
/** Vitesse du bateau, en pixels du monde par seconde. */
const SPEED = 260;
/** Distance au ponton sous laquelle le bateau est amarré. */
const DOCK_RANGE = 44;

/**
 * La carte du monde : la mer, les îles des métiers avec leur climat, et le bateau.
 *
 * - Toucher ou cliquer : le bateau va où on a visé en contournant les îles ; sur une île ouverte,
 *   il va jusqu'à son ponton et s'y amarre (React affiche alors les missions).
 * - Clavier : flèches, ZQSD ou WASD pour barrer soi-même.
 * - Une île encore fermée reste dans les nuages, avec le nombre d'étoiles qu'il faut.
 *
 * La scène ne fait aucun appel réseau : elle reçoit les îles et parle à React par le `WorldBridge`.
 */
/** Places de l'équipage sur le pont (repère du bateau, proue vers le haut) : derrière la voile, autour du pavillon. */
const CREW_SPOTS: [number, number][] = [[-7, 2], [7, 0], [-6, 15]];

export class WorldScene extends Phaser.Scene {
  private islands: WorldIsland[] = [];
  private bridge!: WorldBridge;
  private init_!: WorldInit;
  private nav!: NavGrid;
  private boat!: Phaser.GameObjects.Container;
  private crew: Phaser.GameObjects.Text[] = [];
  private hull!: Phaser.GameObjects.Image;
  private wake!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sea!: Phaser.GameObjects.TileSprite;
  private marker!: Phaser.GameObjects.Image;
  private path: Point[] = [];
  /** Île visée : on s'y amarre en arrivant. */
  private target: string | null = null;
  private docked: string | null = null;
  private heading = -Math.PI / 2;
  private climates: { island: WorldIsland; climate: Climate }[] = [];
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]>;
  private cullTimer = 0;
  private unsubscribe: (() => void)[] = [];
  private baseZoom = 1;
  /** Pincement en cours : écart des deux doigts et zoom au début du geste. */
  private pinch: { d: number; zoom: number } | null = null;
  /** Un pincement a eu lieu depuis que le premier doigt s'est posé : lever les doigts n'est pas un « tap ». */
  private pinched = false;
  /** Noms des îles : agrandis quand on voit la carte de loin, pour rester lisibles sur téléphone. */
  private labels: { name: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text }[] = [];
  private inset = { right: 0, bottom: 0 };
  /** Après avoir quitté un ponton au clavier, il faut s'en éloigner avant de pouvoir s'amarrer à nouveau. */
  private dockArmed = true;
  private explored!: Exploration;
  private fog!: FogLayer;
  /** Îles encore dans le brouillard, avec le « ? » qui les signale. */
  private unknown = new Map<string, Phaser.GameObjects.Container>();
  private exploreTimer = 0;
  private steering = false;

  constructor() {
    super('world');
  }

  init(data: WorldInit): void {
    this.init_ = data;
    this.islands = data.islands;
    this.bridge = data.bridge;
  }

  create(): void {
    createWeatherTextures(this);
    createSeaTexture(this);
    createBoatTextures(this, this.init_.boat);
    createFoamTexture(this);
    createUnknownTexture(this);

    this.cameras.main.setBackgroundColor('#3F8FC4');
    this.sea = this.add.tileSprite(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 'waves').setDepth(DEPTH.sea);

    // l'Île Oubliée est un obstacle : son île, ou le mur de brouillard qui la cache
    const forgotten = this.init_.forgotten;
    this.nav = new NavGrid(WORLD.width, WORLD.height, [
      ...this.islands.map((i) => ({ x: i.x, y: i.y, r: ISLAND_RADIUS * 1.13 })),
      ...(forgotten ? [{ x: forgotten.x, y: forgotten.y, r: FORGOTTEN_R * 1.15 }] : []),
    ]);
    this.islands.forEach((island) => this.createIsland(island));

    this.explored = Exploration.fromHex(this.init_.explored);
    this.fog = new FogLayer(this, this.explored, DEPTH.fog);
    this.islands.forEach((island) => this.addUnknownMark(island));

    createWreckTexture(this);
    this.init_.wrecks.forEach((w) => this.addWreck(w));
    createBottleTexture(this);
    (this.init_.bottles ?? []).forEach((b) => this.addBottle(b));
    if (forgotten) this.addForgotten(forgotten);

    this.marker = this.add.image(0, 0, 'p-dot').setDepth(DEPTH.marker).setVisible(false).setTint(0xffffff).setScale(3);
    this.createBoat();
    this.setupInput();
    this.setupCamera();

    this.unsubscribe.push(
      this.bridge.on('sailTo', ({ key }) => this.sailToIsland(key)),
      this.bridge.on('inset', (inset) => {
        this.inset = inset;
        this.applyZoom();
      }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe.forEach((u) => u()));

    // retour de mission : déjà amarré à l'île
    if (this.init_.dockedAt) {
      const island = this.islands.find((i) => i.key === this.init_.dockedAt && i.unlocked);
      if (island) this.dock(island.key);
    }

    // les eaux de départ sont connues ; le reste se découvre en naviguant
    this.islands.filter((i) => i.etoiles === 0).forEach((i) => this.fog.reveal(this.explored.revealAround(i, HOME_RADIUS)));
    this.explore(true);
    // on peut repartir d'une sauvegarde déjà devant l'Île Oubliée
    this.checkForgotten();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.sea.tilePositionX += dt * 6;
    this.sea.tilePositionY += dt * 3;

    const steer = this.keyboardDirection();
    let moving = false;
    // au clavier : quand on lâche les touches en pleine mer, la position est retenue
    if (!steer && this.steering && !this.docked) {
      this.bridge.emit('stopped', { x: Math.round(this.boat.x), y: Math.round(this.boat.y) });
    }
    this.steering = !!steer;
    if (steer) {
      this.path = [];
      this.target = null;
      this.marker.setVisible(false);
      if (this.docked) this.undock();
      moving = this.moveBy(steer.x * SPEED * dt, steer.y * SPEED * dt);
      this.checkKeyboardDocking();
    } else if (this.path.length) {
      moving = this.followPath(SPEED * dt);
    }
    if (moving) {
      this.checkWreck();
      this.checkBottle();
      this.checkForgotten();
    }
    this.wake.emitting = moving && !this.init_.reducedMotion;
    // le bateau tangue un peu, même à l'arrêt
    this.hull.y = Math.sin(this.time.now / 450) * 1.5;
    for (const [i, c] of this.crew.entries()) {
      c.rotation = -this.boat.rotation;
      c.y = CREW_SPOTS[i][1] + this.hull.y;
    }

    this.exploreTimer -= delta;
    if (this.exploreTimer <= 0) {
      this.exploreTimer = 150;
      this.explore(false);
    }
    this.fog.flush();

    this.cullTimer -= delta;
    if (this.cullTimer <= 0) {
      this.cullTimer = 400;
      this.cullClimates();
    }
  }

  // ------------------------------------------------------------ brouillard
  /** Le bateau découvre la carte autour de lui ; on prévient React de ce qui a changé. */
  private explore(initial: boolean): void {
    const found = this.explored.revealAround({ x: this.boat.x, y: this.boat.y });
    if (!found.length && !initial) return;
    this.fog.reveal(found);
    for (const [key, mark] of this.unknown) {
      const island = this.islands.find((i) => i.key === key)!;
      if (!this.explored.seen(island)) continue;
      this.unknown.delete(key);
      if (!initial) this.bridge.emit('discover', { key });
      if (this.init_.reducedMotion) mark.destroy();
      else this.tweens.add({ targets: mark, alpha: 0, scale: 1.6, duration: 600, onComplete: () => mark.destroy() });
    }
    const islands = this.islands.filter((i) => !this.unknown.has(i.key)).map((i) => i.key);
    this.bridge.emit('explored', { cells: this.explored.toHex(), islands });
  }

  /** Au-dessus du brouillard, un « ? » montre qu'il y a une terre par là. On peut le toucher pour y aller. */
  private addUnknownMark(island: WorldIsland): void {
    if (this.explored.seen(island)) return;
    const mark = this.add.container(island.x, island.y, [this.add.image(0, 0, 'unknown').setScale(0.5)]).setDepth(DEPTH.unknown);
    if (!this.init_.reducedMotion) {
      this.tweens.add({ targets: mark, y: island.y - 12, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.unknown.set(island.key, mark);
  }

  // ------------------------------------------------------------------ dessin
  private createIsland(island: WorldIsland): void {
    // l'écume des vagues sur la plage : deux anneaux décalés qui s'élargissent et s'effacent
    for (let k = 0; k < 2; k++) {
      const foam = this.add.image(island.x, island.y, 'foam').setDepth(DEPTH.foam).setScale((ISLAND_RADIUS * 1.02) / 64);
      if (this.init_.reducedMotion) {
        foam.setAlpha(0.6 - k * 0.3);
        continue;
      }
      foam.setAlpha(0).setRotation(k * 1.7);
      this.tweens.add({
        targets: foam, scale: { from: (ISLAND_RADIUS * 1.0) / 64, to: (ISLAND_RADIUS * 1.22) / 64 },
        alpha: { from: 0.85, to: 0 }, duration: 3200, delay: k * 1600, repeat: -1, ease: 'Sine.easeOut',
      });
    }
    const tex = islandTexture(this, island);
    const img = this.add.image(island.x, island.y, tex.key).setScale(tex.scale).setDepth(DEPTH.island);

    if (island.unlocked) {
      this.climates.push({ island, climate: addClimate(this, island, this.init_.reducedMotion, { halo: DEPTH.halo, weather: DEPTH.weather }) });
    } else {
      img.setTint(0x9aa6b2);
      this.addClouds(island);
    }

    const info = island.unlocked
      ? `${island.titre} · ${island.stars}/${island.maxStars} ⭐`
      : `🔒 ${island.etoiles} ⭐ pour y accoster`;
    // posés au-dessus de l'île, par le bas : ils peuvent grossir sans la recouvrir (voir applyZoom)
    const sub = this.add.text(island.x, island.y - ISLAND_RADIUS + 2, info, labelStyle(15)).setOrigin(0.5, 1).setDepth(DEPTH.labels);
    const name = this.add.text(island.x, 0, island.nom, labelStyle(22)).setOrigin(0.5, 1).setDepth(DEPTH.labels);
    this.labels.push({ name, sub });
  }

  /** Nuages immobiles au-dessus d'une île fermée (ils bougent un peu si les animations sont permises). */
  private addClouds(island: WorldIsland): void {
    const rng = new Phaser.Math.RandomDataGenerator([island.key]);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rng.frac();
      const d = ISLAND_RADIUS * (0.2 + rng.frac() * 0.75);
      const cloud = this.add.image(island.x + Math.cos(a) * d, island.y + Math.sin(a) * d * 0.8, 'p-puff')
        .setScale(2.2 + rng.frac() * 1.6)
        .setAlpha(0.85)
        .setTint(0xf2f5f8)
        .setDepth(DEPTH.clouds);
      if (!this.init_.reducedMotion) {
        this.tweens.add({ targets: cloud, x: cloud.x + rng.between(-24, 24), duration: rng.between(3500, 6000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
  }

  private createBoat(): void {
    const start = this.startPoint();
    this.hull = this.add.image(0, 0, BOAT_KEYS.voilier).setScale(BOAT_SCALE);
    // l'équipage sur le pont (les 3 derniers arrivés), toujours debout quelle que soit la direction du bateau
    this.crew = (this.init_.crew ?? []).slice(-3).map((icone, i) => {
      const [x, y] = CREW_SPOTS[i];
      return this.add.text(x, y, icone, { fontSize: '11px', padding: { top: 2 } }).setOrigin(0.5);
    });
    this.boat = this.add.container(start.x, start.y, [this.hull, ...this.crew]).setDepth(DEPTH.boat);
    this.boat.rotation = this.heading + Math.PI / 2;
    this.wake = this.add.particles(0, 0, 'p-dot', {
      lifespan: 900, frequency: 45, speed: { min: 4, max: 14 },
      scale: { start: 0.7, end: 1.8 }, alpha: { start: 0.55, end: 0 }, emitting: false,
    }).setDepth(DEPTH.boat - 1);
    this.wake.startFollow(this.boat);
  }

  private startPoint(): Point {
    const docked = this.init_.dockedAt && this.islands.find((i) => i.key === this.init_.dockedAt);
    if (docked) return dockOf(docked);
    const s = this.init_.start;
    if (s && !this.nav.blocked(s.x, s.y)) return s;
    const first = this.islands.find((i) => i.unlocked) ?? this.islands[0];
    return first ? dockOf(first) : { x: WORLD.width / 2, y: WORLD.height / 2 };
  }

  // ---------------------------------------------------------- commandes
  private setupInput(): void {
    const kb = this.input.keyboard;
    if (kb) {
      const k = (code: number) => kb.addKey(code, false);
      const K = Phaser.Input.Keyboard.KeyCodes;
      // ZQSD (AZERTY) et WASD (QWERTY) : « S » et « D » sont communs
      this.keys = {
        up: [k(K.UP), k(K.Z), k(K.W)],
        down: [k(K.DOWN), k(K.S)],
        left: [k(K.LEFT), k(K.Q), k(K.A)],
        right: [k(K.RIGHT), k(K.D)],
      };
    }
    // un toucher qui glisse ou qui pince ne compte pas : on ne réagit qu'aux vrais « taps »
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (this.pinch || this.pinched) {
        // le pincement se termine quand tous les doigts sont levés
        this.pinch = null;
        if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.pinched = false;
        return;
      }
      if (p.getDistance() > 14 || p.getDuration() > 600) return;
      this.tapAt({ x: p.worldX, y: p.worldY });
    });
    // molette (ordinateur) et pincement à deux doigts (téléphone, tablette) : même zoom
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.setBaseZoom(this.baseZoom * (dy > 0 ? 0.9 : 1.1));
    });
    this.input.addPointer(1);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) this.pinched = true;
    });
    // le navigateur ne zoome plus toute la page quand on pince la carte : c'est la carte qui zoome
    this.game.canvas.style.touchAction = 'none';
    this.input.on(Phaser.Input.Events.POINTER_MOVE, () => {
      const a = this.input.pointer1;
      const b = this.input.pointer2;
      if (!a.isDown || !b.isDown) return;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      if (d < 10) return;
      if (!this.pinch) {
        this.pinch = { d, zoom: this.baseZoom };
        this.pinched = true;
        return;
      }
      this.setBaseZoom(this.pinch.zoom * (d / this.pinch.d));
    });
  }

  private keyboardDirection(): Point | null {
    if (!this.keys) return null;
    const down = (list: Phaser.Input.Keyboard.Key[]) => list.some((k) => k.isDown);
    const x = (down(this.keys.right) ? 1 : 0) - (down(this.keys.left) ? 1 : 0);
    const y = (down(this.keys.down) ? 1 : 0) - (down(this.keys.up) ? 1 : 0);
    if (!x && !y) return null;
    const n = Math.hypot(x, y);
    return { x: x / n, y: y / n };
  }

  // ---------------------------------------------------------- épaves
  private wrecks = new Map<number, Phaser.GameObjects.Image>();
  /** Épave près de laquelle se trouve le bateau (déjà signalée). */
  private nearWreck: number | null = null;

  private addWreck(w: Wreck): void {
    const img = this.add.image(w.x, w.y, 'wreck').setScale(0.5).setOrigin(0.5, 0.82).setDepth(DEPTH.island + 1);
    this.wrecks.set(w.id, img);
    if (!this.init_.reducedMotion) {
      this.tweens.add({ targets: img, angle: { from: -3, to: 3 }, y: w.y + 3, duration: 2200 + (w.id % 7) * 150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private wreckAt(p: Point, range: number): number | null {
    for (const [id, img] of this.wrecks) {
      if ((img.x - p.x) ** 2 + (img.y - p.y) ** 2 < range ** 2) return id;
    }
    return null;
  }

  /** Signale l'épave voisine à React quand le bateau arrive près d'elle, et quand il s'en va. */
  private checkWreck(): void {
    const near = this.wreckAt({ x: this.boat.x, y: this.boat.y }, WRECK_RANGE);
    if (near === this.nearWreck) return;
    this.nearWreck = near;
    if (near !== null) this.bridge.emit('wreck', { id: near });
    else this.bridge.emit('leaveWreck', {});
  }

  // ---------------------------------------------------------- bouteilles à la mer
  private bottles = new Map<string, Phaser.GameObjects.Image>();
  private nearBottle: string | null = null;

  private addBottle(b: BottleMark): void {
    const img = this.add.image(b.x, b.y, b.duo ? 'bottle-duo' : 'bottle').setScale(0.55).setOrigin(0.5, 0.7).setDepth(DEPTH.island + 1);
    this.bottles.set(b.id, img);
    if (!this.init_.reducedMotion) {
      // elle danse sur les vagues
      this.tweens.add({ targets: img, angle: { from: -8, to: 8 }, y: b.y + 4, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private bottleAt(p: Point, range: number): string | null {
    for (const [id, img] of this.bottles) {
      if ((img.x - p.x) ** 2 + (img.y - p.y) ** 2 < range ** 2) return id;
    }
    return null;
  }

  private checkBottle(): void {
    const near = this.bottleAt({ x: this.boat.x, y: this.boat.y }, WRECK_RANGE);
    if (near === this.nearBottle) return;
    this.nearBottle = near;
    if (near !== null) this.bridge.emit('bottle', { id: near });
    else this.bridge.emit('leaveBottle', {});
  }

  // ---------------------------------------------------------- l'Île Oubliée
  private nearForgotten = false;

  private addForgotten(f: ForgottenMark): void {
    const visible = f.state === 'ouverte' || f.state === 'resolue';
    if (visible) {
      const tex = forgottenTexture(this);
      this.add.image(f.x, f.y, tex.key).setScale(tex.scale * FORGOTTEN_SCALE).setDepth(DEPTH.island);
      const name = f.state === 'resolue' && f.nom ? f.nom.replace(/^l'/, '') : 'L’Île Oubliée';
      const sub = this.add.text(f.x, f.y - FORGOTTEN_R + 2, f.state === 'resolue' ? 'Ancienne Île Oubliée · 🏝️' : 'La grande énigme finale',
        labelStyle(15)).setOrigin(0.5, 1).setDepth(DEPTH.labels);
      const label = this.add.text(f.x, 0, name, labelStyle(22)).setOrigin(0.5, 1).setDepth(DEPTH.labels);
      this.labels.push({ name: label, sub });
    }
    // le banc de brouillard : épais tant que l'île est cachée, quelques écharpes une fois qu'elle est sortie
    const rng = new Phaser.Math.RandomDataGenerator(['ile-oubliee']);
    const n = visible ? 6 : 16;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng.frac() * 0.4;
      const d = visible ? FORGOTTEN_R * (1.15 + rng.frac() * 0.3) : FORGOTTEN_R * (0.15 + rng.frac() * 0.85);
      const puff = this.add.image(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.8, 'p-puff')
        .setScale(visible ? 1.6 + rng.frac() : 2.6 + rng.frac() * 1.8)
        .setAlpha(visible ? 0.55 : 0.92)
        .setTint(0xf4f6fa)
        .setDepth(DEPTH.clouds);
      if (!this.init_.reducedMotion) {
        this.tweens.add({ targets: puff, x: puff.x + rng.between(-30, 30), duration: rng.between(4000, 7000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
  }

  private forgottenDock(): Point {
    const f = this.init_.forgotten!;
    return { x: f.x, y: f.y + FORGOTTEN_R * 1.15 + 30 };
  }

  private checkForgotten(): void {
    const f = this.init_.forgotten;
    if (!f) return;
    const near = (f.x - this.boat.x) ** 2 + (f.y - this.boat.y) ** 2 < (FORGOTTEN_R * 1.15 + 90) ** 2;
    if (near === this.nearForgotten) return;
    this.nearForgotten = near;
    this.bridge.emit(near ? 'forgotten' : 'leaveForgotten', {});
  }

  private tapAt(p: Point): void {
    const f = this.init_.forgotten;
    if (f && (f.x - p.x) ** 2 + (f.y - p.y) ** 2 < (FORGOTTEN_R * 1.3) ** 2) {
      this.sailTo(this.forgottenDock(), null);
      return;
    }
    const bottle = this.bottleAt(p, 60);
    if (bottle !== null && this.explored.seen(p)) {
      const img = this.bottles.get(bottle)!;
      const a = Math.atan2(this.boat.y - img.y, this.boat.x - img.x);
      this.sailTo({ x: img.x + Math.cos(a) * 60, y: img.y + Math.sin(a) * 60 }, null);
      return;
    }
    const wreck = this.wreckAt(p, 60);
    if (wreck !== null && this.explored.seen(p)) {
      const img = this.wrecks.get(wreck)!;
      // on s'arrête à côté de l'épave, du côté d'où l'on vient
      const a = Math.atan2(this.boat.y - img.y, this.boat.x - img.x);
      this.sailTo({ x: img.x + Math.cos(a) * 60, y: img.y + Math.sin(a) * 60 }, null);
      return;
    }
    const island = this.islands.find((i) => (i.x - p.x) ** 2 + (i.y - p.y) ** 2 < (ISLAND_RADIUS * 1.25) ** 2);
    if (island) {
      if (island.unlocked) this.sailToIsland(island.key);
      else this.refuse(island);
      return;
    }
    this.sailTo(p, null);
  }

  private sailToIsland(key: string): void {
    const island = this.islands.find((i) => i.key === key);
    if (!island) return;
    if (!island.unlocked) {
      this.refuse(island);
      return;
    }
    if (this.docked === key) {
      this.bridge.emit('dock', { key });
      return;
    }
    this.sailTo(dockOf(island), key);
  }

  private sailTo(dest: Point, target: string | null): void {
    const path = this.nav.findPath({ x: this.boat.x, y: this.boat.y }, dest);
    if (!path) return;
    if (this.docked) this.undock();
    this.path = path;
    this.target = target;
    const end = path[path.length - 1];
    this.marker.setPosition(end.x, end.y).setVisible(true).setAlpha(0.8);
    if (!this.init_.reducedMotion) {
      this.tweens.killTweensOf(this.marker);
      this.tweens.add({ targets: this.marker, scale: { from: 1.5, to: 3.5 }, alpha: { from: 0.9, to: 0.3 }, duration: 700, yoyo: true, repeat: -1 });
    }
  }

  /** Île fermée : React affiche combien d'étoiles il manque. */
  private refuse(island: WorldIsland): void {
    this.bridge.emit('locked', { key: island.key });
  }

  // ---------------------------------------------------------- déplacement
  private moveBy(dx: number, dy: number): boolean {
    const from = { x: this.boat.x, y: this.boat.y };
    const next = this.nav.pushOut({ x: from.x + dx, y: from.y + dy });
    const mx = next.x - from.x;
    const my = next.y - from.y;
    if (Math.hypot(mx, my) < 0.01) return false;
    this.boat.setPosition(next.x, next.y);
    this.turnTowards(Math.atan2(dy, dx));
    return true;
  }

  private followPath(step: number): boolean {
    let remaining = step;
    while (remaining > 0 && this.path.length) {
      const wp = this.path[0];
      const dx = wp.x - this.boat.x;
      const dy = wp.y - this.boat.y;
      const d = Math.hypot(dx, dy);
      if (d <= remaining) {
        this.boat.setPosition(wp.x, wp.y);
        this.path.shift();
        remaining -= d;
        if (d > 0.5) this.turnTowards(Math.atan2(dy, dx));
      } else {
        this.boat.setPosition(this.boat.x + (dx / d) * remaining, this.boat.y + (dy / d) * remaining);
        this.turnTowards(Math.atan2(dy, dx));
        remaining = 0;
      }
    }
    if (!this.path.length) this.arrive();
    return true;
  }

  private turnTowards(angle: number): void {
    this.heading = Phaser.Math.Angle.RotateTo(this.heading, angle, 0.18);
    this.boat.rotation = this.heading + Math.PI / 2;
  }

  private arrive(): void {
    this.marker.setVisible(false);
    this.tweens.killTweensOf(this.marker);
    if (this.target) {
      const key = this.target;
      this.target = null;
      // le bateau se range le long du ponton, proue vers l'île
      this.heading = -Math.PI / 2;
      this.boat.rotation = 0;
      this.dock(key);
    } else {
      this.bridge.emit('stopped', { x: Math.round(this.boat.x), y: Math.round(this.boat.y) });
    }
  }

  private checkKeyboardDocking(): void {
    const near = this.islands.find((island) => {
      const d = dockOf(island);
      return island.unlocked && (d.x - this.boat.x) ** 2 + (d.y - this.boat.y) ** 2 < (DOCK_RANGE * 2) ** 2;
    });
    if (!near) this.dockArmed = true;
    if (!this.dockArmed) return;
    for (const island of this.islands) {
      if (!island.unlocked) continue;
      const d = dockOf(island);
      if ((d.x - this.boat.x) ** 2 + (d.y - this.boat.y) ** 2 < DOCK_RANGE ** 2) {
        this.boat.setPosition(d.x, d.y);
        this.path = [];
        this.dock(island.key);
        // il faut relâcher les touches pour repartir, sinon on se ré-amarre aussitôt
        Object.values(this.keys).flat().forEach((k) => k.reset());
        return;
      }
    }
  }

  private dock(key: string): void {
    this.docked = key;
    this.bridge.emit('dock', { key });
  }

  private undock(): void {
    this.docked = null;
    this.dockArmed = false;
    this.bridge.emit('undock', {});
  }

  // ---------------------------------------------------------- caméra
  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD.width, WORLD.height);
    cam.startFollow(this.boat, true, 0.08, 0.08);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.applyZoom());
  }

  /**
   * Le canevas est en pixels réels de l'écran (net sur téléphone) : la caméra multiplie donc
   * le zoom choisi par la densité de pixels. Sur un petit écran, on voit environ 2 îles de large.
   */
  private setBaseZoom(z: number): void {
    // on ne dézoome pas au-delà de la carte (pas de bord vide), ni au point de ne plus rien distinguer
    const dpr = this.registry.get('dpr') as number;
    const viewW = this.scale.width / dpr - this.inset.right;
    const viewH = this.scale.height / dpr - this.inset.bottom;
    const minCss = Math.max(0.3, viewW / WORLD.width, viewH / WORLD.height);
    const fit = this.fit();
    this.baseZoom = Phaser.Math.Clamp(z, Math.max(0.35, minCss / fit), 1.6);
    this.applyZoom();
  }

  private fit(): number {
    const dpr = this.registry.get('dpr') as number;
    return Phaser.Math.Clamp(Math.min(this.scale.width, this.scale.height) / dpr / 820, 0.5, 1.1);
  }

  private applyZoom(): void {
    const dpr = this.registry.get('dpr') as number;
    const cssZoom = this.fit() * this.baseZoom;
    this.cameras.main.setZoom(cssZoom * dpr);
    // à l'écran, le nom fait au moins ~17 px et la ligne du dessous ~12 px
    const k = Phaser.Math.Clamp(0.8 / cssZoom, 1, 2.2);
    for (const { name, sub } of this.labels) {
      sub.setScale(k);
      name.setScale(k).setY(sub.y - sub.displayHeight + 4 * k);
    }
    // le bateau se place au milieu de la partie que le panneau ne cache pas (et l'île au-dessus reste visible)
    const bottom = this.inset.bottom ? this.inset.bottom / 2 + 40 : 0;
    // et un peu plus bas que le milieu : le nom de l'île d'à côté ne passe pas sous les boutons du haut
    this.cameras.main.setFollowOffset(-this.inset.right / 2 / cssZoom, (50 - bottom) / cssZoom);
  }

  /** On n'anime la météo que des îles visibles : économise la batterie sur téléphone. */
  private cullClimates(): void {
    const view = this.cameras.main.worldView;
    const margin = CLIMATE_RADIUS;
    for (const { island, climate } of this.climates) {
      climate.setActive(
        island.x > view.x - margin && island.x < view.right + margin && island.y > view.y - margin && island.y < view.bottom + margin,
      );
    }
  }
}

/** Le « ? » des îles encore dans le brouillard : une pastille de surligneur cerclée d'encre. */
function createUnknownTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('unknown')) return;
  const tex = scene.textures.createCanvas('unknown', 128, 128)!;
  const ctx = tex.getContext();
  ctx.fillStyle = 'rgba(29,43,83,0.18)';
  ctx.beginPath();
  ctx.ellipse(66, 70, 50, 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFD23F';
  ctx.strokeStyle = '#1D2B53';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(62, 62, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1D2B53';
  ctx.font = '800 72px "Baloo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 62, 68);
  tex.refresh();
}
