import {
  AvatarRecipe, BACKGROUNDS, DEPARTMENTS, HAIR_COLOURS, HAIR_STYLES_FEMALE, HAIR_STYLES_MALE, HOSTELS, OUTFIT_COLOURS,
  QUESTIONS, ROOM_TYPES, SKIN_TONES, STUDY_HISTORY,
} from '../shared/data';
import { formatNaira, levelsFor } from '../shared/rules';
import { GameState, rpc } from './api';
import { avatarSvg } from './avatar';
import { $, esc, on, render, setBusy, showError } from './ui';

type Go = (state?: GameState) => void;

const DISCLAIMER = `<p class="disclaimer">An independent, fictional campus simulation by CyberForgeX. Not affiliated with Afe Babalola University. All game money is virtual.</p>
<nav class="legal-links"><a href="/terms" target="_blank">Terms</a> · <a href="/privacy" target="_blank">Privacy</a> · <a href="/community-guidelines" target="_blank">Community guidelines</a></nav>`;

// ---------------------------------------------------------------- landing
export function landing(go: Go) {
  render(`<main class="landing">
    <span class="status-pill">Student life · online</span>
    <h1 class="wordmark">ABUAD <span>LIFE</span></h1>
    <p class="tagline">Chase the grades. Make the memories.<br>Finding the balance? That's the game.</p>
    <div class="actions">
      <button class="primary" id="new">Start a new story</button>
      <button id="login">I already have an account</button>
    </div>
    ${DISCLAIMER}
  </main>`);
  on('#new', 'click', () => signup(go));
  on('#login', 'click', () => login(go));
}

// ---------------------------------------------------------------- sign up
export function signup(go: Go) {
  render(`<main class="page">
    <button class="ghost" id="back">← Back</button>
    <h2>Create your account</h2>
    <p class="muted">Your account is real; your character's story is fictional.</p>
    <form id="f" novalidate>
      <label for="username">Username</label>
      <input id="username" autocomplete="username" maxlength="24" placeholder="tolu_codes" required>
      <p class="hint">3–24 letters, numbers or underscores. Keep it fictional – not your real name.</p>
      <label for="email">Email</label>
      <input id="email" type="email" autocomplete="email" placeholder="name@example.com" required>
      <label for="password">Password</label>
      <input id="password" type="password" autocomplete="new-password" minlength="8" required>
      <p class="hint">At least 8 characters.</p>
      <label for="gender">Gender</label>
      <select id="gender" required><option value="">Choose…</option><option value="female">Female</option><option value="male">Male</option></select>
      <p class="hint">Used for hostel allocation – campus hostels are single-sex.</p>
      <label for="dob">Date of birth</label>
      <input id="dob" type="date" required max="${new Date().toISOString().slice(0, 10)}">
      <div id="guardian" hidden>
        <label class="check"><input type="checkbox" id="consent"><span>I'm under 18, and my parent or guardian has read the Terms and Privacy Policy and agrees to me playing.</span></label>
      </div>
      <label class="check"><input type="checkbox" id="terms"><span>I accept the <a href="/terms" target="_blank">Terms</a>, <a href="/privacy" target="_blank">Privacy Policy</a> and <a href="/community-guidelines" target="_blank">Community Guidelines</a>.</span></label>
      <div id="err"></div>
      <button class="primary full" type="submit" id="go" style="margin-top:1rem">Create account</button>
    </form>
  </main>`);
  on('#back', 'click', () => landing(go));
  const dob = $<HTMLInputElement>('#dob');
  dob.addEventListener('change', () => {
    const age = (Date.now() - new Date(dob.value).getTime()) / (365.25 * 86400e3);
    $('#guardian').hidden = !(age < 18);
  });
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $<HTMLButtonElement>('#go');
    setBusy(btn, true, 'Creating account…');
    try {
      const r = await rpc('signup', {
        username: $<HTMLInputElement>('#username').value, email: $<HTMLInputElement>('#email').value,
        password: $<HTMLInputElement>('#password').value, gender: $<HTMLSelectElement>('#gender').value, dob: dob.value,
        guardianConsent: $<HTMLInputElement>('#consent').checked, acceptTerms: $<HTMLInputElement>('#terms').checked,
      });
      verify(go, r.testCode);
    } catch (err: any) {
      showError($('#err'), err.message);
      setBusy(btn, false);
    }
  });
}

