// Copies the wiring diagram from hardware/ (single source of truth) into the site.
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
copyFileSync(resolve(root, '../hardware/wiring.svg'), resolve(root, 'public/img/wiring.svg'));
