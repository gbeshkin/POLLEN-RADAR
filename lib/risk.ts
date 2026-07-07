import { PollenKind, RiskLevel, pollenKinds } from "./pollen-types";

export const riskThresholds = {
  moderate: 25,
  high: 70,
  veryHigh: 145
};

const pollenWeights: Record<PollenKind, number> = {
  alder: 0.85,
  birch: 1.35,
  grass: 1.2,
  mugwort: 1,
  olive: 0.9,
  ragweed: 1.3
};

export function calculateRisk(pollen: Partial<Record<PollenKind, number>>) {
  let score = 0;
  let dominantType: PollenKind | "none" = "none";
  let dominantValue = 0;

  for (const kind of pollenKinds) {
    const value = Math.max(0, pollen[kind] ?? 0);
    score += value * pollenWeights[kind];
    if (value > dominantValue) {
      dominantValue = value;
      dominantType = kind;
    }
  }

  const riskLevel: RiskLevel =
    score >= riskThresholds.veryHigh ? "very_high" : score >= riskThresholds.high ? "high" : score >= riskThresholds.moderate ? "moderate" : "low";

  return {
    dominantType,
    riskLevel,
    score: Math.round(score)
  };
}
