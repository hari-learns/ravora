'use client';

import { useEffect, useRef } from 'react';
import styles from './Morph.module.css';

/*
  The rebrand, shown rather than said.

  Ravora's mark is a cube. Hexp's mark is twenty-five squares. A cube face cut
  three by three is nine squares, so the whole cube is twenty-seven tiles, and
  those same tiles are what land as the Hexp mark. Nothing is swapped out
  mid-flight: every square you end up looking at started as part of the cube.
  After a rest the tiles go back to being the cube and return, on a loop.

  The server renders the cube, so it is on screen before any script runs. The
  script then drives the tiles by writing `points` and `fill` straight onto the
  polygons; React never re-renders this tree.
*/

type Pt = readonly [number, number];
type Quad = readonly [Pt, Pt, Pt, Pt];
type Rgb = readonly [number, number, number];

const STAGE = 300;
const CENTRE: Pt = [150, 150];

/* Cube --------------------------------------------------------------------- */

// Edge length of the cube in stage units, and the three isometric edges that
// leave the vertex nearest the viewer (the centre of the hexagon).
const EDGE = 100;
const U: Pt = [-0.866 * EDGE, -0.5 * EDGE]; // back and to the left
const W: Pt = [0.866 * EDGE, -0.5 * EDGE]; // back and to the right
const D: Pt = [0, EDGE]; // straight down

// Sampled from the Ravora cube itself (src/app/icon.png) at each tile centre,
// so the cube here carries the logo's own gradient rather than a guess at it.
const TOP_HEX = [
  ['#7ed957', '#7ed957', '#7ed957'],
  ['#74c27c', '#7ed957', '#7ed957'],
  ['#6094c6', '#6aaba0', '#74c27c'],
];
const LEFT_HEX = [
  ['#8ae05c', '#95e660', '#a0ec65'],
  ['#94e660', '#a0ec65', '#abf269'],
  ['#9fec64', '#abf269', '#b6f96e'],
];
const RIGHT_HEX = [
  ['#68a5aa', '#6093c6', '#5982e3'],
  ['#6fb68f', '#68a5ab', '#6093c7'],
  ['#76c773', '#6fb690', '#67a4ac'],
];

/* Hexp mark ---------------------------------------------------------------- */

// The mark is drawn on an 81 unit square: 9 unit cells on a 12 unit pitch.
const MARK_SCALE = 2.6;
const MARK_ORIGIN = (STAGE - 81 * MARK_SCALE) / 2;
const ROWS = [0, 12, 24, 36, 48, 60, 72];

type Cell = readonly [number, number];
const column = (x: number): Cell[] => ROWS.map((y) => [x, y] as const);

// Three bars and the two diagonals that join them.
const LEFT_CELLS: Cell[] = [...column(0), [12, 60], [24, 48]];
const MIDDLE_CELLS: Cell[] = [...column(36), [48, 24], [60, 12]];
const RIGHT_CELLS: Cell[] = column(72);
const MARK_CELLS: Cell[] = [...LEFT_CELLS, ...MIDDLE_CELLS, ...RIGHT_CELLS];

const HEXP_BLUE: Rgb = [26, 80, 230];
const HEXP_LIGHT: Rgb = [123, 155, 244];

/* Geometry helpers --------------------------------------------------------- */

const hexToRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const at = (o: Pt, a: Pt, s: number, b: Pt, t: number): Pt => [
  o[0] + a[0] * s + b[0] * t,
  o[1] + a[1] * s + b[1] * t,
];

/** One cell of a face cut three by three, corners in a, then b order. */
const faceCell = (o: Pt, a: Pt, b: Pt, i: number, j: number): Quad => [
  at(o, a, i / 3, b, j / 3),
  at(o, a, (i + 1) / 3, b, j / 3),
  at(o, a, (i + 1) / 3, b, (j + 1) / 3),
  at(o, a, i / 3, b, (j + 1) / 3),
];

