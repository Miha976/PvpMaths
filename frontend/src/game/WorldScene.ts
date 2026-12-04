import Phaser from 'phaser';
import { ART_HALF, paintIsland } from './islandArt';
import { NavGrid } from './navigation';
import { addClimate, CLIMATE_RADIUS, createWeatherTextures, type Climate } from './weather';
import { dockOf, ISLAND_RADIUS, WORLD, type Point, type WorldBridge, type WorldInit, type WorldIsland } from './world';

const DEPTH = { sea: 0, halo: 2, island: 10, boat: 20, weather: 25, clouds: 27, labels: 30, marker: 15 };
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
export class WorldScene extends Phaser.Scene {
  private islands: WorldIsland[] = [];
  private bridge!: WorldBridge;
  private init_!: WorldInit;
  private nav!: NavGrid;
  private boat!: Phaser.GameObjects.Container;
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
  private inset = { right: 0, bottom: 0 };
  /** Après avoir quitté un ponton au clavier, il faut s'en éloigner avant de pouvoir s'amarrer à nouveau. */
  private dockArmed = true;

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
    this.createSeaTexture();
    this.createBoatTexture();

    this.cameras.main.setBackgroundColor('#1f7fbf');
    this.sea = this.add.tileSprite(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 'waves').setDepth(DEPTH.sea);

    this.nav = new NavGrid(WORLD.width, WORLD.height, this.islands.map((i) => ({ x: i.x, y: i.y, r: ISLAND_RADIUS * 1.13 })));
    this.islands.forEach((island) => this.createIsland(island));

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
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.sea.tilePositionX += dt * 6;
    this.sea.tilePositionY += dt * 3;

    const steer = this.keyboardDirection();
    let moving = false;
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
    this.wake.emitting = moving && !this.init_.reducedMotion;
    // le bateau tangue un peu, même à l'arrêt
    this.hull.y = Math.sin(this.time.now / 450) * 1.5;

    this.cullTimer -= delta;
    if (this.cullTimer <= 0) {
      this.cullTimer = 400;
      this.cullClimates();
    }
  }

  // ------------------------------------------------------------------ dessin
  private createSeaTexture(): void {
    if (this.textures.exists('waves')) return;
    const tex = this.textures.createCanvas('waves', 256, 256);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.fillStyle = '#2189c9';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const rng = Phaser.Math.RND;
    rng.sow(['vagues']);
    for (let k = 0; k < 22; k++) {
      const x = rng.between(0, 256);
      const y = rng.between(0, 256);
      for (const dx of [0, -256, 256]) {
        for (const dy of [0, -256, 256]) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, 9, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
      }
    }
    tex.refresh();
  }

  private createBoatTexture(): void {
    if (this.textures.exists('boat')) return;
    const k = 2;
    const tex = this.textures.createCanvas('boat', 44 * k, 76 * k);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.scale(k, k);
    // coque vue de dessus, la proue vers le haut
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(24, 42, 15, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a0522d';
    ctx.strokeStyle = '#5b2e14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 4);
    ctx.quadraticCurveTo(38, 26, 35, 62);
    ctx.lineTo(9, 62);
    ctx.quadraticCurveTo(6, 26, 22, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9a066';
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.quadraticCurveTo(33, 28, 31, 58);
    ctx.lineTo(13, 58);
    ctx.quadraticCurveTo(11, 28, 22, 10);
    ctx.closePath();
    ctx.fill();
    // voile gonflée et mât
    ctx.fillStyle = '#fffdf6';
    ctx.strokeStyle = '#1e2a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, 30);
    ctx.quadraticCurveTo(22, 18, 38, 30);
    ctx.lineTo(38, 34);
    ctx.quadraticCurveTo(22, 26, 6, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.fillRect(20, 14, 4, 6);
    ctx.fillStyle = '#5b2e14';
    ctx.beginPath();
    ctx.arc(22, 32, 3, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }

  private createIsland(island: WorldIsland): void {
    // texture à la résolution d'affichage probable (net sur écran haute densité, sans gaspiller la mémoire)
    const k = Math.min(2, Math.max(1, window.devicePixelRatio || 1)) >= 1.5 ? 1.5 : 1;
    const key = `ile-${island.key}`;
    if (!this.textures.exists(key)) {
      const tex = this.textures.createCanvas(key, Math.ceil(ART_HALF * 2 * k), Math.ceil(ART_HALF * 2 * k));
      if (tex) {
        paintIsland(tex.getContext(), island, k);
        tex.refresh();
      }
    }
    const img = this.add.image(island.x, island.y, key).setScale(1 / k).setDepth(DEPTH.island);

    if (island.unlocked) {
      this.climates.push({ island, climate: addClimate(this, island, this.init_.reducedMotion, { halo: DEPTH.halo, weather: DEPTH.weather }) });
    } else {
      img.setTint(0x9aa6b2);
      this.addClouds(island);
    }

    this.add.text(island.x, island.y - ISLAND_RADIUS - 34, island.nom, labelStyle(22)).setOrigin(0.5).setDepth(DEPTH.labels);
    const info = island.unlocked
      ? `${island.titre} · ${island.stars}/${island.maxStars} ⭐`
      : `🔒 ${island.etoiles} ⭐ pour y accoster`;
    this.add.text(island.x, island.y - ISLAND_RADIUS - 8, info, labelStyle(15)).setOrigin(0.5).setDepth(DEPTH.labels);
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
    this.hull = this.add.image(0, 0, 'boat').setScale(0.5);
    this.boat = this.add.container(start.x, start.y, [this.hull]).setDepth(DEPTH.boat);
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
    // un toucher qui glisse sert à zoomer ou faire défiler la page : on ne réagit qu'aux vrais « taps »
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 14 || p.getDuration() > 600) return;
      this.tapAt({ x: p.worldX, y: p.worldY });
    });
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.baseZoom = Phaser.Math.Clamp(this.baseZoom * (dy > 0 ? 0.9 : 1.1), 0.35, 1.6);
      this.applyZoom();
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

  private tapAt(p: Point): void {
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
  private applyZoom(): void {
    const dpr = this.registry.get('dpr') as number;
    const cssMin = Math.min(this.scale.width, this.scale.height) / dpr;
    const fit = Phaser.Math.Clamp(cssMin / 820, 0.5, 1.1);
    const cssZoom = fit * this.baseZoom;
    this.cameras.main.setZoom(cssZoom * dpr);
    // le bateau se place au milieu de la partie que le panneau ne cache pas (et l'île au-dessus reste visible)
    const bottom = this.inset.bottom ? this.inset.bottom / 2 + 40 : 0;
    this.cameras.main.setFollowOffset(-this.inset.right / 2 / cssZoom, -bottom / cssZoom);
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

function labelStyle(size: number): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: '"Baloo 2", "Lexend", sans-serif',
    fontSize: `${size}px`,
    fontStyle: '800',
    color: '#ffffff',
    stroke: '#14304a',
    strokeThickness: Math.round(size / 4),
    resolution: Math.min(2, window.devicePixelRatio || 1) * 1.5,
  };
}
