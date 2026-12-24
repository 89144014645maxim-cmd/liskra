// Hand-drawn landscapes behind the island trails, and the little things drifting over them.
// Drawn on a 360 x 312 sheet; the trail runs from the top left down to the bottom left,
// so the big shapes sit top right, middle left and bottom right.

const shadow = (x, y, rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.26}" fill="#000" opacity=".22"/>`;
const at = (x, y, s, body) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;

const tree = (x, y, s = 1) => at(x, y, s, `${shadow(0, 1, 24)}
  <path d="M-5 0 L-3-26 H3 L5 0Z" fill="#7a4a24"/>
  <circle cx="-13" cy="-32" r="16" fill="#1f7a48"/><circle cx="13" cy="-32" r="16" fill="#1f7a48"/><circle cx="0" cy="-46" r="20" fill="#2a9a55"/>
  <circle cx="-7" cy="-52" r="9" fill="#66cf6e"/><circle cx="-17" cy="-36" r="6" fill="#4db862"/><circle cx="10" cy="-37" r="5" fill="#4db862"/>`);

const mushroom = (x, y, s = 1) => at(x, y, s, `${shadow(0, 1, 14)}
  <path d="M-5 0 Q-7-12 -3-18 H3 Q7-12 5 0Z" fill="#fff1d6"/>
  <path d="M-18-16 Q-16-36 0-36 Q16-36 18-16 Q0-9 -18-16Z" fill="#ff5a6e"/>
  <circle cx="-7" cy="-25" r="3.4" fill="#fff"/><circle cx="6" cy="-29" r="2.6" fill="#fff"/><circle cx="10" cy="-19" r="2.2" fill="#fff"/>`);

const pine = (x, y, s = 1) => at(x, y, s, `${shadow(0, 1, 20)}
  <path d="M-3 0 V-12 H3 V0Z" fill="#4a3050"/>
  <path d="M-20-10 L0-38 L20-10Z" fill="#2b5c8a"/><path d="M-16-26 L0-52 L16-26Z" fill="#336a9c"/><path d="M-12-42 L0-66 L12-42Z" fill="#3d7cae"/>
  <path d="M-6-54 L0-66 L6-54 L2-57 L0-53 L-3-57Z" fill="#eefaff"/><path d="M-9-35 L0-52 L3-46 L-2-38Z" fill="#cfeeff" opacity=".6"/>`);

const crystal = (x, y, s = 1, a = '#9ee8ff', b = '#4aa8e8') => at(x, y, s, `${shadow(0, 1, 16)}
  <path d="M-8 0 L-12-26 L-3-44 L4-28 L2 0Z" fill="${b}"/><path d="M-12-26 L-3-44 L-3 0 L-8 0Z" fill="${a}"/>
  <path d="M1 0 L5-22 L13-30 L17-16 L12 0Z" fill="${b}"/><path d="M5-22 L13-30 L9 0 L1 0Z" fill="${a}"/>
  <path d="M-8-30 L-4-40" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`);

const rock = (x, y, s = 1, fill = '#5a2436') => at(x, y, s, `${shadow(0, 1, 22)}
  <path d="M-20 0 L-14-18 L-2-26 L14-16 L21 0Z" fill="${fill}"/><path d="M-14-18 L-2-26 L4-14 L-8-8Z" fill="#fff" opacity=".14"/>`);

const column = (x, y, h, s = 1) => at(x, y, s, `${shadow(0, 1, 15)}
  <path d="M-12 0 H12 V-6 H-12Z" fill="#8a7ab8"/>
  <path d="M-8-6 V${-h} L-3 ${-h - 6} L2 ${-h - 1} L8 ${-h - 8} V-6Z" fill="#a896d4"/>
  <path d="M-8-6 V${-h} L-3 ${-h - 6} V-6Z" fill="#c4b4ea"/><path d="M2-6 V${-h - 1}" stroke="#6a589c" stroke-width="2"/>`);

const snag = (x, y, s = 1) => at(x, y, s, `${shadow(0, 1, 14)}
  <path d="M0 0 C-2-18 3-28 -1-46 M0-22 C-8-28 -14-28 -19-40 M0-32 C8-36 12-40 15-52 M-10-30 L-18-29"
    fill="none" stroke="#1c0f45" stroke-width="5" stroke-linecap="round"/>`);

const tuft = (x, y, color) => `<path d="M${x} ${y} l3-9 l3 7 l3-12 l3 12 l3-7 l3 9z" fill="${color}"/>`;

