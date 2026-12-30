import { useEffect, useState } from 'react';
import type { SkillTopic } from '../models/types';
import { skillService } from '../services/skillService';

let cache: Record<string, SkillTopic[]> | null = null;
let pending: Promise<Record<string, SkillTopic[]>> | null = null;

function load(): Promise<Record<string, SkillTopic[]>> {
  pending ??= skillService.catalog()
    .then((list) => (cache = Object.fromEntries(list.map((s) => [s.key, s.topics ?? []]))))
    .catch(() => {
      pending = null; // on réessaiera au prochain écran
      return {};
    });
  return pending;
}

/** Les sous-thèmes de chaque notion (chargés une fois) ; liste vide tant qu'ils ne sont pas arrivés. */
export function useSkillTopics(): (skill: string) => SkillTopic[] {
  const [topics, setTopics] = useState(cache);
  useEffect(() => {
    if (!cache) void load().then((t) => setTopics(t));
  }, []);
  return (skill) => topics?.[skill] ?? [];
}

/** Les niveaux où existe le sous-thème choisi (null : tous les niveaux de la notion). */
export function topicLevels(list: SkillTopic[], topic: string | null | undefined): number[] | null {
  return list.find((t) => t.key === topic)?.levels ?? null;
}
