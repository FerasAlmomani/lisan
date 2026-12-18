import './styles/sim.css';
import { createSimulator } from './ui/simulator.js';

export function mountSimulator(el) {
  el.innerHTML = '';
  return createSimulator(el, { mode: 'chess' });
}
