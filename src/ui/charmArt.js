// Charm medallions: a candy-glossy disc, a little symbol and a sleepy-cute face. The same
// drawing is used in menus and as the texture of the charms that circle the fox.
const RING = { common: ['#bfe0ff', '#4f7fd8', '#27407e'], rare: ['#ffeaa0', '#f0a020', '#8a4c08'], epic: ['#ffc0f0', '#c848d8', '#5a1878'] };

const ART = {
  acorn: '<path d="M16 22c0 9 4 15 8 16 4-1 8-7 8-16z" fill="#e8a860"/><path d="M13 22c0-6 5-10 11-10s11 4 11 10z" fill="#8a5a30"/><path d="M24 12v-4" stroke="#8a5a30" stroke-width="3" stroke-linecap="round"/>',
  bell: '<path d="M13 32c3-3 3-7 3-11 0-6 3-10 8-10s8 4 8 10c0 4 0 8 3 11z" fill="#ffd23a"/><circle cx="24" cy="36" r="4" fill="#c88a10"/>',
  feather: '<path d="M36 10C20 12 13 22 13 36c14 0 23-9 23-26z" fill="#fff4f8"/><path d="M11 39 32 15" stroke="#e86a9a" stroke-width="2.600" stroke-linecap="round"/>',
  shell: '<path d="M24 38 9 21c2-8 9-11 15-11s13 3 15 11z" fill="#ffc0b0"/><path d="M24 37 15 15M24 37V11M24 37l9-22" stroke="#e0806a" stroke-width="2" fill="none"/>',
  mitten: '<path d="M15 33V19c0-12 17-12 17 0v3c7-3 7 8 0 10v1z" fill="#ff5a6a"/><rect x="14" y="32" width="19" height="7" rx="3" fill="#fff"/>',
  candy: '<path d="M7 17l9 7-9 7zM41 17l-9 7 9 7z" fill="#7ae0c8"/><circle cx="24" cy="24" r="11" fill="#ff7ab8"/><path d="M17 18c6 0 10 4 9 14" stroke="#fff" stroke-width="3" fill="none"/>',
  pebble: '<path d="M11 30c-1-9 7-18 15-17s13 8 11 16-9 10-15 10-10-3-11-9z" fill="#a8b8d0"/><path d="M18 19c3-2 6-3 9-2" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>',
  clover: '<g fill="#5ad86a"><circle cx="18" cy="18" r="8"/><circle cx="30" cy="18" r="8"/><circle cx="18" cy="29" r="8"/><circle cx="30" cy="29" r="8"/></g><path d="M25 30c1 6 3 8 7 10" stroke="#2a8a3a" stroke-width="3" fill="none" stroke-linecap="round"/>',
  button: '<circle cx="24" cy="24" r="14" fill="#c88aff"/><circle cx="24" cy="24" r="9" fill="#e0b8ff"/><g fill="#6a2ab0"><circle cx="21" cy="21" r="2"/><circle cx="27" cy="21" r="2"/><circle cx="21" cy="27" r="2"/><circle cx="27" cy="27" r="2"/></g>',
  yarn: '<circle cx="23" cy="23" r="13" fill="#ffa040"/><path d="M12 18c8 2 18 10 21 16M12 27c7-9 15-14 22-13M18 11c9 7 12 16 10 24M33 32c5 2 6 5 7 7" stroke="#c85a10" stroke-width="2" fill="none" stroke-linecap="round"/>',
  snowflake: '<path d="M24 9v30M11 16.500l26 15M11 31.500l26-15M19 12l5 4 5-4M19 36l5-4 5 4" stroke="#e8fbff" stroke-width="3.200" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  match: '<path d="M22 22h5l2 18h-5z" fill="#e8c080"/><path d="M24 8c6 6 8 10 6 14-2 4-9 4-11 0s0-7 5-14z" fill="#ff7a2a"/><path d="M24 16c3 3 3 5 2 7s-4 2-5 0 1-4 3-7z" fill="#ffe27a"/>',
  lantern: '<path d="M18 12h12l-2 4h-8z M16 34h16l-2 5H18z" fill="#7a3a1a"/><rect x="14" y="16" width="20" height="18" rx="8" fill="#ffca3a"/><path d="M24 16v18M18 18c-2 5-2 9 0 14M30 18c2 5 2 9 0 14" stroke="#e8801a" stroke-width="1.800" fill="none"/>',
  honey: '<path d="M13 19h22l-2 17c0 2-3 4-9 4s-9-2-9-4z" fill="#ffb52a"/><rect x="11" y="13" width="26" height="7" rx="3.500" fill="#8a4a1a"/><path d="M17 20v7c0 3 4 3 4 0v-7" fill="#ffe27a"/>',
  mirror: '<circle cx="24" cy="20" r="13" fill="#e86ab0"/><circle cx="24" cy="20" r="9" fill="#d8f4ff"/><path d="M19 17l5-4" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M24 33v8" stroke="#e86ab0" stroke-width="5" stroke-linecap="round"/>',
  compass: '<circle cx="24" cy="24" r="15" fill="#fff4d8"/><circle cx="24" cy="24" r="15" fill="none" stroke="#a86a20" stroke-width="3"/><path d="M31 15l-4 11-6-5z" fill="#ff4a5a"/><path d="M17 33l4-11 6 5z" fill="#4a7ad8"/>',
  drum: '<path d="M11 18v15c0 8 26 8 26 0V18z" fill="#ff5a5a"/><ellipse cx="24" cy="18" rx="13" ry="5" fill="#fff0d0"/><path d="M12 22l7 14 5-13 5 13 7-14" stroke="#ffd23a" stroke-width="2" fill="none"/><path d="M13 8l9 9M35 8l-9 9" stroke="#8a4a1a" stroke-width="3" stroke-linecap="round"/>',
  moon: '<path d="M30 8c-12 0-20 8-19 18 1 9 9 15 18 14 5-1 9-3 11-7-13 1-19-12-10-25z" fill="#e8ecff"/><circle cx="34" cy="15" r="2.500" fill="#fff"/><circle cx="39" cy="23" r="1.600" fill="#fff"/>',
  cup: '<path d="M11 21h22v7c0 7-5 11-11 11s-11-4-11-11z" fill="#8ae0ff"/><path d="M33 23c9-2 8 11-1 9" stroke="#8ae0ff" stroke-width="3.500" fill="none"/><path d="M18 16c-3-4 3-5 0-9M26 16c-3-4 3-5 0-9" stroke="#fff" stroke-width="2.400" fill="none" stroke-linecap="round"/>',
  whistle: '<path d="M9 20h22v4h9v-5l1 0v12H30c0 6-4 10-10 10S9 36 9 29z" fill="#5ad8b0"/><circle cx="20" cy="29" r="4" fill="#1a7a5a"/>',
  crown: '<path d="M9 34 7 14l10 9 7-13 7 13 10-9-2 20z" fill="#ffd23a"/><rect x="9" y="33" width="30" height="6" rx="2" fill="#e89a10"/><circle cx="24" cy="29" r="3" fill="#ff3a7a"/><circle cx="15" cy="30" r="2" fill="#3ad0ff"/><circle cx="33" cy="30" r="2" fill="#5aff90"/>',
  crystal: '<path d="M24 40C11 31 8 24 8 19c0-10 12-12 16-4 4-8 16-6 16 4 0 5-3 12-16 21z" fill="#ff6ab0"/><path d="M14 17l8-3 2 9-6 3z" fill="#ffc0e0"/><path d="M28 14l8 4-6 8-5-4z" fill="#e0408a"/>',
  comet: '<circle cx="31" cy="30" r="9" fill="#ffe27a"/><path d="M26 23 8 8l13 19zM22 31 7 27l17 9zM33 21 26 8l12 13z" fill="#7ae8ff"/>',
  egg: '<path d="M24 8c8 0 14 13 14 21 0 7-6 11-14 11s-14-4-14-11c0-8 6-21 14-21z" fill="#ff8a3a"/><path d="M11 29l6-5 4 6 5-7 5 7 6-4" stroke="#ffe27a" stroke-width="3" fill="none" stroke-linejoin="round"/>',
};

export function charmSVG(id, rarity, { size = 0, face = true } = {}) {
  const [hi, mid, lo] = RING[rarity];
  const g = `g-${rarity}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"${size ? ` width="${size}" height="${size}"` : ''} class="charm-art">
<defs><radialGradient id="${g}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${hi}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient></defs>
<circle cx="24" cy="24" r="23" fill="url(#${g})" stroke="#fff" stroke-opacity=".75" stroke-width="1.600"/>
<g transform="translate(4.800 4.800) scale(.8)">${ART[id]}${face ? '<g fill="#3a1a4a"><circle cx="19.500" cy="26" r="2"/><circle cx="28.500" cy="26" r="2"/></g><path d="M21.500 29.500q2.500 2.600 5 0" stroke="#3a1a4a" stroke-width="1.600" fill="none" stroke-linecap="round"/><g fill="#ff6a9a" opacity=".65"><circle cx="15.500" cy="29.500" r="2.200"/><circle cx="32.500" cy="29.500" r="2.200"/></g>' : ''}</g>
<ellipse cx="17" cy="11" rx="9" ry="4.500" fill="#fff" opacity=".38" transform="rotate(-24 17 11)"/></svg>`;
}
