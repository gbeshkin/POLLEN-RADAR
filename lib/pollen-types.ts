export type RiskLevel = "low" | "moderate" | "high" | "very_high";

export type PollenKind = "alder" | "birch" | "grass" | "mugwort" | "olive" | "ragweed";

export type PollenPoint = {
  id: string;
  lat: number;
  lon: number;
  distanceKm: number;
  bearingDeg: number;
  dominantType: PollenKind | "none";
  riskLevel: RiskLevel;
  score: number;
  pollen: Partial<Record<PollenKind, number>>;
  airQuality: {
    europeanAqi?: number;
    pm10?: number;
    pm25?: number;
    ozone?: number;
    nitrogenDioxide?: number;
  };
  updatedAt: string;
  source: "open-meteo" | "mock";
};

export type PollenApiResponse = {
  center: {
    lat: number;
    lon: number;
    radiusKm: number;
  };
  points: PollenPoint[];
  summary: {
    dominantType: PollenKind | "none";
    riskLevel: RiskLevel;
    score: number;
    updatedAt: string;
    source: "open-meteo" | "mock" | "mixed";
  };
};

export const pollenKinds: PollenKind[] = ["alder", "birch", "grass", "mugwort", "olive", "ragweed"];

export const riskLabels: Record<RiskLevel, string> = {
  low: "low",
  moderate: "moderate",
  high: "high",
  very_high: "very high"
};

export const riskAdvice: Record<RiskLevel, string> = {
  low: "Good conditions for outdoor activity.",
  moderate: "Sensitive users may feel symptoms.",
  high: "Consider closing windows and limiting long outdoor activity.",
  very_high: "High allergy risk. Consider avoiding outdoor activity if sensitive."
};