const centroid = (q: Quad): Pt => [
  (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4,
  (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4,
];

const markSquare = ([x, y]: Cell): Quad => {
  const s = 9 * MARK_SCALE;
  const x0 = MARK_ORIGIN + x * MARK_SCALE;
  const y0 = MARK_ORIGIN + y * MARK_SCALE;
  return [
    [x0, y0],
    [x0 + s, y0],
    [x0 + s, y0 + s],
    [x0, y0 + s],
  ];
};

const byReadingOrder = (a: Pt, b: Pt) => a[1] - b[1] || a[0] - b[0];

/* Tiles -------------------------------------------------------------------- */

type Tile = {
  /** Cube state: centre, and the four corners relative to it. */
  fromC: Pt;
  fromV: Quad;
  /** Mark state, same shape. */
  toC: Pt;
  toV: Quad;
  rgb: Rgb;
  /** 0 to 1: when this tile leaves, relative to the others. */
  order: number;
  /** 0 to 1 along the mark's rising diagonal, for the landing glint. */
  diag: number;
  /** Sideways bow of the flight path, so the tiles sweep rather than slide. */
  bow: Pt;
};

type RawTile = { quad: Quad; rgb: Rgb };

const relative = (q: Quad, c: Pt): Quad =>
  [
    [q[0][0] - c[0], q[0][1] - c[1]],
    [q[1][0] - c[0], q[1][1] - c[1]],
    [q[2][0] - c[0], q[2][1] - c[1]],
    [q[3][0] - c[0], q[3][1] - c[1]],
  ] as const;

/**
 * Pair the nine tiles of one face with the cells of one part of the mark.
 * Both sides are put in reading order first, so tiles keep their relative
 * places and paths rarely cross. Where a face has more tiles than the mark has
 * cells (the right face: nine tiles, seven cells) two tiles share a cell and
 * land stacked, which reads as one square.
 */
const pair = (face: RawTile[], cells: Cell[], slot: number): Tile[] => {
  const tiles = [...face].sort((a, b) => byReadingOrder(centroid(a.quad), centroid(b.quad)));
  const targets = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  return tiles.map((tile, k) => {
    const cell =
      targets[
        targets.length === tiles.length
          ? k
          : Math.round((k * (targets.length - 1)) / (tiles.length - 1))
      ];
    const to = markSquare(cell);
    const fromC = centroid(tile.quad);
    const toC = centroid(to);
    const dx = toC[0] - fromC[0];
    const dy = toC[1] - fromC[1];

    return {
      fromC,
      fromV: relative(tile.quad, fromC),
      toC,
      toV: relative(to, toC),
      rgb: tile.rgb,
      // Faces peel off left, top, right; each bar fills from the top down.
      order: slot * 0.36 + (cell[1] / 72) * 0.28,
      diag: (cell[0] + (72 - cell[1])) / 144,
      // A quarter of the travel, always to the same hand: a slow swirl.
      bow: [-dy * 0.26, dx * 0.26],
    };
  });
};

const buildTiles = (): Tile[] => {
  const top: RawTile[] = [];
  const left: RawTile[] = [];
  const right: RawTile[] = [];
  const leftOrigin: Pt = [CENTRE[0] + U[0], CENTRE[1] + U[1]];
  const towardCentre: Pt = [-U[0], -U[1]];

  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      // The top face is a diamond. Its corners are re-ordered (left, back,
      // right, near) so that it turns an eighth of a turn into a square
      // instead of folding through itself.
      const t = faceCell(CENTRE, U, W, i, j);
      top.push({ quad: [t[1], t[2], t[3], t[0]], rgb: hexToRgb(TOP_HEX[i][j]) });
      left.push({
        quad: faceCell(leftOrigin, towardCentre, D, i, j),
        rgb: hexToRgb(LEFT_HEX[j][i]),
      });
      right.push({ quad: faceCell(CENTRE, W, D, i, j), rgb: hexToRgb(RIGHT_HEX[j][i]) });
    }
  }

  return [
    ...pair(left, LEFT_CELLS, 0),
    ...pair(top, MIDDLE_CELLS, 1),
    ...pair(right, RIGHT_CELLS, 2),
  ];
};

