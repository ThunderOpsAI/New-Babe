import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Crosshair,
  Crown,
  FastForward,
  Flag,
  Flame,
  FolderOpen,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Unlock,
  Wrench,
  Zap,
} from 'lucide-react';
import { AudioMixControls } from './components/AudioMixControls';
import { CrosshairChainIndicator } from './components/CrosshairChainIndicator';
import { DamageSparkline } from './components/DamageSparkline';
import { FeatureSwitchboard } from './components/FeatureSwitchboard';
import { KillComboOverlay } from './components/KillComboOverlay';
import { PingAnalyticsHeatmap } from './components/PingAnalyticsHeatmap';
import { PingCooldownCursor } from './components/PingCooldownCursor';
import { RicochetEfficiencyChart } from './components/RicochetEfficiencyChart';
import { ActiveShotCallout, ShotAnnouncerOverlay } from './components/ShotAnnouncerOverlay';
import { SlugInventoryStrip } from './components/SlugInventoryStrip';
import { TacticalOverlays } from './components/TacticalOverlays';
import { SlugType } from './core/arenaGeometry';
import { FailReason, SessionState } from './core/arenaSession';
import { EnemyArchetype } from './core/enemyAgent';
import { DIFFICULTY_PROFILES, ExpansionConfig } from './core/expansionConfig';
import {
  SavedRoomBookmark,
  clearRoomBookmarkFromStorage,
  loadRoomBookmarkFromStorage,
  saveRoomBookmarkToStorage,
} from './core/roomBookmark';
import { TOTAL_ROOMS, getAllRooms } from './core/roomCatalog';
import { ArenaSceneController, HudSnapshot } from './view/arenaSceneController';
import { AudioMixSettings, DEFAULT_AUDIO_MIX } from './view/soundEngine';

const AUDIO_MIX_STORAGE_KEY = 'bankshot_audio_mix_v1';

