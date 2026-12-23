// Chubby little menu pictures with faces.
const face = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g fill="#3a1a4a"><circle cx="-5" cy="0" r="2.200"/><circle cx="5" cy="0" r="2.200"/></g><g fill="#fff"><circle cx="-4.300" cy="-.8" r=".8"/><circle cx="5.700" cy="-.8" r=".8"/></g><path d="M-2.600 3q2.600 2.800 5.200 0" stroke="#3a1a4a" stroke-width="1.600" fill="none" stroke-linecap="round"/><g fill="#ff5a8a" opacity=".6"><circle cx="-9" cy="3" r="2.400"/><circle cx="9" cy="3" r="2.400"/></g></g>`;
const O = 'stroke="#3a1a4a" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"';

const ART = {
  home: `<path d="M24 5 4 22h5v19h30V22h5z" fill="#fff0cc" ${O}/><path d="M24 5 4 22h40z" fill="#ff6a5a" ${O}/>${face(24, 30)}`,
  charm: `<path d="M16 6q8 8 16 0" fill="none" ${O}/><circle cx="24" cy="28" r="16" fill="#ffd45a" ${O}/><circle cx="24" cy="28" r="11.500" fill="#ffeaa0"/>${face(24, 27)}`,
  road: `<path d="M24 3l6.500 13.500L45 18 34.500 28.500 37 43l-13-7-13 7 2.500-14.500L3 18l14.500-1.500z" fill="#ffe45a" ${O}/>${face(24, 24)}`,
  sky: `<path d="M31 4C17 4 5 14 5 27c0 10 9 17 20 17 9 0 16-5 18-12-14 4-24-5-24-14 0-6 4-12 12-14z" fill="#cfe0ff" ${O}/><path d="M37 9l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffe45a" ${O}/>${face(17, 28, .85)}`,
  shop: `<path d="M9 17h30l3 25H6z" fill="#c88aff" ${O}/><path d="M16 21v-7c0-11 16-11 16 0v7" fill="none" ${O}/>${face(24, 30)}`,
  quests: `<rect x="9" y="7" width="30" height="36" rx="5" fill="#fff6e0" ${O}/><rect x="17" y="3" width="14" height="9" rx="3" fill="#5ad86a" ${O}/><path d="M15 36l3 3 5-6M27 37h7" fill="none" ${O}/>${face(24, 22)}`,
  daily: `<rect x="7" y="18" width="34" height="25" rx="4" fill="#ff7ab8" ${O}/><rect x="4" y="13" width="40" height="9" rx="3" fill="#ff5aa0" ${O}/><path d="M24 13v30" stroke="#ffe45a" stroke-width="6"/><path d="M24 13C18 1 7 6 15 13zm0 0c6-12 17-7 9 0z" fill="#ffe45a" ${O}/>${face(24, 31)}`,
  journal: `<path d="M5 9c7-4 14-3 19 1 5-4 12-5 19-1v31c-7-3-14-2-19 2-5-4-12-5-19-2z" fill="#ffe8c0" ${O}/><path d="M24 10v32" fill="none" ${O}/>${face(24, 26, 1.05)}`,
  event: `<circle cx="24" cy="28" r="16" fill="#ff4a6a" ${O}/><rect x="18" y="6" width="12" height="8" rx="2" fill="#ffd45a" ${O}/><path d="M9 23q15 7 30 0" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/>${face(24, 31)}`,
  lamp: `<path d="M16 17h16l3 26H13z" fill="#fff0cc" ${O}/><path d="M14 17 24 5l10 12z" fill="#ff6a5a" ${O}/><path d="M13 30h22" stroke="#ff6a5a" stroke-width="5"/><path d="M3 12l8 4M45 12l-8 4" stroke="#ffe45a" stroke-width="3" stroke-linecap="round"/>${face(24, 24, .8)}`,
  titan: `<circle cx="24" cy="29" r="16" fill="#ff8a5a" ${O}/><path d="M11 17 9 4l9 6 6-8 6 8 9-6-2 13z" fill="#ffd23a" ${O}/>${face(24, 31)}`,
  season: `<path d="M9 8h30v34l-7-5-8 6-8-6-7 5z" fill="#3fd0b0" ${O}/><path d="M24 11l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffe45a" ${O}/>${face(24, 33, .7)}`,
  abyss: `<circle cx="24" cy="25" r="19" fill="#5a3ab8" ${O}/><path d="M24 25c4-6 14-4 12 4-3 11-21 10-24-1-3-13 14-21 26-13" fill="none" stroke="#8ae8ff" stroke-width="3" stroke-linecap="round"/>${face(24, 24, .85)}`,
};

export const sticker = (name) => `<svg class="sticker" viewBox="0 0 48 48" aria-hidden="true">${ART[name]}</svg>`;