const TILES = buildTiles();

/* Motion ------------------------------------------------------------------- */

const FLIGHT = 920; // one tile, cube to mark
const SPREAD = 560; // first tile leaving to last tile leaving
const TOTAL = FLIGHT + SPREAD;

// The piece loops: the mark rests, the tiles go back to being the cube, the
// cube holds long enough to be recognised, and they return.
const REST = 5000;
const CUBE_HOLD = 800;

// Tiles overlap a hair while the cube is whole (no seams between neighbours),
// and shrink to the mark's own cell-to-pitch ratio once it opens.
const SOLID = 1.035;
const OPEN = 0.8;

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

const fmt = (n: number) => Math.round(n * 100) / 100;

/** Where a tile is and what colour, for a given state of the piece. */
const pose = (
  tile: Tile,
  flight: number, // 0 cube, 1 mark (before per-tile stagger)
  open: number, // 0 solid cube, 1 tiles parted
  glint: number, // 0 to 1, the sweep after landing
  ox: number,
  oy: number,
) => {
  const p = clamp01((flight * TOTAL - tile.order * SPREAD) / FLIGHT);
  const e = easeInOut(p);
  const lift = Math.sin(Math.PI * p);

  // Opening the cube: each tile shrinks about its own centre and steps a
  // little away from the middle, like a held breath let go.
  const k = mix(SOLID, OPEN, open);
  const away = 0.1 * open;
  const fx = tile.fromC[0] + (tile.fromC[0] - CENTRE[0]) * away;
  const fy = tile.fromC[1] + (tile.fromC[1] - CENTRE[1]) * away;

  const spark = Math.max(0, 1 - Math.abs(glint * 1.5 - 0.25 - tile.diag) / 0.25);
  const scale = (1 + 0.2 * lift) * (1 + 0.09 * spark);

  const cx = mix(fx, tile.toC[0], e) + tile.bow[0] * lift + ox;
  const cy = mix(fy, tile.toC[1], e) + tile.bow[1] * lift + oy;

  let points = '';
  for (let c = 0; c < 4; c += 1) {
    const vx = mix(tile.fromV[c][0] * k, tile.toV[c][0], e) * scale;
    const vy = mix(tile.fromV[c][1] * k, tile.toV[c][1], e) * scale;
    points += `${fmt(cx + vx)},${fmt(cy + vy)} `;
  }

  const s = spark * 0.85;
  const r = mix(mix(tile.rgb[0], HEXP_BLUE[0], e), HEXP_LIGHT[0], s);
  const g = mix(mix(tile.rgb[1], HEXP_BLUE[1], e), HEXP_LIGHT[1], s);
  const b = mix(mix(tile.rgb[2], HEXP_BLUE[2], e), HEXP_LIGHT[2], s);

  return { points: points.trim(), fill: `rgb(${r | 0},${g | 0},${b | 0})` };
};

// What the server sends: the whole cube.
const INITIAL = TILES.map((tile) => pose(tile, 0, 0, 0, 0, 0));

/* Pointer play ------------------------------------------------------------- */

const REACH = 92; // how close the pointer has to be, in stage units
const PUSH = 5.2;
const SPRING = 0.085;
const DAMPING = 0.8;

type Tween = { elapsed: number; ms: number; apply: (t: number) => void; done: () => void };

