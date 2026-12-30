import type { ArrowEnd, Board } from '../../../../shared/models';

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}
/** Parte do quadro que aparece na tela: deslocamento em pixels e zoom */
export interface Camera extends Point {
  z: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Muda o zoom sem tirar do lugar o ponto da tela indicado */
export function zoomAt(camera: Camera, at: Point, zoom: number): Camera {
  const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const k = z / camera.z;
  return { x: at.x - (at.x - camera.x) * k, y: at.y - (at.y - camera.y) * k, z };
}

/** Caixa entre dois cantos, em qualquer ordem */
export function boxFrom(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}
/** Menor caixa que contém todas */
export function around(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}
export function strokeBox(points: [number, number][]): Box {
  return around(points.map(([x, y]) => ({ x, y, w: 0, h: 0 })))!;
}
export function touches(a: Box, b: Box): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}
export function contains(a: Box, b: Box): boolean {
  return a.x <= b.x && a.y <= b.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
}

/** O quadro com os selecionados deslocados. Comentário preso a um item já anda com ele */
export function shifted(board: Board, ids: ReadonlySet<string>, dx: number, dy: number): Board {
  const end = (e: ArrowEnd): ArrowEnd => ('id' in e ? e : { x: e.x + dx, y: e.y + dy });
  return {
    items: board.items.map((i) => (ids.has(i.id) ? { ...i, x: i.x + dx, y: i.y + dy } : i)),
    strokes: board.strokes.map((s) =>
      ids.has(s.id) ? { ...s, points: s.points.map(([x, y]) => [x + dx, y + dy]) } : s,
    ),
    arrows: board.arrows.map((a) =>
      ids.has(a.id) ? { ...a, from: end(a.from), to: end(a.to) } : a,
    ),
    comments: board.comments.map((c) =>
      ids.has(c.id) && !c.on ? { ...c, x: c.x + dx, y: c.y + dy } : c,
    ),
  };
}

export function linePath(points: [number, number][]): string {
  return 'M' + points.map((p) => p.join(' ')).join('L');
}

/** Seta curva de uma caixa até outra */
export function arrowPath(a: Box, b: Box): string {
  const center = (r: Box) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const [ca, cb] = [center(a), center(b)];
  const p = edge(a, ca, cb);
  const q = edge(b, cb, ca);
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const bend = { x: (p.x + q.x) / 2 - dy * 0.12, y: (p.y + q.y) / 2 + dx * 0.12 };
  const angle = Math.atan2(q.y - bend.y, q.x - bend.x);
  const tip = (turn: number) =>
    `${q.x - 12 * Math.cos(angle + turn)} ${q.y - 12 * Math.sin(angle + turn)}`;
  return `M${p.x} ${p.y}Q${bend.x} ${bend.y} ${q.x} ${q.y}M${tip(0.5)}L${q.x} ${q.y}L${tip(-0.5)}`;
}

/** Ponto em que a seta encosta na borda da caixa, com uma folga */
function edge(box: Box, from: Point, to: Point): Point {
  if (!box.w) return from;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const k = Math.min(
    (box.w / 2 + 8) / (Math.abs(dx) || 0.001),
    (box.h / 2 + 8) / (Math.abs(dy) || 0.001),
    1,
  );
  return { x: from.x + dx * k, y: from.y + dy * k };
}