// ---------------------------------------------------------------- log in
export function login(go: Go) {
  render(`<main class="page">
    <button class="ghost" id="back">← Back</button>
    <h2>Welcome back</h2>
    <form id="f">
      <label for="login">Username or email</label>
      <input id="login" autocomplete="username" required>
      <label for="password">Password</label>
      <input id="password" type="password" autocomplete="current-password" required>
      <div id="err"></div>
      <button class="primary full" type="submit" id="go" style="margin-top:1rem">Log in</button>
    </form>
  </main>`);
  on('#back', 'click', () => landing(go));
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $<HTMLButtonElement>('#go');
    setBusy(btn, true, 'Logging in…');
    try {
      await rpc('login', { login: $<HTMLInputElement>('#login').value, password: $<HTMLInputElement>('#password').value });
      go();
    } catch (err: any) {
      showError($('#err'), err.message);
      setBusy(btn, false);
    }
  });
}

// ---------------------------------------------------------------- verify email
export function verify(go: Go, testCode?: string) {
  render(`<main class="page">
    <div class="steps">Step 1 of 4</div>
    <h2>Check your email</h2>
    <p>Enter the 6-digit code we sent you. It expires in 15 minutes.</p>
    ${testCode ? `<div class="notice"><b>Test campus mode:</b> email isn't switched on yet, so your code is <b style="font-size:1.2rem;letter-spacing:0.1em">${esc(testCode)}</b></div>` : ''}
    <form id="f">
      <label for="code">Verification code</label>
      <input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required>
      <div id="err"></div>
      <button class="primary full" type="submit" id="go" style="margin-top:1rem">Verify</button>
    </form>
    <button class="ghost" id="resend">Send a new code</button>
    <button class="ghost" id="logout">Log out</button>
  </main>`);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $<HTMLButtonElement>('#go');
    setBusy(btn, true, 'Checking…');
    try {
      await rpc('verify', { code: $<HTMLInputElement>('#code').value.trim() });
      go();
    } catch (err: any) {
      showError($('#err'), err.message);
      setBusy(btn, false);
    }
  });
  on('#resend', 'click', async () => {
    try {
      const r = await rpc('resendCode');
      verify(go, r.testCode);
    } catch (err: any) {
      showError($('#err'), err.message);
    }
  });
  on('#logout', 'click', async () => { await rpc('logout').catch(() => {}); go(); });
}

// ---------------------------------------------------------------- avatar + studies
export function createCharacter(go: Go, state: GameState) {
  const gender = state.user.gender;
  const styles: readonly string[] = gender === 'male' ? HAIR_STYLES_MALE : HAIR_STYLES_FEMALE;
  const recipe: AvatarRecipe = { v: 1, skin: 5, hair: styles[0], hairColour: 0, outfit: 0, glasses: false, facial: 'none' };
  const studies = { name: '', departmentId: '', level: 100, studyHistory: '' };
  const styleNames: Record<string, string> = {
    lowcut: 'Low cut', fade: 'Fade', waves: 'Waves', twists: 'Twists', afro: 'Afro', dreads: 'Dreadlocks', puff: 'Puff',
    braids: 'Braids', cornrows: 'Cornrows', bun: 'Bun', headwrap: 'Headwrap', bone: 'Bone straight',
  };

  const draw = () => {
    render(`<main class="page">
      <div class="steps">Step 2 of 4</div>
      <h2>Who are you on campus?</h2>
      <div class="avatar-preview">${avatarSvg(recipe, gender)}</div>
      <div class="card stack">
        <div><label>Skin tone</label><div class="swatches">${SKIN_TONES.map((c, i) => `<button class="swatch ${recipe.skin === i ? 'on' : ''}" data-skin="${i}" style="background:${c}" aria-label="Skin tone ${i + 1}"></button>`).join('')}</div></div>
        <div><label>Hair</label><div class="chips">${styles.map((s) => `<button class="chip ${recipe.hair === s ? 'on' : ''}" data-hair="${s}">${styleNames[s]}</button>`).join('')}</div></div>
        <div><label>Hair colour</label><div class="swatches">${HAIR_COLOURS.map((c, i) => `<button class="swatch ${recipe.hairColour === i ? 'on' : ''}" data-hc="${i}" style="background:${c}" aria-label="Hair colour ${i + 1}"></button>`).join('')}</div></div>
        <div><label>Outfit colour</label><div class="swatches">${OUTFIT_COLOURS.map((c, i) => `<button class="swatch ${recipe.outfit === i ? 'on' : ''}" data-out="${i}" style="background:${c}" aria-label="Outfit colour ${i + 1}"></button>`).join('')}</div></div>
        <div><label>Extras</label><div class="chips">
          <button class="chip ${recipe.glasses ? 'on' : ''}" id="glasses">Glasses</button>
          ${gender === 'male' ? ['none', 'moustache', 'beard'].map((f) => `<button class="chip ${recipe.facial === f ? 'on' : ''}" data-facial="${f}">${f === 'none' ? 'Clean-shaven' : f[0].toUpperCase() + f.slice(1)}</button>`).join('') : ''}
        </div></div>
        <button id="random">Randomise</button>
      </div>
      <h2 style="margin-top:1.5rem">Your studies</h2>
      <div class="card">
        <label for="name">Character name</label>
        <input id="name" maxlength="30" placeholder="e.g. Tolu Adebayo" value="${esc(studies.name)}">
        <p class="hint">A fictional name for your character.</p>
        <label for="dept">Department</label>
        <select id="dept"><option value="">Choose…</option>${DEPARTMENTS.map((d) => `<option value="${d.id}" ${studies.departmentId === d.id ? 'selected' : ''}>${esc(d.name)} (${d.years} years)</option>`).join('')}</select>
        <label for="level">Level</label>
        <select id="level">${(studies.departmentId ? levelsFor(studies.departmentId) : [100]).map((l) => `<option ${studies.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div id="history" ${studies.level > 100 ? '' : 'hidden'}>
          <label for="hist">How have your studies gone so far?</label>
          <select id="hist"><option value="">Choose…</option>${STUDY_HISTORY.map((h) => `<option value="${h.id}" ${studies.studyHistory === h.id ? 'selected' : ''}>${h.label}</option>`).join('')}</select>
        </div>
        <div id="err"></div>
        <button class="primary full" id="go" style="margin-top:1rem">Looks good – continue</button>
      </div>
    </main>`);
    const keep = () => {
      studies.name = $<HTMLInputElement>('#name').value;
      studies.departmentId = $<HTMLSelectElement>('#dept').value;
      studies.level = Number($<HTMLSelectElement>('#level').value);
      studies.studyHistory = $<HTMLSelectElement>('#hist')?.value ?? '';
    };
    const pick = (fn: () => void) => () => { keep(); fn(); draw(); };
    on('[data-skin]', 'click', (_e, el) => pick(() => (recipe.skin = Number(el.dataset.skin)))());
    on('[data-hair]', 'click', (_e, el) => pick(() => (recipe.hair = el.dataset.hair!))());
    on('[data-hc]', 'click', (_e, el) => pick(() => (recipe.hairColour = Number(el.dataset.hc)))());
    on('[data-out]', 'click', (_e, el) => pick(() => (recipe.outfit = Number(el.dataset.out)))());
    on('[data-facial]', 'click', (_e, el) => pick(() => (recipe.facial = el.dataset.facial as AvatarRecipe['facial']))());
    on('#glasses', 'click', pick(() => (recipe.glasses = !recipe.glasses)));
    on('#random', 'click', pick(() => {
      const r = (n: number) => Math.floor(Math.random() * n);
      recipe.skin = r(SKIN_TONES.length); recipe.hair = styles[r(styles.length)]; recipe.hairColour = r(HAIR_COLOURS.length);
      recipe.outfit = r(OUTFIT_COLOURS.length); recipe.glasses = Math.random() < 0.25;
      recipe.facial = gender === 'male' ? (['none', 'none', 'moustache', 'beard'] as const)[r(4)] : 'none';
    }));
    on('#dept', 'change', pick(() => { studies.level = 100; }));
    on('#level', 'change', pick(() => {}));
    on('#go', 'click', async (_e, el) => {
      keep();
      setBusy(el as HTMLButtonElement, true, 'Saving…');
      try {
        const s = await rpc<GameState>('createCharacter', { avatar: recipe, ...studies, studyHistory: studies.studyHistory || undefined });
        quiz(go, s);
      } catch (err: any) {
        showError($('#err'), err.message);
        setBusy(el as HTMLButtonElement, false);
      }
    });
  };
  draw();
}

// ---------------------------------------------------------------- Resumption Day questionnaire
export function quiz(go: Go, state: GameState) {
  const answers: number[] = [];
  const submit = async (payload: object) => {
    render(`<main class="landing"><h2>The admissions office is reviewing your file…</h2><p class="muted">Allocating your hostel and room</p></main>`);
    try {
      const s = await rpc<GameState>('quiz', payload);
      letter(go, s);
    } catch (err: any) {
      render(`<main class="page"><div class="error">${esc(err.message)}</div><button class="primary" id="retry">Try again</button></main>`);
      on('#retry', 'click', () => quiz(go, state));
    }
  };
  const step = () => {
    const i = answers.length;
    if (i === QUESTIONS.length) return submit({ answers });
    const q = QUESTIONS[i];
    render(`<main class="page">
      <div class="steps">Step 3 of 4 · Resumption Day</div>
      <div class="progress"><div style="width:${(i / QUESTIONS.length) * 100}%"></div></div>
      <p class="muted small" style="margin-top:0.8rem">Question ${i + 1} of ${QUESTIONS.length} – about your character's story</p>
      <p class="quiz-q">${esc(q.q)}</p>
      <div class="quiz-options">${q.options.map((o, k) => `<button data-k="${k}">${esc(o)}</button>`).join('')}</div>
      ${i === 0 ? `<p class="muted small" style="margin-top:1.2rem">Your answers shape your family background – but life happens, so nothing is guaranteed.</p>
      <button class="ghost" id="surprise">Surprise me – skip the questions</button>` : `<button class="ghost" id="backq">← Previous question</button>`}
    </main>`);
    on('[data-k]', 'click', (_e, el) => { answers.push(Number(el.dataset.k)); step(); });
    on('#surprise', 'click', () => submit({ surprise: true }));
    on('#backq', 'click', () => { answers.pop(); step(); });
  };
  step();
}

// ---------------------------------------------------------------- admission letter
export function letter(go: Go, state: GameState) {
  const c = state.character!;
  const bg = BACKGROUNDS[c.background!];
  const hostel = HOSTELS.find((h) => h.id === c.hostelId);
  const room = ROOM_TYPES.find((r) => r.id === c.roomTypeId);
  const dept = DEPARTMENTS.find((d) => d.id === c.departmentId);
  render(`<main class="page">
    <div class="steps">Step 4 of 4</div>
    <article class="letter">
      <p class="small muted">ABUAD LIFE · Office of Admissions (fictional)</p>
      <h2>Admission letter</h2>
      <p>Dear ${esc(c.name)},</p>
      <p>Welcome to ${esc(dept?.name ?? '')}, ${c.level} level${c.cgpa ? ` (CGPA so far: ${c.cgpa.toFixed(2)})` : ''}. Your family background is:</p>
      <p class="bg-name">${esc(bg.name)}</p>
      <p>${esc(bg.blurb)}</p>
      <dl class="facts">
        <dt>Hostel</dt><dd>${esc(hostel?.name ?? '')}</dd>
        <dt>Room</dt><dd>${esc(room?.name ?? '')}</dd>
        <dt>Starting money</dt><dd>${formatNaira(c.balance)}</dd>
        <dt>Allowance</dt><dd>${formatNaira(bg.weekly)} every Monday</dd>
        ${c.trait ? `<dt>Trait</dt><dd>${esc(c.trait)}${c.background === 'lapo' ? ' + Grit' : ''}</dd>` : ''}
      </dl>
      <h3>Perks</h3><ul>${bg.perks.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <h3>The catch</h3><ul>${bg.catch.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <p class="line">${esc(bg.letterMessage)}</p>
      <p class="small muted">This is your character's story, not a judgement about real families.</p>
    </article>
    <button class="primary full" id="go" style="margin-top:1.2rem">Move into your hostel</button>
  </main>`);
  on('#go', 'click', () => {
    localStorage.setItem('al_letter_seen', '1');
    go(state);
  });
}
