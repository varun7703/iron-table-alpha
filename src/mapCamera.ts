export type MapCamera = { x: number; y: number; zoom: number };
export type MapPoint = { x: number; y: number };
export const MAP_WIDTH = 880;
export const MAP_HEIGHT = 640;
export const MIN_MAP_ZOOM = 1;
export const MAX_MAP_ZOOM = 6;
export const FIT_MAP: MapCamera = { x: 0, y: 0, zoom: 1 };

export function constrainCamera(camera: MapCamera): MapCamera {
  const zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, camera.zoom));
  return {
    x: Math.max(0, Math.min(MAP_WIDTH - MAP_WIDTH / zoom, camera.x)),
    y: Math.max(0, Math.min(MAP_HEIGHT - MAP_HEIGHT / zoom, camera.y)),
    zoom,
  };
}

// anchor is in the fixed SVG viewport, independent of the moving world layer.
export function zoomCamera(camera: MapCamera, zoom: number, anchor: MapPoint): MapCamera {
  const nextZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
  return constrainCamera({
    x: camera.x + anchor.x / camera.zoom - anchor.x / nextZoom,
    y: camera.y + anchor.y / camera.zoom - anchor.y / nextZoom,
    zoom: nextZoom,
  });
}

export function panCamera(camera: MapCamera, delta: MapPoint): MapCamera {
  return constrainCamera({ ...camera, x: camera.x - delta.x / camera.zoom, y: camera.y - delta.y / camera.zoom });
}

export function centerCamera(camera: MapCamera, target: MapPoint): MapCamera {
  return constrainCamera({ ...camera, x: target.x - MAP_WIDTH / camera.zoom / 2, y: target.y - MAP_HEIGHT / camera.zoom / 2 });
}
