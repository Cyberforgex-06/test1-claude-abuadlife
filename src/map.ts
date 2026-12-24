// 2D campus map (the "2D map mode"): real map pins, pan, pinch/wheel zoom, tap to select a place.
import { Place, PLACE_BY_ID, PLACES, PlaceKind } from '../shared/data';

const KIND_COLOUR: Record<PlaceKind, string> = {
  academic: '#1C3346', hostel: '#6E1F2A', food: '#B5482A', worship: '#7A5C99', sport: '#4F7A3A',
  medical: '#2E7D7B', shop: '#D9A441', service: '#5E4A43', landmark: '#8A7F72',
};
const KIND_LETTER: Record<PlaceKind, string> = {
  academic: 'A', hostel: 'H', food: 'F', worship: 'W', sport: 'S', medical: '+', shop: '₦', service: '•', landmark: '★',
};

export interface MapMarker { x: number; y: number; avatarColour: string }

export class CampusMap {
  private ctx: CanvasRenderingContext2D;
  private scale = 1; // pixels per metre
  private scaleSet = false;
  private cx = 0; // world centre
  private cy = 0;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);
  private pointers = new Map<number, { x: number; y: number }>();
  private dragged = 0;
  private pinchDist = 0;
  selected: string | null = null;
  current: string | null = null;
  home: string | null = null;
  marker: MapMarker | null = null;
  onSelect: (placeId: string | null) => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.pointers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    this.resize();
  }

  centreOn(placeId: string, scale?: number) {
    const p = PLACE_BY_ID[placeId];
    if (!p) return;
    this.cx = p.x; this.cy = p.y;
    if (scale) { this.scale = scale; this.scaleSet = true; }
    this.draw();
  }

  zoom(f: number) {
    this.scale = Math.max(0.25, Math.min(4, this.scale * f));
    this.scaleSet = true;
    this.draw();
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    if (!this.scaleSet && r.width) this.scale = Math.min(r.width, r.height) / 560;
    this.draw();
  }

  private toScreen(x: number, y: number) {
    const w = this.canvas.width / this.dpr, h = this.canvas.height / this.dpr;
    return { sx: w / 2 + (x - this.cx) * this.scale, sy: h / 2 - (y - this.cy) * this.scale };
  }

  private hit(px: number, py: number): Place | null {
    let best: Place | null = null;
    let bestD = 26;
    for (const p of PLACES) {
      const { sx, sy } = this.toScreen(p.x, p.y);
      const d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    this.dragged = 0;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  private move(e: PointerEvent) {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const now = this.local(e);
    this.pointers.set(e.pointerId, now);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist) this.zoom(d / this.pinchDist);
      this.pinchDist = d;
      this.dragged += 10;
      return;
    }
    const dx = now.x - prev.x, dy = now.y - prev.y;
    this.dragged += Math.abs(dx) + Math.abs(dy);
    this.cx -= dx / this.scale;
    this.cy += dy / this.scale;
    this.draw();
  }

  private up(e: PointerEvent) {
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    this.pinchDist = 0;
    if (this.dragged < 8) {
      const place = this.hit(p.x, p.y);
      this.selected = place?.id ?? null;
      this.onSelect(this.selected);
      this.draw();
    }
  }

  draw() {
    const { ctx, dpr } = this;
    const w = this.canvas.width / dpr, h = this.canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#DDE6C6';
    ctx.fillRect(0, 0, w, h);

    // 50 m grid as faint footpaths
    ctx.strokeStyle = 'rgba(42,26,23,0.06)';
    ctx.lineWidth = 1;
    const step = 50 * this.scale;
    if (step > 12) {
      const o = this.toScreen(0, 0);
      for (let x = o.sx % step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = o.sy % step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }

    const labels = this.scale > 0.7;
    for (const p of PLACES) {
      const { sx, sy } = this.toScreen(p.x, p.y);
      if (sx < -40 || sy < -40 || sx > w + 40 || sy > h + 40) continue;
      const isSel = p.id === this.selected, isCur = p.id === this.current, isHome = p.id === this.home;
      const r = isSel ? 15 : 12;
      if (isCur || isSel) {
        ctx.beginPath(); ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(181,72,42,0.25)' : 'rgba(79,122,58,0.3)'; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = KIND_COLOUR[p.kind]; ctx.fill();
      ctx.lineWidth = isHome ? 3 : 2; ctx.strokeStyle = isHome ? '#D9A441' : '#FFF8EE'; ctx.stroke();
      ctx.fillStyle = '#FFF8EE';
      ctx.font = `bold ${isSel ? 13 : 11}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KIND_LETTER[p.kind], sx, sy + 0.5);
      if (labels || isSel || isCur || isHome) {
        ctx.font = `${isSel ? 'bold ' : ''}12px system-ui, sans-serif`;
        const text = p.name.length > 26 && !isSel ? p.name.slice(0, 24) + '…' : p.name;
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(255,248,238,0.9)';
        ctx.fillRect(sx - tw / 2 - 4, sy + r + 3, tw + 8, 17);
        ctx.fillStyle = '#2A1A17';
        ctx.fillText(text, sx, sy + r + 12);
      }
    }

    if (this.marker) {
      const { sx, sy } = this.toScreen(this.marker.x, this.marker.y);
      ctx.beginPath(); ctx.arc(sx, sy - 22, 9, 0, Math.PI * 2);
      ctx.fillStyle = this.marker.avatarColour; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#2A1A17'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - 6, sy - 15); ctx.lineTo(sx + 6, sy - 15); ctx.lineTo(sx, sy - 6); ctx.closePath();
      ctx.fillStyle = '#2A1A17'; ctx.fill();
    }
  }
}
