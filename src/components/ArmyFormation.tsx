import React from 'react';
import type { Unit } from '../types';

// Original SVG miniatures. Shared symbols keep even dense garrisons inexpensive.
export function ArmySymbols({ prefix = 'army' }: { prefix?: string }) {
  return (
    <defs>
      <g id={`${prefix}-infantry`}>
        <ellipse cy="4.4" rx="2.9" ry="1.2" fill="#182c25" opacity=".32" />
        <path className="miniature-left-leg" d="M-1 1l-1 3" stroke="#23382d" strokeWidth="1.25" />
        <path className="miniature-right-leg" d="M1 1l1 3" stroke="#23382d" strokeWidth="1.25" />
        <path d="M-2-3Q0-4 2-3L1.5 1h-3z" fill="currentColor" stroke="#263d32" strokeWidth=".45" />
        <path d="M-2-2l-1 2 4-1 2-3" fill="none" stroke="#d4b88b" strokeWidth=".8" />
        <path d="M-1 0l5-5" stroke="#27372c" strokeWidth="1" />
        <circle cy="-5" r="1.4" fill="#d4b88b" />
        <path d="M-1.8-5q0-3 3.6 0z" fill="currentColor" stroke="#263d32" strokeWidth=".5" />
        <path d="M-1-6l1.5-.5" stroke="#ffffff" opacity=".4" strokeWidth=".7" />
      </g>
      <g id={`${prefix}-tank`}>
        <ellipse cy="7" rx="12" ry="4" fill="#182c25" opacity=".3" />
        <path d="M-11 0L3-5l9 5v6L-3 11l-8-5z" fill="#263a30" />
        <path d="M-10 1L3-3l8 4L-3 6z" fill="currentColor" />
        <path d="M-3 6v4l14-5V1z" fill="currentColor" filter="brightness(.7)" />
        <path className="miniature-track" d="M-9 3l5 3m1 2 12-4" stroke="#bfc6a0" strokeWidth="1" strokeDasharray="2 1.2" />
        <path d="M-5-1l6-3 5 2v4L0 5l-5-3z" fill="currentColor" stroke="#2e4937" strokeWidth=".8" />
        <path d="M-4-1L1-3l4 1L0 1z" fill="#ffffff" opacity=".24" />
        <path d="M3-1l11-7" stroke="#283e30" strokeWidth="2.8" />
        <path d="M3-1l11-7" stroke="currentColor" strokeWidth="1.8" />
        <ellipse cx="0" cy="0" rx="2" ry="1.2" fill="#23382b" />
      </g>
      <g id={`${prefix}-artillery`}>
        <ellipse cy="6" rx="10" ry="3" fill="#182c25" opacity=".3" />
        <path d="M0 1l-8 9m8-9 6 7" stroke="#334a36" strokeWidth="1.8" />
        <path d="M-4-3L2-6l5 4-2 6-7 1z" fill="currentColor" stroke="#2c4031" strokeWidth=".7" />
        <path d="M0-1L12-12" stroke="#253b2d" strokeWidth="4" />
        <path d="M0-2L12-13" stroke="currentColor" strokeWidth="2.6" />
        <ellipse cx="-4" cy="4" rx="2.8" ry="3.5" fill="#27392b" stroke="#9aab82" strokeWidth=".8" />
        <ellipse cx="6" cy="0" rx="2.6" ry="3.3" fill="#27392b" stroke="#9aab82" strokeWidth=".8" />
        <circle cx="-4" cy="4" r="1" fill="currentColor" />
      </g>
      <g id={`${prefix}-engineer`}>
        <ellipse cy="8" rx="9" ry="3" fill="#182c25" opacity=".3" />
        <path d="M-5 0L2-3 7 0v7L0 10-5 7z" fill="currentColor" stroke="#263d32" />
        <path d="M-3-4q3-5 6 0z" fill="#edc866" /><circle cy="-3" r="2" fill="#d4b88b" />
        <path d="M-4 6L6-6M3-7l3 1 2 3" fill="none" stroke="#dee0c1" strokeWidth="2" />
        <path d="M-3 8l-2 4m7-4 2 4" stroke="#263d32" strokeWidth="2" />
      </g>
    </defs>
  );
}

export function ArmyFormation({ unit, color, moving = false, firing = false, damaged = false, t = 0,
  reduced = false, paused = false, symbolPrefix = 'army' }: {
  unit: Unit; color: string; moving?: boolean; firing?: boolean; damaged?: boolean;
  t?: number; reduced?: boolean; paused?: boolean; symbolPrefix?: string;
}) {
  const infantry = unit.type === 'infantry';
  const pieces = Math.min(unit.count, infantry ? 12 : 3, Math.max(1, Math.ceil(infantry ? Math.sqrt(unit.count) * 2 : Math.sqrt(unit.count))));
  const columns = infantry ? Math.min(4, pieces) : Math.min(2, pieces);
  const rows = Math.ceil(pieces / columns);
  const kick = firing && !reduced ? Math.max(0, 1 - Math.abs(t - .2) / .1) * 2 : 0;
  return (
    <g className={`army-formation ${moving ? 'is-marching' : ''} ${damaged ? 'is-hit' : ''}`}
      style={{ color, animationPlayState: paused ? 'paused' : 'running' }} aria-hidden="true">
      <ellipse cx="0" cy="13" rx="18" ry="7" fill={color} opacity=".17" />
      {Array.from({ length: pieces }, (_, i) => {
        const col = i % columns, row = Math.floor(i / columns);
        const stride = moving && !paused && !reduced ? Math.sin(t * Math.PI * 18 + i) : 0;
        const x = (col - (columns - 1) / 2) * (infantry ? 6 : 13) + row * 1.6;
        const y = (row - (rows - 1) / 2) * (infantry ? 5 : 8) + 10;
        return <g key={i} transform={`translate(${x - kick},${y + stride * (infantry ? .8 : .3)})`}
          style={{ '--march-step': `${stride * 20}deg`, '--track-offset': moving && !paused && !reduced ? t * 40 : 0 } as React.CSSProperties}>
          <use href={`#${symbolPrefix}-${unit.type}`} transform={infantry ? undefined : 'scale(.65)'} />
          {firing && t > .16 && t < .25 && i % 2 === 0 && (
            <path d={infantry ? 'M4-5l2-4 1 3 4-1-3 3 2 2-5-1z' : 'M7-7l2-5 1 3 4-1-2 4 2 2-5-1z'} fill="#ffe0a0" />
          )}
        </g>;
      })}
      {unit.health < 45 && <g className="formation-smoke" opacity=".5">
        <circle cx="-4" cy="0" r="3" fill="#596052" />
        <circle cx="-2" cy="-4" r="4" fill="#768071" />
      </g>}
    </g>
  );
}
