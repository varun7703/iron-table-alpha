import React from 'react';
import {
  CAPITAL_CURRENCY_BONUS,
  CAPITAL_HUMANS_BONUS,
  CAPITAL_VP,
  MAX_STACKS_PER_SECTOR,
  unitCost,
  type EconomySummary,
} from '../combat';
import type { BattleFrame, Game, GameEvent, Player, Territory, Unit } from '../types';
import { Icon } from './Icons';

export function RightPanel({
  game,
  me,
  player,
  phase,
  connected,
  exiting,
  locked,
  econ,
  territory,
  army,
  amount,
  rightTab,
  frame,
  previousFrame,
  displayUnits,
  visibleEvents,
  changedUnits,
  destroyedUnits,
  onSetRightTab,
  onChooseArmy,
  onSetAmount,
  onSend,
}: {
  game: Game;
  me?: Player;
  player: string;
  phase: string;
  connected: boolean;
  exiting: boolean;
  locked: boolean;
  econ: EconomySummary;
  territory?: Territory;
  army: string;
  amount: number;
  rightTab: 'sector' | 'report';
  frame?: BattleFrame;
  previousFrame?: BattleFrame;
  displayUnits: Unit[];
  visibleEvents: GameEvent[];
  changedUnits: Unit[];
  destroyedUnits: Unit[];
  onSetRightTab: (tab: 'sector' | 'report') => void;
  onChooseArmy: (u: Unit) => void;
  onSetAmount: (n: number) => void;
  onSend: (action: string, data?: Record<string, unknown>) => void;
}) {
  const sectorUnits = territory ? displayUnits.filter(u => u.territory === territory.id) : [];
  const ownUnits = sectorUnits.filter(u => u.owner === player);
  const enemyUnits = sectorUnits.filter(u => u.owner !== player);
  const sectorStacks = sectorUnits.length;
  const capitalOwner = territory ? game.players.find(p => p.capital === territory.id) : undefined;
  const isCapitalTile = Boolean(territory && (territory.isCapital || capitalOwner));
  const canShowTabs = phase === 'gather' || phase === 'plan';
  const lastEvents = game.lastEvents || [];
  const lastReportRound = phase === 'gather' ? game.round : Math.max(1, game.round - 1);

  return (
    <aside className="right-panel">
      <div className="panel-heading">
        {phase === 'simulate'
          ? 'BATTLE REPORT'
          : rightTab === 'report' && canShowTabs
            ? 'LAST ROUND REPORT'
            : 'SECTOR INTELLIGENCE'}
        <span>↗</span>
      </div>

      {canShowTabs && (
        <div className="panel-tabs" role="tablist" aria-label="Right panel view">
          <button
            id="tab-sector"
            role="tab"
            aria-selected={rightTab === 'sector'}
            aria-controls="panel-sector"
            className={rightTab === 'sector' ? 'active' : ''}
            onClick={() => onSetRightTab('sector')}
          >
            Sector Intel
          </button>
          <button
            id="tab-report"
            role="tab"
            aria-selected={rightTab === 'report'}
            aria-controls="panel-report"
            className={rightTab === 'report' ? 'active' : ''}
            onClick={() => onSetRightTab('report')}
          >
            Last Round ({lastEvents.length})
          </button>
        </div>
      )}

      {phase === 'finished' ? (
        <div className="empty-panel">
          <span>⚑</span>
          <h2>Campaign complete</h2>
          <p>{game.winner}</p>
          <button className="secondary" disabled={!connected || exiting} onClick={() => onSend('leave')}>
            Return to war room
          </button>
        </div>
      ) : phase === 'simulate' ? (
        <div className="report">
          <span className="eyebrow">ROUND {game.round} / FIELD DISPATCHES</span>
          <h3>{frame?.label}</h3>
          <p className="muted">Click any formation on the map to inspect its live strength and health.</p>
          <div aria-live="polite">
            {changedUnits.map(u => {
              const old = previousFrame!.units.find(v => v.id === u.id)!;
              return (
                <p className="damage-change" key={u.id}>
                  {u.type}: {old.count} → {u.count} troops · {old.health.toFixed(2)}% → {u.health.toFixed(2)}% health
                </p>
              );
            })}
            {destroyedUnits.map(u => (
              <p className="damage-change" key={u.id}>
                {u.type} ×{u.count} destroyed
              </p>
            ))}
          </div>
          {visibleEvents.length ? (
            visibleEvents.map((e, i) => (
              <div className={'dispatch ' + (i === visibleEvents.length - 1 ? 'current-dispatch' : '')} key={i}>
                <small>
                  {String(i + 1).padStart(2, '0')} / {e.kind.toUpperCase()}
                </small>
                <p>{e.text}</p>
              </div>
            ))
          ) : (
            <p>No engagements within line of sight.</p>
          )}
        </div>
      ) : canShowTabs && rightTab === 'report' ? (
        <div id="panel-report" role="tabpanel" aria-labelledby="tab-report" className="report">
          <span className="eyebrow">ROUND {lastReportRound} / LINE-OF-SIGHT DISPATCHES</span>
          {lastEvents.length ? (
            lastEvents.map((e, i) => (
              <div className="dispatch" key={i}>
                <small>
                  {String(i + 1).padStart(2, '0')} / {e.kind.toUpperCase()}
                </small>
                <p>{e.text}</p>
              </div>
            ))
          ) : (
            <p>No dispatches recorded within line of sight last round.</p>
          )}
        </div>
      ) : territory?.terrain ? (
        <div className="sector">
          <span className="eyebrow">GEOGRAPHICAL TILE · {territory.terrain.toUpperCase()}</span>
          <h2>{territory.name}</h2>
          <p>Impassable terrain. No ownership, armies, or resource production.</p>
          <p>Engineers on an adjacent owned territory can build a crossing to one other bordering territory. Water becomes a bridge; mountains become a tunnel.</p>
          <p>Crossings take one round and are public, permanent, and usable in both directions.</p>
          {(game.crossings || []).filter(c => c.geo === territory.id).map(c => <p key={c.from + ':' + c.to}>
            <b>{c.kind.toUpperCase()}</b> · {game.territories[c.from]?.name} ↔ {game.territories[c.to]?.name}<br />
            {c.readyRound <= game.round ? 'Open to all commanders' : `Under construction · opens round ${c.readyRound}`}
          </p>)}
        </div>
      ) : territory ? (
        <div
          id={canShowTabs ? 'panel-sector' : undefined}
          role={canShowTabs ? 'tabpanel' : undefined}
          aria-labelledby={canShowTabs ? 'tab-sector' : undefined}
          className="sector"
        >
          <span className="eyebrow">SECTOR {String(territory.id + 1).padStart(2, '0')}</span>
          <h2>{territory.name}</h2>
          <p className="ownership">
            {!territory.visible
              ? 'Outside line of sight · static terrain survey'
              : territory.owner
                ? game.players.find(p => p.id === territory.owner)?.name
                : 'Neutral · undefended'}
          </p>

          {isCapitalTile && territory.visible && (
            <div className="capital-badge">
              ★{' '}
              {capitalOwner
                ? capitalOwner.id === player
                  ? 'Your Capital HQ'
                  : `${capitalOwner.name}’s Capital`
                : 'Conquered Capital'}{' '}
              ·{' '}
              {capitalOwner && capitalOwner.id === territory.owner
                ? `+${CAPITAL_CURRENCY_BONUS} ¤ · +${CAPITAL_HUMANS_BONUS} H · +15% def · +${CAPITAL_VP} VP`
                : `Captured (+${CAPITAL_VP} VP to holder)`}
            </div>
          )}

          {phase === 'capital' && territory.owner === player && (
            <button
              className="primary"
              disabled={!connected || (me?.capital ?? -1) >= 0}
              onClick={() => onSend('capital', { target: territory.id })}
            >
              {(me?.capital ?? -1) >= 0 ? 'Capital confirmed ✓' : 'Choose as capital ★'}
            </button>
          )}

          <div className="yield-row">
            <span>
              {territory.resource === 'food' ? '♧' : '⬡'} {territory.yield} {territory.resource}
            </span>
            <span>+{territory.humans} humans</span>
            <span>¤ {territory.currency}</span>
          </div>

          <div className="section-label">
            GARRISON{' '}
            <span>
              {territory.visible ? `${sectorStacks}/${MAX_STACKS_PER_SECTOR} ARMIES` : 'UNKNOWN'}
            </span>
          </div>

          {sectorUnits.map(u => {
            const owner = game.players.find(p => p.id === u.owner);
            return <button key={u.id} className={'garrison-selector ' + (army === u.id ? 'active' : '')}
              onClick={() => onChooseArmy(u)}>
              <Icon type={u.type} size={24} />
              <span><strong>{u.type} ×{u.count}</strong><small>{owner?.name} · {Math.round(u.health)}% health</small></span>
              <span aria-hidden="true">↗</span>
            </button>;
          })}
          {sectorUnits.length > 0 && <p className="muted">Click a formation to open its command card.</p>}

          {!ownUnits.length && !enemyUnits.length && (
            <p className="muted">
              {territory.visible
                ? 'No armies stationed here.'
                : phase === 'gather'
                  ? 'Only your territories are visible during Gather.'
                  : 'Sector is beyond adjacent-tile visibility. Capture a neighboring territory to scout it.'}
            </p>
          )}

          {phase === 'gather' && territory.owner === player && (
            <div className="actions">
              {me && me.resources.currency < 12 && econ.hasBorderArmies && (
                <div className="reserve-warning">
                  Low Treasury (¤ {me.resources.currency}) — keep currency in reserve for hostile attacks next Plan.
                </div>
              )}
              <div className="section-label">RECRUITMENT</div>
              <label>
                NUMBER OF TROOPS
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={amount}
                  onChange={e => onSetAmount(Math.max(1, Math.min(100, Math.trunc(Number(e.target.value)) || 1)))}
                />
              </label>
              {(['infantry', 'artillery', 'tank', 'engineer'] as const).map(t => {
                const c = unitCost(t, amount);
                return (
                  <button
                    key={t}
                    className="recruit-button"
                    disabled={locked || sectorStacks >= MAX_STACKS_PER_SECTOR}
                    onClick={() => onSend('recruit', { type: t, count: amount, target: territory.id })}
                  >
                    <Icon type={t} />
                    <span>
                      {t}
                      <small>
                        {c.humans} humans · ¤ {c.currency}
                        {c.iron > 0 ? ` · ${c.iron} iron` : ''}
                      </small>
                    </span>
                    <b>+</b>
                  </button>
                );
              })}
              {sectorStacks >= MAX_STACKS_PER_SECTOR && (
                <p className="muted">
                  Sector at {MAX_STACKS_PER_SECTOR}/{MAX_STACKS_PER_SECTOR} stacks — reinforce or merge existing armies.
                </p>
              )}


            </div>
          )}
        </div>
      ) : (
        <div
          id={canShowTabs ? 'panel-sector' : undefined}
          role={canShowTabs ? 'tabpanel' : undefined}
          aria-labelledby={canShowTabs ? 'tab-sector' : undefined}
          className="empty-panel"
        >
          <span>⌖</span>
          <h3>{phase === 'draft' ? 'Choose your foothold.' : 'Read the battlefield.'}</h3>
          <p>
            {phase === 'draft'
              ? 'Select an unclaimed territory when it is your turn.'
              : 'Select a territory to inspect production and command its armies.'}
          </p>
          <div className="unit-legend">
            {(['infantry', 'artillery', 'tank', 'engineer'] as const).map(t => (
              <div key={t}>
                <Icon type={t} size={30} />
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="alpha-note">
        ALPHA FIELD BUILD
        <br />
        <span>Balance values are provisional.</span>
      </div>
    </aside>
  );
}
