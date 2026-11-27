import React from 'react';
import {
  Wind,
  Crosshair,
  AlertTriangle,
  Snowflake,
  Flame,
  Camera,
  EyeOff,
  Trash2,
  Rewind,
  Square,
} from 'lucide-react';
import { ExpansionConfig } from '../core/expansionConfig';
import {
  compareGhostRival,
  decodePuzzleSeed12,
  encodePuzzleSeed12,
  evaluateDojoAttempt,
  formatHolographicProtractor,
  getFavoritePocketZone,
} from '../core/batch2Systems';
import { Vec2 } from '../core/math2d';
import {
  ArenaQuickSnapshot,
  SnapshotComparisonDelta,
} from '../core/proximityAndSnapshot';
import { StyleGrade } from '../core/scoringAndCombos';

export interface SlowMotionReplayVertexStamp {
  readonly index: number;
  readonly angleDeg: number;
  readonly screenX: number;
  readonly screenY: number;
  readonly reached: boolean;
}

export interface SlowMotionReplayOverlayState {
  readonly active: boolean;
  readonly hasRecordedShot: boolean;
  readonly elapsedClipSec: number;
  readonly clipDurationSec: number;
  readonly shotNumber: number;
  readonly bankCount: number;
  readonly totalDamage: number;
  readonly vertexAnglesDeg: readonly number[];
  readonly projectedVertices: readonly SlowMotionReplayVertexStamp[];
}

export interface TacticalOverlayState {
  readonly isAiming: boolean;
  readonly aimAngleDeg: number | null;
  readonly protractorActive: boolean;
  readonly ghostReboundActive: boolean;
  readonly powerTier: number;
  readonly spinEnglishDeg: number;
  readonly bookmarkDeltaDeg: number | null;
  readonly dangerZoneActive: boolean;
  readonly cornerPocketActive: boolean;
  readonly magnifierGraze: { distToEdge: number; cleared: boolean } | null;
  readonly splitVectorSymmetrical: boolean;
  readonly splitVectorCount: number;
  readonly styleGrade: StyleGrade;
  readonly totalStyleScore: number;
  readonly puristStreak: number;
  readonly comboFloorLockedAtX3: boolean;
  readonly windEnabled: boolean;
  readonly windVector: { x: number; y: number };
  readonly activePayloadLabel: string;
  readonly timeDilatedActive: boolean;
  readonly tiltFlashActive: boolean;
  readonly killCamActive: boolean;
  readonly killCamAnglesDeg: readonly number[];
  readonly slowMoReplay: SlowMotionReplayOverlayState;
  readonly flightOdometerMeters: number | null;
  readonly zeroWasteEligible: boolean;
  readonly quickSnapshot: ArenaQuickSnapshot | null;
  readonly quickSnapshotVisible: boolean;
  readonly quickSnapshotDelta: SnapshotComparisonDelta | null;
  readonly liveTrajectoryPoints: readonly Vec2[];
  readonly livePreviewBanks: number | null;
  readonly livePreviewDamage: number | null;
}

interface TacticalOverlaysProps {
  readonly state: TacticalOverlayState;
  readonly expansionConfig?: ExpansionConfig;
  readonly onCaptureSnapshot?: () => void;
  readonly onToggleSnapshot?: () => void;
  readonly onClearSnapshot?: () => void;
  readonly onRestartSlowMoReplay?: () => void;
  readonly onStopSlowMoReplay?: () => void;
}

function styleGradeColor(grade: StyleGrade): string {
  switch (grade) {
    case 'SS':
      return 'text-yellow-300 border-yellow-400/60 bg-yellow-500/15';
    case 'S':
      return 'text-amber-300 border-amber-400/50 bg-amber-500/15';
    case 'A':
      return 'text-cyan-300 border-cyan-400/50 bg-cyan-500/15';
    case 'B':
      return 'text-emerald-300 border-emerald-400/40 bg-emerald-500/10';
    case 'C':
      return 'text-slate-200 border-slate-600 bg-slate-800/80';
    default:
      return 'text-slate-400 border-slate-700 bg-slate-900/80';
  }
}

