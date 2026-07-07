"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PollenApiResponse, PollenKind, PollenPoint, RiskLevel, pollenKinds, riskAdvice, riskLabels } from "../lib/pollen-types";

type Mode = "particles" | "zones";
type Filter = "all" | PollenKind;

const fallbackCenter = { lat: 59.437, lon: 24.7536 };
const riskColors: Record<RiskLevel, string> = {
  low: "#35ff98",
  moderate: "#ffe66d",
  high: "#ff9f1c",
  very_high: "#ff4d6d"
};
const radii = [5, 10, 25, 50];

export default function Home() {
  const [center, setCenter] = useState(fallbackCenter);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [radiusKm, setRadiusKm] = useState(10);
  const [latInput, setLatInput] = useState(String(fallbackCenter.lat));
  const [lonInput, setLonInput] = useState(String(fallbackCenter.lon));
  const [cityInput, setCityInput] = useState("");
  const [labelsOn, setLabelsOn] = useState(true);
  const [airOverlay, setAirOverlay] = useState(true);
  const [mode, setMode] = useState<Mode>("particles");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<PollenPoint | null>(null);
  const [hovered, setHovered] = useState<PollenPoint | null>(null);
  const [data, setData] = useState<PollenApiResponse | null>(null);
  const [status, setStatus] = useState("Awaiting location lock");
  const [loading, setLoading] = useState(false);
  const [mockMode, setMockMode] = useState(false);
  const [cookieChoice, setCookieChoice] = useState<"accepted" | "essential" | null>(null);

  const activePoint = hovered ?? selected;

  const fetchPollen = useCallback(async (lat = center.lat, lon = center.lon, radius = radiusKm, forceMock = mockMode) => {
    setLoading(true);
    setStatus(forceMock ? "Mock radar sweep active" : "Contacting Open-Meteo air quality grid");
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        radiusKm: String(radius),
        mock: String(forceMock),
        ts: String(Date.now())
      });
      const response = await fetch(`/api/pollen?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Pollen API failed");
      const nextData = (await response.json()) as PollenApiResponse;
      setData(nextData);
      setSelected(nextData.points.find((point) => point.id === "center") ?? nextData.points[0] ?? null);
      setStatus("Radar centered on your location");
    } catch {
      if (!forceMock) {
        setStatus("Live data unavailable. Showing temporary mock data.");
        await fetchPollen(lat, lon, radius, true);
      } else {
        setStatus("Unable to refresh radar data");
      }
    } finally {
      setLoading(false);
    }
  }, [center.lat, center.lon, mockMode, radiusKm]);

  useEffect(() => {
    fetchPollen(fallbackCenter.lat, fallbackCenter.lon, 10, false);
  }, []);

  useEffect(() => {
    const savedChoice = window.localStorage.getItem("pollen-radar-cookie-choice");
    if (savedChoice === "accepted" || savedChoice === "essential") {
      setCookieChoice(savedChoice);
    }
  }, []);

  useEffect(() => {
    if (!data) return;
    fetchPollen(center.lat, center.lon, radiusKm, mockMode);
  }, [radiusKm]);

  const visiblePoints = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data.points;
    return data.points.filter((point) => point.dominantType === filter || (point.pollen[filter] ?? 0) > 0);
  }, [data, filter]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setStatus("Geolocation unavailable. Manual input armed.");
      return;
    }
    setStatus("Requesting geolocation permission");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: round(position.coords.latitude),
          lon: round(position.coords.longitude)
        };
        setCenter(next);
        setAccuracy(position.coords.accuracy);
        setLatInput(String(next.lat));
        setLonInput(String(next.lon));
        setStatus("Radar centered on your location");
        fetchPollen(next.lat, next.lon, radiusKm, mockMode);
      },
      () => {
        setStatus("Permission denied. Manual location input enabled.");
        setCenter(fallbackCenter);
        fetchPollen(fallbackCenter.lat, fallbackCenter.lon, radiusKm, true);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 300000 }
    );
  };

  const applyCoordinates = () => {
    const lat = Number(latInput);
    const lon = Number(lonInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setStatus("Invalid coordinate pair");
      return;
    }
    const next = { lat: round(lat), lon: round(lon) };
    setCenter(next);
    setAccuracy(null);
    fetchPollen(next.lat, next.lon, radiusKm, mockMode);
  };

  const resolveCity = async () => {
    if (!cityInput.trim()) return;
    setStatus("Resolving city coordinates");
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(cityInput.trim())}`);
      const result = await response.json();
      const match = result.results?.[0];
      if (!match) throw new Error("No city match");
      const next = { lat: round(match.latitude), lon: round(match.longitude) };
      setCenter(next);
      setLatInput(String(next.lat));
      setLonInput(String(next.lon));
      setAccuracy(null);
      setStatus(`Radar centered on ${match.name}`);
      fetchPollen(next.lat, next.lon, radiusKm, mockMode);
    } catch {
      setStatus("City lookup failed. Tallinn fallback retained.");
    }
  };

  const summary = data?.summary;
  const currentRisk = summary?.riskLevel ?? "low";
  const saveCookieChoice = (choice: "accepted" | "essential") => {
    window.localStorage.setItem("pollen-radar-cookie-choice", choice);
    setCookieChoice(choice);
  };

  return (
    <main className="scanlines min-h-screen overflow-hidden px-3 py-3 text-radar-green sm:px-5">
      <div className="flex min-h-[calc(100vh-24px)] flex-col gap-3">
        <header className="radar-panel grid grid-cols-2 gap-3 rounded px-4 py-3 text-xs uppercase text-green-100 md:grid-cols-6">
          <StatusCell label="system" value="POLLEN RADAR" strong />
          <StatusCell label="coordinates" value={`${center.lat.toFixed(4)}, ${center.lon.toFixed(4)}`} />
          <StatusCell label="radius" value={`${radiusKm} km`} />
          <StatusCell label="dominant" value={summary?.dominantType ?? "scanning"} />
          <StatusCell label="risk" value={riskLabels[currentRisk]} color={riskColors[currentRisk]} />
          <StatusCell label="source" value={summary ? `${summary.source} ${loading ? "sync" : "ready"}` : "warming"} />
        </header>

        <section className="grid flex-1 gap-3 xl:grid-cols-[320px_minmax(0,1fr)_330px]">
          <div className="order-2 xl:order-1">
            <ControlPanel
            latInput={latInput}
            lonInput={lonInput}
            cityInput={cityInput}
            radiusKm={radiusKm}
            labelsOn={labelsOn}
            airOverlay={airOverlay}
            mode={mode}
            filter={filter}
            mockMode={mockMode}
            loading={loading}
            onLat={setLatInput}
            onLon={setLonInput}
            onCity={setCityInput}
            onRadius={setRadiusKm}
            onLabels={setLabelsOn}
            onAir={setAirOverlay}
            onMode={setMode}
            onFilter={setFilter}
            onMock={(value) => {
              setMockMode(value);
              fetchPollen(center.lat, center.lon, radiusKm, value);
            }}
            onUseLocation={requestLocation}
            onApplyCoordinates={applyCoordinates}
            onResolveCity={resolveCity}
            onRefresh={() => fetchPollen(center.lat, center.lon, radiusKm, mockMode)}
            />
          </div>

          <div className="relative order-1 h-[min(68svh,720px)] min-h-[420px] overflow-hidden rounded border border-green-400/25 bg-black shadow-radar md:h-[min(72svh,760px)] xl:order-2 xl:h-auto xl:min-h-[58vh]">
            <RadarCanvas
              points={visiblePoints}
              radiusKm={radiusKm}
              labelsOn={labelsOn}
              airOverlay={airOverlay}
              mode={mode}
              selectedId={activePoint?.id}
              accuracyMeters={accuracy}
              onHover={setHovered}
              onSelect={setSelected}
            />
            <div className="pointer-events-none absolute left-4 top-4 rounded border border-green-300/25 bg-black/55 px-3 py-2 text-xs uppercase text-green-100">
              <div className="text-green-300">{status}</div>
              <div className="mt-1 text-green-100/60">sweep: continuous / grid: 30 deg / samples: {visiblePoints.length}</div>
            </div>
            <Legend />
          </div>

          <div className="order-3">
            <DetailsPanel point={activePoint} summary={summary} accuracy={accuracy} />
          </div>
        </section>
      </div>
      {!cookieChoice && <CookieBanner onAccept={() => saveCookieChoice("accepted")} onEssential={() => saveCookieChoice("essential")} />}
    </main>
  );
}

