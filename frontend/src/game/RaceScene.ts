import Phaser from 'phaser';
import type { Boat, BoatPaint, RaceState } from '../models/types';
import { BOAT_KEYS, BOAT_SCALE, canvas, createBoatTextures, createSeaTexture, islandTexture, labelStyle } from './textures';
import { addClimate, createWeatherTextures } from './weather';
import { dockOf, type Point, type WorldIsland } from './world';
import { behaviorOf, chaserSkin, type ChaserBehavior, type ChaserSkin } from './chaserSkins';
import { paintBoat } from './boatArt';

/**
 * La course en mer d'une étape de mission : du ponton de départ jusqu'au ponton de l'île du métier,
 * une porte de bouées par question, et le poursuivant derrière le bateau.
 *
 * Tout l'état vient du serveur (`RaceState`) : la scène ne fait qu'animer le passage d'un état au suivant.
 * - le bateau avance d'une porte par question principale (barque, voilier ou hors-bord) ;
 * - le poursuivant est placé à `gap` crans derrière lui ; à 0, il est à sa hauteur (relance) ;
 * - la caméra cadre le bateau, la porte suivante et le poursuivant, et zoome quand il se rapproche.
 */

export interface Insets { top: number; right: number; bottom: number; left: number }

export type { ChaserBehavior } from './chaserSkins';

export interface RaceInit {
  island: WorldIsland;
  /** null : mer calme, personne ne poursuit le bateau (cahier d'erreurs, épave…). */
  rival: { nom: string; icone: string } | null;
  race: RaceState;
  /** Les couleurs du bateau du joueur (chantier naval). */
  boat?: BoatPaint;
  reducedMotion: boolean;
}

const GATE = 190;          // distance entre deux portes de bouées
const NOTCH = 62;          // un cran d'avance sur le poursuivant
const WIDTH = 900;
const ISLAND_Y = 330;
/** Le bateau et le poursuivant sont dessinés un peu plus grands que sur la carte du monde. */
const ACTOR = 1.35;
const DEPTH = { sea: 0, halo: 2, route: 4, island: 10, gate: 12, chaser: 18, boat: 20, weather: 25, label: 30 };

/** Parcours : points de passage (départ, portes, ponton) et position le long du trajet. */
class Course {
  readonly points: Point[];
  readonly lengths: number[] = [0];
  readonly height: number;

