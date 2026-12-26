import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ack, DuelSettings, RankingEntry, RoomState, RoundQuestion, RoundReveal } from '../models/types';
import { DuelSocket } from '../services/duelSocket';
import { sfx } from '../services/sfx';
import { useCountdown } from './useCountdown';

/** La partie de cet onglet : une page rechargée ou une coupure la retrouve (la clé reste sur l'écran). */
const KEY = 'pvpmaths.ecran';
interface Saved { code: string; key: string }
const saved = {
  get(): Saved | null {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null;
    } catch {
      return null;
    }
  },
  set(s: Saved | null) {
    try {
      if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
      else sessionStorage.removeItem(KEY);
    } catch {
      /* navigation privée : la partie ne survivra pas à un rechargement, tant pis */
    }
  },
};

const DEFAULTS: Partial<DuelSettings> = { skill: 'mayotte', level: 2, rounds: 10, roundTime: 30 };

/**
 * Vue-modèle du grand écran (PC, TV) : il ouvre la partie, choisit les règles, la lance et l'affiche.
 * Il ne joue pas : les réponses viennent des téléphones, et le serveur reste l'arbitre.
 */
export function useScreenVM() {
  const socketRef = useRef<DuelSocket | null>(null);
  const game = useRef<Saved | null>(saved.get());
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [round, setRound] = useState<(RoundQuestion & { endAt: number }) | null>(null);
  const [reveal, setReveal] = useState<RoundReveal | null>(null);
  const [ranking, setRanking] = useState<RankingEntry[] | null>(null);
  const [countdownEnd, setCountdownEnd] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cheers, setCheers] = useState<{ key: number; id: number; emoji: string }[]>([]);
  const cheerSeq = useRef(0);
  const present = useRef(0);

  useEffect(() => {
    const enter = async () => {
      const s = socketRef.current;
      if (!s) return;
      let ack: Ack = { ok: false };
      if (game.current) ack = await s.attachScreen(game.current.code, game.current.key);
      if (!ack.ok) ack = await s.openScreen(DEFAULTS);
      if (ack.ok && ack.code && ack.key) {
        game.current = { code: ack.code, key: ack.key };
        saved.set(game.current);
        setError(null);
      } else {
        setError(ack.error ?? 'Impossible d’ouvrir la partie.');
      }
    };
    const s = new DuelSocket({
      onConnection: (on) => {
        setConnected(on);
        if (on) void enter();
      },
      onState: (r) => {
        if (r.status === 'lobby' && r.players.length > present.current) sfx.play('meet');
        present.current = r.players.length;
        setRoom(r);
        if (r.status === 'lobby') {
          setRound(null);
          setReveal(null);
          setRanking(null);
        }
      },
      onCountdown: (sec) => {
        setRanking(null);
        setReveal(null);
        setCountdownEnd(Date.now() + sec * 1000);
        sfx.play('escape');
      },
      onQuestion: (q) => {
        setCountdownEnd(null);
        setReveal(null);
        setRound({ ...q, endAt: Date.now() + (q.remainingMs ?? q.durationMs) });
        sfx.play('dock');
      },
      onReveal: (r) => {
        setReveal(r);
        sfx.play(r.results.some((x) => x.correct) ? 'gate' : 'wrong');
      },
      onOver: (r) => {
        setRanking(r);
        setRound(null);
        sfx.play('arrival');
      },
      onCheer: ({ id, emoji }) => {
        const key = ++cheerSeq.current;
        setCheers((all) => [...all.slice(-11), { key, id, emoji }]);
        window.setTimeout(() => setCheers((all) => all.filter((c) => c.key !== key)), 2600);
      },
      onClosed: () => setRoom(null),
    });
    socketRef.current = s;
    return () => {
      s.dispose();
      socketRef.current = null;
    };
  }, []);

  const run = useCallback(async (fn: (s: DuelSocket) => Promise<Ack>) => {
    const s = socketRef.current;
    if (!s) return false;
    const ack = await fn(s);
    setError(ack.ok ? null : ack.error ?? 'Erreur inconnue');
    return ack.ok;
  }, []);

  return {
    connected, room, round, reveal, error, cheers,
    ranking: ranking ?? room?.ranking ?? null,
    roundRemaining: useCountdown(round && !reveal ? round.endAt : null),
    countdownRemaining: useCountdown(countdownEnd),
    updateSettings: (settings: Partial<DuelSettings>) => run((s) => s.updateSettings(settings)),
    start: () => run((s) => s.start()),
    rematch: () => run((s) => s.rematch()),
    /** Quitter exprès : la partie s'arrête pour tout le monde. */
    close: async () => {
      saved.set(null);
      game.current = null;
      await run((s) => s.leave());
    },
  };
}

export type ScreenVM = ReturnType<typeof useScreenVM>;
