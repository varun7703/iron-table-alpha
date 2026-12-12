import React, { useEffect, useRef, useState } from 'react';
import { isOnOwnCapital, MAX_STACKS_PER_SECTOR, moveCost, rationMultiplier, unitCost } from '../combat';
import type { Game, Territory, Unit } from '../types';
import { ArmyFormation, ArmySymbols } from './ArmyFormation';
import { CombatStats } from './CombatStats';

export function UnitCommandCard({ game, unit, player, phase, locked, mode, territories, units,
  borderClash, retreating, onClose, onSetMode, onSend }: {
  game: Game; unit: Unit; player: string; phase: string; locked: boolean; mode: string;
  territories: Territory[]; units: Unit[]; borderClash: boolean; retreating: boolean;
  onClose: () => void; onSetMode: (mode: string) => void;
  onSend: (action: string, data?: Record<string, unknown>) => void;
}) {
  const [amount, setAmount] = useState(1);
  const [splitCount, setSplitCount] = useState(1);
  const [geoChoice, setGeoChoice] = useState(-1);
  const [destination, setDestination] = useState(-1);
  const close = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const own = unit.owner === player;
  const owner = game.players.find(p => p.id === unit.owner);
  const territory = territories.find(t => t.id === unit.territory);
  const order = game.orders[unit.id];
  const buildPlan = game.buildPlans?.find(p => p.unit === unit.id);
  const entrenched = (phase === 'plan' || (phase === 'simulate' && !retreating)) && order?.kind === 'defend';
  const siblings = units.filter(u => u.territory === unit.territory);
  const engineering = unit.type === 'engineer';
  const working = (game.workingEngineers || []).includes(unit.id);
  const geoOptions = (territory?.neighbors || []).map(id => game.territories[id]).filter(t => t?.terrain);
  const geo = geoOptions.find(t => t.id === geoChoice) || geoOptions[0];
  const targets = (geo?.neighbors || []).map(id => game.territories[id]).filter(t => t && !t.terrain && t.id !== unit.territory && !(game.crossings || []).some(c => c.geo === geo.id && ((c.from === unit.territory && c.to === t.id) || (c.to === unit.territory && c.from === t.id))));
  const destinationId = targets.some(t => t.id === destination) ? destination : (targets[0]?.id ?? -1);
  const cost = unitCost(unit.type, amount);

  useEffect(() => {
    returnFocus.current = document.activeElement;
    close.current?.focus({ preventScroll: true });
    return () => {
      const previous = returnFocus.current;
      if (previous instanceof HTMLElement || previous instanceof SVGElement) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { setGeoChoice(-1); setDestination(-1); setAmount(1); setSplitCount(Math.max(1, Math.floor(unit.count / 2))); }, [unit.id]);

  return (
    <section className="unit-command-card" role="dialog" aria-modal="false" aria-labelledby="unit-command-title"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
      style={{ '--unit-color': owner?.color || '#82966c' } as React.CSSProperties}>
      <header className="unit-command-header">
        <span className="eyebrow">{own ? 'YOUR COMMAND' : 'SCOUTED FORCE'} · {phase.toUpperCase()}</span>
        <button ref={close} type="button" className="unit-command-close" aria-label="Close unit card" onClick={onClose}>×</button>
      </header>
      <div className="unit-command-scroll">
        <div className="unit-command-identity">
          <svg viewBox="-25 -12 50 44" role="img" aria-label={`${unit.type} miniature`}><ArmySymbols prefix="unit-card" />
            <ArmyFormation unit={unit} color={owner?.color || '#82966c'} symbolPrefix="unit-card" reduced />
          </svg>
          <div><span className="eyebrow">{owner?.name || 'Commander'} · {territory?.name}</span>
            <h2 id="unit-command-title">{unit.type} <span>×{unit.count}</span></h2>
            <small>One formation · {unit.count} {unit.type === 'infantry' ? (unit.count === 1 ? 'troop' : 'troops') : (unit.count === 1 ? 'piece' : 'pieces')}</small>
          </div>
        </div>
        <div className="unit-vitals"><span>UNIT HEALTH</span><strong>{unit.health.toFixed(1)}%</strong>
          <div className="health"><i style={{ width: `${unit.health}%` }} /></div>
        </div>
        <CombatStats u={unit} entrenched={entrenched} onOwnCapital={!borderClash && isOnOwnCapital(game, unit, territories)} />
        <div className="unit-supply-status">
          {phase === 'gather' ? unit.fed ? '✓ Rations allocated' : '◷ Awaiting rations' : engineering ? 'Noncombat movement support' : `${Math.round(rationMultiplier(unit.ration) * 100)}% attack from rations`}
          {order && <span>{buildPlan ? `Build crossing → ${game.territories[buildPlan.to]?.name} via ${game.territories[buildPlan.geo]?.name}` : order.kind === 'defend' ? 'Holding & defending' : `${order.kind} → ${territories.find(t => t.id === order.target)?.name || 'sector'}`}</span>}
        </div>
        {!own && <p className="unit-card-note">Enemy intelligence only. You can issue orders to your own formations.</p>}
        {own && locked && <p className="unit-card-note">{game.players.find(p => p.id === player)?.ready ? 'Orders locked. Unlock in the top bar to make changes.' : 'Commands unavailable while disconnected or eliminated.'}</p>}
        {own && phase === 'simulate' && <p className="unit-card-note">Live battle inspection. Health, troop count, and strength follow the current playback step.</p>}
        {own && phase === 'plan' && <div className="actions unit-command-actions">
          <div className="section-label">ISSUE ORDER</div>
          {engineering && <div className="crossing-controls">
            <p className="unit-card-note">Noncombat engineers build a public crossing in one round. No additional construction fee.</p>
            <label>GEOGRAPHICAL TILE<select aria-label="Geographical tile" value={geo?.id ?? ''} disabled={locked || !geoOptions.length} onChange={e => { setGeoChoice(Number(e.target.value)); setDestination(-1); }}>
              {!geoOptions.length && <option value="">No adjacent geographical tiles</option>}
              {geoOptions.map(t => <option key={t.id} value={t.id}>{t.name} · {t.terrain}</option>)}
            </select></label>
            <label>OPEN PATH TO<select aria-label="Crossing destination" value={destinationId} disabled={locked || !targets.length} onChange={e => setDestination(Number(e.target.value))}>
              {!targets.length && <option value={-1}>No unopened routes</option>}
              {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></label>
            <button className="primary" disabled={locked || !geo || destinationId < 0} onClick={() => onSend('buildCrossing', { unit: unit.id, geo: geo.id, target: destinationId })}>Build crossing</button>
            <p className="unit-card-note">{geo?.terrain === 'water' ? 'Bridge' : 'Tunnel'} · opens round {game.round + 1} · both directions · everyone can use it</p>
          </div>}
          <div className="segmented">
            <button disabled={locked} className={mode === 'move' ? 'active' : ''} onClick={() => onSetMode('move')}>{engineering ? 'Move engineers' : 'Move / attack'}</button>
            {unit.type === 'artillery' && <button disabled={locked} className={mode === 'bombard' ? 'active' : ''} onClick={() => onSetMode('bombard')}>Bombard</button>}
          </div>
          <p className="unit-card-note">{mode === 'bombard' ? 'Click an adjacent tile on the map to bombard. Firing is free.' : `Click an adjacent tile on the map. Hostile advance: ¤ ${moveCost(unit)}. Friendly transfer: free.`}</p>
          <div className="unit-destinations" aria-label="Adjacent destinations">
            {(mode === 'bombard' ? territory?.neighbors : (territory?.movementNeighbors ?? territory?.neighbors))?.map(id => {
              const target = territories.find(t => t.id === id);
              return target && !target.terrain && <button key={id} disabled={locked}
                onClick={() => onSend('order', { unit: unit.id, kind: mode, target: id })}>
                <span>{mode === 'bombard' ? '⌖' : '↗'} {target.name}</span><small>{mode === 'bombard' || target.owner === player ? 'FREE' : `¤ ${moveCost(unit)}`}</small>
              </button>;
            })}
          </div>
          <button className="secondary" disabled={locked} onClick={() => onSend('order', { unit: unit.id, kind: 'defend', target: unit.territory })}>
            {engineering ? (order?.kind === 'defend' ? 'Holding position ✓' : 'Hold position') : order?.kind === 'defend' ? 'Holding & entrenched ✓' : 'Hold & defend (+20% · −25% bombard)'}
          </button>
          {order && <button className="text-button" disabled={locked} onClick={() => onSend('cancel', { unit: unit.id })}>Cancel current order</button>}
        </div>}
        {own && phase === 'gather' && <div className="actions unit-command-actions">
          <div className="section-label">ARMY RATIONS</div>
          <div className="ration-buttons">{[.5, 1, 1.5].map((ration, i) => <button key={ration} disabled={locked || unit.fed}
            onClick={() => onSend('feed', { unit: unit.id, ration })}>
            <b>{['Minimum', 'Normal', 'Extra'][i]}</b><small>{Math.ceil(unit.count * ration)} food</small>
          </button>)}</div>
          <p className="unit-card-note">Minimum: reduced attack. Extra: +20 health. Feed after reorganizing.</p>
          {working && <p className="unit-card-note">Building a crossing. Keep this formation intact until next round; rations remain available.</p>}
          <label>REINFORCEMENTS<input type="number" min="1" max="100" value={amount} disabled={locked || unit.fed}
            onChange={e => setAmount(Math.max(1, Math.min(100, Math.trunc(Number(e.target.value)) || 1)))} /></label>
          <button className="secondary" disabled={locked || unit.fed} onClick={() => onSend('reinforce', { unit: unit.id, count: amount })}>
            Reinforce +{amount} · {cost.humans} humans · ¤ {cost.currency}{cost.iron ? ` · ${cost.iron} iron` : ''}
          </button>
          {siblings.filter(u => u.id !== unit.id && u.owner === player && u.type === unit.type && !u.fed).map(u =>
            <button key={u.id} className="secondary" disabled={locked || unit.fed} onClick={() => onSend('merge', { unit: unit.id, other: u.id })}>Merge with {u.count} {u.type}</button>)}
          {unit.count > 1 && <div className="split-box">
            <div className="section-label">SPLIT FORMATION <span>{siblings.length}/{MAX_STACKS_PER_SECTOR} STACKS</span></div>
            <input type="range" min="1" max={unit.count - 1} value={Math.min(splitCount, unit.count - 1)}
              aria-label="Troops to split off" disabled={locked || unit.fed || working || siblings.length >= MAX_STACKS_PER_SECTOR}
              onChange={e => setSplitCount(Number(e.target.value))} />
            <button className="secondary" disabled={locked || unit.fed || siblings.length >= MAX_STACKS_PER_SECTOR}
              onClick={() => onSend('split', { unit: unit.id, count: Math.min(splitCount, unit.count - 1) })}>
              Keep {unit.count - Math.min(splitCount, unit.count - 1)} / detach {Math.min(splitCount, unit.count - 1)}
            </button>
            {siblings.length >= MAX_STACKS_PER_SECTOR && <p className="unit-card-note">Six-army limit reached. Merge a formation first.</p>}
          </div>}
        </div>}
      </div>
      <footer className="unit-command-footer">{own && phase === 'plan' ? 'Select a destination on the map or above.' : 'Click another formation to inspect it. Esc to close.'}</footer>
    </section>
  );
}