const RadarCanvas = function RadarCanvas({
  points,
  radiusKm,
  labelsOn,
  airOverlay,
  mode,
  selectedId,
  accuracyMeters,
  onHover,
  onSelect
}: {
  points: PollenPoint[];
  radiusKm: number;
  labelsOn: boolean;
  airOverlay: boolean;
  mode: Mode;
  selectedId?: string;
  accuracyMeters: number | null;
  onHover: (point: PollenPoint | null) => void;
  onSelect: (point: PollenPoint) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef(points);
  const hitAreasRef = useRef<{ point: PollenPoint; x: number; y: number; r: number }[]>([]);

  useEffect(() => {
    pointsRef.current = points;
  }, [points]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let animation = 0;
    const particles = Array.from({ length: 220 }, (_, index) => ({
      a: Math.random() * Math.PI * 2,
      d: Math.sqrt(Math.random()),
      s: 0.15 + Math.random() * 0.85,
      drift: (index % 2 ? 1 : -1) * (0.0007 + Math.random() * 0.0014)
    }));

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.43;
      const sweep = (frame * 0.014) % (Math.PI * 2);
      hitAreasRef.current = [];

      ctx.fillStyle = "rgba(1, 5, 3, 0.33)";
      ctx.fillRect(0, 0, w, h);
      drawGrid(ctx, cx, cy, r);
      drawAccuracy(ctx, cx, cy, r, radiusKm, accuracyMeters);
      drawSweep(ctx, cx, cy, r, sweep);

      for (const particle of particles) {
        particle.a += particle.drift;
        const px = cx + Math.cos(particle.a) * particle.d * r;
        const py = cy + Math.sin(particle.a) * particle.d * r;
        const lit = angularDistance(particle.a, sweep) < 0.13;
        ctx.fillStyle = lit ? "rgba(174,255,205,0.55)" : "rgba(32,255,136,0.10)";
        ctx.beginPath();
        ctx.arc(px, py, particle.s * (lit ? 1.8 : 1), 0, Math.PI * 2);
        ctx.fill();
      }

      for (const point of pointsRef.current) {
        const angle = ((point.bearingDeg - 90) * Math.PI) / 180;
        const distanceRatio = Math.min(1, point.distanceKm / radiusKm);
        const x = cx + Math.cos(angle) * distanceRatio * r;
        const y = cy + Math.sin(angle) * distanceRatio * r;
        const intensity = Math.min(1, point.score / 180);
        const color = riskColors[point.riskLevel];
        const isLit = angularDistance(angle, sweep) < 0.18;
        const isSelected = point.id === selectedId;
        const base = 8 + intensity * 18;
        const glow = base * (isLit ? 2.2 : 1.25) + (isSelected ? 12 : 0);

        if (mode === "zones") {
          const gradient = ctx.createRadialGradient(x, y, 0, x, y, glow * 2.2);
          gradient.addColorStop(0, hexToRgba(color, isLit ? 0.54 : 0.28));
          gradient.addColorStop(0.38, hexToRgba(color, 0.16));
          gradient.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(x, y, glow * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        const clusterCount = mode === "particles" ? Math.floor(8 + intensity * 24) : 4;
        for (let i = 0; i < clusterCount; i += 1) {
          const local = i * 2.399 + frame * 0.006;
          const spread = base * (0.35 + ((i % 7) / 7));
          const px = x + Math.cos(local) * spread;
          const py = y + Math.sin(local * 1.31) * spread;
          ctx.shadowColor = color;
          ctx.shadowBlur = isLit ? 24 : 12;
          ctx.fillStyle = hexToRgba(color, isLit ? 0.95 : 0.5);
          ctx.beginPath();
          ctx.arc(px, py, 1.4 + intensity * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color;
        ctx.lineWidth = isSelected ? 2 : 1;
        ctx.beginPath();
        ctx.arc(x, y, base + (isSelected ? 10 : 0), 0, Math.PI * 2);
        ctx.stroke();

        if (airOverlay && point.airQuality.europeanAqi) {
          ctx.strokeStyle = `rgba(138, 210, 255, ${Math.min(0.65, point.airQuality.europeanAqi / 130)})`;
          ctx.beginPath();
          ctx.arc(x, y, base + 6, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (labelsOn) {
          ctx.fillStyle = "rgba(215,255,232,0.84)";
          ctx.font = "11px var(--font-radar), monospace";
          ctx.fillText(point.dominantType.toUpperCase(), x + 12, y - 10);
          ctx.fillText(`${Math.round(point.score)}`, x + 12, y + 4);
        }

        hitAreasRef.current.push({ point, x, y, r: Math.max(24, base + 12) });
      }

      drawUser(ctx, cx, cy);
      frame += 1;
      animation = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animation);
  }, [accuracyMeters, airOverlay, labelsOn, mode, radiusKm, selectedId]);

  const findPoint = (event: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return hitAreasRef.current.find((area) => Math.hypot(area.x - x, area.y - y) <= area.r)?.point ?? null;
  };

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 block h-full w-full cursor-crosshair"
      onPointerMove={(event) => onHover(findPoint(event))}
      onPointerLeave={() => onHover(null)}
      onClick={(event) => {
        const point = findPoint(event);
        if (point) onSelect(point);
      }}
    />
  );
};

function drawGrid(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.strokeStyle = "rgba(32,255,136,0.25)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (r / 5) * i, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(32,255,136,0.62)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSweep(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sweep: number) {
  const gradient = ctx.createConicGradient(sweep - 0.55, cx, cy);
  gradient.addColorStop(0, "rgba(32,255,136,0)");
  gradient.addColorStop(0.08, "rgba(32,255,136,0.04)");
  gradient.addColorStop(0.16, "rgba(32,255,136,0.22)");
  gradient.addColorStop(0.2, "rgba(32,255,136,0)");
  gradient.addColorStop(1, "rgba(32,255,136,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(156,255,196,0.9)";
  ctx.shadowColor = "#20ff88";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawUser(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.shadowColor = "#b9ffcf";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#ecfff2";
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(236,255,242,0.88)";
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(236,255,242,0.9)";
  ctx.font = "12px var(--font-radar), monospace";
  ctx.fillText("YOU", cx + 16, cy - 10);
}

function drawAccuracy(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, radiusKm: number, accuracyMeters: number | null) {
  if (!accuracyMeters) return;
  const accuracyRadius = Math.min(r, (accuracyMeters / 1000 / radiusKm) * r);
  ctx.strokeStyle = "rgba(138,210,255,0.28)";
  ctx.fillStyle = "rgba(138,210,255,0.04)";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(10, accuracyRadius), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function ControlPanel(props: {
  latInput: string;
  lonInput: string;
  cityInput: string;
  radiusKm: number;
  labelsOn: boolean;
  airOverlay: boolean;
  mode: Mode;
  filter: Filter;
  mockMode: boolean;
  loading: boolean;
  onLat: (value: string) => void;
  onLon: (value: string) => void;
  onCity: (value: string) => void;
  onRadius: (value: number) => void;
  onLabels: (value: boolean) => void;
  onAir: (value: boolean) => void;
  onMode: (value: Mode) => void;
  onFilter: (value: Filter) => void;
  onMock: (value: boolean) => void;
  onUseLocation: () => void;
  onApplyCoordinates: () => void;
  onResolveCity: () => void;
  onRefresh: () => void;
}) {
  return (
    <aside className="radar-panel rounded p-4 text-sm">
      <div className="mb-4 text-lg uppercase text-green-200">Control</div>
      <div className="grid gap-2">
        <button className="radar-button rounded px-3 py-2" onClick={props.onUseLocation}>Use my location</button>
        <div className="grid grid-cols-2 gap-2">
          <input className="control rounded px-2 py-2" value={props.latInput} onChange={(e) => props.onLat(e.target.value)} aria-label="Latitude" />
          <input className="control rounded px-2 py-2" value={props.lonInput} onChange={(e) => props.onLon(e.target.value)} aria-label="Longitude" />
        </div>
        <button className="radar-button rounded px-3 py-2" onClick={props.onApplyCoordinates}>Lock coordinates</button>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input className="control rounded px-2 py-2" placeholder="City fallback" value={props.cityInput} onChange={(e) => props.onCity(e.target.value)} />
          <button className="radar-button rounded px-3 py-2" onClick={props.onResolveCity}>Find</button>
        </div>
      </div>

      <ControlBlock label="radius">
        <div className="grid grid-cols-4 gap-2">
          {radii.map((radius) => (
            <button
              key={radius}
              className={`rounded border px-2 py-2 ${props.radiusKm === radius ? "border-green-200 bg-green-400/20 text-white" : "border-green-400/25 bg-black/35 text-green-100"}`}
              onClick={() => props.onRadius(radius)}
            >
              {radius}
            </button>
          ))}
        </div>
      </ControlBlock>

      <ControlBlock label="display">
        <Toggle label="labels" value={props.labelsOn} onChange={props.onLabels} />
        <Toggle label="air quality" value={props.airOverlay} onChange={props.onAir} />
        <Toggle label="mock mode" value={props.mockMode} onChange={props.onMock} />
      </ControlBlock>

      <ControlBlock label="visual mode">
        <select className="control w-full rounded px-2 py-2" value={props.mode} onChange={(e) => props.onMode(e.target.value as Mode)}>
          <option value="particles">particle mode</option>
          <option value="zones">zone mode</option>
        </select>
      </ControlBlock>

      <ControlBlock label="pollen filter">
        <select className="control w-full rounded px-2 py-2" value={props.filter} onChange={(e) => props.onFilter(e.target.value as Filter)}>
          <option value="all">all</option>
          {pollenKinds.filter((kind) => kind !== "olive").map((kind) => (
            <option key={kind} value={kind}>{kind}</option>
          ))}
        </select>
      </ControlBlock>

      <button className="radar-button mt-4 w-full rounded px-3 py-2" onClick={props.onRefresh} disabled={props.loading}>
        {props.loading ? "Refreshing" : "Refresh"}
      </button>
    </aside>
  );
}

function DetailsPanel({ point, summary, accuracy }: { point: PollenPoint | null; summary?: PollenApiResponse["summary"]; accuracy: number | null }) {
  const risk = point?.riskLevel ?? summary?.riskLevel ?? "low";
  return (
    <aside className="radar-panel rounded p-4 text-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="tiny-label">current risk</div>
          <div className="text-2xl uppercase" style={{ color: riskColors[risk] }}>{riskLabels[risk]}</div>
        </div>
        <div className="rounded border border-green-400/30 px-2 py-1 text-green-100/70">{point?.id ?? "scan"}</div>
      </div>
      <div className="mb-4 rounded border border-green-400/20 bg-black/30 p-3 text-green-100/80">
        {riskAdvice[risk]}
        <div className="mt-2 text-xs text-green-100/45">This app is informational only and not medical advice.</div>
      </div>
      <Metric label="distance" value={point ? `${point.distanceKm.toFixed(1)} km` : "select blip"} />
      <Metric label="dominant pollen" value={point?.dominantType ?? summary?.dominantType ?? "none"} />
      <Metric label="score" value={point ? String(point.score) : String(summary?.score ?? 0)} />
      <Metric label="accuracy" value={accuracy ? `${Math.round(accuracy)} m` : "manual / unknown"} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        {pollenKinds.map((kind) => (
          <Metric key={kind} label={kind} value={formatNumber(point?.pollen[kind])} compact />
        ))}
      </div>
      <div className="mt-4 border-t border-green-400/20 pt-4">
        <Metric label="PM2.5" value={formatNumber(point?.airQuality.pm25)} />
        <Metric label="PM10" value={formatNumber(point?.airQuality.pm10)} />
        <Metric label="European AQI" value={formatNumber(point?.airQuality.europeanAqi)} />
        <Metric label="ozone" value={formatNumber(point?.airQuality.ozone)} />
        <Metric label="nitrogen dioxide" value={formatNumber(point?.airQuality.nitrogenDioxide)} />
        <Metric label="last update" value={point?.updatedAt ? new Date(point.updatedAt).toLocaleString() : "pending"} />
      </div>
    </aside>
  );
}

function Legend() {
  return (
    <div className="radar-panel pointer-events-none absolute bottom-4 left-4 rounded px-3 py-2 text-xs uppercase">
      {(["low", "moderate", "high", "very_high"] as RiskLevel[]).map((risk) => (
        <div key={risk} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: riskColors[risk], boxShadow: `0 0 10px ${riskColors[risk]}` }} />
          <span>{riskLabels[risk]}</span>
        </div>
      ))}
    </div>
  );
}

function CookieBanner({ onAccept, onEssential }: { onAccept: () => void; onEssential: () => void }) {
  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded border border-green-300/35 bg-black/90 p-3 text-xs text-green-50 shadow-radar backdrop-blur md:bottom-5 md:p-4">
      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <div className="mb-1 text-sm uppercase text-green-200">Cookie signal</div>
          <div className="leading-relaxed text-green-100/75">
            Pollen Radar stores your cookie choice locally. Optional analytics can help improve the radar UI; essential mode keeps only this preference.
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="rounded border border-green-400/30 bg-black/40 px-3 py-2 uppercase text-green-100" onClick={onEssential}>
            Essential
          </button>
          <button className="radar-button rounded px-3 py-2" onClick={onAccept}>
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusCell({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="tiny-label">{label}</div>
      <div className={`${strong ? "whitespace-nowrap text-sm text-green-200 sm:text-base" : "truncate text-green-50/90"}`} style={{ color }}>{value}</div>
    </div>
  );
}

function ControlBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="tiny-label mb-2">{label}</div>
      <div className="grid gap-2">{children}</div>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded border border-green-400/20 bg-black/25 px-3 py-2">
      <span className="uppercase text-green-100/80">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Metric({ label, value, compact }: { label: string; value: string; compact?: boolean }) {
  return (
    <div className={compact ? "rounded border border-green-400/15 bg-black/20 px-2 py-2" : "mb-2 flex items-baseline justify-between gap-3 border-b border-green-400/10 pb-1"}>
      <span className="tiny-label">{label}</span>
      <span className="text-right text-green-50/90">{value}</span>
    </div>
  );
}

function angularDistance(a: number, b: number) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

function hexToRgba(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function round(value: number) {
  return Math.round(value * 10000) / 10000;
}

function formatNumber(value?: number) {
  return value === undefined ? "n/a" : String(value);
}