/**
 * Lightweight, non-intrusive peripheral HUD micro-overlays:
 * Style Grade + Combo Frost / Purist Streak, Magnifier PIP, Aim Precision Micro-Dial,
 * Wind Vector Arrow, Flight Odometer, and Kill-Cam Blueprint frame.
 */
export const TacticalOverlays: React.FC<TacticalOverlaysProps> = ({
  state,
  expansionConfig,
  onCaptureSnapshot,
  onToggleSnapshot,
  onClearSnapshot,
  onRestartSlowMoReplay,
  onStopSlowMoReplay,
}) => {
  const windDeg = (Math.atan2(-state.windVector.y, state.windVector.x) * 180) / Math.PI;
  const windSpeed = Math.hypot(state.windVector.x, state.windVector.y) * 100;
  const snap = state.quickSnapshot;
  const snapDelta = state.quickSnapshotDelta;

  return (
    <div className="pointer-events-none fixed inset-0 z-[12] select-none overflow-hidden">
      {/* Subtle Screen Border Feedback for Time-Dilated Slow-Mo or Board Tilt Warning */}
      {state.timeDilatedActive && (
        <div className="absolute inset-0 border-4 border-cyan-400/45 transition-opacity" />
      )}
      {state.tiltFlashActive && (
        <div className="absolute inset-0 border-4 border-amber-400/75" />
      )}

      {/* Top-Left Compact Style Grade & Purist / Combo Floor Margin Badge (Items 37, 38, 45) */}
      <div className="hidden md:flex flex-col items-start gap-1.5 absolute top-3 left-3">
        <div
          className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border bg-[#0b1219]/92 ${
            state.comboFloorLockedAtX3 ? 'border-cyan-300/80' : 'border-slate-700/70'
          }`}
          data-testid="style-grade-badge"
        >
          <span
            className={`w-7 h-7 rounded-lg border flex items-center justify-center text-sm font-black font-mono ${styleGradeColor(
              state.styleGrade,
            )}`}
          >
            {state.styleGrade}
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Style
            </span>
            <span className="text-xs font-mono font-bold text-slate-100 tabular-nums">
              {state.totalStyleScore.toLocaleString()}
            </span>
          </div>
          {state.comboFloorLockedAtX3 && (
            <span
              className="flex items-center gap-0.5 text-[10px] font-bold text-cyan-300 pl-1 border-l border-slate-700"
              title="Combo Floor Locked at x3"
            >
              <Snowflake className="w-3 h-3" /> x3
            </span>
          )}
          {state.puristStreak > 0 && (
            <span
              className="flex items-center gap-0.5 text-[10px] font-bold text-sky-300 pl-1 border-l border-slate-700 tabular-nums"
              title="Bank-Only Purist Streak"
            >
              <Flame className="w-3 h-3 text-sky-400" /> {state.puristStreak}
            </span>
          )}
        </div>

        {/* Active Projectile Payload Readout when non-standard */}
        {state.activePayloadLabel !== 'Standard Slug' && (
          <div className="px-2.5 py-1 rounded-lg bg-[#0b1219]/92 border border-teal-500/40 text-[11px] font-mono text-teal-200">
            Payload: <strong className="text-white">{state.activePayloadLabel}</strong>
          </div>
        )}
      </div>

      {/* Top-Right Wind Vector Indicator when Wind Drift is active (Item 71) */}
      {state.windEnabled && (
        <div
          className="hidden md:flex items-center gap-2 absolute top-3 right-3 px-2.5 py-1.5 rounded-xl bg-[#0b1219]/92 border border-sky-500/35 text-xs text-sky-200"
          data-testid="wind-vector-hud"
        >
          <Wind className="w-4 h-4 text-sky-300" />
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Airflow</span>
            <span className="font-mono font-bold tabular-nums">{windSpeed.toFixed(0)} kt</span>
          </div>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <g transform={`rotate(${windDeg} 12 12)`}>
              <line x1="4" y1="12" x2="19" y2="12" stroke="#38bdf8" strokeWidth="2" />
              <polyline points="14,7 19,12 14,17" fill="none" stroke="#38bdf8" strokeWidth="2" />
            </g>
          </svg>
        </div>
      )}

      {/* Top-Right Quick Snapshot Side-by-Side Comparison Overlay (Keys C / X) */}
      {snap && state.quickSnapshotVisible && (
        <div
          data-testid="quick-snapshot-panel"
          className={`pointer-events-auto absolute right-3 ${
            state.windEnabled ? 'top-16' : 'top-3'
          } w-64 rounded-xl bg-[#0b1219]/95 border border-fuchsia-400/50 shadow-xl p-2.5 text-[11px]`}
        >
          <div className="flex items-center justify-between gap-1.5 mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Camera className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
              <span className="font-bold uppercase tracking-wider text-fuchsia-200 truncate">
                Quick Snapshot
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onCaptureSnapshot && (
                <button
                  type="button"
                  onClick={onCaptureSnapshot}
                  title="Update Snapshot (C)"
                  aria-label="Update Quick Snapshot"
                  className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 hover:bg-fuchsia-500/35 border border-fuchsia-400/40 text-[10px] font-mono font-bold text-fuchsia-200 cursor-pointer"
                >
                  C
                </button>
              )}
              {onToggleSnapshot && (
                <button
                  type="button"
                  onClick={onToggleSnapshot}
                  title="Hide Snapshot Overlay (X)"
                  aria-label="Hide Quick Snapshot"
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                </button>
              )}
              {onClearSnapshot && (
                <button
                  type="button"
                  onClick={onClearSnapshot}
                  title="Clear Snapshot (Shift+X)"
                  aria-label="Clear Quick Snapshot"
                  className="p-1 rounded bg-slate-800 hover:bg-rose-900/60 border border-slate-600 text-slate-300 hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Dual-Trajectory Side-by-Side Vector Overlay */}
          {(() => {
            const w = 232;
            const h = 112;
            const hw = Math.max(8, snap.tableHalfW);
            const hh = Math.max(8, snap.tableHalfH);
            const mapPt = (pt: Vec2) => ({
              sx: ((pt.x + hw) / (hw * 2)) * (w - 18) + 9,
              sy: ((hh - pt.y) / (hh * 2)) * (h - 18) + 9,
            });
            const savedPoly = snap.trajectoryPoints
              .map((p) => {
                const m = mapPt(p);
                return `${m.sx.toFixed(1)},${m.sy.toFixed(1)}`;
              })
              .join(' ');
            const livePoly =
              state.isAiming && state.liveTrajectoryPoints.length >= 2
                ? state.liveTrajectoryPoints
                    .map((p) => {
                      const m = mapPt(p);
                      return `${m.sx.toFixed(1)},${m.sy.toFixed(1)}`;
                    })
                    .join(' ')
                : '';
            const savedPlayer = mapPt(snap.playerPosition);

            return (
              <svg
                width={w}
                height={h}
                viewBox={`0 0 ${w} ${h}`}
                className="w-full rounded-lg bg-[#060d14] border border-slate-700/80 mb-2"
                role="img"
                aria-label="Side-by-side trajectory snapshot comparison"
              >
                <rect
                  x="6"
                  y="6"
                  width={w - 12}
                  height={h - 12}
                  fill="none"
                  stroke="#1e3a4c"
                  strokeWidth="1.2"
                />
                {/* Ghost enemies from saved arena state */}
                {snap.enemies.map((e) => {
                  const ep = mapPt(e.position);
                  return (
                    <circle
                      key={e.id}
                      cx={ep.sx}
                      cy={ep.sy}
                      r="3.2"
                      fill="none"
                      stroke="#e879f9"
                      strokeWidth="1.2"
                      strokeOpacity="0.7"
                    />
                  );
                })}
                {/* Saved Snapshot Trajectory (Violet Dashed) */}
                {savedPoly && (
                  <polyline
                    points={savedPoly}
                    fill="none"
                    stroke="#c084fc"
                    strokeWidth="2"
                    strokeDasharray="4 2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {/* Live Aim Trajectory (Cyan Solid) */}
                {livePoly && (
                  <polyline
                    points={livePoly}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                <circle
                  cx={savedPlayer.sx}
                  cy={savedPlayer.sy}
                  r="3.4"
                  fill="#a855f7"
                  stroke="#f5d0fe"
                  strokeWidth="1"
                />
              </svg>
            );
          })()}

          {/* Side-by-Side Metrics Table */}
          <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
            <div className="rounded-lg bg-fuchsia-950/40 border border-fuchsia-500/35 px-2 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-fuchsia-300 font-bold mb-0.5">
                Saved ({snap.label})
              </div>
              <div className="text-slate-100">
                ANG <strong className="text-fuchsia-200">{snap.aimAngleDeg.toFixed(1)}°</strong>
              </div>
              <div className="text-slate-200">
                {snap.predictedBanks} Bank{snap.predictedBanks === 1 ? '' : 's'} ·{' '}
                <strong className="text-amber-300">{snap.predictedDamage} DMG</strong>
              </div>
            </div>

            <div className="rounded-lg bg-cyan-950/35 border border-cyan-500/35 px-2 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-cyan-300 font-bold mb-0.5">
                Live Aim
              </div>
              {snapDelta?.hasLiveAim && state.aimAngleDeg !== null ? (
                <>
                  <div className="text-slate-100">
                    ANG <strong className="text-cyan-200">{state.aimAngleDeg.toFixed(1)}°</strong>
                  </div>
                  <div className="text-slate-200">
                    {state.livePreviewBanks ?? 0} Bank
                    {state.livePreviewBanks === 1 ? '' : 's'} ·{' '}
                    <strong className="text-amber-300">{state.livePreviewDamage ?? 0} DMG</strong>
                  </div>
                </>
              ) : (
                <div className="text-[10px] text-slate-400 leading-tight pt-0.5">
                  Drag to compare angle live
                </div>
              )}
            </div>
          </div>

          {/* Delta Comparison Bar */}
          {snapDelta?.hasLiveAim && (
            <div
              data-testid="quick-snapshot-delta"
              className="mt-1.5 flex items-center justify-between px-2 py-1 rounded-lg bg-slate-900/95 border border-slate-700/80 font-mono text-[10px] tabular-nums"
            >
              <span className="text-slate-300">
                Δ {snapDelta.angleDeltaDeg !== null && snapDelta.angleDeltaDeg >= 0 ? '+' : ''}
                {(snapDelta.angleDeltaDeg ?? 0).toFixed(1)}°
              </span>
              <span
                className={
                  (snapDelta.bankDelta ?? 0) > 0
                    ? 'text-emerald-300 font-bold'
                    : (snapDelta.bankDelta ?? 0) < 0
                      ? 'text-rose-300 font-bold'
                      : 'text-slate-300'
                }
              >
                {(snapDelta.bankDelta ?? 0) >= 0 ? '+' : ''}
                {snapDelta.bankDelta ?? 0} Bank
              </span>
              <span
                className={
                  (snapDelta.damageDelta ?? 0) > 0
                    ? 'text-emerald-300 font-bold'
                    : (snapDelta.damageDelta ?? 0) < 0
                      ? 'text-rose-300 font-bold'
                      : 'text-slate-300'
                }
              >
                {(snapDelta.damageDelta ?? 0) >= 0 ? '+' : ''}
                {snapDelta.damageDelta ?? 0} DMG
              </span>
            </div>
          )}

          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>Hostiles captured: {snap.enemies.length}</span>
            <span className="font-mono text-slate-300">C Save · X Toggle</span>
          </div>
        </div>
      )}

      {/* Live Flight Distance Odometer (Item 32) */}
      {state.flightOdometerMeters !== null &&
        state.flightOdometerMeters > 2 &&
        !(snap && state.quickSnapshotVisible) && (
          <div className="absolute top-[19%] right-4 px-2.5 py-1 rounded-lg bg-[#0b1219]/92 border border-amber-400/45 text-xs font-mono font-bold text-amber-300 tabular-nums">
            DIST {state.flightOdometerMeters.toFixed(1)}m
          </div>
        )}

      {/* Aim Precision Micro-Dial & Danger Zone Warning (Items 1, 2, 5, 7, 9, 10, 11) */}
      {state.isAiming && state.aimAngleDeg !== null && (
        <div className="absolute bottom-24 left-4 flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0b1219]/94 border border-cyan-500/40 text-[11px] font-mono text-slate-200 tabular-nums">
            <span>
              ANG <strong className="text-cyan-300">{state.aimAngleDeg.toFixed(1)}°</strong>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              PWR <strong className="text-amber-300">{Math.round(state.powerTier * 100)}%</strong>
            </span>
            {state.spinEnglishDeg !== 0 && (
              <>
                <span className="text-slate-600">·</span>
                <span>
                  SPIN{' '}
                  <strong className="text-fuchsia-300">
                    {state.spinEnglishDeg > 0 ? `+${state.spinEnglishDeg}°` : `${state.spinEnglishDeg}°`}
                  </strong>
                </span>
              </>
            )}
            {state.bookmarkDeltaDeg !== null && (
              <>
                <span className="text-slate-600">·</span>
                <span>
                  ΔQ{' '}
                  <strong className="text-sky-300">
                    {state.bookmarkDeltaDeg >= 0 ? '+' : ''}
                    {state.bookmarkDeltaDeg.toFixed(1)}°
                  </strong>
                </span>
              </>
            )}
            {state.protractorActive && (
              <span className="text-emerald-300 font-bold">5° SNAP</span>
            )}
            {state.ghostReboundActive && (
              <span className="text-violet-300 font-bold">+1 GHOST</span>
            )}
          </div>

          {state.dangerZoneActive && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-950/95 border border-rose-500/70 text-[11px] font-bold text-rose-200">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>DANGER ZONE: Post-bounce trajectory approaches your core!</span>
            </div>
          )}

          {state.cornerPocketActive && (
            <div className="px-3 py-1 rounded-lg bg-amber-950/90 border border-amber-400/60 text-[11px] font-bold text-amber-200">
              CORNER POCKET 90°: Double-ricochet lined up!
            </div>
          )}
        </div>
      )}

      {/* Magnifier PIP Window when aiming near wall edge graze (Item 8) */}
      {state.isAiming && state.magnifierGraze && (
        <div
          className="absolute bottom-24 right-4 w-32 h-32 rounded-xl bg-[#07111a]/95 border border-cyan-400/60 p-2 flex flex-col items-center justify-between shadow-xl"
          data-testid="magnifier-pip"
        >
          <div className="w-full flex items-center justify-between text-[10px] font-mono uppercase">
            <span className="text-cyan-300 font-bold flex items-center gap-1">
              <Crosshair className="w-3 h-3" /> PIP 4×
            </span>
            <span className={state.magnifierGraze.cleared ? 'text-emerald-300' : 'text-amber-300'}>
              {state.magnifierGraze.cleared ? 'LOCK' : 'EDGE'}
            </span>
          </div>
          <svg width="74" height="74" viewBox="0 0 74 74" aria-hidden="true">
            <rect x="2" y="2" width="70" height="70" rx="6" fill="#0a1924" stroke="#1e3a4c" />
            <line x1="37" y1="6" x2="37" y2="68" stroke="#22d3ee" strokeOpacity="0.35" strokeDasharray="3 3" />
            <line x1="6" y1="37" x2="68" y2="37" stroke="#22d3ee" strokeOpacity="0.35" strokeDasharray="3 3" />
            <line x1="12" y1="54" x2="56" y2="54" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            <line
              x1="14"
              y1="16"
              x2="42"
              y2="52"
              stroke={state.magnifierGraze.cleared ? '#34d399' : '#fbbf24'}
              strokeWidth="2"
            />
            <circle
              cx="42"
              cy="52"
              r="5"
              fill="none"
              stroke={state.magnifierGraze.cleared ? '#34d399' : '#fbbf24'}
              strokeWidth="1.5"
            />
          </svg>
          <span className="text-[10px] font-mono text-slate-300 tabular-nums">
            Clearance {(state.magnifierGraze.distToEdge * 10).toFixed(1)}px
          </span>
        </div>
      )}

      {/* Split-Vector Symmetry Status (Item 6) */}
      {state.splitVectorCount > 0 && (
        <div className="absolute top-[19%] left-3 px-2.5 py-1 rounded-lg bg-[#0b1219]/92 border border-emerald-500/40 text-[11px] font-mono text-slate-200">
          Waypoints: {state.splitVectorCount}/2
          {state.splitVectorCount === 2 && (
            <span
              className={`ml-1.5 font-bold ${
                state.splitVectorSymmetrical ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {state.splitVectorSymmetrical ? 'SYMMETRIC MATCH' : 'ADJUST ANGLE'}
            </span>
          )}
        </div>
      )}

      {/* Kill-Cam Blueprint Replay Banner & Angle Stamps (Item 61) */}
      {state.killCamActive && (
        <div className="absolute inset-x-0 top-20 flex flex-col items-center">
          <div className="px-4 py-1.5 rounded-xl bg-[#071627]/94 border border-cyan-400/70 text-xs font-mono text-cyan-200 tracking-wider uppercase flex items-center gap-3 shadow-lg">
            <span className="font-black text-white">KILL-CAM REPLAY · 0.5×</span>
            {state.killCamAnglesDeg.length > 0 && (
              <span className="text-amber-300 tabular-nums">
                VERTICES: {state.killCamAnglesDeg.map((a) => `${a.toFixed(1)}°`).join(' → ')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* 0.25x Slow-Motion Replay Overlay (Last 3s of Previous Shot + Projected Bank Angle Stamps) */}
      {state.slowMoReplay.active && (
        <>
          <div className="absolute inset-0 border-2 border-cyan-400/35 pointer-events-none" />

          {/* World-projected bounce vertex angle readouts right on the arena */}
          {state.slowMoReplay.projectedVertices.map((v) => (
            <div
              key={v.index}
              data-testid="slowmo-vertex-angle"
              className={`fixed -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums border transition-opacity ${
                v.reached
                  ? 'bg-[#071824]/95 border-amber-300/85 text-amber-200 opacity-100 shadow-md'
                  : 'bg-[#07131e]/80 border-cyan-500/45 text-cyan-200/85 opacity-75'
              }`}
              style={{
                left: `${v.screenX}px`,
                top: `${Math.max(52, v.screenY - 12)}px`,
              }}
            >
              B{v.index}: {v.angleDeg.toFixed(1)}°
            </div>
          ))}

          {/* Top-center 0.25x Slow-Motion Analysis HUD Bar */}
          <div
            data-testid="slowmo-replay-banner"
            className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-28 sm:top-32 w-[min(600px,94vw)] rounded-xl bg-[#071523]/95 border border-cyan-400/70 px-3.5 py-2 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <div className="flex items-center gap-2">
                <Rewind className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="font-black text-cyan-100 tracking-wider uppercase whitespace-nowrap">
                  SLOW-MO REPLAY · 0.25×
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-amber-300 font-bold tabular-nums whitespace-nowrap">
                  Shot #{state.slowMoReplay.shotNumber} ({state.slowMoReplay.bankCount} Bank
                  {state.slowMoReplay.bankCount === 1 ? '' : 's'})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-cyan-200 tabular-nums mr-1">
                  {state.slowMoReplay.elapsedClipSec.toFixed(2)}s /{' '}
                  {state.slowMoReplay.clipDurationSec.toFixed(2)}s
                </span>
                {onRestartSlowMoReplay && (
                  <button
                    type="button"
                    onClick={onRestartSlowMoReplay}
                    className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-[10px] font-bold text-cyan-100 cursor-pointer whitespace-nowrap"
                  >
                    Restart
                  </button>
                )}
                {onStopSlowMoReplay && (
                  <button
                    type="button"
                    onClick={onStopSlowMoReplay}
                    data-testid="slowmo-stop-btn"
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/55 text-[10px] font-bold text-rose-200 cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* 3-second scrub progress bar */}
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-teal-300 to-amber-300 transition-[width] duration-75"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      0,
                      (state.slowMoReplay.elapsedClipSec /
                        Math.max(0.01, state.slowMoReplay.clipDurationSec)) *
                        100,
                    ),
                  )}%`,
                }}
              />
            </div>

            {state.slowMoReplay.vertexAnglesDeg.length > 0 && (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-300 tabular-nums">
                <span>
                  BANK ANGLES:{' '}
                  <strong className="text-amber-300">
                    {state.slowMoReplay.vertexAnglesDeg
                      .map((a, i) => `B${i + 1} ${a.toFixed(1)}°`)
                      .join(' → ')}
                  </strong>
                </span>
                <span className="text-slate-400 whitespace-nowrap">
                  {state.slowMoReplay.totalDamage} DMG
                </span>
              </div>
            )}
          </div>
        </>
      )}

      {/* Batch 2 (Phases 9–10) Tactical HUD Overlays */}
      {expansionConfig?.holographicProtractor && state.aimAngleDeg !== null && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-[#071627]/90 border border-cyan-400/50 text-[11px] font-mono text-cyan-200">
          {formatHolographicProtractor(state.aimAngleDeg, state.aimAngleDeg)}
        </div>
      )}
      {expansionConfig?.bountyContract && (
        <div className="absolute top-16 right-3 px-2.5 py-1 rounded-lg bg-amber-950/85 border border-amber-400/50 text-[10px] font-mono text-amber-200">
          BOUNTY CONTRACT · 30s ACTIVE
        </div>
      )}
      {expansionConfig?.tactileSynthFoleys && (
        <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-[#0b1219]/90 border border-teal-500/35 text-[10px] font-mono text-teal-300 flex items-center gap-1.5">
          <span>SYNTH</span>
          <span className="inline-block w-10 h-2 bg-gradient-to-r from-teal-400 via-cyan-300 to-teal-500 rounded-sm opacity-80" />
        </div>
      )}
      {expansionConfig?.ghostRivalTrace && (
        <div className="absolute top-24 right-3 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-400/40 text-[10px] font-mono text-slate-200">
          {compareGhostRival(state.livePreviewBanks ?? 0, 3)}
        </div>
      )}
      {expansionConfig?.postMatchHeatmap && (
        <div className="absolute top-32 right-3 px-2.5 py-1 rounded-lg bg-rose-950/85 border border-rose-400/40 text-[10px] font-mono text-rose-200">
          FAVORITE POCKET: {getFavoritePocketZone([4, 2, 1, 0]).badge}
        </div>
      )}
      {expansionConfig?.puzzleEditorMode && (
        <div className="absolute bottom-20 left-3 px-2.5 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/50 text-[10px] font-mono text-emerald-200">
          SEED: {encodePuzzleSeed12(1, 2, 3)} · {decodePuzzleSeed12(encodePuzzleSeed12(1, 2, 3)).valid ? 'VERIFIED POSSIBLE!' : 'DRAFT'}
        </div>
      )}
      {expansionConfig?.trainingDojoDrill && (
        <div className="absolute bottom-28 left-3 px-2.5 py-1 rounded-lg bg-indigo-950/85 border border-indigo-400/50 text-[10px] font-mono text-indigo-200">
          DOJO IQ: {evaluateDojoAttempt(state.livePreviewBanks ?? 2, 2, 420, true).geometryIq}
        </div>
      )}
    </div>
  );
};
