import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { centerCamera, constrainCamera, FIT_MAP, MAP_HEIGHT, MAP_WIDTH, panCamera, zoomCamera,
  type MapCamera, type MapPoint } from './mapCamera';

type TouchPoint = { clientX: number; clientY: number };
type Gesture = { camera: MapCamera; origin: MapPoint; client: TouchPoint; distance: number; dragged: boolean };

export function useMapNavigation(mapSeed?: string) {
  const svg = useRef<SVGSVGElement>(null);
  const [camera, setCamera] = useState<MapCamera>(FIT_MAP);
  const [dragging, setDragging] = useState(false);
  const live = useRef(camera);
  const pointers = useRef(new Map<number, TouchPoint>());
  const gesture = useRef<Gesture | null>(null);
  const suppressClickUntil = useRef(0);

  function update(next: MapCamera) { live.current = next; setCamera(next); }
  function toViewport(point: TouchPoint): MapPoint {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
    const result = new DOMPoint(point.clientX, point.clientY).matrixTransform(matrix.inverse());
    return { x: result.x, y: result.y };
  }
  function beginGesture() {
    const values = [...pointers.current.values()];
    if (!values.length) { gesture.current = null; setDragging(false); return; }
    const a = values[0], b = values[1];
    const client = b ? { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 } : a;
    gesture.current = { camera: live.current, origin: toViewport(client), client,
      distance: b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0, dragged: Boolean(b) };
    if (b) { setDragging(true); suppressClickUntil.current = performance.now() + 700; }
  }
  function reset() { update(FIT_MAP); }

  useEffect(() => {
    reset(); pointers.current.clear(); gesture.current = null; setDragging(false);
  }, [mapSeed]);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    function wheel(event: WheelEvent) {
      event.preventDefault(); // The map consumes its own wheel; surrounding page still scrolls.
      if (pointers.current.size) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? MAP_HEIGHT : 1);
      const factor = Math.exp(-Math.max(-200, Math.min(200, delta)) * .0025);
      update(zoomCamera(live.current, live.current.zoom * factor, toViewport(event)));
    }
    const cancel = () => { pointers.current.clear(); gesture.current = null; setDragging(false); };
    const outsideRelease = (event: PointerEvent) => {
      // A click may leave the SVG before crossing the drag threshold (and before
      // pointer capture begins). Do not leave a stale pointer blocking wheel zoom.
      if (!pointers.current.has(event.pointerId) || element?.contains(event.target as Node)) return;
      pointers.current.delete(event.pointerId);
      beginGesture();
    };
    element.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('blur', cancel);
    window.addEventListener('pointerup', outsideRelease);
    window.addEventListener('pointercancel', outsideRelease);
    return () => {
      element.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pointerup', outsideRelease);
      window.removeEventListener('pointercancel', outsideRelease);
    };
  }, []);

  function onPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    if (!pointers.current.size) suppressClickUntil.current = 0;
    if (event.button === 1) event.preventDefault();
    pointers.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    beginGesture();
  }
  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    const values = [...pointers.current.values()], a = values[0], b = values[1], start = gesture.current;
    const client = b ? { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 } : a;
    if (!start.dragged && Math.hypot(client.clientX - start.client.clientX, client.clientY - start.client.clientY) < 6) return;
    start.dragged = true;
    setDragging(true);
    suppressClickUntil.current = performance.now() + 700;
    // Capture only after dragging begins, so a normal click keeps the unit/tile as its target.
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toViewport(client);
    if (b && start.distance > 0) {
      const zoom = constrainCamera({ ...start.camera, zoom: start.camera.zoom * Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY) / start.distance }).zoom;
      update(constrainCamera({ zoom,
        x: start.camera.x + start.origin.x / start.camera.zoom - point.x / zoom,
        y: start.camera.y + start.origin.y / start.camera.zoom - point.y / zoom }));
    } else {
      update(panCamera(start.camera, { x: point.x - start.origin.x, y: point.y - start.origin.y }));
    }
  }
  function onPointerEnd(event: React.PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    if (gesture.current?.dragged) suppressClickUntil.current = performance.now() + 450;
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    beginGesture();
  }
  function onClickCapture(event: React.MouseEvent<SVGSVGElement>) {
    // Keyboard-generated clicks have detail=0 and must remain usable after a drag.
    if (event.detail > 0 && performance.now() < suppressClickUntil.current) { event.preventDefault(); event.stopPropagation(); }
  }
  function onKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const c = live.current;
    const delta: Record<string, MapPoint> = { ArrowLeft: {x: 60,y: 0}, ArrowRight: {x: -60,y: 0}, ArrowUp: {x: 0,y: 60}, ArrowDown: {x: 0,y: -60} };
    if (event.key === '+' || event.key === '=') update(zoomCamera(c, c.zoom * 1.3, {x: MAP_WIDTH/2,y: MAP_HEIGHT/2}));
    else if (event.key === '-') update(zoomCamera(c, c.zoom / 1.3, {x: MAP_WIDTH/2,y: MAP_HEIGHT/2}));
    else if (event.key === '0' || event.key === 'Home') reset();
    else if (delta[event.key]) update(panCamera(c,delta[event.key]));
    else return;
    event.preventDefault(); event.stopPropagation();
  }
  return { svg, camera, dragging, reset,
    zoomBy: (factor: number) => update(zoomCamera(live.current, live.current.zoom * factor, {x: MAP_WIDTH/2,y: MAP_HEIGHT/2})),
    centerOn: (point: MapPoint) => update(centerCamera(live.current, point)),
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onLostPointerCapture: onPointerEnd, onClickCapture, onKeyDown },
  };
}
