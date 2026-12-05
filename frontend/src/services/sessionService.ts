import type { AnswerResult, NextResponse, PracticeMode, SessionStart, SessionSummary } from '../models/types';
import { request } from './apiClient';
import { localDay } from './localDay';

export const sessionService = {
  start: (profileId: number, mode: PracticeMode, skill?: string) =>
    request<SessionStart>('/sessions', { method: 'POST', json: { profileId, mode, skill, day: localDay() } }),
  next: (sid: string) => request<NextResponse>(`/sessions/${sid}/next`, { method: 'POST' }),
  answer: (sid: string, questionId: string, answer: string, hintsUsed: number) =>
    request<AnswerResult>(`/sessions/${sid}/answer`, { method: 'POST', json: { questionId, answer, hintsUsed } }),
  finish: (sid: string) => request<SessionSummary>(`/sessions/${sid}/finish`, { method: 'POST' }),
};
