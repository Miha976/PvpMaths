import Phaser from 'phaser';
import type { BoatPaint } from '../models/types';
import { BOAT_SIZE, DEFAULT_PAINT, modeleOf, paintBoat } from './boatArt';
import type { Insets } from './RaceScene';
import { BOAT_SCALE, canvas, createSeaTexture, labelStyle } from './textures';
import { createWeatherTextures } from './weather';

/**
 * Le duel en régate : un couloir par joueur, chaque bonne réponse fait avancer son bateau d'une bouée
 * jusqu'à la ligne d'arrivée. Purement visuel : les points restent calculés par le serveur.
 */
export interface DuelSailor {
  id: number;
  pseudo: string;
  avatar: string;
  /** Bonnes réponses jusqu'ici. */
  correct: number;
  me: boolean;
}

export interface DuelInit {
  sailors: DuelSailor[];
  rounds: number;
  /** Les couleurs du bateau du joueur (les autres ont des voiles de couleurs différentes). */
  paint?: BoatPaint;
  reducedMotion: boolean;
}

const STEP = 120;      // une bonne réponse
const LANE = 130;
const ACTOR = 1.35;
const SAILS = ['#e5484d', '#2f6bff', '#14a06a', '#ffb020', '#8e44ad', '#ff7aa2', '#00a3a3', '#6d4c41'];

interface Actor {
  sailor: DuelSailor;
  lane: number;
  boat: Phaser.GameObjects.Container;
  hull: Phaser.GameObjects.Image;
  wake: Phaser.GameObjects.Particles.ParticleEmitter;
  s: { y: number };
}

export class DuelScene extends Phaser.Scene {
  private init_!: DuelInit;
  private actors = new Map<number, Actor>();
  private sea!: Phaser.GameObjects.TileSprite;
  private width = 0;
  private startY = 0;
  private finishY = 0;
  private moving = 0;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

  constructor() {
    super('duel');
  }

  init(data: DuelInit): void {
    this.init_ = data;
    this.actors = new Map();
  }

  create(): void {
    createWeatherTextures(this);
    createSeaTexture(this);
    const { sailors, rounds } = this.init_;
    const lanes = Math.max(2, sailors.length);
    this.width = lanes * LANE;
    this.startY = rounds * STEP + 200;
    this.finishY = 200;

    this.cameras.main.setBackgroundColor('#3F8FC4');
    this.sea = this.add.tileSprite(this.width / 2, this.startY / 2, this.width + 2400, this.startY + 2000, 'waves').setDepth(0);
    this.drawCourse(lanes);
    sailors.forEach((p, i) => this.addActor(p, i));
    this.frameCamera(true);
  }

  setInsets(insets: Insets): void {
    this.insets = insets;
  }

  /** Nouveaux scores : chaque bateau file jusqu'à sa bouée. */
  setSailors(sailors: DuelSailor[]): void {
    sailors.forEach((p) => {
      const a = this.actors.get(p.id);
      if (!a) return this.addActor(p, this.actors.size);
      const gained = p.correct > a.sailor.correct;
      a.sailor = p;
      const y = this.yOf(p.correct);
      if (this.init_.reducedMotion || !gained) {
        a.s.y = y;
        return;
      }
      this.moving++;
      this.tweens.add({
        targets: a.s, y, duration: 1100, ease: 'Sine.easeInOut',
        onComplete: () => { this.moving--; },
      });
    });
  }

  update(_t: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.sea.tilePositionX += dt * 6;
    this.sea.tilePositionY -= dt * (this.moving ? 40 : 4);
    for (const a of this.actors.values()) {
      a.boat.y = a.s.y;
      a.hull.y = Math.sin(this.time.now / 420 + a.lane) * 1.5;
      a.wake.emitting = this.moving > 0 && !this.init_.reducedMotion;
    }
    this.frameCamera(false);
  }

  private yOf(correct: number): number {
    return this.startY - Math.min(correct, this.init_.rounds) * STEP;
  }

  private laneX(i: number): number {
    return LANE / 2 + i * LANE;
  }

