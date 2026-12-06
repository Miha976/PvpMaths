import Phaser from 'phaser';
import { GROUND_HALF, paintIslandGround } from './islandArt';
import { clampWalk, islandLayout, type IslandLayout } from './islandLayout';
import { createSeaTexture } from './textures';
import { addClimate, createWeatherTextures } from './weather';
import { Bridge, type Point, type WorldIsland } from './world';

/** Un personnage à rencontrer : une étape de mission. */
export interface IslandNpc {
  icone: string;
  /** 'next' : l'étape à jouer maintenant ; 'done' : déjà réussie ; 'locked' : pas encore ouverte. */
  state: 'next' | 'open' | 'done' | 'locked';
  stars: number;
}

export interface IslandEvents {
  /** On est arrivé devant ce personnage : React ouvre la bulle de dialogue. */
  meet: { index: number };
  /** On s'est éloigné du personnage. */
  leave: Record<string, never>;
  /** Demande de React (liste des personnages) : marcher jusqu'à lui. */
  walkTo: { index: number };
  /** Hauteur (pixels CSS) de la bulle de dialogue en bas de l'écran : la caméra remonte le joueur au-dessus. */
  inset: { bottom: number };
}

export class IslandBridge extends Bridge<IslandEvents> {}

export interface IslandInit {
  island: WorldIsland;
  npcs: IslandNpc[];
  /** Avatar du joueur (emoji du profil). */
  avatar: string;
  /** Personnage près duquel on réapparaît (retour de mission), sinon on débarque au ponton. */
  startAt: number | null;
  bridge: IslandBridge;
  reducedMotion: boolean;
}

const SPEED = 230;
const MEET = 78;
const DEPTH = { sea: 0, halo: 2, ground: 5, npc: 20, player: 21, weather: 25, marker: 30 };

/**
 * L'île vue de près : on débarque au ponton avec son avatar, et on marche jusqu'aux personnes
 * du métier, une par étape. Arrivé devant l'une d'elles, React affiche ce qu'elle a à dire
 * (le contexte de l'étape) et le bouton pour accepter la mission.
 *
 * Commandes : toucher ou cliquer un endroit (ou une personne), ou les flèches / ZQSD / WASD.
 */
