import type { SkillInfo } from '../models/types';
import { request } from './apiClient';

/** Le catalogue des notions de maths, avec leurs sous-thèmes et les niveaux où chacun existe. */
export const skillService = {
  catalog: () => request<SkillInfo[]>('/skills'),
};