  constructor(readonly gates: number, dock: Point) {
    this.points = [];
    for (let k = 0; k <= gates; k++) {
      const wiggle = k === 0 || k === gates ? 0 : Math.sin(k * 2.1) * 110;
      this.points.push({ x: WIDTH / 2 + wiggle, y: dock.y + (gates - k) * GATE });
    }
    for (let k = 1; k <= gates; k++) {
      const a = this.points[k - 1];
      const b = this.points[k];
      this.lengths.push(this.lengths[k - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    this.height = this.points[0].y + 320;
  }

  /** Abscisse curviligne de la porte `k` (0 : départ, `gates` : ponton). */
  at(k: number): number {
    return this.lengths[Math.max(0, Math.min(this.gates, k))];
  }

  /** Point et cap à la distance `s` du départ ; avant le départ, on recule en ligne droite. */
  point(s: number): { x: number; y: number; angle: number } {
    const p0 = this.points[0];
    if (s <= 0) return { x: p0.x, y: p0.y - s, angle: -Math.PI / 2 };
    for (let k = 1; k <= this.gates; k++) {
      if (s <= this.lengths[k] || k === this.gates) {
        const a = this.points[k - 1];
        const b = this.points[k];
        const seg = this.lengths[k] - this.lengths[k - 1];
        const t = Math.min(1, (s - this.lengths[k - 1]) / seg);
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
      }
    }
    return { ...this.points[this.gates], angle: -Math.PI / 2 };
  }
}

export class RaceScene extends Phaser.Scene {
  private data_!: RaceInit;
  private course!: Course;
  private race!: RaceState;
  private boat!: Phaser.GameObjects.Container;
  private hull!: Phaser.GameObjects.Image;
  private wake!: Phaser.GameObjects.Particles.ParticleEmitter;
  private chaser!: Phaser.GameObjects.Container;
  private chaserFx: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private gates: { left: Phaser.GameObjects.Image; right: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[] = [];
  private flash!: Phaser.GameObjects.Rectangle;
  private behavior: ChaserBehavior = 'menace';
  private skin: ChaserSkin | null = null;
  /** Bateau rival : la coque et sa cargaison, qui suivent le cap. */
  private ship: Phaser.GameObjects.Container | null = null;
  /** Animation propre à l'habillage (nuée qui tourne, tornade, virus qui grésille…), appelée à chaque image. */
  private chaserAnim: ((t: number) => void) | null = null;
  /** Pression ressentie, de 0 (large avance) à 1 (rattrapé), adoucie d'une image à l'autre. */
  private pressure = 0;
  /** Pression imposée de l'extérieur (défi chrono : le temps qui passe), sinon déduite de l'avance. */
  private forced: number | null = null;
  private sky: Phaser.GameObjects.Rectangle | null = null;
  /** Lueur qui monte de l'horizon (aube, fête) : un dégradé depuis le haut de l'écran. */
  private glow: Phaser.GameObjects.Image | null = null;
  private fog: Phaser.GameObjects.Image | null = null;
  /** Pastille de l'échéance ou de la brume : l'icône, entourée d'un anneau qui se remplit. */
  private badge: Phaser.GameObjects.Container | null = null;
  private ring: Phaser.GameObjects.Graphics | null = null;
  /** Repère au bord de l'écran quand le poursuivant est trop loin pour être cadré (petits écrans). */
  private behind!: Phaser.GameObjects.Text;
  private sea!: Phaser.GameObjects.TileSprite;
  /** Positions animées le long du parcours. */
  private s = { boat: 0, chaser: -2 * NOTCH, side: 0 };
  private heading = -Math.PI / 2;
  private moving = false;
  /** Bords de l'écran couverts par l'interface (en px CSS) : on cadre la course dans ce qui reste. */
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

  constructor() {
    super('race');
  }

  init(data: RaceInit): void {
    this.data_ = data;
    this.race = data.race;
  }

  create(): void {
    createWeatherTextures(this);
    createSeaTexture(this);
    createBoatTextures(this, this.data_.boat);
    this.createBuoyTexture();
    const { island } = this.data_;
    const dock = dockOf({ x: WIDTH / 2, y: ISLAND_Y });
    this.course = new Course(this.race.length, dock);

    this.cameras.main.setBackgroundColor('#3F8FC4');
    this.sea = this.add.tileSprite(WIDTH / 2, this.course.height / 2, WIDTH + 1200, this.course.height + 1600, 'waves').setDepth(DEPTH.sea);

    // l'île d'arrivée, avec son climat
    const at = { ...island, x: WIDTH / 2, y: ISLAND_Y };
    const tex = islandTexture(this, at);
    this.add.image(at.x, at.y, tex.key).setScale(tex.scale).setDepth(DEPTH.island);
    addClimate(this, at, this.data_.reducedMotion, { halo: DEPTH.halo, weather: DEPTH.weather });
    this.add.text(at.x, at.y - 190, island.nom, labelStyle(24)).setOrigin(0.5).setDepth(DEPTH.label);

    this.drawRoute();
    this.drawStart();
    this.createGates();
    this.skin = this.data_.rival ? chaserSkin(this.data_.rival) : null;
    this.behavior = behaviorOf(this.skin);
    this.createChaser();
    this.createBoat();
    this.createPressure();

    this.flash = this.add.rectangle(0, 0, 10, 10, 0xe5484d, 0).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.label + 1);
    this.behind = this.add.text(0, 0, `▼ ${this.data_.rival?.icone ?? ''}`, { ...labelStyle(20), fontFamily: 'sans-serif' })
      .setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH.label).setVisible(false);

    // état de départ, sans animation
    this.s.boat = this.course.at(this.race.position);
    this.s.chaser = this.chaserTarget(this.race);
    this.s.side = this.race.phase === 'relance' ? 1 : 0;
    this.refreshGates();
    this.placeActors();
    this.frameCamera(true);
  }

  /** L'interface (question, pavé…) couvre ces bords de l'écran : la caméra recadre la course à côté. */
  setInsets(insets: Insets): void {
    this.insets = insets;
  }

  /** Nouvel état envoyé par le serveur après une réponse. */
  applyRace(next: RaceState): void {
    const before = this.race;
    this.race = next;
    const events = next.events ?? [];
    const boatType = next.boat;
    if (boatType && boatType !== before.boat) this.changeBoat(boatType, !before.boat);
    this.refreshGates();

    const targets = { boat: this.course.at(next.position), chaser: this.chaserTarget(next), side: next.phase === 'relance' ? 1 : 0 };
    if (this.data_.reducedMotion) {
      Object.assign(this.s, targets);
      this.placeActors();
    } else {
      this.moving = true;
      this.tweens.killTweensOf(this.s);
      this.tweens.add({
        targets: this.s, ...targets, duration: 1300, ease: 'Sine.easeInOut',
        onComplete: () => { this.moving = false; },
      });
    }
    if (events.includes('rattrape')) this.caught();
    if (events.includes('arrivee')) this.arrived();
  }

  update(_t: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.sea.tilePositionX += dt * 6;
    this.sea.tilePositionY -= dt * (this.moving ? 40 : 4);
    this.placeActors();
    if (!this.data_.reducedMotion) this.chaserAnim?.(this.time.now);
    this.hull.y = Math.sin(this.time.now / 420) * 1.5;
    this.wake.emitting = this.moving && !!this.race.boat && !this.data_.reducedMotion;
    const target = this.targetPressure();
    this.pressure += (target - this.pressure) * (this.data_.reducedMotion ? 1 : Math.min(1, dt * 2));
    this.frameCamera(false);
  }

  // ------------------------------------------------------------------ décor
  private drawRoute(): void {
    const g = this.add.graphics().setDepth(DEPTH.route);
    g.fillStyle(0xffffff, 0.35);
    const total = this.course.at(this.course.gates);
    for (let s = 20; s < total - 30; s += 26) {
      const p = this.course.point(s);
      g.fillCircle(p.x, p.y, 3);
    }
  }

  private drawStart(): void {
    const p = this.course.points[0];
    const g = this.add.graphics().setDepth(DEPTH.route);
    g.fillStyle(0x8a5a33, 1);
    g.fillRect(p.x - 70, p.y + 46, 140, 22);
    g.fillStyle(0x5d3a1d, 1);
    for (let x = -70; x <= 70; x += 20) g.fillRect(p.x + x - 1, p.y + 46, 2, 22);
    this.add.text(p.x + 80, p.y + 57, 'Départ', labelStyle(18)).setOrigin(0, 0.5).setDepth(DEPTH.label);
  }

  private createGates(): void {
    const buoy = (x: number, y: number) => this.add.image(x, y, 'buoy').setScale(0.5).setDepth(DEPTH.gate);
    for (let k = 1; k < this.course.gates; k++) {
      const p = this.course.points[k];
      this.gates.push({
        left: buoy(p.x - 64, p.y),
        right: buoy(p.x + 64, p.y),
        label: this.add.text(p.x + 84, p.y, String(k + 1), labelStyle(20)).setOrigin(0, 0.5).setDepth(DEPTH.label),
      });
      if (!this.data_.reducedMotion) {
        this.tweens.add({ targets: [this.gates[k - 1].left, this.gates[k - 1].right], y: p.y + 3, duration: 900 + k * 70, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
  }

  /** Portes franchies en vert, porte suivante en jaune, les autres en rouge. */
  /** Bouée blanche, teintée ensuite (rouge, jaune pour la suivante, verte une fois passée). */
  private createBuoyTexture(): void {
    if (this.textures.exists('buoy')) return;
    const tex = this.textures.createCanvas('buoy', 64, 64);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(35, 36, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1d2b53';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(29,43,83,0.25)';
    ctx.beginPath();
    ctx.arc(32, 32, 8, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }

  private refreshGates(): void {
    this.gates.forEach((g, i) => {
      const k = i + 1;
      const color = k <= this.race.position ? 0x2ecc71 : k === this.race.position + 1 ? 0xffd23f : 0xe5484d;
      g.left.setTint(color);
      g.right.setTint(color);
      g.label.setAlpha(k <= this.race.position ? 0.4 : 1);
    });
  }

  // ------------------------------------------------------------------ acteurs
  private createBoat(): void {
    this.hull = this.add.image(0, 0, BOAT_KEYS[this.race.boat ?? 'voilier']).setScale(BOAT_SCALE);
    this.boat = this.add.container(0, 0, [this.hull]).setDepth(DEPTH.boat).setScale(ACTOR);
    // avant la première réponse, le bateau attend au ponton, à moitié transparent
    if (!this.race.boat) this.boat.setAlpha(0.45);
    this.wake = this.add.particles(0, 0, 'p-dot', {
      lifespan: 900, frequency: 35, speed: { min: 4, max: 18 },
      scale: { start: 0.8, end: 2 }, alpha: { start: 0.6, end: 0 }, emitting: false,
    }).setDepth(DEPTH.boat - 1);
    this.wake.startFollow(this.boat);
  }

  private changeBoat(type: Boat, boarding: boolean): void {
    this.hull.setTexture(BOAT_KEYS[type]);
    this.boat.setAlpha(1);
    if (!this.data_.reducedMotion) {
      this.tweens.add({ targets: this.hull, scale: { from: BOAT_SCALE * (boarding ? 0.3 : 1.5), to: BOAT_SCALE }, duration: 450, ease: 'Back.easeOut' });
    }
    this.wake.frequency = type === 'hors-bord' ? 18 : type === 'voilier' ? 35 : 70;
  }

  /** Le poursuivant, habillé selon la mission (voir `chaserSkins.ts`). */
  private createChaser(): void {
    const skin = this.skin;
    if (!skin) {
      this.chaser = this.add.container(0, 0).setVisible(false);
      return;
    }
    const parts: Phaser.GameObjects.GameObject[] = [];
    const motion = !this.data_.reducedMotion;
    const fx = (key: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => {
      if (!motion) return;
      this.chaserFx = this.add.particles(0, 0, key, config).setDepth(DEPTH.chaser - 1);
    };
    // une pastille avec l'icône, pour les formes qui ne se reconnaissent pas d'elles-mêmes (nuage, vague)
    let badge = false;

    switch (skin.body) {
      case 'bateau': {
        const key = `chaser-${skin.hull}-${skin.sail}-${skin.boat}`;
        const { w, h } = { voilier: { w: 44, h: 76 }, 'hors-bord': { w: 40, h: 74 } }[skin.boat];
        canvas(this, key, w * 2, h * 2, (ctx) => paintBoat(ctx, skin.boat, {
          coque: { wood: skin.hull, deck: skin.deck }, voile: { colors: [skin.sail] }, pavillon: { color: '#1d2b53' },
        }, 2));
        const hullImg = this.add.image(0, 0, key).setScale(BOAT_SCALE);
        // la cargaison sur le pont, toujours debout (on la redresse quand la coque tourne)
        const cargo = this.add.text(0, 6, skin.cargo, { fontSize: '26px', resolution: 3 }).setOrigin(0.5);
        const ship = this.add.container(0, 0, [hullImg, cargo]);
        this.ship = ship;
        if (skin.fx === 'fumee') {
          // la fumée : quelques bouffées qui s'éloignent derrière et s'effacent (sous la coque)
          const puffs = Array.from({ length: 6 }, () => this.add.image(0, 0, 'p-puff').setTint(0x6e6e6e));
          parts.push(...puffs);
          this.chaserAnim = (t) => puffs.forEach((p, i) => {
            const k = (t / 1600 + i / puffs.length) % 1;
            p.setPosition(Math.sin(t / 500 + i * 2) * 6 * k, 8 + 70 * k).setScale(0.12 + 0.3 * k).setAlpha(0.65 * (1 - k));
          });
        }
        parts.push(ship);
        if (skin.fx === 'sillage') {
          fx('p-streak', { lifespan: 600, frequency: 30, speedY: { min: 140, max: 220 }, x: { min: -14, max: 14 }, rotate: 90, alpha: { start: 0.8, end: 0 }, tint: 0xffffff });
        }
        break;
      }
      case 'nuage': {
        for (const [x, y, sc] of [[-38, 8, 1.3], [36, 6, 1.2], [0, -10, 1.5], [-14, 20, 1.1], [18, 22, 1.1]] as const) {
          parts.push(this.add.image(x, y, 'p-puff').setScale(sc).setTint(skin.tint));
          parts.push(this.add.image(x, y, 'p-puff').setScale(sc * 0.7).setTint(skin.tint));
        }
        if (skin.fx === 'grele') {
          fx('p-dot', { lifespan: 420, frequency: 30, speedY: { min: 260, max: 340 }, x: { min: -50, max: 50 }, scale: { min: 0.5, max: 0.8 }, tint: 0xffffff });
        } else if (skin.fx === 'neige') {
          fx('p-flake', { lifespan: 1600, frequency: 45, speedY: { min: 40, max: 90 }, speedX: { min: -30, max: 30 }, x: { min: -55, max: 55 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0.2 } });
        } else {
          fx('p-drop', { lifespan: 380, frequency: 25, speedY: { min: 300, max: 380 }, x: { min: -50, max: 50 }, alpha: 0.6, tint: 0xd6e8ff });
        }
        if (skin.fx === 'orage' && motion) {
          // un éclair de temps en temps, sous le nuage
          const bolt = this.add.graphics().setAlpha(0);
          parts.push(bolt);
          const strike = () => {
            bolt.clear().lineStyle(4, 0xfff3a0, 1);
            let x = Phaser.Math.Between(-30, 30);
            let y = 10;
            bolt.beginPath().moveTo(x, y);
            for (let i = 0; i < 4; i++) {
              x += Phaser.Math.Between(-14, 14);
              y += 16;
              bolt.lineTo(x, y);
            }
            bolt.strokePath();
            this.tweens.add({ targets: bolt, alpha: { from: 1, to: 0 }, duration: 260 });
            this.time.delayedCall(Phaser.Math.Between(1400, 2600), strike);
          };
          this.time.delayedCall(800, strike);
        }
        badge = true;
        break;
      }
      case 'vague': {
        for (const [x, y, sc] of [[-38, 8, 1.3], [36, 6, 1.2], [0, -10, 1.5], [-14, 20, 1.1], [18, 22, 1.1]] as const) {
          parts.push(this.add.image(x, y, 'p-puff').setScale(sc).setTint(skin.tint));
          parts.push(this.add.image(x, y, 'p-puff').setScale(sc * 0.7).setTint(skin.tint));
        }
        fx('p-dot', { lifespan: 700, frequency: 40, speed: { min: 30, max: 80 }, angle: { min: 200, max: 340 }, scale: { start: 0.8, end: 0 }, tint: skin.foam });
        badge = true;
        break;
      }
      case 'aileron': {
        this.createFinTexture();
        const fins = Array.from({ length: skin.count }, (_, i) => {
          const x = (i - (skin.count - 1) / 2) * 46;
          const y = Math.abs(i - (skin.count - 1) / 2) * 22;
          return this.add.image(x, y, 'fin').setScale(0.9);
        });
        parts.push(...fins);
        this.chaserAnim = (t) => fins.forEach((f, i) => { f.x += Math.sin(t / 300 + i * 2) * 0.25; f.setScale(0.9, 0.9 + Math.sin(t / 250 + i) * 0.06); });
        fx('p-streak', { lifespan: 500, frequency: 50, speedY: { min: 80, max: 140 }, x: { min: -50, max: 50 }, rotate: 90, alpha: { start: 0.7, end: 0 } });
        break;
      }
      case 'nuee': {
        this.createBirdTexture();
        const birds = Array.from({ length: 16 }, (_, i) => this.add.image(0, 0, 'bird').setScale(0.8 + (i % 3) * 0.15));
        parts.push(...birds);
        this.chaserAnim = (t) => birds.forEach((b, i) => {
          const a = t / (900 + (i % 5) * 120) + i * 0.9;
          const r = 22 + (i % 4) * 11;
          b.setPosition(Math.cos(a) * r * 1.4, Math.sin(a * 1.3) * r * 0.8);
          b.setScale((0.8 + (i % 3) * 0.15) * (Math.sin(t / 90 + i) > 0 ? 1 : 0.6), 0.8 + (i % 3) * 0.15);
        });
        break;
      }
      case 'tornade': {
        const puffs = Array.from({ length: 12 }, (_, i) => this.add.image(0, 0, 'p-puff').setTint(i % 2 ? 0x8a93a3 : 0xb7bfcc));
        parts.push(...puffs);
        this.chaserAnim = (t) => puffs.forEach((p, i) => {
          const k = i / puffs.length;                // 0 : pied du tourbillon, 1 : sommet
          const a = t / 160 + i * 1.7;
          p.setPosition(Math.cos(a) * (6 + 34 * k), 30 - 60 * k + Math.sin(a) * 6 * k).setScale(0.35 + 0.8 * k).setAlpha(0.9);
        });
        fx('p-dot', { lifespan: 600, frequency: 40, speed: { min: 60, max: 120 }, angle: { min: 0, max: 360 }, scale: { start: 0.5, end: 0 }, tint: 0xdfe6ee });
        break;
      }
      case 'virus': {
        const blocks = Array.from({ length: 22 }, () => this.add.rectangle(0, 0, 12, 12, 0x39ff88).setStrokeStyle(2, 0x0b5d2a));
        const face = this.add.text(0, 0, '👾', { fontSize: '40px', resolution: 3 }).setOrigin(0.5);
        parts.push(...blocks, face);
        let last = 0;
        this.chaserAnim = (t) => {
          if (t - last < 140) return;
          last = t;
          // le virus grésille : ses pixels se redistribuent autour de lui
          blocks.forEach((b) => b.setPosition(Phaser.Math.Between(-4, 4) * 12, Phaser.Math.Between(-3, 3) * 12).setAlpha(Math.random() < 0.25 ? 0.3 : 0.95));
          face.setX(Phaser.Math.Between(-2, 2));
        };
        break;
      }
      default:
        break; // ciel et brume : pas de poursuivant à l'eau (voir createPressure)
    }
    if (badge) {
      parts.push(this.add.circle(0, -60, 25, 0xffffff).setStrokeStyle(3, 0x1d2b53));
      parts.push(this.add.text(0, -58, this.data_.rival!.icone, { fontSize: '30px', resolution: 3 }).setOrigin(0.5));
    }
    this.chaser = this.add.container(0, 0, parts).setDepth(DEPTH.chaser).setScale(ACTOR);
    this.chaserFx?.startFollow(this.chaser);
  }

  /** Aileron de requin vu de dessus, avec sa vague d'étrave. */
  private createFinTexture(): void {
    canvas(this, 'fin', 60, 60, (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(30, 40, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4b5d6e';
      ctx.strokeStyle = '#1d2b53';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(18, 40);
      ctx.quadraticCurveTo(26, 22, 38, 6);
      ctx.quadraticCurveTo(36, 26, 44, 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  /** Un étourneau en vol : un « v » sombre. */
  private createBirdTexture(): void {
    canvas(this, 'bird', 24, 14, (ctx) => {
      ctx.strokeStyle = '#1d2433';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, 4);
      ctx.quadraticCurveTo(8, 2, 12, 10);
      ctx.quadraticCurveTo(16, 2, 22, 4);
      ctx.stroke();
    });
  }

  /**
   * Ce qui annonce l'heure autour du bateau : des fusées qui éclatent de plus en plus souvent (feu
   * d'artifice), des braises portées par le vent (feu de forêt). Leur rythme suit la pression.
   */
  private createSkyFx(kind: 'artifice' | 'braises' | undefined): void {
    if (!kind || this.data_.reducedMotion) return;
    if (kind === 'braises') {
      const embers = this.add.particles(0, 0, 'p-dot', {
        lifespan: 2200, frequency: 90, speedY: { min: -40, max: -15 }, speedX: { min: 20, max: 60 },
        x: { min: -260, max: 260 }, y: { min: -200, max: 200 }, scale: { start: 0.7, end: 0 },
        tint: [0xffb347, 0xff6b3d, 0xffd166], blendMode: 'ADD',
      }).setDepth(DEPTH.weather);
      embers.startFollow(this.boat);
      this.events.on('update', () => { embers.frequency = 140 - 110 * this.pressure; });
      return;
    }
    const burst = this.add.particles(0, 0, 'p-dot', {
      speed: { min: 60, max: 170 }, angle: { min: 0, max: 360 }, lifespan: 900, scale: { start: 1, end: 0 },
      blendMode: 'ADD', emitting: false,
    }).setDepth(DEPTH.weather);
    const fire = () => {
      if (this.pressure > 0.15) {
        const b = this.course.point(this.s.boat);
        burst.setParticleTint(Phaser.Utils.Array.GetRandom([0xff5fc8, 0xffd23f, 0x5fd3ff, 0x7dff8a]));
        burst.explode(26, b.x + Phaser.Math.Between(-220, 220), b.y - Phaser.Math.Between(60, 260));
      }
      this.time.delayedCall(2200 - 1600 * this.pressure, fire);
    };
    this.time.delayedCall(1000, fire);
  }

  setPressure(k: number | null): void {
    this.forced = k;
  }

  private targetPressure(): number {
    if (this.forced !== null) return Phaser.Math.Clamp(this.forced, 0, 1);
    const r = this.race;
    if (r.phase === 'relance') return 1;
    if (r.phase === 'arrivee') return 0;
    return Phaser.Math.Clamp(1 - r.gap / Math.max(1, r.maxGap), 0, 1);
  }

  /**
   * Échéance : un voile de couleur sur toute la scène (le ciel qui change) ;
   * brume : un brouillard qui se referme depuis les bords. Dans les deux cas, le poursuivant n'est
   * pas un objet sur l'eau : une pastille fixe, en haut de la mer, montre où on en est.
   */
  private createPressure(): void {
    if (!this.data_.rival || (this.behavior !== 'echeance' && this.behavior !== 'brume')) return;
    this.chaser.setVisible(false);
    this.chaserFx?.stop().setVisible(false);
    if (this.behavior === 'echeance') {
      const sky = this.skin as Extract<ChaserSkin, { body: 'ciel' }>;
      const color = sky.color;
      this.createSkyFx(sky.fx);
      if (sky.night) {
        // la nuit tombe : toute la scène s'assombrit
        this.sky = this.add.rectangle(0, 0, 10, 10, color, 0)
          .setOrigin(0).setScrollFactor(0).setDepth(DEPTH.weather + 1);
      } else {
        // le jour se lève, la fête approche : une lueur chaude grandit depuis l'horizon
        this.createGlowTexture();
        this.glow = this.add.image(0, 0, 'sky-glow').setOrigin(0).setScrollFactor(0).setDepth(DEPTH.weather + 1).setTint(color);
      }
    } else {
      this.createFogTexture();
      const tint = (this.skin as Extract<ChaserSkin, { body: 'brume' }>).tint;
      this.fog = this.add.image(0, 0, 'fog-ring').setScrollFactor(0).setDepth(DEPTH.weather + 1).setTint(tint);
    }
    this.ring = this.add.graphics();
    const icon = this.add.text(0, 1, this.data_.rival.icone, { fontSize: '30px', resolution: 3 }).setOrigin(0.5);
    this.badge = this.add.container(0, 0, [this.ring, icon]).setScrollFactor(0).setDepth(DEPTH.label + 2);
  }

  /** Dégradé vertical : opaque en haut, transparent en bas. */
  private createGlowTexture(): void {
    if (this.textures.exists('sky-glow')) return;
    const tex = this.textures.createCanvas('sky-glow', 8, 256);
    if (!tex) return;
    const ctx = tex.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 256);
    tex.refresh();
  }

  /** Brouillard en anneau : transparent au centre, opaque sur les bords. */
  private createFogTexture(): void {
    if (this.textures.exists('fog-ring')) return;
    const size = 256;
    const tex = this.textures.createCanvas('fog-ring', size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }

  /** Voile, brouillard et pastille suivent l'écran ; `fixed` convertit des px écran en coordonnées de la scène. */
  private placePressure(fixed: (sx: number, sy: number) => { x: number; y: number }, z: number, dpr: number): void {
    if (!this.badge || !this.ring) return;
    const cam = this.cameras.main;
    const w = cam.width;
    const h = cam.height;
    const { top, right, bottom, left } = this.insets;
    const k = this.pressure;
    if (this.sky) {
      const tl = fixed(0, 0);
      this.sky.setPosition(tl.x, tl.y).setSize(w / z + 2, h / z + 2).setFillStyle(this.sky.fillColor, 0.05 + 0.45 * k);
    }
    if (this.glow) {
      // la lueur descend sur la mer à mesure que l'heure approche
      const tl = fixed(0, top * dpr);
      const visibleH = h / z - (top * dpr) / z;
      this.glow.setPosition(tl.x, tl.y).setDisplaySize(w / z + 2, visibleH * (0.35 + 0.65 * k)).setAlpha(0.25 + 0.5 * k);
    }
    if (this.fog) {
      // le centre dégagé se resserre sur la partie de mer visible, et la brume s'épaissit
      const cx = (left + (w / dpr - left - right) / 2) * dpr;
      const cy = (top + (h / dpr - top - bottom) / 2) * dpr;
      const p = fixed(cx, cy);
      const span = Math.max(w, h) / z;
      const size = span * (2.1 - 1.3 * k);
      this.fog.setPosition(p.x, p.y).setDisplaySize(size, size).setAlpha(0.55 + 0.45 * k);
    }
    // pastille en haut à gauche de la mer visible
    const b = fixed((left + 44) * dpr, (top + 44) * dpr);
    this.badge.setPosition(b.x, b.y).setScale(dpr / z);
    const g = this.ring;
    g.clear();
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, 25);
    g.lineStyle(3, 0x1d2b53, 1).strokeCircle(0, 0, 25);
    if (k > 0.01) {
      g.lineStyle(6, k > 0.75 ? 0xe5484d : 0xff9f43, 1);
      g.beginPath();
      g.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2, false);
      g.strokePath();
    }
  }

  /** Le poursuivant est `gap` crans derrière le bateau. */
  private chaserTarget(r: RaceState): number {
    return this.course.at(r.position) - Math.max(0, r.gap) * NOTCH - (r.gap === 0 ? 0 : 40);
  }

  private placeActors(): void {
    const b = this.course.point(this.s.boat);
    // amarré : proue vers l'île ; sinon le bateau tourne doucement dans le sens du trajet
    const target = this.race.phase === 'arrivee' && !this.moving ? -Math.PI / 2 : b.angle;
    this.heading = Phaser.Math.Angle.RotateTo(this.heading, target, 0.12);
    this.boat.setPosition(b.x, b.y).setRotation(this.heading + Math.PI / 2);

    const c = this.course.point(this.s.chaser);
    // rattrapé : le poursuivant se met à côté du bateau plutôt que dessus
    this.chaser.setPosition(c.x + this.s.side * 70, c.y + 20 * this.s.side);
    if (this.ship) {
      this.ship.setRotation(c.angle + Math.PI / 2);
      // la cargaison reste debout, même quand la coque tourne
      (this.ship.list[1] as Phaser.GameObjects.Text | undefined)?.setRotation(-this.ship.rotation);
    }
  }

  // ------------------------------------------------------------------ caméra
  /**
   * On cadre de la porte suivante (devant) jusqu'au poursuivant (derrière) : quand il se rapproche,
   * la caméra zoome, et on le voit grossir. Le zoom tient compte de la densité de pixels.
   */
  private frameCamera(instant: boolean): void {
    const cam = this.cameras.main;
    const dpr = this.registry.get('dpr') as number;
    const viewW = this.scale.width / dpr;
    const viewH = this.scale.height / dpr;
    // la partie de l'écran laissée libre par l'interface
    const { top: it, right: ir, bottom: ib, left: il } = this.insets;
    const focusW = Math.max(120, viewW - il - ir);
    const focusH = Math.max(100, viewH - it - ib);
    const boat = this.course.point(this.s.boat);
    const chaser = this.course.point(this.s.chaser);
    // fenêtre basse (téléphone) : on cadre plus serré, la porte suivante juste devant
    const ahead = this.race.position >= this.race.length - 1 ? 400 : GATE * (focusH < 260 ? 0.7 : 1.2);
    const top = boat.y - ahead;
    // un poursuivant invisible (mer calme, échéance, brume) n'a pas à être cadré
    const behindY = this.chaser.visible ? chaser.y : boat.y + NOTCH;
    const bottom = Math.max(boat.y, behindY) + (focusH < 260 ? 60 : 100);
    const needH = bottom - top;
    // fenêtre basse : on ne dézoome pas sous 0,75, le bateau reste assez gros pour être vu
    // (un poursuivant encore loin sort alors du cadre par le bas ; il y entre en se rapprochant)
    const tight = focusH < 300;
    const zoom = Phaser.Math.Clamp(Math.min(focusW / 520, focusH / needH), tight ? 0.75 : 0.3, 1.5);
    const shown = focusH / zoom;
    const k = instant ? 1 : 0.06;
    const z = cam.zoom / dpr + (zoom - cam.zoom / dpr) * k;
    cam.setZoom(z * dpr);
    // le centre du cadrage tombe au centre de la partie libre, pas au centre de l'écran
    const cx = WIDTH / 2 + (boat.x - WIDTH / 2) * 0.5 - (il + focusW / 2 - viewW / 2) / z;
    // si tout ne tient pas, on garde le haut du cadre (la porte suivante et le bateau)
    const cy = (needH > shown ? top + shown / 2 : (top + bottom) / 2) - (it + focusH / 2 - viewH / 2) / z;
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (cx - mid.x) * k, mid.y + (cy - mid.y) * k);
    this.fixHud();
  }

  /**
   * Les objets fixes à l'écran (scrollFactor 0) subissent quand même le zoom, autour du centre :
   * on compense pour que le voile rouge couvre l'écran et que le repère garde sa taille.
   */
  private fixHud(): void {
    const cam = this.cameras.main;
    const w = cam.width;
    const h = cam.height;
    const z = cam.zoom;
    const fixed = (sx: number, sy: number) => ({ x: (sx - w / 2) / z + w / 2, y: (sy - h / 2) / z + h / 2 });
    const tl = fixed(0, 0);
    this.flash.setPosition(tl.x, tl.y).setSize(w / z + 2, h / z + 2);

    this.placePressure(fixed, z, this.registry.get('dpr') as number);

    const c = this.chaser;
    const view = cam.worldView;
    const out = c.visible && c.y - 40 > view.bottom;
    this.behind.setVisible(out);
    if (out) {
      const sx = Phaser.Math.Clamp((c.x - view.x) * z, 40, w - 40);
      const p = fixed(sx, h - (this.insets.bottom * (this.registry.get('dpr') as number)) - 6);
      const dpr = this.registry.get('dpr') as number;
      this.behind.setPosition(p.x, p.y).setScale(dpr / z);
    }
  }

  // ------------------------------------------------------------------ événements
  private caught(): void {
    if (this.data_.reducedMotion || this.behavior === 'calme') return;
    this.tweens.add({ targets: this.flash, fillAlpha: { from: 0.35, to: 0 }, duration: 700, delay: 900 });
    this.time.delayedCall(1000, () => this.cameras.main.shake(350, 0.006));
  }

  private arrived(): void {
    if (this.data_.reducedMotion) return;
    const dock = this.course.points[this.course.gates];
    const burst = this.add.particles(dock.x, dock.y - 40, 'p-petal', {
      speed: { min: 120, max: 280 }, angle: { min: 200, max: 340 }, gravityY: 300, lifespan: 1400,
      rotate: { start: 0, end: 540 }, scale: { min: 0.8, max: 1.3 }, tint: [0xffd23f, 0x2f6bff, 0xe5484d, 0x14a06a], emitting: false,
    }).setDepth(DEPTH.label);
    this.time.delayedCall(1200, () => burst.explode(60));
  }
}
