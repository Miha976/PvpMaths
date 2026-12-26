import { io, type Socket } from 'socket.io-client';
import type { Ack, CrewState, DuelSettings, RankingEntry, RoomState, RoundQuestion, RoundReveal } from '../models/types';
import { socketUrl } from './serverConfig';

export interface DuelHandlers {
  onState: (s: RoomState) => void;
  onCountdown: (seconds: number) => void;
  onQuestion: (q: RoundQuestion) => void;
  onReveal: (r: RoundReveal) => void;
  onOver: (ranking: RankingEntry[], crew: CrewState | null) => void;
  onCheer: (cheer: { id: number; emoji: string }) => void;
  onConnection: (connected: boolean) => void;
  /** Le grand écran a fermé la partie. */
  onClosed: () => void;
}

/** Enveloppe Socket.IO : la vue-modèle ne manipule jamais le socket directement. */
export class DuelSocket {
  private socket: Socket;

  constructor(handlers: DuelHandlers) {
    this.socket = io(socketUrl(), { transports: ['websocket'], reconnectionDelay: 800 });
    this.socket.on('connect', () => handlers.onConnection(true));
    this.socket.on('disconnect', () => handlers.onConnection(false));
    this.socket.on('room:state', handlers.onState);
    this.socket.on('game:countdown', (d: { seconds: number }) => handlers.onCountdown(d.seconds));
    this.socket.on('round:question', handlers.onQuestion);
    this.socket.on('round:reveal', handlers.onReveal);
    this.socket.on('game:over', (d: { ranking: RankingEntry[]; crew?: CrewState | null }) => handlers.onOver(d.ranking, d.crew ?? null));
    this.socket.on('room:cheer', handlers.onCheer);
    this.socket.on('room:closed', handlers.onClosed);
  }

  private call(event: string, payload: object = {}): Promise<Ack> {
    return new Promise((resolve) => {
      if (!this.socket.connected) {
        resolve({ ok: false, error: 'Pas de connexion au serveur.' });
        return;
      }
      this.socket.timeout(5000).emit(event, payload, (err: Error | null, ack: Ack) =>
        resolve(err ? { ok: false, error: 'Le serveur ne répond pas.' } : ack),
      );
    });
  }

  create = (profileId: number, token: string | null, settings: Partial<DuelSettings>) =>
    this.call('room:create', { profileId, token, settings });
  join = (code: string, profileId: number, token: string | null) => this.call('room:join', { code, profileId, token });
  openScreen = (settings: Partial<DuelSettings>) => this.call('screen:open', { settings });
  attachScreen = (code: string, key: string) => this.call('screen:attach', { code, key });
  leave = () => this.call('room:leave');
  updateSettings = (settings: Partial<DuelSettings>) => this.call('room:settings', { settings });
  start = () => this.call('room:start');
  rematch = () => this.call('room:rematch');
  answer = (answer: string) => this.call('round:answer', { answer });
  cheer = (emoji: string) => this.call('room:cheer', { emoji });

  dispose() {
    this.socket.removeAllListeners();
    this.socket.disconnect();
  }
}
