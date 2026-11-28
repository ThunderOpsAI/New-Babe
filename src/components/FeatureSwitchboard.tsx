import React, { useState } from 'react';
import {
  Activity,
  Crosshair,
  Flame,
  Gauge,
  GitBranch,
  MapPin,
  Palette,
  Rewind,
  Route,
  Sliders,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  DIFFICULTY_PROFILES,
  DifficultyMode,
  ExpansionConfig,
  FEATURE_SWITCHBOARD_ITEMS,
  PROJECTILE_PAYLOADS,
  ProjectilePayload,
  SignatureTheme,
} from '../core/expansionConfig';
import { RecordedShotRecipe, StyleGrade } from '../core/scoringAndCombos';

type SwitchboardTab =
  | 'aim'
  | 'physics'
  | 'combos'
  | 'payloads'
  | 'meta'
  | 'optics'
  | 'counterplay'
  | 'surfaces'
  | 'economy'
  | 'telemetry';

interface FeatureSwitchboardProps {
  readonly open: boolean;
  readonly config: ExpansionConfig;
  readonly bestRecipe: RecordedShotRecipe | null;
  readonly styleGrade: StyleGrade;
  readonly totalStyleScore: number;
  readonly bestChain: number;
  readonly hasRecordedReplayShot: boolean;
  readonly slowMoReplayActive: boolean;
  readonly lastReplaySummary: string | null;
  readonly recordedTrajectoryPathCount: number;
  readonly recordedPingAnalyticsCount: number;
  readonly ammoExhaustionHotspotCount: number;
  readonly damageHeatmapSampleCount: number;
  readonly ricochetHistoryCount: number;
  readonly onClose: () => void;
  readonly onUpdateConfig: (patch: Partial<ExpansionConfig>) => void;
  readonly onTriggerAction: (
    action:
      | 'rollBounty'
      | 'toggleShadows'
      | 'clearWaypoints'
      | 'replayKillCam'
      | 'restartSlowMoReplay',
  ) => void;
}

const THEMES: ReadonlyArray<{ id: SignatureTheme; label: string; desc: string }> = [
  { id: 'cyberpunk', label: 'Cyberpunk Tactical', desc: 'Electric cyan/amber synth & HUD typography' },
  { id: 'billiards', label: 'Classic Billiards', desc: 'Ivory/emerald serif badges & crisp cue acoustics' },
  { id: 'arcade', label: 'Arcade Synth', desc: 'Retro monospace callouts & chiptune arpeggios' },
];

/**
 * Item 67: Animated SVG Shot Recipe vector card for the session's highest-multiplier bank shot.
 */