export default function Morph() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);

  useEffect(() => {
    const button = buttonRef.current;
    const svg = svgRef.current;
    const shadow = shadowRef.current;
    if (!button || !svg || !shadow) return;

    const root = button.closest<HTMLElement>('[data-rebrand]') ?? document.documentElement;
    const polys = Array.from(svg.querySelectorAll<SVGPolygonElement>('[data-tile]'));

    // Reduced motion: the stylesheet already shows the finished mark in place
    // of the tiles. Reveal the copy and leave everything still.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.dataset.phase = 'hexp';
      button.disabled = true;
      return;
    }

    let dead = false;
    let raf = 0;
    let rest = 0;
    let last = 0;
    let busy = true; // a sequence is playing; clicks and pushes wait
    let flight = 0;
    let open = 0;
    let glint = 0;

    const tweens: Tween[] = [];
    const ox = new Float32Array(TILES.length);
    const oy = new Float32Array(TILES.length);
    const vx = new Float32Array(TILES.length);
    const vy = new Float32Array(TILES.length);
    const pointer = { x: 0, y: 0, near: false };

    const draw = () => {
      for (let i = 0; i < TILES.length; i += 1) {
        const next = pose(TILES[i], flight, open, glint, ox[i], oy[i]);
        polys[i].setAttribute('points', next.points);
        polys[i].setAttribute('fill', next.fill);
      }
      // The cube sits on the page; the mark is flat on it. The shadow goes
      // with the cube.
      shadow.style.opacity = String(clamp01(1 - flight * 2.4));
    };

    /** Spring every tile back home, and push the ones near the pointer. */
    const physics = (f: number) => {
      let moving = false;
      const pushing = pointer.near && !busy;

      for (let i = 0; i < TILES.length; i += 1) {
        if (pushing) {
          const dx = TILES[i].toC[0] + ox[i] - pointer.x;
          const dy = TILES[i].toC[1] + oy[i] - pointer.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          if (dist < REACH) {
            const fall = 1 - dist / REACH;
            const force = fall * fall * PUSH * f;
            vx[i] += (dx / dist) * force;
            vy[i] += (dy / dist) * force;
          }
        }
        vx[i] += -ox[i] * SPRING * f;
        vy[i] += -oy[i] * SPRING * f;
        const drag = Math.pow(DAMPING, f);
        vx[i] *= drag;
        vy[i] *= drag;
        ox[i] += vx[i] * f;
        oy[i] += vy[i] * f;

        if (
          Math.abs(ox[i]) > 0.02 ||
          Math.abs(oy[i]) > 0.02 ||
          Math.abs(vx[i]) > 0.02 ||
          Math.abs(vy[i]) > 0.02
        ) {
          moving = true;
        } else {
          ox[i] = 0;
          oy[i] = 0;
          vx[i] = 0;
          vy[i] = 0;
        }
      }
      return moving;
    };

    const tick = (now: number) => {
      raf = 0;
      if (dead) return;
      // A tab left in the background must pick up where it stopped, not skip
      // to the end, so the clock only ever advances a frame or two at a time.
      const dt = Math.min(now - (last || now), 50);
      last = now;

      for (let i = tweens.length - 1; i >= 0; i -= 1) {
        const tw = tweens[i];
        tw.elapsed += dt;
        const t = clamp01(tw.elapsed / tw.ms);
        tw.apply(t);
        if (t >= 1) {
          tweens.splice(i, 1);
          tw.done();
        }
      }

      const moving = physics(dt / 16.667);
      draw();

      // Nothing playing and every tile at rest: stop, and let the next
      // pointer move or click start the loop again.
      if (tweens.length > 0 || moving) {
        raf = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };

    const kick = () => {
      if (!raf && !dead) raf = requestAnimationFrame(tick);
    };

    const tween = (ms: number, apply: (t: number) => void = () => {}) =>
      new Promise<void>((done) => {
        tweens.push({ elapsed: 0, ms, apply, done });
        kick();
      });

    const cubeToMark = async (revealCopy: boolean) => {
      await tween(380, (t) => {
        open = easeOut(t);
      });
      const landing = tween(TOTAL, (t) => {
        flight = t;
      });
      if (revealCopy) {
        // The headline's second line arrives as the mark takes shape, not
        // after it: the two are one event.
        await tween(TOTAL * 0.6);
        root.dataset.phase = 'hexp';
      }
      await landing;
      await tween(820, (t) => {
        glint = t;
      });
      glint = 0;
    };

    const fail = (err: unknown) => {
      // Never leave the copy hidden because the decoration broke.
      console.warn('[morph] stopped:', err);
      root.dataset.phase = 'hexp';
    };

    /** Mark, back to cube, and return. Runs on a timer and on a click. */
    const roundTrip = async () => {
      if (busy || dead) return;
      busy = true;
      window.clearTimeout(rest);
      await tween(TOTAL * 0.62, (t) => {
        flight = 1 - t;
      });
      await tween(260, (t) => {
        open = 1 - easeInOut(t);
      });
      await tween(CUBE_HOLD);
      await cubeToMark(false);
      busy = false;
      if (pointer.near) kick();
      restThenLoop();
    };

    // A timer rather than a tween, so the frame loop can sleep while the mark
    // rests. In a background tab the tweens wait for the next frame anyway.
    const restThenLoop = () => {
      window.clearTimeout(rest);
      if (dead) return;
      rest = window.setTimeout(() => {
        roundTrip().catch(fail);
      }, REST);
    };

    const intro = async () => {
      // If the script was slow to arrive, the stylesheet's failsafe has
      // already shown the copy. Leave it shown rather than hide it again.
      const late = performance.now() > 3800;
      root.dataset.phase = late ? 'hexp' : 'cube';
      await tween(late ? 200 : 700);
      await cubeToMark(!late);
      busy = false;
      restThenLoop();
    };

    const onMove = (ev: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      if (box.width === 0) return;
      pointer.x = ((ev.clientX - box.left) / box.width) * STAGE;
      pointer.y = ((ev.clientY - box.top) / box.height) * STAGE;
      pointer.near =
        pointer.x > -REACH &&
        pointer.x < STAGE + REACH &&
        pointer.y > -REACH &&
        pointer.y < STAGE + REACH;
      if (pointer.near && !busy) kick();
    };
    const onLeave = () => {
      pointer.near = false;
    };
    const onClick = () => {
      roundTrip().catch(fail);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave, { passive: true });
    window.addEventListener('pointercancel', onLeave, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    button.addEventListener('click', onClick);

    intro().catch(fail);

    return () => {
      dead = true;
      window.clearTimeout(rest);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      window.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      button.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <div className={styles.wrap}>
      {/* The lattice the mark sits on. It switches on as the tiles land. */}
      <div className={styles.field} aria-hidden="true" data-field />

      <button
        ref={buttonRef}
        type="button"
        className={styles.stage}
        aria-label="Replay: the Ravora cube becomes the hexp mark"
        title="Play it again"
      >
        <svg
          ref={svgRef}
          className={styles.svg}
          viewBox={`0 0 ${STAGE} ${STAGE}`}
          width={STAGE}
          height={STAGE}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id="morph-shadow">
              <stop offset="0" stopColor="#0b0e14" stopOpacity="0.2" />
              <stop offset="1" stopColor="#0b0e14" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            ref={shadowRef}
            cx={CENTRE[0]}
            cy={CENTRE[1] + EDGE + 18}
            rx={EDGE * 0.92}
            ry={11}
            fill="url(#morph-shadow)"
            data-tiles
          />

          <g data-tiles>
            {INITIAL.map((tile, i) => (
              <polygon key={i} data-tile points={tile.points} fill={tile.fill} />
            ))}
          </g>

          {/* The finished mark, for reduced motion and for no script at all. */}
          <g className={styles.still} data-still fill="currentColor">
            {MARK_CELLS.map(([x, y]) => (
              <rect
                key={`${x}-${y}`}
                x={MARK_ORIGIN + x * MARK_SCALE}
                y={MARK_ORIGIN + y * MARK_SCALE}
                width={9 * MARK_SCALE}
                height={9 * MARK_SCALE}
              />
            ))}
          </g>
        </svg>
      </button>
    </div>
  );
}