export class IslandScene extends Phaser.Scene {
  private init_!: IslandInit;
  private layout!: IslandLayout;
  private center!: Point;
  private player!: Phaser.GameObjects.Container;
  /** Ce que suit la caméra : à mi-chemin entre le joueur et le centre de l'île (au ponton, on voit l'île, pas la mer). */
  private focus!: Phaser.GameObjects.Zone;
  private body_!: Phaser.GameObjects.Container;
  private target: Point | null = null;
  private targetNpc: number | null = null;
  private meeting: number | null = null;
  private keys: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]> | null = null;
  private walkTime = 0;
  private insetBottom = 0;
  /** Zoom choisi par le joueur (molette, pincement), par-dessus le zoom adapté à l'écran. */
  private baseZoom = 1;
  private pinch: { d: number; zoom: number } | null = null;
  /** Un pincement est en cours (ou vient de finir) : les doigts levés ne comptent pas comme un tap. */
  private pinched = false;
  private unsubscribe: (() => void)[] = [];

  constructor() {
    super('island');
  }

  init(data: IslandInit): void {
    this.init_ = data;
  }

  create(): void {
    createWeatherTextures(this);
    createSeaTexture(this);
    const { island, npcs } = this.init_;
    this.layout = islandLayout(npcs.length);
    const worldW = GROUND_HALF.x * 2 + 500;
    const worldH = GROUND_HALF.y * 2 + 420;
    this.center = { x: worldW / 2, y: worldH / 2 - 60 };

    this.cameras.main.setBackgroundColor('#3F8FC4');
    // la mer déborde largement : la caméra peut décaler le joueur au-dessus de la bulle de dialogue
    const SEA = 700;
    this.add.tileSprite(worldW / 2, worldH / 2, worldW + 2 * SEA, worldH + 2 * SEA, 'waves').setDepth(DEPTH.sea);

    // le sol est peint à la densité de l'écran (net sur téléphone, même zoomé), puis affiché à sa taille
    const res = Math.min(2, this.registry.get('dpr') as number);
    const key = `sol-${island.key}-${npcs.length}-${res}`;
    if (!this.textures.exists(key)) {
      const tex = this.textures.createCanvas(key, GROUND_HALF.x * 2 * res, GROUND_HALF.y * 2 * res);
      if (tex) {
        const ctx = tex.getContext();
        ctx.scale(res, res);
        paintIslandGround(ctx, island, this.layout);
        tex.refresh();
      }
    }
    this.add.image(this.center.x, this.center.y, key).setScale(1 / res).setDepth(DEPTH.ground);
    addClimate(this, { ...island, ...this.center }, this.init_.reducedMotion, { halo: DEPTH.halo, weather: DEPTH.weather }, 780);

    npcs.forEach((npc, i) => this.createNpc(npc, i));
    this.createPlayer();
    this.setupInput();

    const cam = this.cameras.main;
    cam.setBounds(-SEA, -SEA, worldW + 2 * SEA, worldH + 2 * SEA);
    this.focus = this.add.zone(this.player.x, this.player.y, 1, 1);
    this.updateFocus();
    cam.startFollow(this.focus, true, 0.1, 0.1);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.applyZoom());

    this.unsubscribe.push(
      this.init_.bridge.on('walkTo', ({ index }) => this.walkToNpc(index)),
      this.init_.bridge.on('inset', ({ bottom }) => {
        this.insetBottom = bottom;
        this.applyZoom();
      }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe.forEach((u) => u()));

    if (this.init_.startAt !== null && npcs[this.init_.startAt]) this.checkMeeting();
  }

  /**
   * La caméra vise entre le joueur et le centre de l'île. Sur un écran en hauteur (téléphone),
   * l'île tient presque entière dans la hauteur : on suit moins le joueur verticalement pour ne pas
   * montrer la moitié de l'écran en mer quand il est au ponton.
   */
  private updateFocus(): void {
    const ky = this.scale.height > this.scale.width * 1.3 ? 0.2 : 0.5;
    this.focus.setPosition(
      this.center.x + (this.player.x - this.center.x) / 2,
      this.center.y + (this.player.y - this.center.y) * ky,
    );
  }

  update(_t: number, delta: number): void {
    if (this.focus) this.updateFocus();
    const dt = Math.min(delta, 50) / 1000;
    let moving = false;
    const dir = this.keyboardDirection();
    if (dir) {
      this.target = null;
      this.targetNpc = null;
      moving = this.step(dir.x * SPEED * dt, dir.y * SPEED * dt);
    } else if (this.target) {
      const here = this.local(this.player);
      const dx = this.target.x - here.x;
      const dy = this.target.y - here.y;
      const d = Math.hypot(dx, dy);
      const stepLen = SPEED * dt;
      if (d <= stepLen) {
        this.setLocal(this.target);
        this.target = null;
      } else {
        moving = this.step((dx / d) * stepLen, (dy / d) * stepLen);
      }
    }
    // petite marche : on sautille et on se balance un peu
    if (moving && !this.init_.reducedMotion) {
      this.walkTime += delta;
      this.body_.y = -Math.abs(Math.sin(this.walkTime / 110)) * 6;
      this.body_.rotation = Math.sin(this.walkTime / 110) * 0.06;
    } else {
      this.body_.y = 0;
      this.body_.rotation = 0;
    }
    this.player.setDepth(DEPTH.player + this.player.y / 10000);
    this.checkMeeting();
  }

  // ------------------------------------------------------------ personnages
  private figure(icone: string, ring: number): Phaser.GameObjects.Container {
    const shadow = this.add.ellipse(0, 2, 46, 16, 0x000000, 0.22);
    const disc = this.add.circle(0, -30, 30, 0xfffdf6).setStrokeStyle(4, ring);
    const face = this.add.text(0, -29, icone, { fontSize: '36px', resolution: 3 }).setOrigin(0.5);
    const body = this.add.container(0, 0, [disc, face]);
    return this.add.container(0, 0, [shadow, body]);
  }

  private createNpc(npc: IslandNpc, i: number): void {
    const p = this.toWorld(this.layout.spots[i]);
    const ring = npc.state === 'locked' ? 0x8b98bc : npc.state === 'done' ? 0x14a06a : 0x1d2b53;
    const fig = this.figure(npc.icone, ring).setPosition(p.x, p.y).setDepth(DEPTH.npc + p.y / 10000);
    if (npc.state === 'locked') fig.setAlpha(0.55);

    // au-dessus de la tête : la quête à faire, les étoiles gagnées, ou un cadenas
    const label = npc.state === 'next' ? '❗' : npc.state === 'done' ? '⭐'.repeat(npc.stars) : npc.state === 'locked' ? '🔒' : '💬';
    const marker = this.add.text(p.x, p.y - 78, label, { fontSize: npc.state === 'next' ? '34px' : '22px', resolution: 3 })
      .setOrigin(0.5, 1).setDepth(DEPTH.marker);
    if (npc.state === 'next' && !this.init_.reducedMotion) {
      this.tweens.add({ targets: marker, y: marker.y - 10, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private createPlayer(): void {
    const start = this.init_.startAt !== null && this.layout.spots[this.init_.startAt]
      ? this.frontOf(this.init_.startAt)
      : this.layout.dock;
    this.player = this.figure(this.init_.avatar, 0x2f6bff);
    this.body_ = this.player.list[1] as Phaser.GameObjects.Container;
    this.setLocal(start);
  }

  /** Là où l'on se place pour parler à un personnage : juste devant lui (en dessous à l'écran). */
  private frontOf(i: number): Point {
    const s = this.layout.spots[i];
    return { x: s.x, y: s.y + 58 };
  }

  // ------------------------------------------------------------ déplacements
  private setupInput(): void {
    const kb = this.input.keyboard;
    if (kb) {
      const k = (code: number) => kb.addKey(code, false);
      const K = Phaser.Input.Keyboard.KeyCodes;
      this.keys = {
        up: [k(K.UP), k(K.Z), k(K.W)],
        down: [k(K.DOWN), k(K.S)],
        left: [k(K.LEFT), k(K.Q), k(K.A)],
        right: [k(K.RIGHT), k(K.D)],
      };
    }
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (this.pinch || this.pinched) {
        this.pinch = null;
        if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.pinched = false;
        return;
      }
      if (p.getDistance() > 14 || p.getDuration() > 600) return;
      const local = { x: p.worldX - this.center.x, y: p.worldY - this.center.y };
      // a-t-on touché un personnage ?
      const hit = this.layout.spots.findIndex((s) => Math.abs(local.x - s.x) < 40 && local.y > s.y - 75 && local.y < s.y + 20);
      if (hit >= 0) this.walkToNpc(hit);
      else {
        this.target = clampWalk(this.layout, local);
        this.targetNpc = null;
      }
    });
    // molette (ordinateur) et pincement à deux doigts (téléphone, tablette), comme sur la carte
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.setBaseZoom(this.baseZoom * (dy > 0 ? 0.9 : 1.1));
    });
    this.input.addPointer(1);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) this.pinched = true;
    });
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

  private setBaseZoom(z: number): void {
    // de « toute l'île » (≈ 0,4) à « tout près » (≈ 1,5 à l'écran)
    const fit = this.fit();
    this.baseZoom = Phaser.Math.Clamp(z, 0.4 / fit, 1.5 / fit);
    this.applyZoom();
  }

  private walkToNpc(i: number): void {
    if (!this.layout.spots[i]) return;
    // déjà devant : on rouvre la conversation
    if (this.meeting === i) {
      this.init_.bridge.emit('meet', { index: i });
      return;
    }
    this.targetNpc = i;
    this.target = clampWalk(this.layout, this.frontOf(i));
    if (this.meeting !== null && this.meeting !== i) this.endMeeting();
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

  private step(dx: number, dy: number): boolean {
    const here = this.local(this.player);
    const next = clampWalk(this.layout, { x: here.x + dx, y: here.y + dy });
    if (Math.hypot(next.x - here.x, next.y - here.y) < 0.01) {
      this.target = null;
      return false;
    }
    this.setLocal(next);
    return true;
  }

  /** Rencontre : on est assez près d'un personnage (et arrêté, si on marchait vers lui). */
  private checkMeeting(): void {
    const here = this.local(this.player);
    let nearest = -1;
    let best = Infinity;
    this.layout.spots.forEach((_, i) => {
      const f = this.frontOf(i);
      const d = Math.hypot(f.x - here.x, f.y - here.y);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    if (this.meeting !== null && (nearest !== this.meeting || best > MEET * 1.5)) this.endMeeting();
    if (this.meeting === null && nearest >= 0 && best < MEET && (!this.target || this.targetNpc === nearest)) {
      if (this.target && this.targetNpc === nearest && best > 6) return; // on finit d'arriver
      this.meeting = nearest;
      this.targetNpc = null;
      this.init_.bridge.emit('meet', { index: nearest });
    }
  }

  private endMeeting(): void {
    this.meeting = null;
    this.init_.bridge.emit('leave', {});
  }

  // ------------------------------------------------------------ outils
  private local(o: { x: number; y: number }): Point {
    return { x: o.x - this.center.x, y: o.y - this.center.y };
  }

  private setLocal(p: Point): void {
    this.player.setPosition(this.center.x + p.x, this.center.y + p.y);
  }

  private toWorld(p: Point): Point {
    return { x: this.center.x + p.x, y: this.center.y + p.y };
  }

  /** On voit une bonne moitié de l'île sur téléphone (habitants assez gros pour les toucher), presque toute l'île sur ordinateur. */
  private fit(): number {
    const dpr = this.registry.get('dpr') as number;
    const w = this.scale.width / dpr;
    const h = this.scale.height / dpr;
    return Phaser.Math.Clamp(Math.min(w / 1150, h / 880), 0.6, 1.1);
  }

  private applyZoom(): void {
    const dpr = this.registry.get('dpr') as number;
    const zoom = this.fit() * this.baseZoom;
    this.cameras.main.setZoom(zoom * dpr);
    this.cameras.main.setFollowOffset(0, -(this.insetBottom / 2) / zoom);
  }
}
