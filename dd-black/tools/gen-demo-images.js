// Gera as ilustrações SVG dos produtos de demonstração (public/img/demo).
// Uso: node tools/gen-demo-images.js
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'img', 'demo');
fs.mkdirSync(out, { recursive: true });

const bg = (c1, c2) => `<defs><radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E27A"/><stop offset=".5" stop-color="#D4AF37"/><stop offset="1" stop-color="#9C7A1E"/></linearGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="14"/></filter></defs>
<rect width="800" height="800" fill="url(#g)"/>`;
const floor = (y = 600, w = 300) => `<ellipse cx="400" cy="${y}" rx="${w}" ry="26" fill="#000" opacity=".55" filter="url(#sh)"/>`;
const mark = `<text x="400" y="742" text-anchor="middle" font-family="Georgia,serif" font-size="22" letter-spacing="10" fill="url(#gold)" opacity=".75">D&amp;D BLACK</text>`;
const wrap = (inner, c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">${bg(c.bg1, c.bg2)}${inner}${mark}</svg>`;

function sneaker(c, high) {
  const collar = high
    ? 'M150 470 C150 420 160 330 175 250 L300 238 C318 300 330 340 360 360'
    : 'M150 470 C150 430 170 390 220 372 C260 360 300 352 330 340';
  return `${floor(588, 290)}
  <g stroke="#0006" stroke-width="3" stroke-linejoin="round">
    <path d="${collar} C400 330 430 300 460 300 C520 300 560 380 630 410 C690 432 700 470 690 505 L150 505 Z" fill="${c.upper}"/>
    <path d="M460 300 C520 300 560 380 630 410 C690 432 700 470 690 505 L560 505 C580 450 560 400 500 360 Z" fill="${c.toe}" opacity=".95"/>
    <path d="M200 470 C300 455 420 420 520 380 C560 365 600 370 620 395 C540 440 400 480 230 492 Z" fill="${c.accent}"/>
    ${high ? `<path d="M175 250 L300 238 L306 268 L180 282 Z" fill="${c.accent}"/>` : ''}
    <path d="M140 500 L700 500 C712 500 716 520 706 532 C690 552 660 560 620 560 L170 560 C140 560 128 540 130 520 C131 508 134 500 140 500 Z" fill="${c.sole}"/>
    <path d="M132 528 L712 528" stroke="${c.stripe}" stroke-width="7"/>
    <path d="M150 470 L150 505 L120 505 C118 480 128 466 150 470 Z" fill="${c.toe}"/>
  </g>
  <g stroke="${c.lace}" stroke-width="7" stroke-linecap="round">
    <path d="M372 352 L398 336"/><path d="M398 372 L426 352"/><path d="M426 390 L456 368"/><path d="M456 405 L488 384"/>
  </g>
  <circle cx="${high ? 240 : 250}" cy="${high ? 330 : 410}" r="16" fill="url(#gold)"/>`;
}
function runner(c) {
  return `${floor(588, 300)}
  <g stroke="#0006" stroke-width="3" stroke-linejoin="round">
    <path d="M140 480 C150 410 200 360 280 350 C330 344 360 320 400 300 C450 280 490 300 520 340 C560 380 640 400 690 440 C705 455 700 485 690 495 L150 498 Z" fill="${c.upper}"/>
    <path d="M300 360 C360 380 430 360 480 330 M330 440 C420 430 520 400 600 410" fill="none" stroke="${c.accent}" stroke-width="10"/>
    <path d="M130 495 C120 520 140 575 200 575 L600 575 C680 575 715 545 712 510 C710 495 700 490 690 492 Z" fill="${c.sole}"/>
    <path d="M160 540 C260 520 360 555 450 535 C540 515 620 545 700 525" fill="none" stroke="${c.stripe}" stroke-width="9"/>
  </g>
  <g stroke="${c.lace}" stroke-width="6" stroke-linecap="round"><path d="M410 318 L436 300"/><path d="M432 340 L460 320"/><path d="M455 360 L484 340"/></g>
  <circle cx="230" cy="420" r="15" fill="url(#gold)"/>`;
}
function hoodie(c) {
  return `${floor(690, 230)}
  <g stroke="#0007" stroke-width="3" stroke-linejoin="round">
    <path d="M300 170 C330 120 470 120 500 170 L600 210 C650 230 670 280 680 340 L700 560 L620 575 L600 400 L600 660 L200 660 L200 400 L180 575 L100 560 L120 340 C130 280 150 230 200 210 Z" fill="${c.upper}"/>
    <path d="M300 170 C320 260 480 260 500 170 C470 120 330 120 300 170 Z" fill="${c.toe}"/>
    <path d="M300 470 L500 470 L530 600 L270 600 Z" fill="${c.toe}" opacity=".8"/>
    <path d="M200 640 L600 640 L600 660 L200 660 Z M100 548 L180 562 L178 575 L100 560 Z M620 562 L700 548 L700 560 L620 575 Z" fill="${c.accent}"/>
  </g>
  <path d="M370 240 L365 330 M430 240 L435 330" stroke="${c.lace}" stroke-width="6" stroke-linecap="round"/>
  <text x="400" y="420" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="64" fill="url(#gold)">D&amp;D</text>`;
}
function tee(c) {
  return `${floor(670, 220)}
  <g stroke="#0007" stroke-width="3" stroke-linejoin="round">
    <path d="M320 160 C350 190 450 190 480 160 L620 210 L690 330 L600 370 L580 330 L580 650 L220 650 L220 330 L200 370 L110 330 L180 210 Z" fill="${c.upper}"/>
    <path d="M320 160 C350 205 450 205 480 160 C450 180 350 180 320 160 Z" fill="${c.accent}"/>
  </g>
  <text x="400" y="360" text-anchor="middle" font-family="Georgia,serif" font-size="86" fill="url(#gold)">D&amp;D</text>
  <text x="400" y="410" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="26" letter-spacing="14" fill="${c.lace}">BLACK</text>`;
}
function pants(c) {
  return `${floor(700, 200)}
  <g stroke="#0007" stroke-width="3" stroke-linejoin="round">
    <path d="M260 130 L540 130 L560 420 L580 690 L430 690 L400 300 L370 690 L220 690 L240 420 Z" fill="${c.upper}"/>
    <path d="M260 130 L540 130 L542 165 L258 165 Z" fill="${c.toe}"/>
    <path d="M238 390 L330 390 L325 500 L232 500 Z M470 390 L562 390 L568 500 L475 500 Z" fill="${c.toe}"/>
    <path d="M238 410 L330 410 M470 410 L562 410" stroke="${c.accent}" stroke-width="6"/>
  </g>
  <rect x="380" y="140" width="40" height="18" rx="4" fill="url(#gold)"/>`;
}
function cap(c) {
  return `${floor(560, 230)}
  <g stroke="#0007" stroke-width="3" stroke-linejoin="round">
    <path d="M200 470 C200 300 300 230 410 230 C520 230 600 300 610 470 Z" fill="${c.upper}"/>
    <path d="M410 232 L410 470 M300 260 C330 330 340 400 340 470 M520 260 C490 330 480 400 480 470" stroke="#0004" fill="none"/>
    <path d="M560 440 C640 450 720 480 720 520 C720 540 640 540 560 520 Z" fill="${c.toe}"/>
    <path d="M200 470 L610 470 L600 500 L210 500 Z" fill="${c.accent}"/>
  </g>
  <circle cx="410" cy="232" r="12" fill="${c.toe}"/>
  <text x="410" y="400" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="70" fill="url(#gold)">D&amp;D</text>`;
}
function bag(c) {
  return `${floor(640, 200)}
  <path d="M260 380 C260 180 540 180 540 380" fill="none" stroke="${c.accent}" stroke-width="22" stroke-linecap="round"/>
  <g stroke="#0007" stroke-width="3" stroke-linejoin="round">
    <rect x="220" y="360" width="360" height="260" rx="40" fill="${c.upper}"/>
    <path d="M220 420 L580 420" stroke="${c.toe}" stroke-width="10"/>
    <rect x="300" y="460" width="200" height="110" rx="18" fill="${c.toe}"/>
  </g>
  <rect x="380" y="405" width="40" height="30" rx="6" fill="url(#gold)"/>
  <text x="400" y="530" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="44" fill="url(#gold)">D&amp;D</text>`;
}

const items = {
  'phantom-low-black': [sneaker, { bg1: '#2a2a2a', bg2: '#070707', upper: '#151515', toe: '#1f1f1f', accent: '#D4AF37', sole: '#f2f2f2', stripe: '#d9d9d9', lace: '#0b0b0b' }, false],
  'phantom-low-panda': [sneaker, { bg1: '#3a3a3a', bg2: '#0a0a0a', upper: '#f5f5f5', toe: '#141414', accent: '#141414', sole: '#ffffff', stripe: '#e6e6e6', lace: '#ffffff' }, false],
  'phantom-low-sand': [sneaker, { bg1: '#4a3f2c', bg2: '#0d0b07', upper: '#d8c6a5', toe: '#b49a6c', accent: '#f4ecdc', sole: '#efe7d6', stripe: '#c8b48a', lace: '#f7f1e3' }, false],
  'royal-high-bred': [sneaker, { bg1: '#3a1414', bg2: '#080404', upper: '#141414', toe: '#b3121b', accent: '#b3121b', sole: '#f2f2f2', stripe: '#b3121b', lace: '#0b0b0b' }, true],
  'royal-high-gold': [sneaker, { bg1: '#3b3017', bg2: '#080603', upper: '#101010', toe: '#c9a233', accent: '#ffffff', sole: '#f5f1e6', stripe: '#c9a233', lace: '#f0d77a' }, true],
  'royal-high-mocha': [sneaker, { bg1: '#3a2a1f', bg2: '#0a0705', upper: '#f0e9df', toe: '#5c3b28', accent: '#5c3b28', sole: '#efe5d3', stripe: '#c7a37a', lace: '#f0e9df' }, true],
  'velocity-runner-grey': [runner, { bg1: '#30343a', bg2: '#07080a', upper: '#9aa1a9', toe: '#6b727a', accent: '#e8e8e8', sole: '#d8d8d8', stripe: '#7b8288', lace: '#f1f1f1' }],
  'velocity-runner-onyx': [runner, { bg1: '#26262a', bg2: '#050505', upper: '#1d1d1f', toe: '#111', accent: '#D4AF37', sole: '#2a2a2a', stripe: '#D4AF37', lace: '#ddd' }],
  'hoodie-signature-black': [hoodie, { bg1: '#2b2b2b', bg2: '#060606', upper: '#121212', toe: '#1b1b1b', accent: '#0a0a0a', lace: '#D4AF37' }],
  'hoodie-signature-cream': [hoodie, { bg1: '#4a4334', bg2: '#0c0a07', upper: '#e9e0cc', toe: '#ddd2ba', accent: '#cfc2a6', lace: '#8a7a55' }],
  'tee-crown-black': [tee, { bg1: '#2a2a2a', bg2: '#060606', upper: '#121212', accent: '#202020', lace: '#e8e8e8' }],
  'tee-crown-white': [tee, { bg1: '#454545', bg2: '#0a0a0a', upper: '#f4f4f4', accent: '#e2e2e2', lace: '#121212' }],
  'cargo-night': [pants, { bg1: '#2d302a', bg2: '#070806', upper: '#1f221c', toe: '#2b2f27', accent: '#D4AF37' }],
  'cap-monogram': [cap, { bg1: '#2a2a2a', bg2: '#060606', upper: '#131313', toe: '#1d1d1d', accent: '#0b0b0b' }],
  'bag-shoulder': [bag, { bg1: '#2f2a22', bg2: '#070605', upper: '#151515', toe: '#1f1f1f', accent: '#2a2a2a' }],
};
for (const [name, [fn, c, x]] of Object.entries(items)) {
  fs.writeFileSync(path.join(out, name + '.svg'), wrap(fn(c, x), c));
}
console.log('ok', Object.keys(items).length);
