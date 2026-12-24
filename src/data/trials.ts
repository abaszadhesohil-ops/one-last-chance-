/** Combat Trials: real objectives, validated against what actually happened in an arena match. */
import { Diff } from '../game/ai.js';

export interface MatchSummary { won: boolean; bestCombo: number; perfects: number; counters: number; diff: Diff; hpLeft: number; ults: number; }
export interface Trial { id: string; name: string; desc: string; reward: number; check(s: MatchSummary): boolean; }

export const TRIALS: Trial[] = [
  { id: 't1', name: 'FIRST BLOOD', desc: 'Win any ARENA 1V1 match', reward: 150, check: (s) => s.won },
  { id: 't2', name: 'COMBO MASTER', desc: 'Land a 5-hit combo in one match', reward: 200, check: (s) => s.bestCombo >= 5 },
  { id: 't3', name: 'WALL OF STEEL', desc: 'Perfect-block 3 attacks in one match', reward: 250, check: (s) => s.perfects >= 3 },
  { id: 't4', name: 'COUNTER STRIKER', desc: 'Punish 2 blocked attacks with counters', reward: 250, check: (s) => s.counters >= 2 },
  { id: 't5', name: 'FLAWLESS MIND', desc: 'Win a HARD match with 60+ HP left', reward: 400, check: (s) => s.won && (s.diff === 'hard' || s.diff === 'expert') && s.hpLeft >= 60 },
  { id: 't6', name: 'GRAND CHAMPION', desc: 'Defeat the EXPERT AI', reward: 600, check: (s) => s.won && s.diff === 'expert' },
];

/** Evaluates the summary, banks new rewards; returns the ids of trials won this time. */
export function checkTrials(s: MatchSummary, won: string[], award: (coins: number) => void): string[] {
  const fresh: string[] = [];
  for (const t of TRIALS) if (!won.includes(t.id) && t.check(s)) { won.push(t.id); award(t.reward); fresh.push(t.id); }
  return fresh;
}
