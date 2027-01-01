import { tokenizeForSearch } from "./parser";
import {
  BUNDLE_LIMITS,
  type SkillCollision,
  type SkillDoc,
  type SkillMatrixResult,
  type SkillRouteResult,
} from "./types";

const K1 = 1.5;
const B = 0.75;

function buildCorpusStats(skills: SkillDoc[]) {
  const N = Math.max(1, skills.length);
  const avgDl =
    skills.reduce((sum, s) => sum + s.tokens.length, 0) / N || 1;
  const df = new Map<string, number>();

  for (const s of skills) {
    const unique = new Set(s.tokens);
    for (const tok of unique) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }

  const idf = (term: string): number => {
    const docFreq = df.get(term) ?? 0;
    return Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
  };

  return { N, avgDl, idf };
}

function bm25Score(
  queryTerms: string[],
  docTerms: string[],
  avgDl: number,
  idf: (term: string) => number
): number {
  if (queryTerms.length === 0 || docTerms.length === 0) return 0;
  const tf = new Map<string, number>();
  for (const t of docTerms) {
    tf.set(t, (tf.get(t) ?? 0) + 1);
  }
  const dl = docTerms.length;
  let score = 0;
  for (const q of new Set(queryTerms)) {
    const freq = tf.get(q) ?? 0;
    if (freq === 0) continue;
    const denom = freq + K1 * (1 - B + B * (dl / avgDl));
    score += idf(q) * ((freq * (K1 + 1)) / denom);
  }
  return score;
}

function jaccard(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  return inter / (setA.size + setB.size - inter);
}

export function evaluateSkillCollisions(
  skills: SkillDoc[],
  threshold = BUNDLE_LIMITS.skillCollisionThreshold
): SkillMatrixResult {
  const n = skills.length;
  if (n === 0) {
    return { skills: [], matrix: [], collisions: [] };
  }

  const { avgDl, idf } = buildCorpusStats(skills);
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const collisions: SkillCollision[] = [];

  for (let i = 0; i < n; i += 1) {
    matrix[i][i] = 1;
    const selfScoreI = bm25Score(skills[i].tokens, skills[i].tokens, avgDl, idf) || 1;

    for (let j = i + 1; j < n; j += 1) {
      const selfScoreJ = bm25Score(skills[j].tokens, skills[j].tokens, avgDl, idf) || 1;
      const ab = bm25Score(skills[i].tokens, skills[j].tokens, avgDl, idf) / selfScoreI;
      const ba = bm25Score(skills[j].tokens, skills[i].tokens, avgDl, idf) / selfScoreJ;
      const symBm25 = Math.min(1, Math.max(0, (ab + ba) / 2));
      const jacc = jaccard(skills[i].tokens, skills[j].tokens);

      // Blend normalized BM25 and Jaccard into a conservative symmetric score [0, 1]
      const combined = Math.round(Math.min(1, symBm25 * 0.6 + jacc * 0.4) * 100) / 100;

      matrix[i][j] = combined;
      matrix[j][i] = combined;

      if (combined > threshold) {
        const setB = new Set(skills[j].tokens);
        const shared = skills[i].tokens.filter((t) => setB.has(t));
        const uniqueA = skills[i].tokens.filter((t) => !setB.has(t)).slice(0, 3);
        const setA = new Set(skills[i].tokens);
        const uniqueB = skills[j].tokens.filter((t) => !setA.has(t)).slice(0, 3);

        collisions.push({
          skillA: skills[i].name,
          skillB: skills[j].name,
          fileA: skills[i].file,
          fileB: skills[j].file,
          score: combined,
          bm25Score: Math.round(symBm25 * 100) / 100,
          jaccardScore: Math.round(jacc * 100) / 100,
          sharedTerms: shared.slice(0, 6),
          suggestedNegativeA:
            uniqueB.length > 0
              ? `Do not use for ${uniqueB.join(", ")} (use ${skills[j].name} instead).`
              : `Do not use for tasks owned by ${skills[j].name}.`,
          suggestedNegativeB:
            uniqueA.length > 0
              ? `Do not use for ${uniqueA.join(", ")} (use ${skills[i].name} instead).`
              : `Do not use for tasks owned by ${skills[i].name}.`,
        });
      }
    }
  }

  collisions.sort((a, b) => b.score - a.score);
  return { skills, matrix, collisions };
}

export function routeTaskToSkills(
  skills: SkillDoc[],
  query: string
): SkillRouteResult {
  const queryTerms = tokenizeForSearch(query);
  if (skills.length === 0 || queryTerms.length === 0) {
    return { query, matches: [], ambiguous: false, warning: null };
  }

  const { avgDl, idf } = buildCorpusStats(skills);
  const scored = skills.map((skill) => {
    const raw = bm25Score(queryTerms, skill.tokens, avgDl, idf);
    const setDoc = new Set(skill.tokens);
    const matchedTerms = Array.from(new Set(queryTerms.filter((t) => setDoc.has(t))));
    return { skill, rawScore: raw, matchedTerms };
  });

  scored.sort((a, b) => b.rawScore - a.rawScore);

  const positiveSum = scored.reduce((sum, item) => sum + item.rawScore, 0);
  const matches = scored.map((item) => ({
    skill: item.skill,
    rawScore: Math.round(item.rawScore * 100) / 100,
    probability:
      positiveSum > 0
        ? Math.round((item.rawScore / positiveSum) * 1000) / 10
        : 0,
    matchedTerms: item.matchedTerms,
  }));

  const top = matches[0];
  const second = matches[1];
  const ambiguous = Boolean(
    top &&
      second &&
      top.rawScore > 0 &&
      second.rawScore > 0 &&
      (Math.abs(top.probability - second.probability) <= 25 ||
        second.probability >= top.probability * 0.6)
  );

  const warning = ambiguous
    ? `Ambiguous routing tie between "${top.skill.name}" (${top.probability}%) and "${second.skill.name}" (${second.probability}%). Add negative trigger clauses to disambiguate.`
    : null;

  return { query, matches, ambiguous, warning };
}
