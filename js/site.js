// Shared page chrome: topbar + collapsible sidebar navigation (Geom style).
// Each page sets <body data-root="relative/path/to/site/root/" data-slug="page-slug">.

const NAV = [
  { label: 'Printable Shapes', href: '', slug: '',
    subLinks: [{ label: 'Platonic and Archimedean solids', href: '#platonic-archimedean' }] },
  { section: 'Landscape Blocks' },
  { label: 'Base Shape', href: 'landscape-blocks/base-shape/', slug: 'landscape-blocks/base-shape',
    subLinks: [{ label: 'Pentagon base', href: '#pentagon-base' }, { label: 'Tiling', href: '#tiling' },
      { label: 'Sloped top', href: '#sloped-top' }, { label: 'Print plate', href: '#print-plate' },
      { label: 'Alignment pins', href: '#alignment-pins' }, { label: 'Pins from above', href: '#pins-top-view' }, { label: 'Test pair', href: '#test-pair' }, { label: 'Flat hexagon', href: '#flat-hexagon' }] },
  { label: 'Plane', href: 'landscape-blocks/plane/', slug: 'landscape-blocks/plane',
    subLinks: [{ label: 'Plane', href: '#plane' }] },
  { label: 'Bowl', href: 'landscape-blocks/bowl/', slug: 'landscape-blocks/bowl',
    subLinks: [{ label: 'Bowl', href: '#bowl' }, { label: 'With water', href: '#with-water' }] },
  { label: 'Waves', href: 'landscape-blocks/waves/', slug: 'landscape-blocks/waves',
    subLinks: [{ label: 'Waves', href: '#waves' }] },
  { label: 'Rounded Peak', href: 'landscape-blocks/rounded-peak/', slug: 'landscape-blocks/rounded-peak',
    subLinks: [{ label: 'Rounded Peak', href: '#rounded-peak' }] },
  { label: 'Crater Peak', href: 'landscape-blocks/crater-peak/', slug: 'landscape-blocks/crater-peak',
    subLinks: [{ label: 'Crater Peak', href: '#crater-peak' }] },
  { label: 'Pointed Peak', href: 'landscape-blocks/pointed-peak/', slug: 'landscape-blocks/pointed-peak',
    subLinks: [{ label: 'Pointed Peak', href: '#pointed-peak' }] },
  { label: 'Options', href: 'landscape-blocks/options/', slug: 'landscape-blocks/options',
    subLinks: [{ label: 'Parts', href: '#parts' }, { label: 'Smoke', href: '#smoke' }, { label: 'On a plane', href: '#on-plane' },
      { label: 'On a rounded peak', href: '#on-rounded-peak' }, { label: 'On a crater peak, tall smoke', href: '#on-crater-peak-tall' }, { label: 'On a crater peak, short smoke', href: '#on-crater-peak-short' }] },
  { label: 'Print Sets', href: 'landscape-blocks/print-sets/', slug: 'landscape-blocks/print-sets',
    subLinks: [{ label: 'Green set', href: '#green' }, { label: 'Green set 2', href: '#green-2' }, { label: 'Yellow set', href: '#yellow' }, { label: 'Blue set', href: '#blue' },
      { label: 'White set', href: '#white' }, { label: 'Red set', href: '#red' }] },
];

const root = document.body.dataset.root || '';
const slug = document.body.dataset.slug || '';
const shell = document.getElementById('app-shell');

// Topbar with menu toggle
const topbar = document.createElement('header');
topbar.className = 'topbar';
topbar.innerHTML = `
  <div class="topbar-controls">
    <button class="topbar-toggle" id="sidebar-toggle" aria-label="Toggle sidebar">
      <svg width="18" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
        <line x1="0" y1="1" x2="18" y2="1"/><line x1="0" y1="7" x2="18" y2="7"/><line x1="0" y1="13" x2="18" y2="13"/>
      </svg>
    </button>
  </div>`;
document.body.prepend(topbar);

// Sidebar
const backdrop = document.createElement('div');
backdrop.className = 'sidebar-backdrop';
const nav = document.createElement('nav');
nav.className = 'sidebar';
nav.setAttribute('aria-label', 'Site navigation');
nav.innerHTML = '<ul class="sidebar-nav">' + NAV.map(item => {
  if (item.section) return `<li class="sidebar-section">${item.section}</li>`;
  const cur = item.slug === slug;
  const subs = cur && item.subLinks
    ? item.subLinks.map(s => `<li><a class="sub" href="${s.href}">${s.label}</a></li>`).join('') : '';
  return `<li><a href="${root}${item.href}index.html"${cur ? ' class="current"' : ''}>${item.label}</a></li>${subs}`;
}).join('') + '</ul>';
shell.prepend(backdrop, nav);

// Licence notice at the top of every page
const LICENCE_URL = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
const licence = document.createElement('p');
licence.className = 'licence';
licence.innerHTML = `<a href="${LICENCE_URL}" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>: `
  + 'free to share and adapt, with attribution, for non-commercial use, under the same licence.';
document.querySelector('.main-inner')?.prepend(licence);

// Open / close, remembered between pages (always closed on narrow screens at load)
const isMobile = () => window.innerWidth <= 768;
function applyOpen(open) {
  shell.classList.toggle('sidebar-open', open);
  try { localStorage.setItem('sidebar-open', String(open)); } catch (e) {}
  setTimeout(scaleDemoEmbeds, 250);
}
let stored = false;
try { stored = localStorage.getItem('sidebar-open') === 'true'; } catch (e) {}
shell.classList.add('no-transition');
applyOpen(isMobile() ? false : stored);
requestAnimationFrame(() => requestAnimationFrame(() => shell.classList.remove('no-transition')));
document.getElementById('sidebar-toggle').addEventListener('click', () => applyOpen(!shell.classList.contains('sidebar-open')));
backdrop.addEventListener('click', () => applyOpen(false));
nav.addEventListener('click', e => { if (e.target.closest('a') && isMobile()) applyOpen(false); });

// Scale fixed-size demo iframes to fit their container on narrow screens
function scaleDemoEmbeds() {
  document.querySelectorAll('.demo-embed').forEach(wrap => {
    const iframe = wrap.querySelector('iframe');
    if (!iframe) return;
    const scale = Math.min(1, wrap.clientWidth / 960);
    iframe.style.transform = scale < 1 ? `scale(${scale})` : '';
    wrap.style.height = scale < 1 ? `${Math.round(540 * scale)}px` : '';
  });
}
window.addEventListener('resize', scaleDemoEmbeds);
requestAnimationFrame(scaleDemoEmbeds);
