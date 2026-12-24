import './style.css';
import { ApiError, GameState, rpc } from './api';
import { gameScreen } from './game';
import { createCharacter, landing, letter, quiz, verify } from './onboarding';
import { esc, on, render } from './ui';

const seenLetter = () => {
  try { return localStorage.getItem('al_letter_seen') === '1'; } catch { return true; }
};

/** Decide which screen to show from the server state. */
async function go(known?: GameState) {
  let state = known;
  if (!state) {
    try {
      state = await rpc<GameState>('me');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return landing(go);
      render(`<main class="landing"><h2>Can't reach the campus</h2><p class="muted">${esc((err as Error).message)}</p><button class="primary" id="retry">Try again</button></main>`);
      on('#retry', 'click', () => go());
      return;
    }
  }
  if (!state.user.verified) return verify(go);
  if (!state.character) return createCharacter(go, state);
  if (!state.character.background) return quiz(go, state);
  const fresh = state.character.admittedAt !== null && state.serverNow - state.character.admittedAt < 86400_000;
  if (fresh && !seenLetter() && known === undefined) return letter(go, state);
  gameScreen(state, () => go());
}

go();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
