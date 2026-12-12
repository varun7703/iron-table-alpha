import React from 'react';
import { MAP_HEIGHT, MAP_WIDTH, MAX_MAP_ZOOM, MIN_MAP_ZOOM, type MapCamera, type MapPoint } from '../mapCamera';
import type { Player, Territory } from '../types';

export function MapNavigation({ camera, territories, players, onZoom, onFit, onCenter }: {
  camera: MapCamera; territories: Territory[]; players: Player[];
  onZoom: (factor: number) => void; onFit: () => void; onCenter: (point: MapPoint) => void;
}) {
  return <>
    <div className="map-navigation" role="group" aria-label="Map navigation">
      <button type="button" title="Zoom in (+)" aria-label="Zoom in" disabled={camera.zoom >= MAX_MAP_ZOOM} onClick={() => onZoom(1.3)}>+</button>
      <output aria-label="Map zoom">{Math.round(camera.zoom * 100)}%</output>
      <button type="button" title="Zoom out (−)" aria-label="Zoom out" disabled={camera.zoom <= MIN_MAP_ZOOM} onClick={() => onZoom(1/1.3)}>−</button>
      <button type="button" className="fit-map-button" title="Fit map (0 / Home)" onClick={onFit}>⌖ <span>Fit map</span></button>
    </div>
    {camera.zoom > 1.05 && <button type="button" className="map-overview" aria-label="Map overview: click to recenter"
      onClick={event => {
        const rect = (event.currentTarget.querySelector('svg') || event.currentTarget).getBoundingClientRect();
        onCenter(event.detail === 0 ? { x: MAP_WIDTH/2,y: MAP_HEIGHT/2 } : {
          x: (event.clientX-rect.left)/rect.width*MAP_WIDTH,
          y: (event.clientY-rect.top)/rect.height*MAP_HEIGHT,
        });
      }}>
      <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
        <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="#263c32" />
        {territories.map(t => <polygon key={t.id} points={t.points} fill={t.terrain === 'water' ? '#527f88' : t.terrain === 'mountain' ? '#787565' : t.visible ? players.find(p => p.id === t.owner)?.color || '#9d9e7c' : '#435245'} stroke="#dad6b744" strokeWidth="2" />)}
        <rect className="overview-camera" x={camera.x} y={camera.y} width={MAP_WIDTH/camera.zoom} height={MAP_HEIGHT/camera.zoom} />
      </svg>
      <span>OVERVIEW</span>
    </button>}
  </>;
}