const lolly = (x, y, s, color) => at(x, y, s, `${shadow(0, 1, 14)}<rect x="-2.5" y="-34" width="5" height="35" rx="2" fill="#fff4e8"/><circle cy="-44" r="17" fill="#fff6ea"/><path d="M0-44 a4 4 0 0 1 8 0 a8 8 0 0 1-16 0 a12 12 0 0 1 24 0 a16 16 0 0 1-32 0" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`);

const toyBlock = (x, y, s, color) => at(x, y, s, `${shadow(0, 1, 16)}<rect x="-14" y="-27" width="28" height="28" rx="4" fill="${color}" stroke="#fff4dc" stroke-width="3"/><path d="M0-21 l3 6 7 1 -5 5 1 7 -6-3 -6 3 1-7 -5-5 7-1z" fill="#fff4dc"/>`);
const cogwheel = (x, y, s) => at(x, y, s, `<g fill="none" stroke="#ffc83a"><circle cy="-18" r="15" stroke-width="8" stroke-dasharray="6 5.78"/><circle cy="-18" r="10" stroke-width="6"/></g>`);

const coral = (x, y, s, color) => at(x, y, s, `${shadow(0, 1, 16)}<path d="M0 0 V-34 M0-14 L-13-28 V-40 M0-20 L13-32 V-46 M-13-30 L-20-36" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/>`);

