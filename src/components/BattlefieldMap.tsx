import React from 'react';
import { BattleEffects, GatherEffects } from '../GameAnimations';
import type { BattleFrame, Game, GameEvent, Player, Territory, Unit } from '../types';
import { ArmyFormation, ArmySymbols } from './ArmyFormation';
import { MapNavigation } from './MapNavigation';
import { useMapNavigation } from '../useMapNavigation';
import '../map-navigation.css';

const PHASE_INFO: Record<string, [string, string]> = {
  roll: ['Roll for initiative', 'Commanders roll one at a time. Tied results are rerolled.'],
  capital: [
    'Choose your capital',
    'Select one of your four territories (45s). Rival picks stay concealed until Round 1.',
  ],
  lobby: ['Assemble your commanders', 'Create a private room. Divide the continent. Write your own campaign.'],
  draft: ['Divide the continent', 'Repeating dice order. Claim one territory on your turn, up to four each.'],
  plan: ['Make your next move', 'Select an army, then an adjacent territory. Artillery defaults to Bombard.'],
  simulate: [
    'The battlefield is revealed',
    'Orders resolve together with the full map revealed. Pause or scrub any step.',
  ],
  gather: ['Rebuild. Replenish. Prepare.', 'Income collected. Lock in when ready. Recruit, split, merge, and allocate rations.'],
  finished: ['The campaign has ended', 'Victory Points (Territories + 2 × Capitals) decide the victor.'],
};

function formationSlot(centerX: number, centerY: number, slot: number, total: number) {
  const columns = Math.min(3, Math.max(1, total));
  return { x: centerX + (slot % 3 - (columns - 1) / 2) * 27,
    y: centerY + (total > 3 ? -7 : 5) + Math.floor(slot / 3) * 29 };
}

