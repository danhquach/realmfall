import { BANNER_HEIGHT, BANNER_WIDTH, banner, bannerScale } from '../art/village.ts';
import { TILE, type SpriteName } from '../art/sprites.ts';
import type { Realm } from '../core/realm.ts';
import { el, setLabel } from './dom.ts';

/** The sprite files, bundled by Vite. */
const urls = import.meta.glob<string>('../art/sprites/*.png', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** A loaded image for each sprite. */
function loadSprites(onLoad: () => void): Map<SpriteName, HTMLImageElement> {
  const images = new Map<SpriteName, HTMLImageElement>();
  for (const [path, url] of Object.entries(urls)) {
    const name = path.slice(path.lastIndexOf('/') + 1, -'.png'.length) as SpriteName;
    const img = new Image();
    img.addEventListener('load', onLoad);
    img.src = url;
    images.set(name, img);
  }
  return images;
}

/**
 * Builds the village banner (docs/design.md §15) inside `root` once and
 * returns the function that redraws it from a realm. The picture has no
 * controls; its text description is the canvas's accessible name. It is
 * redrawn only when what it shows or its size changes.
 */
export function mountVillage(root: HTMLElement): (realm: Realm) => void {
  const canvas = el('canvas', 'village');
  canvas.setAttribute('role', 'img');
  root.append(canvas);
  const ctx = canvas.getContext('2d');

  let realm: Realm | null = null;
  let drawn = '';
  const images = loadSprites(() => draw(true));

  function draw(force = false): void {
    if (!realm || !ctx) return;
    const plan = banner(realm);
    setLabel(canvas, plan.description);
    const scale = bannerScale(root.clientWidth);
    const key = `${scale} ${JSON.stringify(plan)}`;
    if (!force && key === drawn) return;
    drawn = key;
    canvas.width = BANNER_WIDTH * scale;
    canvas.height = BANNER_HEIGHT * scale;
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
    // Nearest-neighbour, so the pixels stay sharp at every whole-number scale.
    ctx.imageSmoothingEnabled = false;
    const size = TILE * scale;
    const tile = (name: SpriteName, x: number, y: number) => {
      const img = images.get(name);
      if (img?.complete && img.naturalWidth > 0) ctx.drawImage(img, x * size, y * size, size, size);
    };
    for (let y = 0; y < BANNER_HEIGHT / TILE; y++)
      for (let x = 0; x < BANNER_WIDTH / TILE; x++) tile('ground', x, y);
    for (const s of plan.sprites) tile(s.sprite, s.x, s.y);
    if (plan.more) {
      const { x, y, n } = plan.more;
      ctx.fillStyle = '#1a1c2c';
      ctx.fillRect(x * size, y * size, size, size);
      ctx.fillStyle = '#f4f4f4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${5 * scale}px monospace`;
      const cx = (x + 0.5) * size;
      ctx.fillText(`+${n}`, cx, (y + 0.32) * size, size);
      ctx.fillText('more', cx, (y + 0.72) * size, size);
    }
  }

  new ResizeObserver(() => draw()).observe(root);
  return (next) => {
    realm = next;
    draw();
  };
}
