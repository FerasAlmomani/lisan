import './styles/base.css';
import './styles/landing.css';

// Load the simulator only when it scrolls near the viewport, so the page itself stays light.
const slot = document.getElementById('sim');
let loaded = false;
async function load() {
  if (loaded) return;
  loaded = true;
  const { mountSimulator } = await import('./sim-embed.js');
  mountSimulator(slot);
}
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        load();
      }
    },
    { rootMargin: '400px 0px' },
  );
  io.observe(slot);
} else {
  load();
}
document.querySelectorAll('a[href="#try"]').forEach((a) => a.addEventListener('click', load));