  private drawCourse(lanes: number): void {
    const g = this.add.graphics().setDepth(4);
    // couloirs : pointillés blancs
    g.fillStyle(0xffffff, 0.35);
    for (let i = 1; i < lanes; i++) {
      for (let y = this.finishY; y < this.startY + 60; y += 26) g.fillCircle(i * LANE, y, 3);
    }
    // une bouée par bonne réponse
    for (let k = 1; k < this.init_.rounds; k++) {
      const y = this.yOf(k);
      for (let i = 0; i < lanes; i++) {
        g.fillStyle(0xffd23f, 1).fillCircle(this.laneX(i) - 46, y, 7);
        g.lineStyle(2, 0x1d2b53, 1).strokeCircle(this.laneX(i) - 46, y, 7);
      }
    }
    // ligne d'arrivée en damier
    const sq = 16;
    for (let x = 0, n = 0; x < this.width; x += sq, n++) {
      for (let r = 0; r < 2; r++) {
        g.fillStyle((n + r) % 2 ? 0x1d2b53 : 0xffffff, 1).fillRect(x, this.finishY - 30 + r * sq, sq, sq);
      }
    }
    this.add.text(this.width / 2, this.finishY - 60, '🏁 Arrivée', labelStyle(26)).setOrigin(0.5).setDepth(30);
    // ponton de départ
    g.fillStyle(0x8a5a33, 1).fillRect(0, this.startY + 48, this.width, 20);
  }

  private addActor(sailor: DuelSailor, lane: number): void {
    const key = `duel-boat-${lane}-${sailor.me ? 'me' : 'x'}`;
    const paint: BoatPaint = sailor.me && this.init_.paint
      ? this.init_.paint
      : { ...DEFAULT_PAINT, voile: { colors: [SAILS[lane % SAILS.length]] } };
    // mon bateau du chantier ; ramené à la taille d'un voilier pour rester dans son couloir
    const kind = sailor.me ? modeleOf(paint) : 'voilier';
    const { w, h } = BOAT_SIZE[kind];
    canvas(this, key, w * 2, h * 2, (ctx) => paintBoat(ctx, kind, paint, 2));
    const hull = this.add.image(0, 0, key).setScale(BOAT_SCALE * Math.min(1, BOAT_SIZE.voilier.h / h));
    const name = this.add.text(0, 58, `${sailor.avatar} ${sailor.pseudo}`, labelStyle(sailor.me ? 20 : 17))
      .setOrigin(0.5, 0).setScale(1 / ACTOR);
    if (sailor.me) name.setColor('#2f6bff');
    const boat = this.add.container(this.laneX(lane), this.yOf(sailor.correct), [hull, name]).setDepth(sailor.me ? 21 : 20).setScale(ACTOR);
    const wake = this.add.particles(0, 0, 'p-dot', {
      lifespan: 900, frequency: 40, speed: { min: 4, max: 18 },
      scale: { start: 0.8, end: 2 }, alpha: { start: 0.6, end: 0 }, emitting: false,
    }).setDepth(19);
    wake.startFollow(boat);
    this.actors.set(sailor.id, { sailor, lane, boat, hull, wake, s: { y: boat.y } });
  }

  /** Cadre tous les bateaux (et la bouée suivante du premier) dans la partie de l'écran laissée libre. */
  private frameCamera(instant: boolean): void {
    const cam = this.cameras.main;
    const dpr = this.registry.get('dpr') as number;
    const viewW = this.scale.width / dpr;
    const viewH = this.scale.height / dpr;
    const { top: it, right: ir, bottom: ib, left: il } = this.insets;
    const focusW = Math.max(120, viewW - il - ir);
    const focusH = Math.max(100, viewH - it - ib);
    const ys = [...this.actors.values()].map((a) => a.s.y);
    if (!ys.length) return;
    const top = Math.max(this.finishY - 80, Math.min(...ys) - STEP * 1.3);
    const bottom = Math.max(...ys) + 170; // les noms sont sous les bateaux
    const zoom = Phaser.Math.Clamp(Math.min(focusW / (this.width + 60), focusH / (bottom - top)), 0.3, 1.4);
    const k = instant ? 1 : 0.06;
    const z = cam.zoom / dpr + (zoom - cam.zoom / dpr) * k;
    cam.setZoom(z * dpr);
    const cx = this.width / 2 - (il + focusW / 2 - viewW / 2) / z;
    const cy = (top + bottom) / 2 - (it + focusH / 2 - viewH / 2) / z;
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (cx - mid.x) * k, mid.y + (cy - mid.y) * k);
  }
}
