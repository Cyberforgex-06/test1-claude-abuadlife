// 2D headshot drawn from the avatar recipe. The 3D character (milestone M2.5) will use the same recipe.
import { AvatarRecipe, HAIR_COLOURS, OUTFIT_COLOURS, SKIN_TONES } from '../shared/data';

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
}

function hairBack(style: string, c: string): string {
  switch (style) {
    case 'afro': return `<circle cx="100" cy="78" r="58" fill="${c}"/>`;
    case 'puff': return `<circle cx="100" cy="30" r="30" fill="${c}"/>`;
    case 'braids': return `<path d="M52 70 Q50 150 62 175 L76 175 Q66 120 70 80 Z M148 70 Q150 150 138 175 L124 175 Q134 120 130 80 Z" fill="${c}"/>`;
    case 'dreads': return `<path d="M50 72 Q46 130 58 150 L70 150 Q62 110 66 80 Z M150 72 Q154 130 142 150 L130 150 Q138 110 134 80 Z" fill="${c}"/>`;
    case 'bone': return `<path d="M52 70 Q46 140 60 172 L80 172 Q70 120 72 78 Z M148 70 Q154 140 140 172 L120 172 Q130 120 128 78 Z" fill="${c}"/>`;
    case 'bun': return `<circle cx="100" cy="26" r="20" fill="${c}"/>`;
    default: return '';
  }
}

function hairFront(style: string, c: string): string {
  const cap = (d: string) => `<path d="${d}" fill="${c}"/>`;
  switch (style) {
    case 'lowcut': return cap('M58 74 Q60 36 100 34 Q140 36 142 74 Q128 58 100 56 Q72 58 58 74 Z');
    case 'fade': return cap('M60 70 Q62 30 100 30 Q138 30 140 70 Q130 52 100 50 Q70 52 60 70 Z');
    case 'waves': return cap('M58 74 Q60 34 100 32 Q140 34 142 74 Q128 56 100 54 Q72 56 58 74 Z') +
      `<path d="M70 48 Q85 42 100 48 Q115 42 130 48" stroke="${shade(c, 0.12)}" stroke-width="3" fill="none"/>`;
    case 'twists': return cap('M56 78 Q56 26 100 24 Q144 26 144 78 Q130 54 100 52 Q70 54 56 78 Z') +
      [70, 85, 100, 115, 130].map((x) => `<circle cx="${x}" cy="${x === 100 ? 26 : 30}" r="7" fill="${c}"/>`).join('');
    case 'afro': return cap('M52 86 Q48 30 100 26 Q152 30 148 86 Q132 56 100 54 Q68 56 52 86 Z');
    case 'dreads': return cap('M56 78 Q58 28 100 26 Q142 28 144 78 Q130 54 100 52 Q70 54 56 78 Z');
    case 'puff': return cap('M58 74 Q62 40 100 38 Q138 40 142 74 Q128 58 100 56 Q72 58 58 74 Z');
    case 'braids': return cap('M56 80 Q58 30 100 28 Q142 30 144 80 Q130 56 100 54 Q70 56 56 80 Z') +
      [76, 92, 108, 124].map((x) => `<path d="M${x} 32 L${x + 2} 56" stroke="${shade(c, 0.12)}" stroke-width="3"/>`).join('');
    case 'cornrows': return cap('M58 76 Q60 32 100 30 Q140 32 142 76 Q128 56 100 54 Q72 56 58 76 Z') +
      [72, 86, 100, 114, 128].map((x) => `<path d="M${x} 34 Q${x} 46 ${x} 56" stroke="${shade(c, 0.15)}" stroke-width="3"/>`).join('');
    case 'bun': return cap('M58 74 Q62 36 100 34 Q138 36 142 74 Q128 56 100 54 Q72 56 58 74 Z');
    case 'headwrap': return `<path d="M50 80 Q46 20 100 16 Q154 20 150 80 Q132 58 100 56 Q68 58 50 80 Z" fill="${c}"/>` +
      `<path d="M78 22 Q100 0 122 22 Q110 34 100 30 Q90 34 78 22 Z" fill="${shade(c, 0.1)}"/>`;
    case 'bone': return cap('M56 78 Q58 30 100 28 Q142 30 144 78 Q120 46 92 50 Q70 56 56 78 Z');
    default: return '';
  }
}

export function avatarSvg(r: AvatarRecipe, gender: 'male' | 'female'): string {
  const skin = SKIN_TONES[r.skin] ?? SKIN_TONES[4];
  const hair = r.hair === 'headwrap' ? OUTFIT_COLOURS[(r.outfit + 1) % OUTFIT_COLOURS.length] : HAIR_COLOURS[r.hairColour] ?? HAIR_COLOURS[0];
  const top = OUTFIT_COLOURS[r.outfit] ?? OUTFIT_COLOURS[0];
  const dark = shade(skin, -0.12);
  const lip = shade(skin, -0.18);
  const facial =
    r.facial === 'beard' ? `<path d="M68 104 Q70 146 100 150 Q130 146 132 104 Q124 128 100 130 Q76 128 68 104 Z" fill="${hair}" opacity="0.9"/>` :
    r.facial === 'moustache' ? `<path d="M86 118 Q100 112 114 118 Q100 122 86 118 Z" fill="${hair}"/>` : '';
  const glasses = r.glasses
    ? `<g fill="none" stroke="#1d1d1d" stroke-width="3"><circle cx="84" cy="96" r="11"/><circle cx="116" cy="96" r="11"/><path d="M95 96 H105"/></g>` : '';
  const collar = gender === 'male'
    ? `<path d="M88 160 L100 176 L112 160" fill="#fff"/><path d="M98 172 L102 172 L104 200 L96 200 Z" fill="${shade(top, -0.2)}"/>`
    : `<path d="M84 160 Q100 178 116 160" fill="none" stroke="${shade(top, 0.15)}" stroke-width="4"/>`;
  const earrings = gender === 'female' ? `<circle cx="61" cy="112" r="3.5" fill="#D9A441"/><circle cx="139" cy="112" r="3.5" fill="#D9A441"/>` : '';
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Avatar">
    ${hairBack(r.hair, hair)}
    <path d="M30 200 Q32 160 72 154 L128 154 Q168 160 170 200 Z" fill="${top}"/>
    ${collar}
    <rect x="88" y="134" width="24" height="26" rx="8" fill="${dark}"/>
    <ellipse cx="62" cy="100" rx="8" ry="11" fill="${dark}"/><ellipse cx="138" cy="100" rx="8" ry="11" fill="${dark}"/>
    ${earrings}
    <ellipse cx="100" cy="96" rx="39" ry="46" fill="${skin}"/>
    ${hairFront(r.hair, hair)}
    <ellipse cx="84" cy="96" rx="4.5" ry="5" fill="#1b1210"/><ellipse cx="116" cy="96" rx="4.5" ry="5" fill="#1b1210"/>
    <path d="M76 84 Q84 80 92 84" stroke="${shade(hair, 0)}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M108 84 Q116 80 124 84" stroke="${shade(hair, 0)}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M97 100 Q100 112 104 110" stroke="${dark}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M88 122 Q100 ${gender === 'female' ? 130 : 128} 112 122" stroke="${lip}" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${facial}${glasses}
  </svg>`;
}
