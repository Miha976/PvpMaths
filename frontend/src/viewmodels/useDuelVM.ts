import { useCallback, useEffect, useRef, useState } from 'react';
import type { DuelSettings, RankingEntry, RoomState, RoundQuestion, RoundReveal, ServerInfo } from '../models/types';
import { DuelSocket } from '../services/duelSocket';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';
import { useCountdown } from './useCountdown';

/**
 * Vue-modèle du duel en réseau local.
 * Le serveur est l'arbitre : il envoie les questions, chronomètre et corrige.
 */
export function useDuelVM(initialCode = '') {
  const { profileId, profileToken, refreshProfile } = useApp();
  const socketRef = useRef<DuelSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [round, setRound] = useState<(RoundQuestion & { endAt: number }) | null>(null);
  const [reveal, setReveal] = useState<RoundReveal | null>(null);
  const [ranking, setRanking] = useState<RankingEntry[] | null>(null);
  const [countdownEnd, setCountdownEnd] = useState<number | null>(null);
  const [myAnswer, setMyAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase().slice(0, 4));
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  /** Encouragements reçus (ils s'envolent au bout de quelques secondes). */
  const [cheers, setCheers] = useState<{ key: number; id: number; emoji: string }[]>([]);
  const cheerSeq = useRef(0);

  useEffect(() => {
    const s = new DuelSocket({
      onConnection: setConnected,
      onState: setRoom,
      onCountdown: (sec) => {
        setRanking(null);
        setReveal(null);
        setCountdownEnd(Date.now() + sec * 1000);
      },
      onQuestion: (q) => {
        setCountdownEnd(null);
        setReveal(null);
        setMyAnswer(null);
        setRound({ ...q, endAt: Date.now() + q.durationMs });
      },
      onReveal: setReveal,
      onCheer: ({ id, emoji }) => {
        const key = ++cheerSeq.current;
        setCheers((all) => [...all.slice(-7), { key, id, emoji }]);
        window.setTimeout(() => setCheers((all) => all.filter((c) => c.key !== key)), 2600);
      },
      onOver: (r) => {
        setRanking(r);
        setRound(null);
        void refreshProfile();
      },
    });
    socketRef.current = s;
    profileService.serverInfo().then(setServerInfo).catch(() => undefined);
    return () => {
      void s.leave();
      s.dispose();
      socketRef.current = null;
    };
  }, [refreshProfile]);

  const run = useCallback(async (fn: (s: DuelSocket) => Promise<{ ok: boolean; error?: string }>) => {
    const s = socketRef.current;
    if (!s) return false;
    const ack = await fn(s);
    setError(ack.ok ? null : ack.error ?? 'Erreur inconnue');
    return ack.ok;
  }, []);

  const answer = useCallback(
    async (value: string) => {
      if (myAnswer !== null) return;
      setMyAnswer(value);
      const ok = await run((s) => s.answer(value));
      if (!ok) setMyAnswer(null);
    },
    [myAnswer, run],
  );

  const canAnswer = room?.status === 'question' && myAnswer === null && !reveal;
  const input = useAnswerInput(answer, canAnswer && !round?.question.choices);

  useEffect(() => {
    input.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round?.index]);

  // revanche lancée par l'hôte : tout le monde revient au salon
  useEffect(() => {
    if (room?.status === 'lobby') {
      setRanking(null);
      setReveal(null);
      setRound(null);
    }
  }, [room?.status]);

  const roundRemaining = useCountdown(round && !reveal ? round.endAt : null);
  const countdownRemaining = useCountdown(countdownEnd);

  const me = room?.players.find((p) => p.id === profileId) ?? null;
  const isHost = !!room && room.hostId === profileId;
  const coop = room?.settings.mode === 'coop';
  const myResult = reveal?.results.find((r) => r.id === profileId) ?? null;

  return {
    connected, room, round, reveal, ranking, error, me, isHost, myAnswer, myResult, serverInfo, coop, cheers,
    cheer: (emoji: string) => run((s) => s.cheer(emoji)),
    joinCode, setJoinCode: (v: string) => setJoinCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)),
    roundRemaining, countdownRemaining, input, canAnswer, answer,
    create: (settings: Partial<DuelSettings>) => run((s) => s.create(profileId!, profileToken, settings)),
    join: () => run((s) => s.join(joinCode, profileId!, profileToken)),
    leave: async () => {
      await run((s) => s.leave());
      setRoom(null);
      setRound(null);
      setReveal(null);
      setRanking(null);
    },
    updateSettings: (settings: Partial<DuelSettings>) => run((s) => s.updateSettings(settings)),
    start: () => run((s) => s.start()),
    rematch: async () => {
      setRanking(null);
      setReveal(null);
      return run((s) => s.rematch());
    },
    clearError: () => setError(null),
  };
}

export type DuelVM = ReturnType<typeof useDuelVM>;