const ShotRecipeSvgCard: React.FC<{ recipe: RecordedShotRecipe | null }> = ({ recipe }) => {
  if (!recipe || recipe.pathPoints.length < 2) {
    return (
      <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-slate-400 text-center">
        Land a banked shot in this session to automatically generate your vector Shot Recipe card!
      </div>
    );
  }

  const w = 260;
  const h = 156;
  const hw = Math.max(8, recipe.tableHalfW);
  const hh = Math.max(8, recipe.tableHalfH);
  const mapPt = (x: number, y: number) => ({
    sx: ((x + hw) / (hw * 2)) * (w - 28) + 14,
    sy: ((hh - y) / (hh * 2)) * (h - 28) + 14,
  });

  const pts = recipe.pathPoints.map((p) => mapPt(p.x, p.y));
  const polyStr = pts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');

  return (
    <div
      className="p-3 rounded-xl bg-[#07111a] border border-teal-500/40 flex flex-col sm:flex-row items-center gap-3"
      data-testid="shot-recipe-card"
    >
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="shrink-0 rounded-lg bg-[#050c12] border border-slate-700/80"
        role="img"
        aria-label={`Shot recipe diagram for ${recipe.bankCount} bank shot`}
      >
        <rect x="10" y="10" width={w - 20} height={h - 20} fill="none" stroke="#1e3a4c" strokeWidth="1.5" />
        <polyline
          points={polyStr}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pts.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.sx}
              cy={p.sy}
              r={i === 0 ? 4 : i === pts.length - 1 ? 4.5 : 3}
              fill={i === 0 ? '#22d3ee' : i === pts.length - 1 ? '#fbbf24' : '#34d399'}
            />
            {i > 0 && i < pts.length - 1 && recipe.vertexAnglesDeg[i - 1] !== undefined && (
              <text
                x={p.sx + 5}
                y={p.sy - 4}
                fill="#cbd5e1"
                fontSize="8"
                fontFamily="monospace"
              >
                {recipe.vertexAnglesDeg[i - 1].toFixed(0)}°
              </text>
            )}
          </g>
        ))}
      </svg>

      <div className="flex-1 min-w-0 text-xs space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
          Best Shot Recipe · Room {recipe.roomNumber} (#{recipe.shotNumber})
        </div>
        <div className="text-sm font-extrabold text-amber-300 tabular-nums">
          {recipe.bankCount}× Bank Chain · {recipe.totalDamage} DMG
        </div>
        <div className="text-[11px] text-slate-400 tabular-nums">
          Style Bonus: +{recipe.bonusScore} pts
        </div>
        {recipe.badges.length > 0 && (
          <div className="text-[11px] text-cyan-200 truncate">
            {recipe.badges.slice(0, 3).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Developer Sandbox & Tactical Feature Switchboard Menu (Hotkey F1 or Bottom Dock button).
 * Allows immediate toggling and testing of every aiming tool, board physics mechanic,
 * combo detector, projectile payload, signature theme, and shot recipe.
 */
export const FeatureSwitchboard: React.FC<FeatureSwitchboardProps> = ({
  open,
  config,
  bestRecipe,
  styleGrade,
  totalStyleScore,
  bestChain,
  hasRecordedReplayShot,
  slowMoReplayActive,
  lastReplaySummary,
  recordedTrajectoryPathCount,
  recordedPingAnalyticsCount,
  ammoExhaustionHotspotCount,
  damageHeatmapSampleCount,
  ricochetHistoryCount,
  onClose,
  onUpdateConfig,
  onTriggerAction,
}) => {
  const [tab, setTab] = useState<SwitchboardTab>('aim');

  if (!open) return null;

  const phaseForTab: Record<SwitchboardTab, 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10> = {
    aim: 1,
    physics: 2,
    combos: 3,
    payloads: 4,
    meta: 5,
    optics: 6,
    counterplay: 7,
    surfaces: 8,
    economy: 9,
    telemetry: 10,
  };

  const tabItems = FEATURE_SWITCHBOARD_ITEMS.filter((it) => it.phase === phaseForTab[tab]);

  return (
    <div
      className="absolute bottom-32 left-1/2 -translate-x-1/2 z-20 w-[min(780px,95vw)] max-h-[58vh] flex flex-col rounded-2xl bg-[#0b131d] border border-teal-500/40 shadow-2xl overflow-hidden"
      data-testid="feature-switchboard"
      role="dialog"
      aria-label="Tactical Lab & Feature Switchboard"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#081018]">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-teal-300" />
          <h2 className="text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-100">
            Tactical Lab & Feature Switchboard (F1)
          </h2>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300 tabular-nums">
          <span>
            Style <strong className="text-amber-300">{styleGrade}</strong> ({totalStyleScore})
          </span>
          <span>
            Best <strong className="text-cyan-300">x{bestChain}</strong>
          </span>
          <button
            onClick={onClose}
            aria-label="Close Tactical Lab"
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Dedicated Difficulty & Slow-Motion Replay Bar — Always Accessible in Tactical Lab */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800/80 bg-[#081521]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Gauge
            className={`w-4 h-4 shrink-0 ${
              config.difficulty === 'pro'
                ? 'text-rose-400'
                : config.difficulty === 'casual'
                  ? 'text-emerald-400'
                  : 'text-teal-300'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
              <label htmlFor="tactical-lab-difficulty" className="cursor-pointer">
                Difficulty
              </label>
              <span
                data-testid="difficulty-summary"
                className={`font-mono text-[10px] tabular-nums ${
                  config.difficulty === 'pro'
                    ? 'text-rose-300'
                    : config.difficulty === 'casual'
                      ? 'text-emerald-300'
                      : 'text-teal-300'
                }`}
              >
                {DIFFICULTY_PROFILES[config.difficulty].summary}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Adjusts enemy movement speed and periodic arena reinforcement frequency
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            id="tactical-lab-difficulty"
            data-testid="difficulty-select"
            aria-label="Difficulty Mode"
            value={config.difficulty}
            onChange={(e) =>
              onUpdateConfig({ difficulty: e.target.value as DifficultyMode })
            }
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-teal-500/45 text-xs font-bold text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <option value="casual">Casual</option>
            <option value="tactical">Tactical</option>
            <option value="pro">Pro</option>
          </select>
        </div>
      </div>

      {/* Dedicated Slow-Motion Replay (0.25x) Toggle Bar — Always Accessible in Tactical Lab */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800/90 bg-[#07121d]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Rewind className="w-4 h-4 text-cyan-300 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
              <span>Slow-Motion Replay</span>
              <span className="font-mono text-[10px] text-cyan-300 tabular-nums">
                0.25× · Last 3s
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {hasRecordedReplayShot
                ? lastReplaySummary ?? 'Analyze previous shot bounce vertices & bank angles'
                : 'Fire a shot first — then toggle on to watch its last 3 seconds at 0.25× speed'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {slowMoReplayActive && (
            <>
              <button
                type="button"
                onClick={() => onTriggerAction('restartSlowMoReplay')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-cyan-200 cursor-pointer whitespace-nowrap"
              >
                Restart 3s Clip
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-[11px] font-bold text-cyan-100 cursor-pointer whitespace-nowrap"
              >
                View Arena
              </button>
            </>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={config.slowMotionReplay}
            data-testid="slowmo-replay-toggle"
            onClick={() =>
              onUpdateConfig({ slowMotionReplay: !config.slowMotionReplay })
            }
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.slowMotionReplay
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span>Slow-Motion Replay</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                config.slowMotionReplay
                  ? 'bg-cyan-400/25 text-cyan-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.slowMotionReplay ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Dedicated Floor Overlays & Telemetry Bar — Always Accessible in Tactical Lab */}
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/90 border-b border-slate-800/90 bg-[#08131e]">
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <Route className="w-4 h-4 text-teal-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Persistent Trajectory Path</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate tabular-nums">
                {recordedTrajectoryPathCount}/3 shots · faint dotted floor path
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.persistentTrajectoryPath}
            data-testid="persistent-trajectory-toggle"
            onClick={() =>
              onUpdateConfig({
                persistentTrajectoryPath: !config.persistentTrajectoryPath,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.persistentTrajectoryPath
                ? 'bg-teal-500/25 border-teal-400 text-teal-100 shadow-[0_0_10px_rgba(45,212,191,0.22)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.persistentTrajectoryPath
                  ? 'bg-teal-400/25 text-teal-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.persistentTrajectoryPath ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Ping Analytics</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate tabular-nums">
                {recordedPingAnalyticsCount}/20 pings · header success heatmap
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.pingAnalytics}
            data-testid="ping-analytics-toggle"
            onClick={() =>
              onUpdateConfig({
                pingAnalytics: !config.pingAnalytics,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.pingAnalytics
                ? 'bg-sky-500/25 border-sky-400 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.pingAnalytics
                  ? 'bg-sky-400/25 text-sky-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.pingAnalytics ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-orange-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Ammo Consumption Heatmap</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate tabular-nums">
                {ammoExhaustionHotspotCount} {ammoExhaustionHotspotCount === 1 ? 'spot' : 'spots'} ·
                floor depletion heatmap
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.ammoConsumptionHeatmap}
            data-testid="ammo-heatmap-toggle"
            onClick={() =>
              onUpdateConfig({
                ammoConsumptionHeatmap: !config.ammoConsumptionHeatmap,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.ammoConsumptionHeatmap
                ? 'bg-orange-500/25 border-orange-400 text-orange-100 shadow-[0_0_10px_rgba(251,146,60,0.25)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.ammoConsumptionHeatmap
                  ? 'bg-orange-400/25 text-orange-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.ammoConsumptionHeatmap ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="w-4 h-4 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Ricochet History</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate tabular-nums">
                {ricochetHistoryCount}/10 shots ·{' '}
                <span className="text-emerald-300">hit</span> /{' '}
                <span className="text-rose-300">miss</span> paths
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.ricochetHistory}
            data-testid="ricochet-history-toggle"
            onClick={() =>
              onUpdateConfig({
                ricochetHistory: !config.ricochetHistory,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.ricochetHistory
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.25)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.ricochetHistory
                  ? 'bg-emerald-400/25 text-emerald-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.ricochetHistory ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="w-4 h-4 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Full Ricochet Path Preview</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Full wall-reflection aim trajectory + bounce rings
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.fullRicochetPathPreview}
            data-testid="full-ricochet-preview-toggle"
            onClick={() =>
              onUpdateConfig({
                fullRicochetPathPreview: !config.fullRicochetPathPreview,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.fullRicochetPathPreview
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_10px_rgba(34,211,238,0.25)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.fullRicochetPathPreview
                  ? 'bg-cyan-400/25 text-cyan-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.fullRicochetPathPreview ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <span className="truncate">Toggle Damage Dealt Heatmap</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate tabular-nums">
                {damageHeatmapSampleCount} {damageHeatmapSampleCount === 1 ? 'hit' : 'hits'} ·
                sector damage saturation map
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.damageDealtHeatmap}
            data-testid="damage-heatmap-toggle"
            onClick={() =>
              onUpdateConfig({
                damageDealtHeatmap: !config.damageDealtHeatmap,
              })
            }
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.damageDealtHeatmap
                ? 'bg-amber-500/25 border-amber-400 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                config.damageDealtHeatmap
                  ? 'bg-amber-400/25 text-amber-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.damageDealtHeatmap ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-slate-800/80 bg-[#0a121b]">
        {(
          [
            { id: 'aim', label: 'Aim Tools (1–15)', icon: Crosshair },
            { id: 'physics', label: 'Board Physics (16–30)', icon: Zap },
            { id: 'combos', label: 'Combos (31–45)', icon: Flame },
            { id: 'payloads', label: 'Ammo Payloads (46–60)', icon: Sparkles },
            { id: 'meta', label: 'Meta & Themes (61–75)', icon: Palette },
            { id: 'optics', label: 'Optics (76–85)', icon: Sparkles },
            { id: 'counterplay', label: 'Counter-Play (86–95)', icon: Crosshair },
            { id: 'surfaces', label: 'Surfaces (96–105)', icon: Zap },
            { id: 'economy', label: 'Economy (106–115)', icon: Flame },
            { id: 'telemetry', label: 'Telemetry & Dojo (116–125)', icon: Sliders },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === id
                ? 'bg-teal-500/20 text-teal-200 border border-teal-400/50'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto space-y-3">
        {/* Aim Tools Interactive Dials (Spin English + Power Tier) */}
        {tab === 'aim' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-900/90 border border-slate-700/80">
            <label className="flex flex-col gap-1 text-xs">
              <span className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1">
                  <Sliders className="w-3.5 h-3.5 text-fuchsia-300" />
                  Spin English Curve (Item 9)
                </span>
                <span className="font-mono text-fuchsia-300 tabular-nums">
                  {config.spinEnglishDeg > 0 ? `+${config.spinEnglishDeg}°` : `${config.spinEnglishDeg}°`}
                </span>
              </span>
              <input
                type="range"
                min={-15}
                max={15}
                step={1}
                value={config.spinEnglishDeg}
                onChange={(e) => onUpdateConfig({ spinEnglishDeg: Number(e.target.value) })}
                className="accent-fuchsia-400 cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="flex items-center justify-between text-slate-300 font-semibold">
                <span>Launch Velocity Power Tier (Item 5)</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {Math.round(config.powerTier * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0.7}
                max={1.35}
                step={0.05}
                value={config.powerTier}
                onChange={(e) => onUpdateConfig({ powerTier: Number(e.target.value) })}
                className="accent-amber-400 cursor-pointer"
              />
            </label>

            <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => onTriggerAction('clearWaypoints')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-slate-200 cursor-pointer"
              >
                Clear Split-Vector Waypoints
              </button>
              <button
                onClick={() => onTriggerAction('toggleShadows')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-cyan-200 cursor-pointer"
              >
                {config.trajectoryShadows ? 'Hide' : 'Show'} Top-3 Trajectory Shadows
              </button>
            </div>
          </div>
        )}

        {/* Board Physics Quick Action */}
        {tab === 'physics' && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs">
            <span className="text-slate-300">
              Active board fixtures include Slingshots, Resonance Pillars, Prism Divider, Pivot Paddles, Sliding Block & Golden Bounty Zone.
            </span>
            <button
              onClick={() => onTriggerAction('rollBounty')}
              className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold cursor-pointer whitespace-nowrap"
            >
              Roll Bounty Pocket
            </button>
          </div>
        )}

        {/* Ammo Payloads Selector Grid (Items 47–60) */}
        {tab === 'payloads' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PROJECTILE_PAYLOADS.map((p) => {
              const active = config.activePayload === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => onUpdateConfig({ activePayload: p.id as ProjectilePayload })}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-500/20 border-teal-400 text-white'
                      : 'bg-slate-900/90 border-slate-700/80 hover:border-teal-500/50 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className="text-xs font-bold truncate">{p.name}</span>
                    <span className="text-[10px] font-mono text-teal-300">{p.shortTag}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{p.description}</p>
                </button>
              );
            })}
          </div>
        )}

        {/* Meta & Themes: Signature Shot Customizer + Shot Recipe Card */}
        {tab === 'meta' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {THEMES.map((t) => {
                const active = config.signatureTheme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onUpdateConfig({ signatureTheme: t.id })}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-slate-900/90 border-slate-700/80 hover:border-amber-400/50 text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.label}</div>
                    <div className="text-[11px] text-slate-400">{t.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Shot Recipe Vector Logbook (Item 67)
                </span>
                {bestRecipe && (
                  <button
                    onClick={() => onTriggerAction('replayKillCam')}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-[11px] font-bold text-cyan-200 cursor-pointer"
                  >
                    Replay in 0.5× Kill-Cam
                  </button>
                )}
              </div>
              <ShotRecipeSvgCard recipe={bestRecipe} />
            </div>
          </div>
        )}

        {/* Feature Toggle Grid for Active Phase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {tabItems.map((item) => {
            const enabled = Boolean(config[item.key]);
            return (
              <button
                key={item.number}
                onClick={() => onUpdateConfig({ [item.key]: !enabled } as Partial<ExpansionConfig>)}
                className={`flex items-start justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  enabled
                    ? 'bg-slate-900/95 border-teal-500/45 text-slate-100'
                    : 'bg-slate-950/80 border-slate-800 text-slate-500'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <span className="font-mono text-[10px] text-teal-400">#{item.number}</span>
                    <span className="truncate">{item.label}</span>
                    {item.hotkey && (
                      <span className="font-mono text-[10px] text-amber-300 shrink-0">
                        [{item.hotkey}]
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {item.summary}
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  {enabled ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