const LANDS = [
  // Emerald grove
  () => `<path d="M0 116 Q60 78 130 104 T260 84 T360 96 V312 H0Z" fill="#2f9b62" opacity=".55"/>
    <path d="M0 214 Q90 176 180 214 T360 204 V312 H0Z" fill="#1c7a50" opacity=".6"/>
    <path d="M0 286 Q110 262 220 288 T360 276 V312 H0Z" fill="#0f5a42" opacity=".8"/>
    ${tree(318, 62, 0.95)}${tree(352, 80, 0.72)}${tree(262, 46, 0.62)}${tree(34, 176, 1.05)}${tree(12, 138, 0.7)}${tree(322, 284, 1.15)}
    ${mushroom(280, 296, 1.1)}${mushroom(252, 304, 0.7)}${mushroom(74, 196, 0.8)}${mushroom(330, 190, 0.66)}
    ${tuft(150, 300, '#4fc270')}${tuft(224, 262, '#4fc270')}${tuft(96, 134, '#62d07a')}${tuft(296, 222, '#62d07a')}`,
  // Crystal peaks
  () => `<path d="M150 118 L250 8 L300 62 L332 34 L400 118Z" fill="#7fb2f0" opacity=".55"/>
    <path d="M225 36 L250 8 L276 36 L262 31 L252 42 L241 30Z M315 52 L332 34 L352 56 L338 51 L330 60Z" fill="#f2fbff"/>
    <path d="M-30 190 L52 96 L140 190Z" fill="#4f7fd0" opacity=".55"/><path d="M31 121 L52 96 L75 121 L62 118 L54 130 L43 117Z" fill="#eaf8ff"/>
    <path d="M0 232 Q80 196 190 236 T360 214 V312 H0Z" fill="#bfe4ff" opacity=".42"/>
    <path d="M0 290 Q120 260 230 288 T360 272 V312 H0Z" fill="#eaf8ff" opacity=".6"/>
    ${pine(330, 96, 0.8)}${pine(352, 116, 0.6)}${pine(30, 208, 0.95)}${pine(62, 196, 0.62)}${pine(320, 288, 1.05)}${pine(350, 270, 0.75)}
    ${crystal(262, 296, 1.15)}${crystal(24, 140, 0.7)}${crystal(318, 190, 0.8, '#e4c8ff', '#9a7ae8')}${crystal(150, 304, 0.6)}`,
  // Ember mountain
  () => `<path d="M168 128 L238 36 Q262 46 286 36 L372 128Z" fill="#5c1c34" opacity=".9"/>
    <ellipse cx="262" cy="39" rx="44" ry="22" fill="#ffb02a" opacity=".3"/><ellipse cx="262" cy="39" rx="24" ry="7" fill="#ffd23c"/>
    <path d="M254 41 C250 62 270 70 262 90 S246 112 254 128 L266 128 C260 112 280 98 276 82 S262 58 270 41Z" fill="#ff8a1e"/>
    <path d="M0 226 Q70 194 160 232 T360 212 V312 H0Z" fill="#7a2438" opacity=".6"/>
    <path d="M140 312 C170 280 236 302 262 278 S330 262 360 272 V296 C330 286 290 290 268 304 L240 312Z" fill="#ff7a1e" opacity=".85"/>
    <path d="M182 306 C210 292 240 298 264 284 S316 270 350 278" fill="none" stroke="#ffd23c" stroke-width="3" stroke-linecap="round"/>
    ${rock(26, 190, 1.2)}${rock(62, 204, 0.7)}${rock(324, 260, 1.15)}${rock(226, 298, 0.8)}${rock(332, 160, 0.7, '#6a2a3a')}
    ${snag(32, 148, 0.95)}${snag(336, 246, 0.8)}${crystal(70, 130, 0.6, '#ffd27a', '#ff7a3a')}`,
  // Misty ruins
  () => `<circle cx="300" cy="48" r="26" fill="#f4e8ff" opacity=".85"/><circle cx="290" cy="42" r="23" fill="#7a5cd0"/>
    <path d="M0 122 Q90 92 170 118 T360 104 V312 H0Z" fill="#4a3490" opacity=".5"/>
    <path d="M0 238 Q100 206 200 242 T360 224 V312 H0Z" fill="#2c1c66" opacity=".75"/>
    ${column(336, 108, 54, 0.9)}${column(300, 118, 34, 0.75)}${column(24, 204, 62)}${column(62, 214, 30, 0.8)}${column(318, 290, 46, 1.05)}
    ${snag(350, 190, 0.9)}${snag(252, 296, 0.75)}${snag(14, 132, 0.7)}
    <ellipse cx="80" cy="232" rx="90" ry="10" fill="#e8d8ff" opacity=".16"/><ellipse cx="282" cy="200" rx="100" ry="12" fill="#e8d8ff" opacity=".14"/><ellipse cx="220" cy="300" rx="130" ry="13" fill="#e8d8ff" opacity=".18"/>`,
  // Quiet shore
  () => `<circle cx="300" cy="44" r="20" fill="#ffe9a8" opacity=".9"/><circle cx="300" cy="44" r="34" fill="#ffe9a8" opacity=".18"/>
    <path d="M0 100 H360 V312 H0Z" fill="#1c6a96" opacity=".45"/>
    <path class="surf" d="M-20 132 q15-7 30 0 t30 0 M236 108 q15-7 30 0 t30 0 M6 236 q15-7 30 0 t30 0 M262 196 q15-7 30 0 t30 0 M120 286 q15-7 30 0 t30 0" fill="none" stroke="#bfefff" stroke-width="3" stroke-linecap="round" opacity=".65"/>
    <path d="M196 312 Q236 252 300 262 T360 252 V312Z" fill="#f4d79a"/><path d="M0 312 V262 Q40 252 70 282 T130 312Z" fill="#f4d79a" opacity=".85"/>
    <path class="beam" d="M322 212 L150 180 V232Z" fill="#fff3b0" opacity=".22"/>
    ${shadow(322, 276, 26)}<path d="M306 276 L312 220 H332 L338 276Z" fill="#fff4e4"/><path d="M308 258 L336 258 L335 245 L309 245Z M310 233 L334 233 L333 225 L311 225Z" fill="#ff5a6e"/>
    <path d="M310 220 V204 H334 V220Z" fill="#ffe27a"/><path d="M306 205 L322 190 L338 205Z" fill="#c8324a"/>
    <g transform="translate(44 168)"><path d="M-22 0 H22 L14 12 H-14Z" fill="#a8603a"/><path d="M0-2 V-34 L18-6Z" fill="#fff"/><path d="M-2-2 V-28 L-15-6Z" fill="#ffd0a0"/></g>
    ${rock(240, 296, 0.6, '#c89a6a')}${tuft(40, 286, '#4fb08a')}${tuft(342, 306, '#4fb08a')}`,
  // Candy isle
  () => `<path d="M0 112 Q70 70 150 100 T290 80 T360 92 V312 H0Z" fill="#ff9ac8" opacity=".5"/>
    <path d="M0 220 Q90 180 190 222 T360 206 V312 H0Z" fill="#c86aa8" opacity=".6"/>
    <path d="M0 290 Q110 262 220 290 T360 278 V312 H0Z" fill="#fff0f6" opacity=".85"/>
    ${lolly(322, 80, 1, '#ff5a8a')}${lolly(352, 108, 0.7, '#5ad8ff')}${lolly(30, 182, 1.05, '#ffd23a')}${lolly(10, 146, 0.65, '#9aff7a')}${lolly(326, 288, 1.1, '#c98cff')}
    ${mushroom(276, 298, 1)}${mushroom(74, 200, 0.75)}${crystal(264, 120, 0.6, '#ffd0ec', '#ff7ac0')}${tuft(150, 300, '#7ae8b8')}${tuft(230, 262, '#7ae8b8')}`,
  // Aurora edge
  () => `<path d="M-10 40 Q80 4 170 44 T370 26" fill="none" stroke="#46ffc8" stroke-width="16" opacity=".4" stroke-linecap="round"/>
    <path d="M-10 70 Q100 34 200 76 T370 54" fill="none" stroke="#c97aff" stroke-width="10" opacity=".4" stroke-linecap="round"/>
    <path d="M0 230 Q80 196 190 236 T360 214 V312 H0Z" fill="#6a8ae8" opacity=".4"/>
    <path d="M0 290 Q120 262 230 290 T360 272 V312 H0Z" fill="#cfe0ff" opacity=".55"/>
    ${pine(330, 108, 0.85)}${pine(30, 206, 1)}${pine(322, 290, 1.05)}${crystal(262, 296, 1.3, '#9affe0', '#2ac89a')}${crystal(24, 140, 0.9, '#e4c8ff', '#9a7ae8')}${crystal(318, 190, 1.1)}${crystal(150, 304, 0.8, '#ffc0e8', '#ff6ac0')}`,
  // Clockwork workshop
  () => `<circle cx="296" cy="52" r="30" fill="#fff6e0"/><path d="M296 52 V32 M296 52 L292 28" stroke="#3a2440" stroke-width="4" stroke-linecap="round"/><circle cx="296" cy="52" r="30" fill="none" stroke="#ffc83a" stroke-width="5"/>
    <path d="M0 226 Q90 196 180 228 T360 214 V312 H0Z" fill="#8a3a5a" opacity=".65"/>
    <path d="M0 292 Q110 270 220 294 T360 280 V312 H0Z" fill="#f0d0a0" opacity=".8"/>
    ${toyBlock(322, 96, 1, '#e8485a')}${toyBlock(322, 72, 0.75, '#3a9ae8')}${toyBlock(28, 186, 1.1, '#50b860')}${toyBlock(12, 144, 0.7, '#f0a830')}${toyBlock(324, 288, 1.2, '#9a68d8')}
    ${cogwheel(262, 120, 0.8)}${cogwheel(46, 120, 0.6)}${cogwheel(276, 292, 1)}${cogwheel(150, 306, 0.6)}`,
  // Moonlit lagoon
  () => `<circle cx="296" cy="48" r="26" fill="#fff6e0"/><circle cx="296" cy="48" r="42" fill="#fff6e0" opacity=".2"/>
    <path d="M40 0 L96 312 M150 0 L190 312 M250 0 L240 312" stroke="#bff4ff" stroke-width="22" opacity=".12"/>
    <path d="M0 232 Q90 204 180 236 T360 220 V312 H0Z" fill="#1a6a98" opacity=".7"/>
    <path d="M0 292 Q110 270 220 294 T360 280 V312 H0Z" fill="#f0d8a8" opacity=".9"/>
    ${coral(326, 290, 1.2, '#ff6a8a')}${coral(30, 200, 1.1, '#c86af0')}${coral(12, 150, 0.7, '#ffa04a')}${coral(262, 300, 0.8, '#3ad8c8')}${coral(344, 110, 0.9, '#ffd04a')}
    <path class="surf" d="M-20 132 q15-7 30 0 t30 0 M236 108 q15-7 30 0 t30 0 M120 286 q15-7 30 0 t30 0" fill="none" stroke="#dff8ff" stroke-width="3"/>`,
];

// Leaves, snow, sparks, wisps and bubbles.
const DRIFT = ['leaf', 'snow', 'ember', 'wisp', 'bubble', 'leaf', 'snow', 'ember', 'bubble'];

export function scenery(chapter, alive) {
  const i = chapter % LANDS.length;
  const bits = alive ? Array.from({ length: 11 }, (_, k) => {
    const x = (k * 37 + 7) % 97, y = (k * 53 + 11) % 88, d = 3.2 + ((k * 7) % 5) * 0.7, s = 0.65 + ((k * 3) % 4) * 0.18;
    return `<i style="left:${x}%;top:${y}%;animation-duration:${d}s;animation-delay:${-(k * 1.37) % d}s;scale:${s}"></i>`;
  }).join('') : '';
  return `<svg class="scenery" viewBox="0 0 360 312" preserveAspectRatio="none" aria-hidden="true">${LANDS[i]()}</svg>
    <div class="drift dr-${DRIFT[i]}">${bits}</div>`;
}