function loadSavedAudioMix(): AudioMixSettings {
  try {
    const raw = window.localStorage.getItem(AUDIO_MIX_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_MIX;
    const parsed = JSON.parse(raw) as Partial<AudioMixSettings>;
    return {
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_AUDIO_MIX.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_AUDIO_MIX.musicVolume,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_AUDIO_MIX.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_AUDIO_MIX.sfxVolume,
    };
  } catch {
    return DEFAULT_AUDIO_MIX;
  }
}

const ALL_ROOMS = getAllRooms();

function archetypeLabel(arch: EnemyArchetype): string {
  switch (arch) {
    case EnemyArchetype.FrontShieldKnight:
      return 'Shield Knight';
    case EnemyArchetype.Demolisher:
      return 'Demolisher';
    case EnemyArchetype.CrownBoss:
      return 'Crown Boss';
    default:
      return 'Grunt';
  }
}

function formatSpeedrunTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatParTimeShort(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ArenaSceneController | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [switchboardOpen, setSwitchboardOpen] = useState(false);
  const [bookmarkDrawerOpen, setBookmarkDrawerOpen] = useState(false);
  const [savedBookmark, setSavedBookmark] = useState<SavedRoomBookmark | null>(() =>
    loadRoomBookmarkFromStorage(),
  );
  const [bookmarkFeedback, setBookmarkFeedback] = useState<string | null>(null);
  const bookmarkTimerRef = useRef<number | null>(null);
  const [audioMix, setAudioMix] = useState<AudioMixSettings>(() => loadSavedAudioMix());
  const [callouts, setCallouts] = useState<ActiveShotCallout[]>([]);
  const calloutTimersRef = useRef<number[]>([]);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const [slugSwitchFilter, setSlugSwitchFilter] = useState<'all' | 'lead' | 'ink'>('all');

  const handleArenaPointerTrack = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pendingPointerRef.current = { x: e.clientX, y: e.clientY };
    if (pointerRafRef.current === null) {
      pointerRafRef.current = window.requestAnimationFrame(() => {
        pointerRafRef.current = null;
        if (pendingPointerRef.current) {
          setPointerPos(pendingPointerRef.current);
        }
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      if (pointerRafRef.current !== null) {
        window.cancelAnimationFrame(pointerRafRef.current);
      }
      if (bookmarkTimerRef.current !== null) {
        window.clearTimeout(bookmarkTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const controller = new ArenaSceneController(
      mount,
      1,
      (snapshot) => {
        setHud(snapshot);
      },
      (callout) => {
        setCallouts((prev) => [...prev.slice(-2), callout]);
        const timerId = window.setTimeout(() => {
          setCallouts((prev) => prev.filter((item) => item.id !== callout.id));
        }, 1800);
        calloutTimersRef.current.push(timerId);
      },
    );
    controllerRef.current = controller;
    controller.setAudioMix(loadSavedAudioMix());

    return () => {
      calloutTimersRef.current.forEach((id) => window.clearTimeout(id));
      calloutTimersRef.current = [];
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hud) return;
    document.body.dataset.state =
      hud.state !== SessionState.Active
        ? 'gameover'
        : hud.enemiesPaused
          ? 'paused'
          : 'playing';
    document.body.dataset.threat = hud.proximityThreatLevel;
    document.body.dataset.proximityCues = String(hud.proximityCueCount);
    document.body.dataset.wallHoverPreview = hud.wallHoverPreviewActive ? 'true' : 'false';
    document.body.dataset.pingMode = hud.pingModeActive ? 'true' : 'false';
  }, [hud]);

  const handleSelectRoom = useCallback((roomNum: number) => {
    controllerRef.current?.loadRoom(roomNum);
    setRoomDrawerOpen(false);
  }, []);

  const handleRetry = useCallback(() => {
    controllerRef.current?.retryRoom();
  }, []);

  const handleNextRoom = useCallback(() => {
    controllerRef.current?.advanceToNextRoom();
  }, []);

  const handleSelectSlug = useCallback((type: SlugType) => {
    controllerRef.current?.selectSlugType(type);
  }, []);

  const handleTogglePause = useCallback(() => {
    if (!hud) return;
    controllerRef.current?.setEnemiesPaused(!hud.enemiesPaused);
  }, [hud]);

  const handleFastForward = useCallback((active: boolean) => {
    controllerRef.current?.setFastForward(active);
  }, []);

  const handleUpdateAudioMix = useCallback((patch: Partial<AudioMixSettings>) => {
    setAudioMix((prev) => {
      const next: AudioMixSettings = { ...prev, ...patch };
      controllerRef.current?.setAudioMix(next);
      try {
        window.localStorage.setItem(AUDIO_MIX_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return next;
    });
  }, []);

  const handleUpdateExpansionConfig = useCallback((patch: Partial<ExpansionConfig>) => {
    controllerRef.current?.updateExpansionConfig(patch);
  }, []);

  const handleTriggerExpansionAction = useCallback(
    (
      action:
        | 'rollBounty'
        | 'toggleShadows'
        | 'clearWaypoints'
        | 'replayKillCam'
        | 'restartSlowMoReplay',
    ) => {
      controllerRef.current?.triggerExpansionAction(action);
      if (action === 'replayKillCam') {
        setSwitchboardOpen(false);
      }
    },
    [],
  );

  const handleRestartSlowMoReplay = useCallback(() => {
    controllerRef.current?.startSlowMotionReplay();
  }, []);

  const handleStopSlowMoReplay = useCallback(() => {
    controllerRef.current?.stopSlowMotionReplay(true);
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    controllerRef.current?.captureQuickSnapshot();
  }, []);

  const handleToggleSnapshot = useCallback(() => {
    controllerRef.current?.toggleQuickSnapshotOverlay();
  }, []);

  const handleClearSnapshot = useCallback(() => {
    controllerRef.current?.clearQuickSnapshot();
  }, []);

  const flashBookmarkFeedback = useCallback((msg: string) => {
    setBookmarkFeedback(msg);
    if (bookmarkTimerRef.current !== null) {
      window.clearTimeout(bookmarkTimerRef.current);
    }
    bookmarkTimerRef.current = window.setTimeout(() => {
      setBookmarkFeedback(null);
      bookmarkTimerRef.current = null;
    }, 2200);
  }, []);

  const handleSaveBookmark = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const bookmark = controller.exportRoomBookmark();
    if (saveRoomBookmarkToStorage(bookmark)) {
      setSavedBookmark(bookmark);
      flashBookmarkFeedback(`Bookmarked Room ${bookmark.roomNumber} · ${bookmark.roomName}`);
    }
  }, [flashBookmarkFeedback]);

  const handleLoadBookmark = useCallback(() => {
    const controller = controllerRef.current;
    const bookmark = savedBookmark ?? loadRoomBookmarkFromStorage();
    if (!controller || !bookmark) return;
    controller.loadRoomBookmark(bookmark);
    setBookmarkDrawerOpen(false);
    flashBookmarkFeedback(`Loaded Room ${bookmark.roomNumber} bookmark`);
  }, [savedBookmark, flashBookmarkFeedback]);

  const handleClearBookmark = useCallback(() => {
    clearRoomBookmarkFromStorage();
    setSavedBookmark(null);
    flashBookmarkFeedback('Bookmark slot cleared');
  }, [flashBookmarkFeedback]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.repeat && (e.key === 'f' || e.key === 'F' || e.key === 'e' || e.key === 'E')) return;
      if (e.key === 'F1') {
        e.preventDefault();
        setRoomDrawerOpen(false);
        setBookmarkDrawerOpen(false);
        setSwitchboardOpen((v) => !v);
      } else if (
        e.key === 'Escape' &&
        (switchboardOpen || roomDrawerOpen || bookmarkDrawerOpen)
      ) {
        setSwitchboardOpen(false);
        setRoomDrawerOpen(false);
        setBookmarkDrawerOpen(false);
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        controllerRef.current?.togglePingMode();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockOpen((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        controllerRef.current?.retryRoom();
      } else if (e.key === '1') {
        controllerRef.current?.selectSlugType(SlugType.StandardLead);
      } else if (e.key === '2') {
        controllerRef.current?.selectSlugType(SlugType.BumperInk);
      } else if (e.key === 'f' || e.key === 'F') {
        controllerRef.current?.setFastForward(true);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (controllerRef.current && hud) {
          controllerRef.current.setEnemiesPaused(!hud.enemiesPaused);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        controllerRef.current?.setFastForward(false);
      }
    };

    const onBlur = () => {
      controllerRef.current?.setFastForward(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hud, switchboardOpen, roomDrawerOpen, bookmarkDrawerOpen]);

  return (
    <div
      onPointerMove={handleArenaPointerTrack}
      onPointerDown={handleArenaPointerTrack}
      className="relative w-full h-full overflow-hidden bg-[#0a0f14] text-slate-100 font-sans"
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={mountRef}
        data-testid="arena-canvas-mount"
        data-ping-mode={hud?.pingModeActive ? 'true' : 'false'}
        className={`absolute inset-0 w-full h-full ${
          hud?.pingModeActive ? 'cursor-cell' : 'cursor-crosshair'
        }`}
      />

      {/* Arcade Crosshair Multiplier Chain Flash Indicator */}
      {hud && (
        <CrosshairChainIndicator
          pointerPos={pointerPos}
          fallbackPos={hud.playerScreenPos}
          isAiming={hud.isAiming}
          previewBankCount={hud.previewBankCount}
          previewDamage={hud.previewDamage}
          consecutiveMultiBankShots={hud.consecutiveMultiBankShots}
          lastChainBurst={hud.lastChainBurst}
        />
      )}

      {/* Radial Tactical Ping Cooldown Indicator Around Cursor */}
      {hud && (
        <PingCooldownCursor
          pointerPos={pointerPos}
          fallbackPos={hud.playerScreenPos}
          remainingSec={hud.pingCooldownRemainingSec}
          durationSec={hud.pingCooldownDurationSec}
          triggerId={hud.pingCooldownTriggerId}
        />
      )}

      {/* World-Projected Non-Intrusive High-Chain Shot Announcer */}
      <ShotAnnouncerOverlay
        callouts={callouts}
        theme={hud?.expansionConfig.signatureTheme ?? 'cyberpunk'}
      />

      {/* Peripheral Tactical Overlays (Style Grade, Precision Micro-Dial, Magnifier PIP, Wind, Quick Snapshot, Kill-Cam, 0.25x Slow-Mo Replay) */}
      {hud && (
        <TacticalOverlays
          state={hud.overlayState}
          expansionConfig={hud.expansionConfig}
          onCaptureSnapshot={handleCaptureSnapshot}
          onToggleSnapshot={handleToggleSnapshot}
          onClearSnapshot={handleClearSnapshot}
          onRestartSlowMoReplay={handleRestartSlowMoReplay}
          onStopSlowMoReplay={handleStopSlowMoReplay}
        />
      )}

      {/* Dynamic Kill COMBO Overlay Above Header */}
      {hud && (
        <KillComboOverlay
          comboEvent={hud.lastKillCombo}
          theme={hud.expansionConfig.signatureTheme}
        />
      )}

      {/* Top Compact Tactical Header & Live Shot Telemetry */}
      {hud && (
        <header className="pointer-events-none absolute top-7 left-1/2 -translate-x-1/2 w-[min(860px,96vw)] flex flex-col items-center gap-1.5 z-10">
          <div className="pointer-events-auto w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#0b1219]/94 border border-teal-500/25 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase rounded bg-teal-500/15 text-teal-300 border border-teal-400/30 shrink-0">
                CH {hud.chapter} · {hud.roomNumber}/{TOTAL_ROOMS}
              </span>
              <button
                type="button"
                onClick={handleRetry}
                data-testid="header-restart-btn"
                aria-label="Restart Room"
                title="Restart Room (R)"
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800/90 hover:bg-teal-500/20 border border-slate-600/80 hover:border-teal-400/50 text-[11px] font-semibold text-slate-200 hover:text-teal-200 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3 text-teal-300" />
                <span>Restart</span>
              </button>
              <h1 className="text-sm sm:text-base font-bold tracking-wide text-slate-50 truncate">
                {hud.roomName.toUpperCase()}
              </h1>
            </div>

            {/* Two-Stage Room Objective Badge */}
            <div className="flex items-center gap-2 text-[11px] font-bold">
              {!hud.gatesOpen ? (
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-fuchsia-500/15 text-fuchsia-200 border border-fuchsia-400/40">
                  <Lock className="w-3.5 h-3.5 text-fuchsia-300" />
                  <span>
                    UNLOCK GATE: Bank-Hit Switch ({hud.activatedSwitches}/{hud.totalSwitches} ·{' '}
                    {hud.requiredSwitchBanks}+ bank)
                  </span>
                </span>
              ) : hud.isBossAlive ? (
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/50">
                  <Unlock className="w-3.5 h-3.5 text-amber-300" />
                  <span>GATE OPEN · DEFEAT CROWN BOSS (5+ BANKS)</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-200 border border-emerald-400/50">
                  <Flag className="w-3.5 h-3.5 text-emerald-300" />
                  <span>OUTER AREA UNLOCKED · REACH GOAL PAD!</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {(() => {
                const isOverPar = hud.roomElapsedSec > hud.roomParTimeSec;
                return (
                  <div
                    data-testid="room-speedrun-timer"
                    data-over-par={isOverPar ? 'true' : 'false'}
                    title={
                      isOverPar
                        ? `Exceeded room par time (${formatParTimeShort(hud.roomParTimeSec)})`
                        : `Time since room start · Par ${formatParTimeShort(hud.roomParTimeSec)}`
                    }
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      isOverPar
                        ? 'bg-rose-500/15 border-rose-500/55 text-rose-400 font-bold'
                        : 'bg-slate-900/75 border-slate-700/75 text-slate-300/90 font-medium'
                    }`}
                  >
                    <Clock
                      className={`w-3 h-3 shrink-0 ${
                        isOverPar ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    />
                    <span>{formatSpeedrunTime(hud.roomElapsedSec)}</span>
                    <span
                      className={`text-[9px] ${
                        isOverPar ? 'text-rose-300/80' : 'text-slate-500'
                      }`}
                    >
                      /{formatParTimeShort(hud.roomParTimeSec)}
                    </span>
                  </div>
                );
              })()}

              {(() => {
                const isAmmoCrisis =
                  hud.maxMagazine > 0 && hud.remainingSlugs / hud.maxMagazine < 0.2;
                const velocityPct = Math.round(
                  Math.max(0, Math.min(1, hud.shotExitVelocity)) * 100,
                );
                const isRedlining = hud.shotExitVelocity > 0.95;
                const barFillClass = isRedlining
                  ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500'
                  : velocityPct >= 80
                    ? 'bg-amber-400'
                    : velocityPct >= 45
                      ? 'bg-teal-300'
                      : 'bg-cyan-400';
                return (
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      data-testid="header-slug-count"
                      data-ammo-crisis={isAmmoCrisis ? 'true' : 'false'}
                      title={
                        isAmmoCrisis
                          ? 'Ammo crisis: below 20% slugs remaining'
                          : 'Remaining slugs in magazine'
                      }
                      className={`flex items-center gap-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        isAmmoCrisis
                          ? 'bankshot-ammo-crisis-pulse px-2 py-0.5 bg-rose-500/15 border border-rose-400/65 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.38)]'
                          : ''
                      }`}
                    >
                      {isAmmoCrisis ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : (
                        <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span className={isAmmoCrisis ? 'text-rose-200' : 'text-slate-300'}>
                        SLUGS
                      </span>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          isAmmoCrisis ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {hud.remainingSlugs}/{hud.maxMagazine}
                      </span>
                      {isAmmoCrisis && (
                        <span className="text-[10px] font-mono font-extrabold tracking-wider uppercase text-rose-300 whitespace-nowrap">
                          {hud.remainingSlugs === 0 ? 'EMPTY' : 'LOW'}
                        </span>
                      )}
                    </div>

                    {/* Dynamic Shot Exit Velocity Bar */}
                    <div
                      data-testid="shot-velocity-bar"
                      data-velocity={velocityPct}
                      data-redlining={isRedlining ? 'true' : 'false'}
                      role="progressbar"
                      aria-label="Shot exit velocity"
                      aria-valuenow={velocityPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      title={
                        isRedlining
                          ? `Shot exit velocity: ${velocityPct}% (REDLINE)`
                          : `Shot exit velocity: ${velocityPct}%`
                      }
                      className={`flex items-center gap-1 shrink-0 ${
                        isRedlining ? 'bankshot-velocity-redline-shake' : ''
                      }`}
                    >
                      <Zap
                        className={`w-3 h-3 shrink-0 transition-colors ${
                          isRedlining
                            ? 'text-rose-400'
                            : velocityPct >= 80
                              ? 'text-amber-400'
                              : velocityPct > 0
                                ? 'text-cyan-300'
                                : 'text-slate-500'
                        }`}
                      />
                      <div
                        className={`w-14 sm:w-16 h-2 rounded-full bg-slate-800/95 border overflow-hidden transition-colors ${
                          isRedlining
                            ? 'border-rose-400/80 shadow-[0_0_10px_rgba(244,63,94,0.48)]'
                            : 'border-slate-700/80'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-[width,background-color] duration-75 ${barFillClass}`}
                          style={{ width: `${velocityPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {hud.consecutiveClears >= 5 && (
                <div
                  data-testid="header-streak-badge"
                  title={`${hud.consecutiveClears} consecutive rooms cleared without dying`}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.28)]"
                >
                  <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="tabular-nums">{hud.consecutiveClears}× STREAK</span>
                </div>
              )}

              <div className="flex items-center gap-0.5" title="Room Mastery Stars">
                {[0, 1, 2].map((idx) => (
                  <Star
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < hud.earnedStars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Dedicated Crown Boss Health Bar (visible only when a Crown Boss is active) */}
          {(() => {
            const activeBoss = hud.aliveEnemies.find(
              (enemy) => enemy.archetype === EnemyArchetype.CrownBoss,
            );
            if (!activeBoss) return null;
            const hpPct = Math.max(
              0,
              Math.min(100, Math.round((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)),
            );
            return (
              <div
                data-testid="crown-boss-health-bar"
                role="progressbar"
                aria-label="Crown Boss Health"
                aria-valuenow={activeBoss.hp}
                aria-valuemin={0}
                aria-valuemax={activeBoss.maxHp}
                className="pointer-events-auto w-full max-w-xl flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-[#130c14]/92 border border-amber-400/55 shadow-[0_0_18px_rgba(245,158,11,0.22)]"
              >
                <div className="flex items-center gap-1.5 shrink-0">
                  <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200 whitespace-nowrap">
                    Crown Boss
                  </span>
                  {activeBoss.isStaggered && (
                    <span className="px-1.5 py-px rounded bg-cyan-500/20 border border-cyan-400/50 text-[9px] font-mono font-bold uppercase text-cyan-200">
                      Staggered
                    </span>
                  )}
                </div>
                <div className="flex-1 h-2.5 rounded-full bg-slate-950/90 border border-amber-500/40 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-amber-300 transition-[width] duration-200 shadow-[0_0_10px_rgba(251,191,36,0.55)]"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] tabular-nums">
                  <strong className="text-amber-200">
                    {activeBoss.hp}/{activeBoss.maxHp}
                  </strong>
                  <span className="text-[10px] text-rose-300/90">{hpPct}%</span>
                </div>
              </div>
            );
          })()}

          {/* Live Shot Telemetry Row: Aim/Summary + D3 10-Shot Sparkline + Last 3 Shots Log */}
          <div className="pointer-events-auto flex flex-col items-center gap-1 w-full">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-lg bg-[#0b1219]/92 border border-slate-700/60 text-xs">
                {hud.isAiming && hud.previewBankCount !== null ? (
                  <span className="font-semibold text-cyan-300">
                    {hud.expansionConfig.fullRicochetPathPreview ? 'FULL PATH: ' : 'PREVIEW: '}
                    {hud.previewBankCount} Bank{hud.previewBankCount === 1 ? '' : 's'} →{' '}
                    <strong className="text-amber-300">{hud.previewDamage} DMG</strong>
                  </span>
                ) : hud.tacticalPingActive && hud.tacticalPingBanks !== null ? (
                  <span
                    data-testid="tactical-ping-status"
                    className="font-semibold text-sky-300 tabular-nums"
                  >
                    PING GUIDE: {hud.tacticalPingBanks} Bank
                    {hud.tacticalPingBanks === 1 ? '' : 's'} →{' '}
                    <strong className="text-amber-300">{hud.tacticalPingDamage} DMG</strong>
                    <span className="text-slate-400 font-normal ml-1.5">
                      (Right-click to move/clear)
                    </span>
                  </span>
                ) : (
                  <span className="text-amber-200/95 font-medium text-center">
                    {hud.lastShotSummary}
                  </span>
                )}
                <span className="text-slate-400 border-l border-slate-700 pl-2">
                  Hostiles:{' '}
                  <strong className="text-rose-300 tabular-nums">
                    {hud.aliveEnemies.length}
                  </strong>
                </span>
                {hud.pingModeActive && (
                  <button
                    type="button"
                    data-testid="ping-mode-indicator"
                    onClick={() => controllerRef.current?.setPingMode(false)}
                    title="Tactical Ping Mode active: left-click arena to place or clear a ping (Press E to return to shooting)"
                    className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 font-bold text-[10px] border border-sky-400/55 cursor-pointer whitespace-nowrap"
                  >
                    PING MODE [E]
                  </button>
                )}
                {hud.fastForwardActive && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px] border border-amber-400/40">
                    2× SPEED
                  </span>
                )}
              </div>

              {/* Best Chain Session Indicator */}
              <div
                data-testid="best-chain-indicator"
                title="Highest bank-shot multiplier achieved in this session"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1219]/92 border border-amber-500/35 text-xs shrink-0"
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[11px] font-semibold text-slate-300">Best Chain:</span>
                <strong className="font-mono font-bold text-amber-300 tabular-nums">
                  {hud.bestChainMultiplier > 0 ? `x${hud.bestChainMultiplier}` : '—'}
                </strong>
              </div>

              {/* Visual Style Multiplier Meter (Consecutive 4+ Bank Creative Shots) */}
              <div
                data-testid="style-multiplier-meter"
                title="Style Multiplier: consecutive creative hits (banks > 3) without missing. Reach a 3-shot streak to unlock a score multiplier badge!"
                className={`flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0b1219]/92 border text-xs shrink-0 transition-colors ${
                  hud.creativeShotStreak >= 3
                    ? 'border-fuchsia-400/65 shadow-[0_0_12px_rgba(232,121,249,0.28)]'
                    : 'border-slate-700/75'
                }`}
              >
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.creativeShotStreak >= 3
                      ? 'text-fuchsia-300'
                      : hud.creativeShotStreak > 0
                        ? 'text-amber-300'
                        : 'text-slate-500'
                  }`}
                />
                <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                  Style
                </span>
                <div
                  className="flex items-center gap-1"
                  aria-label={`${Math.min(hud.creativeShotStreak, 3)} of 3 consecutive creative shots toward score multiplier`}
                >
                  {[1, 2, 3].map((pip) => (
                    <span
                      key={pip}
                      className={`w-2.5 h-1.5 rounded-sm transition-colors ${
                        hud.creativeShotStreak >= pip
                          ? hud.creativeShotStreak >= 3
                            ? 'bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.75)]'
                            : 'bg-amber-400'
                          : 'bg-slate-700/90'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono text-[10px] font-bold tabular-nums text-slate-300">
                  {hud.creativeShotStreak >= 3
                    ? `${hud.creativeShotStreak}★`
                    : `${hud.creativeShotStreak}/3`}
                </span>
                {hud.creativeShotStreak >= 3 && (
                  <span
                    data-testid="style-multiplier-badge"
                    className="px-1.5 py-px rounded bg-fuchsia-500/25 border border-fuchsia-300/70 font-mono text-[10px] font-extrabold text-fuchsia-200 tabular-nums whitespace-nowrap"
                  >
                    ×{hud.styleMultiplier} SCORE
                  </span>
                )}
                {(() => {
                  const ringRadius = 7.5;
                  const ringCircumference = 2 * Math.PI * ringRadius;
                  const pct = Math.max(0, Math.min(100, hud.bumperInkCoveragePct));
                  const dashOffset = ringCircumference * (1 - pct / 100);
                  return (
                    <div
                      data-testid="style-bumper-ink-ring"
                      title={`Bumper Ink Influence: ${hud.bumperInkPaintedCount}/${hud.totalArenaBumperCount} arena bumpers painted with Bumper Ink (${pct}%)`}
                      className="flex items-center gap-1 pl-2 ml-0.5 border-l border-slate-700/80"
                    >
                      <svg
                        viewBox="0 0 20 20"
                        className="w-4 h-4 shrink-0 -rotate-90"
                        role="img"
                        aria-label={`${pct}% of arena bumpers painted with Bumper Ink`}
                      >
                        <circle
                          cx="10"
                          cy="10"
                          r={ringRadius}
                          fill="none"
                          stroke="#1e293b"
                          strokeWidth="2.4"
                        />
                        <circle
                          cx="10"
                          cy="10"
                          r={ringRadius}
                          fill="none"
                          stroke={pct > 0 ? '#2dd4bf' : '#475569'}
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={dashOffset}
                          className="transition-all duration-300"
                        />
                        <circle
                          cx="10"
                          cy="10"
                          r="2.1"
                          fill={pct > 0 ? '#2dd4bf' : '#334155'}
                        />
                      </svg>
                      <span
                        className={`font-mono text-[10px] font-bold tabular-nums leading-none ${
                          pct > 0 ? 'text-teal-300' : 'text-slate-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Clean D3 Sparkline for Last 10 Shots Damage */}
              <DamageSparkline data={hud.damageHistory} />

              {/* Optional Ping Analytics Heatmap (Last 20 Tactical Pings) */}
              {hud.expansionConfig.pingAnalytics && (
                <PingAnalyticsHeatmap samples={hud.pingAnalyticsHistory} />
              )}
            </div>

            {(hud.recentShots.length > 0 || hud.recentSlugSwitches.length > 0) && (
              <div
                data-testid="recent-shots-log"
                className="w-full max-w-lg max-h-[96px] overflow-y-auto rounded-lg bg-[#0b1219]/88 border border-slate-800/90 px-2.5 py-1 text-[11px]"
                aria-label="Recent shots telemetry log"
              >
                {hud.recentShots.length > 0 && (
                  <ul className="divide-y divide-slate-800/80">
                    {hud.recentShots.map((entry, idx) =>
                      entry.kind === 'ammo_pickup' ? (
                        <li
                          key={entry.id}
                          data-testid="ammo-pickup-log-entry"
                          className="flex items-center justify-between gap-2 py-0.5 text-[10px] text-slate-400/75 opacity-70"
                        >
                          <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-cyan-400/70">
                            CRATE
                          </span>
                          <span className="truncate flex-1 tabular-nums font-medium text-cyan-200/75">
                            {entry.summary}
                          </span>
                        </li>
                      ) : entry.kind === 'tactical_ping' ? (
                        <li
                          key={entry.id}
                          data-testid="tactical-ping-log-entry"
                          className="flex items-center justify-between gap-2 py-0.5 text-[10px] text-slate-400/75 opacity-75"
                        >
                          <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-sky-400/75">
                            PING
                          </span>
                          <span className="truncate flex-1 tabular-nums font-medium text-sky-200/80">
                            {entry.summary}
                          </span>
                        </li>
                      ) : (
                        <li
                          key={entry.id}
                          className={`flex items-center justify-between gap-2 py-0.5 ${
                            idx === 0 ? 'text-slate-100 font-semibold' : 'text-slate-400'
                          }`}
                        >
                          <span className="shrink-0 font-mono text-[10px] text-teal-400">
                            #{entry.shotNumber}
                          </span>
                          <span className="truncate flex-1">{entry.summary}</span>
                        </li>
                      ),
                    )}
                  </ul>
                )}

                {hud.recentSlugSwitches.length > 0 &&
                  (() => {
                    const filteredSwitches = hud.recentSlugSwitches.filter((sw) => {
                      if (slugSwitchFilter === 'lead') {
                        return sw.slugType === SlugType.StandardLead;
                      }
                      if (slugSwitchFilter === 'ink') {
                        return sw.slugType === SlugType.BumperInk;
                      }
                      return true;
                    });

                    return (
                      <div
                        data-testid="recent-slug-switches"
                        className={
                          hud.recentShots.length > 0
                            ? 'mt-1 pt-1 border-t border-slate-800/90'
                            : ''
                        }
                      >
                        <div className="flex items-center justify-between gap-2 text-[9px] font-mono uppercase tracking-wider text-slate-500 pb-0.5">
                          <span>Slug Switches</span>
                          <div className="flex items-center gap-1.5">
                            <div
                              role="group"
                              aria-label="Filter slug switch history"
                              data-testid="slug-switch-filter-group"
                              className="inline-flex items-center rounded bg-slate-900/90 border border-slate-800 p-px"
                            >
                              <button
                                type="button"
                                data-testid="slug-switch-filter-all"
                                aria-pressed={slugSwitchFilter === 'all'}
                                onClick={() => setSlugSwitchFilter('all')}
                                className={`px-1.5 py-px rounded text-[9px] font-mono transition-colors cursor-pointer ${
                                  slugSwitchFilter === 'all'
                                    ? 'bg-slate-700/90 text-slate-100 font-semibold'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                All
                              </button>
                              <button
                                type="button"
                                data-testid="slug-switch-filter-lead"
                                aria-pressed={slugSwitchFilter === 'lead'}
                                onClick={() =>
                                  setSlugSwitchFilter((prev) =>
                                    prev === 'lead' ? 'all' : 'lead',
                                  )
                                }
                                title="Show only Standard Lead switches"
                                className={`px-1.5 py-px rounded text-[9px] font-mono transition-colors cursor-pointer ${
                                  slugSwitchFilter === 'lead'
                                    ? 'bg-amber-500/25 text-amber-200 font-semibold'
                                    : 'text-amber-300/65 hover:text-amber-200'
                                }`}
                              >
                                Lead
                              </button>
                              <button
                                type="button"
                                data-testid="slug-switch-filter-ink"
                                aria-pressed={slugSwitchFilter === 'ink'}
                                onClick={() =>
                                  setSlugSwitchFilter((prev) =>
                                    prev === 'ink' ? 'all' : 'ink',
                                  )
                                }
                                title="Show only Bumper Ink switches"
                                className={`px-1.5 py-px rounded text-[9px] font-mono transition-colors cursor-pointer ${
                                  slugSwitchFilter === 'ink'
                                    ? 'bg-teal-500/25 text-teal-200 font-semibold'
                                    : 'text-teal-300/65 hover:text-teal-200'
                                }`}
                              >
                                Ink
                              </button>
                            </div>
                            <span className="tabular-nums text-slate-500">
                              {slugSwitchFilter === 'all'
                                ? `${hud.recentSlugSwitches.length}/5`
                                : `${filteredSwitches.length}/${hud.recentSlugSwitches.length}`}
                            </span>
                          </div>
                        </div>
                        {filteredSwitches.length === 0 ? (
                          <div
                            data-testid="slug-switch-filter-empty"
                            className="py-0.5 text-[10px] font-mono text-slate-500"
                          >
                            No {slugSwitchFilter === 'ink' ? 'Bumper Ink' : 'Standard Lead'}{' '}
                            switches in recent history
                          </div>
                        ) : (
                          <ul className="divide-y divide-slate-800/60">
                            {filteredSwitches.map((sw, idx) => {
                              const isInk = sw.slugType === SlugType.BumperInk;
                              return (
                                <li
                                  key={sw.id}
                                  data-testid="slug-switch-log-entry"
                                  className={`flex items-center justify-between gap-2 py-0.5 text-[10px] ${
                                    idx === 0 ? 'text-slate-200' : 'text-slate-400/85'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`shrink-0 font-mono text-[9px] uppercase tracking-wider ${
                                        isInk ? 'text-teal-400/90' : 'text-amber-400/90'
                                      }`}
                                    >
                                      SLUG
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isInk
                                          ? 'border border-teal-300 bg-teal-950'
                                          : 'bg-amber-300'
                                      }`}
                                    />
                                    <span
                                      className={`truncate font-medium ${
                                        isInk ? 'text-teal-200/90' : 'text-amber-200/90'
                                      }`}
                                    >
                                      {sw.slugLabel}
                                    </span>
                                  </div>
                                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                                    {sw.timestampLabel}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}
          </div>
        </header>
      )}

      {/* Room Cleared / Failed Contextual Modal */}
      {hud && hud.state !== SessionState.Active && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0d1620] border border-teal-500/35 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-widest text-teal-300">
                Room {hud.roomNumber} · {hud.roomName}
              </span>
              <div className="flex items-center gap-1">
                {[0, 1, 2].map((i) => (
                  <Star
                    key={i}
                    className={`w-5 h-5 ${
                      i < hud.earnedStars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {hud.state === SessionState.Cleared ? (
              <>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-2xl font-extrabold text-emerald-300">
                    {hud.roomNumber === TOTAL_ROOMS ? 'CROWN VAULT CONQUERED!' : 'GOAL REACHED!'}
                  </h2>
                  {hud.overlayState.zeroWasteEligible && (
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/60 text-[10px] font-extrabold tracking-wider uppercase text-amber-200">
                      100% EFFICIENCY
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                  <p className="text-sm text-slate-300">
                    Shots fired: <strong className="text-white">{hud.shotsFired}</strong> · Best
                    single-shot chain:{' '}
                    <strong className="text-amber-300">{hud.maxBanksInSingleShot} banks</strong> ·
                    Scavenged slugs:{' '}
                    <strong className="text-cyan-300">+{hud.scavengedSlugsOnClear}</strong>
                  </p>
                  {hud.roomParTimeSec > 0 && hud.roomElapsedSec <= hud.roomParTimeSec * 0.5 && (
                    <span
                      data-testid="speedy-sniper-badge"
                      title={`Cleared in ${formatSpeedrunTime(hud.roomElapsedSec)} (within 50% of ${formatParTimeShort(hud.roomParTimeSec)} par time)`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-300/60 text-[10px] font-extrabold tracking-wider uppercase text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.22)] shrink-0"
                    >
                      <Timer className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                      <span>Speedy Sniper</span>
                      <span className="font-mono text-[9px] text-cyan-100/90 tabular-nums ml-0.5">
                        {formatSpeedrunTime(hud.roomElapsedSec)}
                      </span>
                    </span>
                  )}
                </div>

                {/* Consecutive Clears Streak Counter */}
                <div
                  data-testid="consecutive-clears-counter"
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border mb-4 ${
                    hud.consecutiveClears >= 5
                      ? 'bg-amber-500/15 border-amber-400/55 text-amber-100'
                      : 'bg-slate-900/90 border-teal-500/30 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                        hud.consecutiveClears >= 5
                          ? 'bg-amber-400/20 border-amber-300/60 text-amber-300'
                          : 'bg-teal-500/15 border-teal-400/40 text-teal-300'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        Consecutive Clears
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {hud.consecutiveClears >= 5
                          ? '5-Room Streak Badge active on header'
                          : `${5 - hud.consecutiveClears} more room${
                              5 - hud.consecutiveClears === 1 ? '' : 's'
                            } without dying for header badge`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      data-testid="consecutive-clears-value"
                      className={`text-lg font-extrabold leading-none tabular-nums ${
                        hud.consecutiveClears >= 5 ? 'text-amber-300' : 'text-teal-300'
                      }`}
                    >
                      {hud.consecutiveClears}
                    </span>
                    <div
                      className="flex items-center gap-1"
                      aria-label={`${Math.min(hud.consecutiveClears, 5)} of 5 rooms toward streak badge`}
                    >
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          className={`w-2.5 h-1.5 rounded-sm transition-colors ${
                            hud.consecutiveClears >= step
                              ? hud.consecutiveClears >= 5
                                ? 'bg-amber-400'
                                : 'bg-teal-400'
                              : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-4 text-xs">
                  <div
                    className={`p-2 rounded-lg border ${
                      hud.objectives.roomCleared
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    <div className="font-bold">Extracted</div>
                    <div className="text-[11px] opacity-80">Reach Goal</div>
                  </div>
                  <div
                    className={`p-2 rounded-lg border ${
                      hud.objectives.bankMaster
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    <div className="font-bold">Bank Master</div>
                    <div className="text-[11px] opacity-80">4+ bank shot</div>
                  </div>
                  <div
                    className={`p-2 rounded-lg border ${
                      hud.objectives.ammoSaver
                        ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    <div className="font-bold">Tactician</div>
                    <div className="text-[11px] opacity-80">Clear or conserve</div>
                  </div>
                </div>

                {/* Scrollable Kill Gallery */}
                <div
                  data-testid="kill-gallery"
                  className="mb-4 rounded-xl bg-slate-900/90 border border-slate-700/80 p-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        <Skull className="w-3.5 h-3.5 text-rose-400" />
                        Kill Gallery
                      </span>
                      {hud.fastReloadEarned && (
                        <span
                          data-testid="kill-gallery-fast-reload-badge"
                          title={`Fast Reload: used an ammo crate within 5s of firing your final magazine shot${hud.fastReloadDeltaSec !== null ? ` (${hud.fastReloadDeltaSec.toFixed(1)}s)` : ''}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 font-mono text-[10px] font-extrabold tracking-tight"
                        >
                          <Zap className="w-3 h-3 text-cyan-300 shrink-0" />
                          Fast Reload
                          {hud.fastReloadDeltaSec !== null && (
                            <span className="text-cyan-300/90 tabular-nums">
                              {hud.fastReloadDeltaSec.toFixed(1)}s
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                      {hud.killGallery.reduce((acc, e) => acc + e.defeatedCount, 0)} defeated ·{' '}
                      {hud.killGallery.reduce((acc, e) => acc + e.totalDamageDealt, 0)} DMG
                    </span>
                  </div>
                  {hud.killGallery.length > 0 ? (
                    <ul className="max-h-[116px] overflow-y-auto pr-1 space-y-1.5">
                      {hud.killGallery.map((entry) => {
                        const iconMeta =
                          entry.archetype === EnemyArchetype.CrownBoss
                            ? {
                                Icon: Crown,
                                box: 'bg-amber-500/15 border-amber-400/50 text-amber-300',
                              }
                            : entry.archetype === EnemyArchetype.FrontShieldKnight
                              ? {
                                  Icon: Shield,
                                  box: 'bg-sky-500/15 border-sky-400/50 text-sky-300',
                                }
                              : entry.archetype === EnemyArchetype.Demolisher
                                ? {
                                    Icon: Flame,
                                    box: 'bg-orange-500/15 border-orange-400/50 text-orange-300',
                                  }
                                : {
                                    Icon: Crosshair,
                                    box: 'bg-rose-500/15 border-rose-400/50 text-rose-300',
                                  };
                        const UnitIcon = iconMeta.Icon;
                        return (
                          <li
                            key={entry.archetype}
                            data-testid="kill-gallery-item"
                            className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg bg-[#091119] border border-slate-800/90"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${iconMeta.box}`}
                                aria-hidden="true"
                              >
                                <UnitIcon className="w-3.5 h-3.5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-100 truncate">
                                  {archetypeLabel(entry.archetype)}
                                </div>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  ×{entry.defeatedCount} defeated
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-mono text-xs font-bold text-amber-300 tabular-nums leading-tight">
                                {entry.totalDamageDealt} DMG
                              </div>
                              <div
                                data-testid="kill-gallery-efficiency"
                                title={`Critical Efficiency: (${entry.totalDamageDealt} DMG / ${entry.totalMaxHp} HP) × 100`}
                                className={`font-mono text-[10px] font-semibold tabular-nums leading-tight ${
                                  entry.criticalEfficiencyPct >= 150
                                    ? 'text-amber-200'
                                    : entry.criticalEfficiencyPct >= 100
                                      ? 'text-emerald-300'
                                      : 'text-cyan-300'
                                }`}
                              >
                                Crit Eff: {entry.criticalEfficiencyPct}%
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="text-[11px] text-slate-500 py-1">
                      No hostiles defeated in this room.
                    </div>
                  )}
                  {(() => {
                    const totalDefeated = hud.killGallery.reduce(
                      (acc, e) => acc + e.defeatedCount,
                      0,
                    );
                    const slugsPerKill =
                      totalDefeated > 0 ? hud.shotsFired / totalDefeated : null;
                    const ratioTone =
                      slugsPerKill === null
                        ? 'text-slate-400'
                        : slugsPerKill <= 1
                          ? 'text-emerald-300'
                          : slugsPerKill <= 2
                            ? 'text-amber-300'
                            : 'text-rose-300';
                    const accuracyPct =
                      hud.shotsFired > 0
                        ? Math.min(100, Math.round((hud.roomEnemyHitShots / hud.shotsFired) * 100))
                        : null;
                    const accuracyBadgeTone =
                      accuracyPct === null
                        ? 'bg-slate-800 border-slate-700 text-slate-400'
                        : accuracyPct >= 75
                          ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                          : accuracyPct >= 45
                            ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                            : 'bg-rose-500/20 border-rose-400/55 text-rose-200';
                    return (
                      <div className="mt-2 pt-2 border-t border-slate-800/90 space-y-1.5">
                        <div
                          data-testid="kill-gallery-slug-efficiency"
                          title="Total slugs consumed versus total enemies defeated in this room"
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-slate-300">
                              Slug Efficiency
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              ({hud.shotsFired} {hud.shotsFired === 1 ? 'slug' : 'slugs'} :{' '}
                              {totalDefeated} {totalDefeated === 1 ? 'kill' : 'kills'})
                            </span>
                          </div>
                          <span
                            className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${ratioTone}`}
                          >
                            {slugsPerKill !== null
                              ? `${slugsPerKill.toFixed(2)} slugs/kill`
                              : '—'}
                          </span>
                        </div>
                        <div
                          data-testid="kill-gallery-accuracy-row"
                          title="Percentage of shots fired in this room that landed a hit on an enemy"
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-slate-300">
                              Per-Room Accuracy
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              ({hud.roomEnemyHitShots}/{hud.shotsFired}{' '}
                              {hud.roomEnemyHitShots === 1 ? 'hit' : 'hits'})
                            </span>
                          </div>
                          <span
                            data-testid="kill-gallery-accuracy-badge"
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-extrabold tabular-nums shrink-0 ${accuracyBadgeTone}`}
                          >
                            {accuracyPct !== null ? `${accuracyPct}%` : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Ricochet Efficiency Trend Chart (Banks vs. Damage across last 5 rooms) */}
                <RicochetEfficiencyChart history={hud.roomEfficiencyHistory} />

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={handleRetry}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    Replay Room
                  </button>
                  {hud.roomNumber < TOTAL_ROOMS ? (
                    <button
                      onClick={handleNextRoom}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
                    >
                      Next Room →
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSelectRoom(1)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
                    >
                      Play Again (Room 1)
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-extrabold text-rose-400 mb-1">
                  {hud.failReason === FailReason.EnemyReachedPlayer
                    ? 'OVERRUN!'
                    : 'OUT OF AMMO'}
                </h2>
                <p className="text-sm text-slate-300 mb-4">
                  {hud.failReason === FailReason.EnemyReachedPlayer
                    ? 'A fast hostile caught your striker! Use WASD to kite and place solidified Lead or Bumper Ink walls to block corridors.'
                    : 'No slugs or floor pickups remain before unlocking the gate. Bank shots off walls to hit the Lock Switch and eliminate enemies for ammo drops.'}
                </p>

                {/* Scrollable Kill Gallery */}
                <div
                  data-testid="kill-gallery"
                  className="mb-4 rounded-xl bg-slate-900/90 border border-slate-700/80 p-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        <Skull className="w-3.5 h-3.5 text-rose-400" />
                        Kill Gallery
                      </span>
                      {hud.fastReloadEarned && (
                        <span
                          data-testid="kill-gallery-fast-reload-badge"
                          title={`Fast Reload: used an ammo crate within 5s of firing your final magazine shot${hud.fastReloadDeltaSec !== null ? ` (${hud.fastReloadDeltaSec.toFixed(1)}s)` : ''}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 font-mono text-[10px] font-extrabold tracking-tight"
                        >
                          <Zap className="w-3 h-3 text-cyan-300 shrink-0" />
                          Fast Reload
                          {hud.fastReloadDeltaSec !== null && (
                            <span className="text-cyan-300/90 tabular-nums">
                              {hud.fastReloadDeltaSec.toFixed(1)}s
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                      {hud.killGallery.reduce((acc, e) => acc + e.defeatedCount, 0)} defeated ·{' '}
                      {hud.killGallery.reduce((acc, e) => acc + e.totalDamageDealt, 0)} DMG
                    </span>
                  </div>
                  {hud.killGallery.length > 0 ? (
                    <ul className="max-h-[116px] overflow-y-auto pr-1 space-y-1.5">
                      {hud.killGallery.map((entry) => {
                        const iconMeta =
                          entry.archetype === EnemyArchetype.CrownBoss
                            ? {
                                Icon: Crown,
                                box: 'bg-amber-500/15 border-amber-400/50 text-amber-300',
                              }
                            : entry.archetype === EnemyArchetype.FrontShieldKnight
                              ? {
                                  Icon: Shield,
                                  box: 'bg-sky-500/15 border-sky-400/50 text-sky-300',
                                }
                              : entry.archetype === EnemyArchetype.Demolisher
                                ? {
                                    Icon: Flame,
                                    box: 'bg-orange-500/15 border-orange-400/50 text-orange-300',
                                  }
                                : {
                                    Icon: Crosshair,
                                    box: 'bg-rose-500/15 border-rose-400/50 text-rose-300',
                                  };
                        const UnitIcon = iconMeta.Icon;
                        return (
                          <li
                            key={entry.archetype}
                            data-testid="kill-gallery-item"
                            className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg bg-[#091119] border border-slate-800/90"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${iconMeta.box}`}
                                aria-hidden="true"
                              >
                                <UnitIcon className="w-3.5 h-3.5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-100 truncate">
                                  {archetypeLabel(entry.archetype)}
                                </div>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  ×{entry.defeatedCount} defeated
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-mono text-xs font-bold text-amber-300 tabular-nums leading-tight">
                                {entry.totalDamageDealt} DMG
                              </div>
                              <div
                                data-testid="kill-gallery-efficiency"
                                title={`Critical Efficiency: (${entry.totalDamageDealt} DMG / ${entry.totalMaxHp} HP) × 100`}
                                className={`font-mono text-[10px] font-semibold tabular-nums leading-tight ${
                                  entry.criticalEfficiencyPct >= 150
                                    ? 'text-amber-200'
                                    : entry.criticalEfficiencyPct >= 100
                                      ? 'text-emerald-300'
                                      : 'text-cyan-300'
                                }`}
                              >
                                Crit Eff: {entry.criticalEfficiencyPct}%
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="text-[11px] text-slate-500 py-1">
                      No hostiles defeated before room end.
                    </div>
                  )}
                  {(() => {
                    const totalDefeated = hud.killGallery.reduce(
                      (acc, e) => acc + e.defeatedCount,
                      0,
                    );
                    const slugsPerKill =
                      totalDefeated > 0 ? hud.shotsFired / totalDefeated : null;
                    const ratioTone =
                      slugsPerKill === null
                        ? 'text-slate-400'
                        : slugsPerKill <= 1
                          ? 'text-emerald-300'
                          : slugsPerKill <= 2
                            ? 'text-amber-300'
                            : 'text-rose-300';
                    const accuracyPct =
                      hud.shotsFired > 0
                        ? Math.min(100, Math.round((hud.roomEnemyHitShots / hud.shotsFired) * 100))
                        : null;
                    const accuracyBadgeTone =
                      accuracyPct === null
                        ? 'bg-slate-800 border-slate-700 text-slate-400'
                        : accuracyPct >= 75
                          ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                          : accuracyPct >= 45
                            ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                            : 'bg-rose-500/20 border-rose-400/55 text-rose-200';
                    return (
                      <div className="mt-2 pt-2 border-t border-slate-800/90 space-y-1.5">
                        <div
                          data-testid="kill-gallery-slug-efficiency"
                          title="Total slugs consumed versus total enemies defeated in this room"
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-slate-300">
                              Slug Efficiency
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              ({hud.shotsFired} {hud.shotsFired === 1 ? 'slug' : 'slugs'} :{' '}
                              {totalDefeated} {totalDefeated === 1 ? 'kill' : 'kills'})
                            </span>
                          </div>
                          <span
                            className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${ratioTone}`}
                          >
                            {slugsPerKill !== null
                              ? `${slugsPerKill.toFixed(2)} slugs/kill`
                              : '—'}
                          </span>
                        </div>
                        <div
                          data-testid="kill-gallery-accuracy-row"
                          title="Percentage of shots fired in this room that landed a hit on an enemy"
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-slate-300">
                              Per-Room Accuracy
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              ({hud.roomEnemyHitShots}/{hud.shotsFired}{' '}
                              {hud.roomEnemyHitShots === 1 ? 'hit' : 'hits'})
                            </span>
                          </div>
                          <span
                            data-testid="kill-gallery-accuracy-badge"
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-extrabold tabular-nums shrink-0 ${accuracyBadgeTone}`}
                          >
                            {accuracyPct !== null ? `${accuracyPct}%` : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Ricochet Efficiency Trend Chart (Banks vs. Damage across last 5 rooms) */}
                <RicochetEfficiencyChart history={hud.roomEfficiencyHistory} />

                <button
                  onClick={handleRetry}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
                >
                  Retry Room {hud.roomNumber}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Room Picker Drawer (Opens above Bottom Dock) */}
      {roomDrawerOpen && hud && (
        <div className="absolute bottom-32 left-1/2 -translate-x-1/2 z-20 w-[min(680px,94vw)] max-h-[55vh] overflow-y-auto rounded-2xl bg-[#0c141d] border border-teal-500/35 p-4 shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-widest text-teal-300">
              Select Arena Room (1–{TOTAL_ROOMS})
            </h3>
            <button
              onClick={() => setRoomDrawerOpen(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_ROOMS.map((room) => {
              const active = room.roomNumber === hud.roomNumber;
              return (
                <button
                  key={room.roomNumber}
                  onClick={() => handleSelectRoom(room.roomNumber)}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-500/20 border-teal-400 text-white'
                      : 'bg-slate-900/90 border-slate-700/80 hover:border-teal-500/50 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">
                      {room.roomNumber}. {room.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Ch {room.chapter}: {room.chapterName} · {room.ammoBudget} slugs ·{' '}
                      {room.switches.length} switch{room.switches.length > 1 ? 'es' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    {room.boostStrips.length > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-500/20 text-amber-300">
                        Boost
                      </span>
                    )}
                    {room.pocketPortals.length > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-cyan-500/20 text-cyan-300">
                        Portal
                      </span>
                    )}
                    {room.isBossRoom && (
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-yellow-500/25 text-yellow-300 font-bold">
                        BOSS
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tactical Lab & Feature Switchboard Drawer (Hotkey F1) */}
      {hud && (
        <FeatureSwitchboard
          open={switchboardOpen}
          config={hud.expansionConfig}
          bestRecipe={hud.bestRecipe}
          styleGrade={hud.overlayState.styleGrade}
          totalStyleScore={hud.overlayState.totalStyleScore}
          bestChain={hud.bestChainMultiplier}
          hasRecordedReplayShot={hud.overlayState.slowMoReplay.hasRecordedShot}
          slowMoReplayActive={hud.overlayState.slowMoReplay.active}
          lastReplaySummary={
            hud.overlayState.slowMoReplay.hasRecordedShot
              ? `Shot #${hud.overlayState.slowMoReplay.shotNumber} · ${hud.overlayState.slowMoReplay.bankCount} Bank${hud.overlayState.slowMoReplay.bankCount === 1 ? '' : 's'}${
                  hud.overlayState.slowMoReplay.vertexAnglesDeg.length > 0
                    ? ` · Angles: ${hud.overlayState.slowMoReplay.vertexAnglesDeg
                        .map((a) => `${a.toFixed(1)}°`)
                        .join(' → ')}`
                    : ''
                }`
              : null
          }
          recordedTrajectoryPathCount={hud.recordedTrajectoryPathCount}
          recordedPingAnalyticsCount={hud.pingAnalyticsHistory.length}
          ammoExhaustionHotspotCount={hud.ammoExhaustionHotspotCount}
          damageHeatmapSampleCount={hud.damageHeatmapSampleCount}
          ricochetHistoryCount={hud.ricochetHistoryCount}
          onClose={() => setSwitchboardOpen(false)}
          onUpdateConfig={handleUpdateExpansionConfig}
          onTriggerAction={handleTriggerExpansionAction}
        />
      )}

      {/* Tactical Room Bookmark Slot Drawer (Opens above Bottom Dock) */}
      {bookmarkDrawerOpen && hud && (
        <div
          data-testid="bookmark-slot-panel"
          role="dialog"
          aria-label="Tactical Layout Bookmark Slot"
          className="absolute bottom-32 left-1/2 -translate-x-1/2 z-20 w-[min(480px,94vw)] rounded-2xl bg-[#0c141d] border border-amber-400/40 p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-amber-300" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-amber-200">
                Tactical Layout Bookmark
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setBookmarkDrawerOpen(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <p className="text-xs text-slate-300 mb-3">
            Save the current room state—player position, enemies, solidified barriers, painted
            bumpers, ammo, and Tactical Lab settings—to local browser storage for later attempts.
          </p>

          <button
            type="button"
            onClick={handleSaveBookmark}
            data-testid="save-bookmark-btn"
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors cursor-pointer mb-3"
          >
            <Bookmark className="w-3.5 h-3.5 fill-slate-950" />
            <span>
              {savedBookmark ? 'Overwrite Saved Bookmark Slot' : 'Bookmark Current Room & Config'}
            </span>
          </button>

          {bookmarkFeedback && (
            <div
              data-testid="bookmark-feedback"
              className="mb-3 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/45 text-[11px] font-semibold text-emerald-200 text-center"
            >
              {bookmarkFeedback}
            </div>
          )}

          {savedBookmark ? (
            <div
              data-testid="saved-bookmark-card"
              className="rounded-xl bg-slate-900/95 border border-slate-700/80 p-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    Room {savedBookmark.roomNumber} · {savedBookmark.roomName}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    Saved {new Date(savedBookmark.savedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                    · {DIFFICULTY_PROFILES[savedBookmark.expansionConfig.difficulty].label} Mode
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-300 shrink-0 tabular-nums">
                  {formatSpeedrunTime(savedBookmark.roomElapsedSec)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-300 tabular-nums">
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                  Slugs: {savedBookmark.standardLeadCount}L / {savedBookmark.bumperInkCount}I
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                  Hostiles: {savedBookmark.enemies.filter((e) => e.hp > 0).length}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                  Barriers: {savedBookmark.solidifiedSlugs.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                  Bumpers: {savedBookmark.paintedBumpers.length}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleLoadBookmark}
                  data-testid="load-bookmark-btn"
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Load Bookmarked Layout</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearBookmark}
                  data-testid="clear-bookmark-btn"
                  title="Clear saved bookmark slot"
                  aria-label="Clear saved bookmark slot"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-400/50 text-slate-300 hover:text-rose-200 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-900/70 border border-dashed border-slate-700/90 p-3 text-center text-[11px] text-slate-400">
              No bookmarked layout saved yet. Click above to store this room&apos;s exact tactical
              setup in your browser.
            </div>
          )}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      {hud && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[96vw]">
          {!dockOpen && (
            <div
              role="tooltip"
              aria-label="Keyboard shortcuts"
              className="mb-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl bg-[#0b1219]/92 border border-teal-500/30 shadow-lg text-[11px] text-slate-300"
            >
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-emerald-300">
                  WASD
                </kbd>
                Move
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-amber-300">
                  R
                </kbd>
                Reset
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-cyan-300">
                  Space
                </kbd>
                Freeze
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-amber-300">
                  F
                </kbd>
                2× Fast
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-teal-300">
                  1/2
                </kbd>
                Slugs
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-sky-300">
                  Right-Click
                </kbd>
                Ping
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-purple-300">
                  C/X
                </kbd>
                Snap
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono text-[10px] font-bold text-teal-300">
                  F1
                </kbd>
                Lab
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] font-bold text-slate-200">
                  H
                </kbd>
                Controls
              </span>
            </div>
          )}

          <button
            onClick={() => {
              setDockOpen((v) => !v);
              if (dockOpen) {
                setRoomDrawerOpen(false);
                setSwitchboardOpen(false);
                setBookmarkDrawerOpen(false);
              }
            }}
            className="mb-1 flex items-center gap-1 px-3 py-0.5 rounded-t-lg bg-[#0c141d]/95 border border-b-0 border-teal-500/30 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show Controls
              </>
            )}
          </button>

          {dockOpen && (
            <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#0b1219]/95 border border-teal-500/30 shadow-2xl">
              {/* Slug Type Selector */}
              <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-700/80">
                <button
                  onClick={() => handleSelectSlug(SlugType.StandardLead)}
                  disabled={hud.standardLeadCount <= 0}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                    hud.activeSlugType === SlugType.StandardLead
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                      : 'text-slate-300 hover:bg-slate-800 border border-transparent'
                  }`}
                  title="Standard Lead (1): High-impact ricochet; solidifies into a defensive barricade you can shoot again for 4-DMG shrapnel"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  <span>Lead</span>
                  <span className="tabular-nums text-amber-300">
                    {hud.standardLeadCount}
                  </span>
                </button>
                <button
                  onClick={() => handleSelectSlug(SlugType.BumperInk)}
                  disabled={hud.bumperInkCount <= 0}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                    hud.activeSlugType === SlugType.BumperInk
                      ? 'bg-teal-500/25 text-teal-200 border border-teal-400/50'
                      : 'text-slate-300 hover:bg-slate-800 border border-transparent'
                  }`}
                  title="Bumper Ink (2): Paints a bumper on 1st wall hit & solidifies into a bouncy kinetic rail (+1 bonus bank)"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                  <span>Ink</span>
                  <span className="tabular-nums text-teal-300">
                    {hud.bumperInkCount}
                  </span>
                </button>
              </div>

              {/* Dedicated Visual Circular Slug Inventory Section */}
              <SlugInventoryStrip
                standardLeadCount={hud.standardLeadCount}
                bumperInkCount={hud.bumperInkCount}
                maxMagazine={hud.maxMagazine}
                activeSlugType={hud.activeSlugType}
                onSelectSlug={handleSelectSlug}
              />

              {/* Room Navigation */}
              <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-700/80">
                <button
                  onClick={() =>
                    handleSelectRoom(hud.roomNumber > 1 ? hud.roomNumber - 1 : TOTAL_ROOMS)
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  title="Previous Room"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setSwitchboardOpen(false);
                    setBookmarkDrawerOpen(false);
                    setRoomDrawerOpen((v) => !v);
                  }}
                  className="px-2.5 py-1 rounded-lg hover:bg-slate-800 text-xs font-bold text-slate-100 cursor-pointer"
                >
                  Room {hud.roomNumber}/{TOTAL_ROOMS}
                </button>
                <button
                  onClick={() =>
                    handleSelectRoom(hud.roomNumber < TOTAL_ROOMS ? hud.roomNumber + 1 : 1)
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  title="Next Room"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Actions: Reset, Freeze, Fast Forward (Hold F), Audio */}
              <div className="flex items-center gap-1">
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  title="Restart Room (R)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  onClick={handleTogglePause}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    hud.enemiesPaused
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Pause / Resume Enemy Movement (Space)"
                >
                  {hud.enemiesPaused ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {hud.enemiesPaused ? 'Resume' : 'Freeze'}
                  </span>
                </button>

                <button
                  onPointerDown={() => handleFastForward(true)}
                  onPointerUp={() => handleFastForward(false)}
                  onPointerLeave={() => handleFastForward(false)}
                  onPointerCancel={() => handleFastForward(false)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer select-none ${
                    hud.fastForwardActive
                      ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Hold to speed up enemy movement by 2× (Key F)"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">2× Fast</span>
                </button>

                <button
                  onClick={hud.hasQuickSnapshot ? handleToggleSnapshot : handleCaptureSnapshot}
                  data-testid="quick-snapshot-btn"
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    hud.quickSnapshotVisible
                      ? 'bg-purple-500/25 border-purple-400/70 text-purple-200'
                      : hud.hasQuickSnapshot
                        ? 'bg-purple-500/10 border-purple-500/40 text-purple-200 hover:bg-purple-500/20'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Quick Snapshot Compare (C capture · X toggle overlay · Shift+X clear)"
                >
                  <Camera className="w-3.5 h-3.5 text-purple-300" />
                  <span className="hidden sm:inline">Snap</span>
                </button>

                <button
                  onClick={() => {
                    setRoomDrawerOpen(false);
                    setSwitchboardOpen(false);
                    setBookmarkDrawerOpen((v) => !v);
                  }}
                  data-testid="bookmark-drawer-btn"
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    bookmarkDrawerOpen
                      ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                      : savedBookmark
                        ? 'bg-amber-500/12 border-amber-400/45 text-amber-200 hover:bg-amber-500/20'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title={
                    savedBookmark
                      ? `Tactical Bookmark Slot (Room ${savedBookmark.roomNumber} saved)`
                      : 'Save or Load Bookmarked Room Layout (Local Storage)'
                  }
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 text-amber-300 ${
                      savedBookmark ? 'fill-amber-300' : ''
                    }`}
                  />
                  <span className="hidden sm:inline">Bookmark</span>
                </button>

                <button
                  onClick={() => {
                    setRoomDrawerOpen(false);
                    setBookmarkDrawerOpen(false);
                    setSwitchboardOpen((v) => !v);
                  }}
                  data-testid="tactical-lab-btn"
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    switchboardOpen
                      ? 'bg-teal-500/25 border-teal-400/70 text-teal-200'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Open Tactical Lab & 75-Feature Switchboard (F1)"
                >
                  <Wrench className="w-3.5 h-3.5 text-teal-300" />
                  <span className="hidden sm:inline">Lab</span>
                </button>
              </div>

              {/* Individual Music & SFX Volume + Toggle Mix Controls */}
              <AudioMixControls mix={audioMix} onUpdateMix={handleUpdateAudioMix} />

              {/* Compact Alive Enemy Legend */}
              {hud.aliveEnemies.length > 0 && (
                <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-slate-700/80 text-[11px] text-slate-300">
                  {hud.aliveEnemies.slice(0, 3).map((e) => (
                    <span
                      key={e.id}
                      className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700/80 tabular-nums"
                    >
                      {archetypeLabel(e.archetype)} {e.hp}/{e.maxHp}
                    </span>
                  ))}
                  {hud.aliveEnemies.length > 3 && (
                    <span className="text-slate-400">+{hud.aliveEnemies.length - 3}</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