export function BattlefieldMap({
  game,
  me,
  player,
  phase,
  locked,
  selected,
  army,
  unit,
  mode,
  now,
  phaseStarted,
  reducedMotion,
  simulationProgress,
  frameIndex,
  frame,
  frameT,
  beforeFrame,
  displayUnits,
  displayTerritories,
  visibleEvents,
  frameEvents,
  currentEvent,
  scrubPaused,
  draftTurnPlayer,
  isMyDraftTurn,
  draftPickNumber,
  onTogglePause,
  onStepFrame,
  onSelectFrame,
  onToggleReducedMotion,
  onClickTerritory,
  onSelectArmy,
}: {
  game: Game;
  me?: Player;
  player: string;
  phase: string;
  locked: boolean;
  selected: number | null;
  army: string;
  unit?: Unit;
  mode: string;
  now: number;
  phaseStarted: number;
  reducedMotion: boolean;
  simulationProgress: number;
  frameIndex: number;
  frame?: BattleFrame;
  frameT: number;
  beforeFrame?: BattleFrame;
  displayUnits: Unit[];
  displayTerritories: Territory[];
  visibleEvents: GameEvent[];
  frameEvents: GameEvent[];
  currentEvent?: GameEvent;
  scrubPaused: boolean;
  draftTurnPlayer?: Player;
  isMyDraftTurn: boolean;
  draftPickNumber: number;
  onTogglePause: () => void;
  onStepFrame: (delta: number) => void;
  onSelectFrame: (idx: number) => void;
  onToggleReducedMotion: (v: boolean) => void;
  onClickTerritory: (t: Territory) => void;
  onSelectArmy: (tId: number, u: Unit) => void;
}) {
  const navigation = useMapNavigation(game.mapSeed);
  const camera = navigation.camera;
  const totalFrames = Math.max(1, game.timeline?.length || 1);
  // While paused at settled end-of-frame (frameT >= 1), render settled units inside their destination tile row.
  const settled = phase === 'simulate' && scrubPaused && frameT >= 1;
  const movingUnits = settled ? [] : displayUnits.filter(u => u.moving);

  // Precompute stable stationary slot indices per territory from beforeFrame during simulate
  // so surviving stacks never snap horizontally if another stack in the sector is destroyed.
  const slotMap = new Map<string, { slot: number; total: number }>();
  if (phase === 'simulate' && beforeFrame && !settled) {
    const byTile = new Map<number, string[]>();
    for (const u of beforeFrame.units) {
      const next = frame?.units.find(v => v.id === u.id);
      if (next && next.territory !== u.territory) continue;
      const list = byTile.get(u.territory) || [];
      list.push(u.id);
      byTile.set(u.territory, list);
    }
    for (const u of displayUnits) {
      if (u.moving) continue;
      const list = byTile.get(u.territory) || [];
      if (!list.includes(u.id)) {
        list.push(u.id);
        byTile.set(u.territory, list);
      }
    }
    for (const ids of byTile.values()) {
      ids.forEach((id, idx) => slotMap.set(id, { slot: idx, total: ids.length }));
    }
  }

  const renderBadge = (u: Unit, tx: number, ty: number) => {
    const entrenched = (phase === 'plan' || (phase === 'simulate' && !frame?.label.startsWith('Retreats'))) && game.orders[u.id]?.kind === 'defend';
    const old = beforeFrame?.units.find(v => v.id === u.id);
    const damaged = phase === 'simulate' && Boolean(old && (u.health < old.health || u.count < old.count)) && frameT >= .62 && frameT < .9;
    const firing = phase === 'simulate' && (
      (frame?.label.startsWith('Bombardment') && game.orders[u.id]?.kind === 'bombard') ||
      frameEvents.some(e => e.kind === 'battle' && (e.to === u.territory || e.from === u.territory)));
    const owner = game.players.find(p => p.id === u.owner);
    const select = () => onSelectArmy(u.territory, u);
    return <g key={u.id} transform={`translate(${tx},${ty}) scale(.72)`} className={'formation-marker ' + (army === u.id ? 'chosen ' : '') + (entrenched ? 'entrenched' : '')}
      role="button" tabIndex={0} aria-label={`${owner?.name || 'Commander'} ${u.type}, ${u.count} troops, ${Math.round(u.health)} percent health`}
      aria-pressed={army === u.id} aria-haspopup="dialog" data-unit-id={u.id}
      onClick={e => { e.stopPropagation(); select(); }}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); select(); } }}>
      <title>{u.type} ×{u.count} · {Math.round(u.health)}% health · Click to inspect</title>
      <rect className="formation-hitbox" x="-18" y="-12" width="36" height="40" rx="8" />
      <ellipse className="formation-selection" cy="17" rx="18" ry="10" />
      <ArmyFormation unit={u} color={owner?.color || '#97ab78'} moving={Boolean(u.moving)} firing={firing}
        damaged={damaged} t={frameT} reduced={reducedMotion} paused={scrubPaused} />
      <g className="formation-counter" transform="translate(0 -9)">
        <rect x="-14" y="-7" width="28" height="13" rx="4" fill={owner?.color || '#52664d'} />
        <text textAnchor="middle" y="3">{u.count}</text>
      </g>
      {entrenched && <path className="entrench-shield" d="M13-11l3 1v3c0 2-1.5 3-3 4-1.5-1-3-2-3-4v-3z" />}
      <rect className="formation-health-track" x="-13" y="27" width="26" height="2.5" rx="1.2" />
      <rect className="formation-health-fill" x="-13" y="27" width={26 * u.health / 100} height="2.5" rx="1.2" fill={u.health < 35 ? '#ec9879' : '#d9e3b1'} />
    </g>;
  };

  return (
    <main className="battlefield">
      <div className="map-top">
        <div>
          <span className="eyebrow">THEATER OF OPERATIONS</span>
          <h2>The divided continent</h2>
        </div>
        {phase === 'draft' && draftTurnPlayer ? (
          <span
            className={'draft-map-badge ' + (isMyDraftTurn ? 'my-turn' : '')}
            style={{ '--turn-color': draftTurnPlayer.color } as React.CSSProperties}
          >
            <i />
            {isMyDraftTurn
              ? `YOUR PICK (${draftPickNumber}/4) — CLICK AN UNCLAIMED SECTOR`
              : `WAITING FOR ${draftTurnPlayer.name.toUpperCase()} (${draftPickNumber}/4)`}
          </span>
        ) : (
          <span className="map-badge" title={game.mapSeed ? `Map seed: ${game.mapSeed}` : undefined}>
            {game.territories.length} TILES · {game.territories.filter(t => !t.terrain).length} TERRITORIES / {game.mapSeed ? `MAP ${game.mapSeed.slice(0, 8).toUpperCase()}` : 'ALPHA MAP'}
          </span>
        )}
      </div>

      <div className="map-wrap">
        {phase === 'simulate' && (
          <div className="simulation-status" role="status" aria-live="polite">
            <div className="simulation-heading">
              <span className={'spinner ' + (scrubPaused ? 'paused' : '')} aria-hidden="true" />
              <strong>{scrubPaused ? 'Battle playback (paused)' : 'Battle playback'}</strong>
              <span>{Math.round(simulationProgress * 100)}%</span>
            </div>
            <div
              className="simulation-progress"
              role="progressbar"
              aria-label="Battle playback progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(simulationProgress * 100)}
            >
              <i style={{ width: `${simulationProgress * 100}%` }} />
            </div>
            <p>
              {frame?.label
                ? frameT < 0.62
                  ? frame.label.replace(' resolved', '').replace('complete', 'in progress')
                  : frame.label
                : 'Preparing battlefield playback…'}
            </p>
            <div className="scrubber-row">
              <div className="scrubber-controls" role="group" aria-label="Simulation step controls">
                <button
                  type="button"
                  className="scrubber-btn"
                  disabled={frameIndex <= 0}
                  onClick={() => onStepFrame(-1)}
                  aria-label="Previous step"
                >
                  ◀
                </button>
                <button type="button" className="scrubber-btn primary-scrub" onClick={onTogglePause}>
                  {scrubPaused ? '▶ Play' : '❚❚ Pause'}
                </button>
                <button
                  type="button"
                  className="scrubber-btn"
                  disabled={frameIndex >= totalFrames - 1}
                  onClick={() => onStepFrame(1)}
                  aria-label="Next step"
                >
                  ▶
                </button>
              </div>
              <div className="scrubber-steps">
                {Array.from({ length: totalFrames }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={'step-pill ' + (idx === frameIndex ? 'active' : '')}
                    onClick={() => onSelectFrame(idx)}
                    title={game.timeline?.[idx]?.label || `Step ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>
            <div className="scrubber-meta">
              <small>
                Step {frameIndex + 1}/{totalFrames} · {visibleEvents.length}/{game.events.length} dispatches
              </small>
              <label className="battle-motion-settings">
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={e => onToggleReducedMotion(e.target.checked)}
                />
                Reduced motion
              </label>
            </div>
          </div>
        )}

        <div className="map-viewport">
        <svg
          ref={navigation.svg}
          {...navigation.handlers}
          tabIndex={0}
          aria-describedby="map-navigation-help"
          data-map-zoom={camera.zoom.toFixed(3)}
          data-map-x={camera.x.toFixed(2)}
          data-map-y={camera.y.toFixed(2)}
          style={{ '--map-label-scale': 1 / Math.sqrt(camera.zoom) } as React.CSSProperties}
          className={'map navigable-map ' + (navigation.dragging ? 'is-panning ' : '') + (phase === 'simulate' ? 'simulating' : '') + (reducedMotion ? ' motion-reduced' : '')}
          viewBox="0 0 880 640"
          role="img"
          aria-label="Interactive territory map"
        >
          <g className="map-world" transform={`translate(${-camera.x * camera.zoom} ${-camera.y * camera.zoom}) scale(${camera.zoom})`}>
          <ArmySymbols />
          <defs>
            <pattern id="water-terrain" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="22" height="18" fill="#527f88" /><path d="M0 7q5-4 11 0t11 0M-11 15q5-4 11 0t11 0t11 0" fill="none" stroke="#9ec5c4" strokeWidth="1" opacity=".5" /></pattern>
            <pattern id="mountain-terrain" width="26" height="24" patternUnits="userSpaceOnUse"><rect width="26" height="24" fill="#787565" /><path d="M1 21L13 3l12 18z" fill="#a6a08a" stroke="#57594d" /><path d="M13 3l-4 7 4-2 4 2z" fill="#ded9bc" /></pattern>
            <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0H0V24" fill="none" stroke="#a9ab95" strokeWidth=".4" opacity=".3" />
            </pattern>
            <pattern id="fog" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <rect width="8" height="8" fill="#444d44" />
              <path d="M0 0V8" stroke="#536052" strokeWidth="1" />
            </pattern>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 0L10 5L0 10z" fill="#f9d189" />
            </marker>
          </defs>

          <rect width="880" height="640" fill="url(#grid)" />
          <text x="25" y="325" className="sea-label" transform="rotate(-90 25 325)">
            WESTERN REACH
          </text>
          <text x="840" y="260" className="sea-label" transform="rotate(90 840 260)">
            THE PALE SEA
          </text>

          {displayTerritories.map(t => {
            const owner = game.players.find(p => p.id === t.owner);
            const visible = t.visible;
            const targetable =
              phase === 'plan' && !locked && !t.terrain && Boolean(unit) && (mode === 'bombard' ? game.territories[unit!.territory]?.neighbors : (game.territories[unit!.territory]?.movementNeighbors ?? game.territories[unit!.territory]?.neighbors))?.includes(t.id);
            const claimable = isMyDraftTurn && !t.owner && !t.terrain;
            const stationaryHere = displayUnits.filter(u => (settled || !u.moving) && u.territory === t.id);
            const hasCapital = Boolean(t.isCapital) || game.players.some(p => p.capital === t.id);

            return (
              <g
                key={t.id}
                role="button"
                tabIndex={0}
                aria-label={`${t.name}, ${t.terrain || `${t.resource} ${t.yield}`}${visible ? '' : ', fog of war'}`}
                onClick={() => onClickTerritory(t)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClickTerritory(t);
                  }
                }}
                className={
                  'territory ' +
                  (!visible ? 'fogged ' : '') +
                  (selected === t.id ? 'selected ' : '') +
                  (targetable ? 'targetable ' : '') +
                  (claimable ? 'claimable' : '')
                }
              >
                <polygon
                  points={t.points}
                  fill={t.terrain === 'water' ? 'url(#water-terrain)' : t.terrain === 'mountain' ? 'url(#mountain-terrain)' : visible ? owner?.color || '#aaa98a' : 'url(#fog)'}
                  fillOpacity={t.terrain ? 1 : visible ? 0.58 : 0.92}
                />
                {hasCapital && visible && (
                  <text x={t.x} y={t.y - 37} className="capital-marker">
                    ★ CAPITAL
                  </text>
                )}
                <text x={t.x} y={t.terrain ? t.y + 3 : t.y - 25} className={t.terrain ? "geo-label" : "territory-name compact-name"}>
                  {t.terrain ? (t.terrain === 'water' ? '≈ WATER' : '▲ PASS') : t.name}
                </text>
                {!t.terrain && <text x={t.x} y={t.y - 16} className={'production ' + (!visible ? 'fogged-yield' : '')}>
                  {t.resource === 'food' ? '♧' : '⬡'} {t.yield}
                </text>}
                {stationaryHere.map((u, i) => {
                  const stable = slotMap.get(u.id);
                  const slot = stable ? stable.slot : i;
                  const count = stable ? stable.total : stationaryHere.length;
                  const cx = settled ? t.x : (u.motionX ?? t.x);
                  const cy = settled ? t.y : (u.motionY ?? t.y);
                  const pos = formationSlot(cx, cy, slot, count);
                  return renderBadge(u, pos.x, pos.y);
                })}
              </g>
            );
          })}

          <g className="crossing-routes" pointerEvents="none">
            {(game.crossings || []).map(c => {
              const a = game.territories[c.from], b = game.territories[c.to], geo = game.territories[c.geo];
              if (!a || !b || !geo || (phase === 'simulate' && c.readyRound > game.round && (frameIndex < (game.timeline?.length || 1) - 1 || frameT < .62))) return null;
              const open = c.readyRound <= game.round;
              return <g key={c.geo + ':' + c.from + ':' + c.to} className={open ? 'crossing-open' : 'crossing-building'}>
                <path d={`M${a.x},${a.y} L${geo.x},${geo.y} L${b.x},${b.y}`} fill="none" stroke="#22382c" strokeWidth="6" strokeDasharray={open ? undefined : '6 5'} opacity=".8" />
                <path d={`M${a.x},${a.y} L${geo.x},${geo.y} L${b.x},${b.y}`} fill="none" stroke={open ? '#edce86' : '#ded7b8'} strokeWidth="2" strokeDasharray={open ? undefined : '6 5'} />
                <text x={geo.x} y={geo.y - 10} className="crossing-label">{c.kind.toUpperCase()}{open ? '' : ` · R${c.readyRound}`}</text>
              </g>;
            })}
          </g>
          {movingUnits.length > 0 && (
            <g className="moving-armies">
              {movingUnits.map((u, idx) => {
                const tile = game.territories[u.territory];
                if (!tile) return null;
                const dest = u.destTerritory ?? u.territory;
                const sameDestGroup = movingUnits.filter(v => (v.destTerritory ?? v.territory) === dest);
                const groupSlot = sameDestGroup.findIndex(v => v.id === u.id);
                const slot = groupSlot >= 0 ? groupSlot : idx;
                const pos = formationSlot(u.motionX ?? tile.x, u.motionY ?? tile.y, slot, sameDestGroup.length);
                return renderBadge(u, pos.x, pos.y);
              })}
            </g>
          )}

          {(phase === 'plan' || (phase === 'simulate' && frameIndex === 0)) &&
            Object.values(game.orders).map(o => {
              const u = displayUnits.find(v => v.id === o.unit);
              if (!u || o.kind === 'defend' || u.territory === o.target) return null;
              const a = game.territories[u.territory];
              const build = game.buildPlans?.find(p => p.unit === o.unit);
              const b = game.territories[build?.to ?? o.target];
              const via = o.kind === 'move' ? game.crossings?.filter(c => c.readyRound <= game.round).find(c => (c.from === u.territory && c.to === o.target) || (c.to === u.territory && c.from === o.target)) : undefined;
              const waypoint = build ? game.territories[build.geo] : via ? game.territories[via.geo] : undefined;
              if (!a || !b) return null;
              return (
                <path
                  className="order-line"
                  key={o.unit}
                  d={waypoint ? `M${a.x} ${a.y} L${waypoint.x} ${waypoint.y} L${b.x} ${b.y}` : `M${a.x} ${a.y} Q${(a.x + b.x) / 2 + 15} ${(a.y + b.y) / 2 - 25} ${b.x} ${b.y}`}
                  markerEnd="url(#arrow)"
                  strokeDasharray={o.kind === 'bombard' ? '3 8' : '8 5'}
                />
              );
            })}

          {phase === 'simulate' &&
            frameEvents
              .filter(e => e.from !== e.to)
              .map((e, i) => {
                const a = game.territories[e.from];
                const b = game.territories[e.to];
                if (!a || !b) return null;
                return (
                  <path key={i} className="event-line" d={`M${a.x} ${a.y}L${b.x} ${b.y}`} markerEnd="url(#arrow)" />
                );
              })}

          {phase === 'simulate' && currentEvent && game.territories[currentEvent.to] && (
            <circle
              className="battle-focus"
              cx={game.territories[currentEvent.to].x}
              cy={game.territories[currentEvent.to].y}
              r="35"
            />
          )}

          {phase === 'simulate' && beforeFrame && frame && (
            <BattleEffects
              orders={game.orders}
              before={beforeFrame}
              after={frame}
              t={frameT}
              tiles={game.territories}
              reduced={reducedMotion}
              paused={scrubPaused}
            />
          )}

          {phase === 'gather' && me && (
            <GatherEffects
              tiles={game.territories}
              capital={me.capital}
              player={player}
              elapsed={(now - phaseStarted) / 1000}
              reduced={reducedMotion}
            />
          )}

          <g transform="translate(770 570)" className="compass">
            <path d="M0-30L8 0 0 28-8 0zM-24 0H24" />
            <text y="-38">N</text>
          </g>
          <text x="85" y="595" className="map-caption">
            IRON TABLE CARTOGRAPHIC OFFICE — {game.mapSeed ? `SURVEY ${game.mapSeed.toUpperCase()}` : 'SECTOR SURVEY 01'}
          </text>
          </g>
        </svg>
        <MapNavigation camera={camera} territories={displayTerritories} players={game.players}
          onZoom={navigation.zoomBy} onFit={navigation.reset} onCenter={navigation.centerOn} />
        <p id="map-navigation-help" className="map-navigation-help">Drag to pan · Scroll or pinch to zoom · + / − · 0 to fit</p>
        </div>
      </div>

      <div className="map-footer">
        <span>
          <i style={{ background: me?.color }} /> Your territories
        </span>
        <span>
          <i className="fog-key" /> Fog of war (yields visible)
        </span>
        <span className="map-tip">
          {unit && phase === 'plan' && !locked
            ? mode === 'bombard'
              ? `Select an adjacent target to bombard with ${unit.type}`
              : `Select an adjacent target to move ${unit.type}`
            : 'Click a formation for details & commands'}
        </span>
      </div>

      <div className="phase-banner">
        <span className="phase-symbol">{phase === 'simulate' ? '⚔' : phase === 'gather' ? '♧' : '⌖'}</span>
        <div>
          <h3>{PHASE_INFO[phase]?.[0]}</h3>
          <p>{PHASE_INFO[phase]?.[1]}</p>
        </div>
        {phase === 'capital' && (
          <strong>
            {game.players.filter(p => p.capital >= 0).length}/{game.players.length} capitals chosen
          </strong>
        )}
        {phase === 'draft' && <strong>{game.players.find(p => p.id === game.turn)?.name}’s pick</strong>}
      </div>
    </main>
  );
}
