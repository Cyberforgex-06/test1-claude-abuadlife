import {
  ACTION_BY_ID, BACKGROUNDS, DEPARTMENTS, EAT_SECONDS, HOSTELS, MENUS, NEED_LABELS, NEEDS, Needs, OUTFIT_COLOURS, PLACE_BY_ID, ROOM_TYPES,
} from '../shared/data';
import {
  actionsAt, advanceNeeds, formatNaira, isLectureHours, mood, moodLabel, roomComfort, season, travelSeconds, wat,
} from '../shared/rules';
import { ApiError, GameState, rpc } from './api';
import { avatarSvg } from './avatar';
import { CampusMap } from './map';
import { isLowPower, supports3D } from './device';
import type { World3D } from './world3d';
import { $, esc, on, render, toast } from './ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KIND_LABEL: Record<string, string> = {
  academic: 'Academic building', hostel: 'Hostel', food: 'Food', worship: 'Worship & quiet', sport: 'Sport', medical: 'Health',
  shop: 'Shopping', service: 'Service', landmark: 'Landmark',
};

export function gameScreen(initial: GameState, restart: () => void) {
  let state = initial;
  let offset = state.serverNow - Date.now();
  let busy = false;
  const now = () => new Date(Date.now() + offset);
  const ch = () => state.character!;
  const hostel = () => HOSTELS.find((h) => h.id === ch().hostelId)!;
  const dept = () => DEPARTMENTS.find((d) => d.id === ch().departmentId)!;
  const ctxFor = () => ({ hostelPlace: hostel().place, collegePlace: dept().college });

  render(`<div class="game">
    <header class="topbar">
      <div class="who"><span id="face"></span><div style="min-width:0"><div class="name" id="cname"></div><div class="sub" id="csub"></div></div></div>
      <div class="clock"><b id="clock">--:--</b><span id="day"></span></div>
    </header>
    <section class="hud" id="hud" aria-label="Needs"></section>
    <div class="mapwrap">
      <canvas id="map" aria-label="Campus map. Tap a place to select it."></canvas>
      <div class="mood-chip" id="mood"></div>
      <div class="map-controls"><button id="zin" aria-label="Zoom in">+</button><button id="zout" aria-label="Zoom out">−</button><button id="me" aria-label="Find me">◎</button><button id="view" class="viewbtn"></button></div>
    </div>
    <section class="panel" id="panel" aria-live="polite"></section>
  </div>`);

  // 3D campus by default; the 2D map is the lite mode for weak phones (switchable any time).
  const can3D = supports3D();
  let use3D = (() => {
    try { const v = localStorage.getItem('al_view'); if (v) return v === '3d' && can3D; } catch { /* ignore */ }
    return can3D && !isLowPower();
  })();
  let selected: string | null = null;
  // The 3D engine is only downloaded when 3D is used, so lite-mode phones save data.
  let map: CampusMap | World3D = mountView2D();

  function mountView2D(): CampusMap {
    return mountView(false) as CampusMap;
  }

  async function mount3D() {
    try {
      const { World3D: World } = await import('./world3d');
      map = mountView(true, World);
      drawAll();
    } catch {
      use3D = false;
      toast("Couldn't load the 3D campus – showing the 2D map");
    }
  }

  function mountView(three: boolean, World?: typeof World3D): CampusMap | World3D {
    const old = $<HTMLCanvasElement>('#map');
    const fresh = document.createElement('canvas');
    fresh.id = 'map';
    fresh.setAttribute('aria-label', 'Campus map. Tap a building or a name to select it.');
    old.replaceWith(fresh);
    document.querySelector('.labels3d')?.remove();
    const view = three && World ? new World(fresh, $('.mapwrap'), ch().avatar, isLowPower()) : new CampusMap(fresh);
    view.home = hostel().place;
    view.centreOn(ch().travelTo ?? ch().placeId ?? hostel().place, 1);
    view.onSelect = (id) => { selected = id; drawPanel(); };
    $('#view').textContent = three ? '2D' : '3D';
    $('#view').setAttribute('aria-label', three ? 'Switch to the 2D map (lite mode)' : 'Switch to the 3D campus');
    return view;
  }
  on('#zin', 'click', () => map.zoom(1.3));
  on('#zout', 'click', () => map.zoom(1 / 1.3));
  on('#me', 'click', () => map.centreOn(ch().travelTo ?? ch().placeId ?? hostel().place));
  on('#view', 'click', () => {
    if (!can3D && !use3D) return toast("3D isn't supported on this device");
    use3D = !use3D;
    try { localStorage.setItem('al_view', use3D ? '3d' : '2d'); } catch { /* ignore */ }
    if ('dispose' in map) map.dispose();
    if (use3D) mount3D();
    else { map = mountView2D(); drawAll(); }
  });

  // ------------------------------------------------------------ live values
  const liveNeeds = (): Needs =>
    advanceNeeds(ch().needs as Needs, new Date(ch().needsAt), now(), ch().status, roomComfort(ch().roomTypeId));

  function drawHeader() {
    const c = ch();
    $('#face').innerHTML = avatarSvg(c.avatar, state.user.gender);
    $('#cname').textContent = c.name;
    $('#csub').textContent = `${dept().name} · ${c.level}L · ${BACKGROUNDS[c.background!].name}`;
  }

  function drawClock() {
    const t = wat(now());
    $('#clock').textContent = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
    const s = season(now());
    $('#day').textContent = `${DAYS[t.day]} · ${s === 'harmattan' ? 'Harmattan' : s === 'rainy' ? 'Rainy season' : 'Dry season'}`;
  }

  function drawHud() {
    const n = liveNeeds();
    const bars = NEEDS.map((k) => {
      const v = Math.round(n[k]);
      const good = k === 'stress' ? 100 - v : v;
      const colour = good >= 60 ? 'var(--green)' : good >= 30 ? '#D9A441' : 'var(--terracotta)';
      return `<div class="need" title="${NEED_LABELS[k]} ${v}">${NEED_LABELS[k]}<div class="bar"><div style="width:${v}%;background:${colour}"></div></div></div>`;
    }).join('');
    $('#hud').innerHTML = bars + `<div class="wallet" aria-label="Wallet">${formatNaira(ch().balance)}</div>`;
    const m = mood(n, ch().background === 'lapo' ? 'Grit' : ch().trait);
    $('#mood').textContent = `${moodLabel(m)} · ${m}%`;
  }

  function markerPosition() {
    const c = ch();
    const colour = OUTFIT_COLOURS[c.avatar?.outfit ?? 0];
    const from = PLACE_BY_ID[c.placeId ?? hostel().place];
    if (c.travelTo && c.arriveAt) {
      const to = PLACE_BY_ID[c.travelTo];
      const total = travelSeconds(from.id, to.id) * 1000;
      const f = Math.max(0, Math.min(1, 1 - (c.arriveAt - now().getTime()) / total));
      return { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f, avatarColour: colour };
    }
    return { x: from.x, y: from.y, avatarColour: colour };
  }

  // ------------------------------------------------------------ panel
  function progressBlock(label: string, endsAt: number, totalMs: number) {
    const left = Math.max(0, Math.ceil((endsAt - now().getTime()) / 1000));
    const pct = Math.max(0, Math.min(100, 100 - ((endsAt - now().getTime()) / totalMs) * 100));
    return `<div class="busy"><b>${esc(label)}</b><div class="progress"><div style="width:${pct}%"></div></div><span class="muted small">${left}s left</span></div>`;
  }

  function drawPanel() {
    const c = ch();
    const panel = $('#panel');
    const here = PLACE_BY_ID[c.placeId ?? hostel().place];
    let html = '';

    if (c.status === 'sleeping') {
      const e = Math.round(liveNeeds().energy);
      html = `<h3>Sleeping in ${esc(hostel().name)}</h3><p class="muted">Energy ${e}%. Sleep restores energy in real time – the better your room, the faster.</p>
        <button class="primary full" id="wake">Wake up</button>`;
    } else if (c.travelTo && c.arriveAt) {
      const to = PLACE_BY_ID[c.travelTo];
      html = progressBlock(`Walking to ${to.name}`, c.arriveAt, travelSeconds(here.id, to.id) * 1000);
    } else if (c.action) {
      const label = c.action.id === 'eat'
        ? `Eating ${(MENUS[c.action.place] ?? []).find((i) => i.id === c.action!.payload?.item)?.name ?? ''}`
        : ACTION_BY_ID[c.action.id]?.label ?? 'Busy';
      const total = (c.action.id === 'eat' ? EAT_SECONDS : ACTION_BY_ID[c.action.id]?.seconds ?? 30) * 1000;
      html = progressBlock(label, c.action.endsAt, total);
    } else if (selected && selected !== here.id) {
      const p = PLACE_BY_ID[selected];
      html = `<div class="kind">${KIND_LABEL[p.kind]}${p.id === hostel().place ? ' · Your hostel' : ''}${p.id === dept().college ? ' · Your college' : ''}</div>
        <h3>${esc(p.name)}</h3>
        <p class="muted small">${travelSeconds(here.id, p.id)}s walk from ${esc(here.name)}</p>
        <button class="primary full" id="walk">Walk here</button>`;
    } else {
      const acts = actionsAt(here.id, ctxFor(), now());
      const menu = MENUS[here.id];
      const isHome = here.id === hostel().place;
      html = `<div class="kind">You're at · ${KIND_LABEL[here.kind]}${isHome ? ' · Your hostel' : ''}${here.id === dept().college ? ' · Your college' : ''}</div>
        <h3>${esc(here.name)}</h3>
        <div class="list">
          ${isHome ? `<button id="sleep"><span>Go to sleep</span><span class="meta">until you wake</span></button>` : ''}
          ${acts.map(({ action, ok, reason }) => `<button data-act="${action.id}" ${ok ? '' : 'disabled'}><span>${esc(action.label)}</span><span class="meta">${ok ? `${action.seconds}s` : esc(reason ?? '')}</span></button>`).join('')}
        </div>
        ${menu ? `<h3 style="margin-top:0.9rem">Menu</h3><div class="list">${menu.map((i) => `<button data-buy="${i.id}" ${ch().balance < i.price ? 'disabled' : ''}><span>${esc(i.name)}</span><span class="meta">${formatNaira(i.price)}</span></button>`).join('')}</div>` : ''}
        <p class="muted small" style="margin-top:0.7rem">Tap any place on the map to walk there.${!isLectureHours(now()) ? ' Lectures run 8 am–5 pm, Monday to Friday.' : ''}</p>`;
    }
    html += `<div class="bottombar"><button id="phone">📱 My phone</button></div>`;
    panel.innerHTML = html;

    on('#wake', 'click', () => act('wake'));
    on('#walk', 'click', () => act('travel', { to: selected }, () => { selected = null; map.selected = null; }));
    on('#sleep', 'click', () => act('sleep'));
    on('[data-act]', 'click', (_e, el) => act('act', { actionId: el.dataset.act }));
    on('[data-buy]', 'click', (_e, el) => act('buy', { itemId: el.dataset.buy }));
    on('#phone', 'click', openPhone);
  }

  async function act(action: string, payload: object = {}, after?: () => void) {
    if (busy) return;
    busy = true;
    try {
      apply(await rpc<GameState>(action, payload));
      after?.();
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) return restart();
      toast(err.message);
    } finally {
      busy = false;
      drawAll();
    }
  }

  function apply(s: GameState) {
    state = s;
    offset = s.serverNow - Date.now();
  }

  async function refresh() {
    try {
      apply(await rpc<GameState>('me'));
      drawAll();
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) restart();
    }
  }

  function drawAll() {
    drawHeader();
    drawHud();
    drawPanel();
    map.current = ch().placeId;
    map.marker = markerPosition();
    map.draw();
  }

  // ------------------------------------------------------------ phone
  function openPhone() {
    const el = document.createElement('div');
    el.className = 'sheet-backdrop';
    el.innerHTML = `<div class="sheet" role="dialog" aria-label="My phone"></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el) el.remove(); });
    let tab = 'wallet';
    const drawSheet = () => {
      const c = ch();
      const bg = BACKGROUNDS[c.background!];
      const room = ROOM_TYPES.find((r) => r.id === c.roomTypeId)!;
      const tabs = ['wallet', 'me', 'settings'].map((t) => `<button class="chip ${tab === t ? 'on' : ''}" data-tab="${t}">${t === 'wallet' ? 'Wallet' : t === 'me' ? 'Me' : 'Settings'}</button>`).join('');
      let body = '';
      if (tab === 'wallet') {
        body = `<div class="card"><p class="muted small">Balance (virtual naira)</p><p style="font-size:2rem;font-weight:700;color:var(--green);margin:0">${formatNaira(c.balance)}</p>
          <p class="small">Next allowance: <b>${formatNaira(bg.weekly)}</b> on Monday at 8:00 am.${c.loanRemaining > 0 ? ` Family loan left: <b>${formatNaira(c.loanRemaining)}</b>.` : ''}</p></div>
          <h3 style="margin-top:1rem">Recent activity</h3>
          ${state.ledger.length ? state.ledger.map((l) => {
            const a = Number(l.amount);
            return `<div class="ledger-row"><span>${esc(l.note)}<br><span class="muted small">${new Date(l.created_at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' })}</span></span><span class="amt ${a >= 0 ? 'in' : 'out'}">${a === 0 ? '' : (a > 0 ? '+' : '−') + formatNaira(Math.abs(a))}</span></div>`;
          }).join('') : '<p class="muted">Nothing yet.</p>'}`;
      } else if (tab === 'me') {
        body = `<div class="row"><div style="width:84px">${avatarSvg(c.avatar, state.user.gender)}</div><div class="grow"><h3>${esc(c.name)}</h3><p class="muted small">@${esc(state.user.username)}</p></div></div>
          <dl class="facts">
            <dt>Department</dt><dd>${esc(dept().name)}</dd>
            <dt>Level</dt><dd>${c.level} level</dd>
            <dt>CGPA</dt><dd>${c.cgpa !== null ? c.cgpa.toFixed(2) : 'First semester – no grades yet'}</dd>
            <dt>Study XP</dt><dd>${c.xp}</dd>
            <dt>Background</dt><dd>${esc(bg.name)}</dd>
            <dt>Trait</dt><dd>${esc(c.trait ?? '')}${c.background === 'lapo' ? ' + Grit' : ''}</dd>
            <dt>Hostel</dt><dd>${esc(hostel().name)}</dd>
            <dt>Room</dt><dd>${esc(room.name)} (${room.bathroom} bathroom)</dd>
          </dl>
          <p class="muted small">Grades, jobs, friends and chat arrive in the next updates.</p>`;
      } else {
        body = `${state.testMode ? '<div class="notice">Test campus: verification codes are shown on screen until email sending is switched on. Saves may be reset before launch.</div>' : ''}
          <div class="list" style="display:flex;flex-direction:column;gap:0.5rem">
            <button id="export">Download my data</button>
            <button id="logout">Log out</button>
            <button id="del">Delete my account</button>
          </div>
          <div id="delform"></div>
          <p class="small" style="margin-top:1rem"><a href="/terms" target="_blank">Terms</a> · <a href="/privacy" target="_blank">Privacy</a> · <a href="/community-guidelines" target="_blank">Community guidelines</a></p>
          <p class="disclaimer">ABUAD LIFE is an independent, fictional game by CyberForgeX. Not affiliated with Afe Babalola University. All game money is virtual.</p>`;
      }
      el.querySelector('.sheet')!.innerHTML = `<div class="row"><h2 class="grow" style="margin:0">My phone</h2><button class="ghost" id="close">Close</button></div><div class="tabs">${tabs}</div>${body}`;
      on('[data-tab]', 'click', (_e, b) => { tab = b.dataset.tab!; drawSheet(); }, el);
      on('#close', 'click', () => el.remove(), el);
      on('#export', 'click', async () => {
        try {
          const data = await rpc('exportData');
          const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
          const a = document.createElement('a');
          a.href = url; a.download = 'abuad-life-my-data.json'; a.click();
          URL.revokeObjectURL(url);
        } catch (err: any) { toast(err.message); }
      }, el);
      on('#logout', 'click', async () => { await rpc('logout').catch(() => {}); el.remove(); restart(); }, el);
      on('#del', 'click', () => {
        el.querySelector('#delform')!.innerHTML = `<div class="card" style="margin-top:0.8rem"><p><b>This permanently deletes your account, character and wallet.</b> It can't be undone.</p>
          <label for="delpw">Enter your password to confirm</label><input id="delpw" type="password" autocomplete="current-password">
          <button class="full" id="delgo" style="margin-top:0.7rem;background:#7a2412;color:#fff">Delete everything</button></div>`;
        on('#delgo', 'click', async () => {
          try {
            await rpc('deleteAccount', { password: (el.querySelector('#delpw') as HTMLInputElement).value });
            el.remove();
            toast('Your account has been deleted.');
            restart();
          } catch (err: any) { toast(err.message); }
        }, el);
      }, el);
    };
    drawSheet();
  }

  // ------------------------------------------------------------ loops
  drawAll();
  if (use3D) mount3D();
  let lastSecond = 0;
  const loop = () => {
    if (!document.body.contains($('#map'))) return; // screen changed
    const t = now().getTime();
    const c = ch();
    const ending = (c.arriveAt && c.arriveAt <= t) || (c.action && c.action.endsAt <= t);
    if (ending && !busy) { busy = true; refresh().finally(() => (busy = false)); }
    if (c.travelTo) { map.marker = markerPosition(); map.draw(); }
    if ('setTime' in map) map.setTime(now());
    if (t - lastSecond > 1000) {
      lastSecond = t;
      drawClock();
      drawHud();
      if (c.travelTo || c.action || c.status === 'sleeping') drawPanel();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const poll = window.setInterval(() => {
    if (!document.body.contains($('#map'))) return clearInterval(poll);
    if (!document.hidden && !busy) refresh();
  }, 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
