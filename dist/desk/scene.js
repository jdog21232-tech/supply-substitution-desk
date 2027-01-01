// The supply room drawing: three isometric floors, drawn as SVG from counts.
// Floor 1 is the storeroom with the cases on hand and the in-house transfer.
// Floor 2 is receiving, with one pallet for each item that passed.
// Floor 3 holds the items the spec check blocked.
// One drawn carton is one case, up to the number that fits.

const UNIT = 30;
const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const ROOM = { w: 8, d: 6 };
const LEFT = 234;
const FLOOR_TOP = [132, 371, 596];

export const SCENE = { width: 520, height: 842 };
export const SHELF_LIMIT = 28;
export const PALLET_LIMIT = 12;
export const HELD_LIMIT = 12;

/**
 * Project one point of a floor onto the drawing.
 *
 * :param floor: 0, 1 or 2.
 * :param x: Distance along the right wall.
 * :param y: Distance along the left wall.
 * :param z: Height.
 * :return: [x, y] in drawing units.
 */
export function project(floor, x, y, z) {
  return [
    Math.round((LEFT + (x - y) * COS * UNIT) * 10) / 10,
    Math.round((FLOOR_TOP[floor] + (x + y) * SIN * UNIT - z * UNIT) * 10) / 10,
  ];
}

class Floor {
  constructor(index) {
    this.index = index;
    this.parts = [];
  }

  at(x, y, z) {
    return project(this.index, x, y, z).join(" ");
  }

  poly(points, cls, extra = "") {
    this.parts.push(`<path class="${cls}" d="M${points.map(([x, y, z]) => this.at(x, y, z)).join("L")}Z"${extra}/>`);
  }

  line(points, cls) {
    this.parts.push(`<path class="${cls}" d="M${points.map(([x, y, z]) => this.at(x, y, z)).join("L")}"/>`);
  }

  // A box seen from above: top, left face (toward y) and right face (toward x).
  box(x, y, z, w, d, h, tone) {
    const [x2, y2, z2] = [x + w, y + d, z + h];
    this.poly([[x, y2, z], [x2, y2, z], [x2, y2, z2], [x, y2, z2]], `${tone}-l`);
    this.poly([[x2, y, z], [x2, y2, z], [x2, y2, z2], [x2, y, z2]], `${tone}-r`);
    this.poly([[x, y, z2], [x2, y, z2], [x2, y2, z2], [x, y2, z2]], `${tone}-t`);
  }

  shadow(x, y, w, d, reach = 0.5) {
    this.poly([[x, y, 0], [x + w + reach, y, 0], [x + w + reach, y + d + 0.12, 0], [x, y + d + 0.12, 0]], "sc-shadow", ' filter="url(#sc-soft)"');
  }

  // A carton: box, tape over the top and down the left face, and a label.
  carton(x, y, z, w, d, h, tone) {
    this.box(x, y, z, w, d, h, tone);
    const t1 = x + w * 0.42;
    const t2 = x + w * 0.58;
    this.poly([[t1, y, z + h], [t2, y, z + h], [t2, y + d, z + h], [t1, y + d, z + h]], `${tone}-tape`);
    this.poly([[t1, y + d, z + h], [t2, y + d, z + h], [t2, y + d, z + h * 0.68], [t1, y + d, z + h * 0.68]], `${tone}-tape`);
    const ly = y + d * 0.3;
    const lw = d * 0.46;
    this.poly([[x + w, ly, z + h * 0.3], [x + w, ly + lw, z + h * 0.3], [x + w, ly + lw, z + h * 0.72], [x + w, ly, z + h * 0.72]], `${tone}-label`);
    this.line([[x + w, ly + lw * 0.18, z + h * 0.58], [x + w, ly + lw * 0.82, z + h * 0.58]], `${tone}-mark`);
    this.line([[x + w, ly + lw * 0.18, z + h * 0.45], [x + w, ly + lw * 0.6, z + h * 0.45]], `${tone}-mark`);
  }

  // Text painted flat on the floor, running up the front right edge.
  floorText(text) {
    const [px, py] = project(this.index, ROOM.w - 0.22, ROOM.d - 0.3, 0);
    this.parts.push(`<text class="sc-floor-text" transform="matrix(${COS} ${-SIN} ${COS} ${SIN} ${px} ${py})">${text}</text>`);
  }

  room(wall) {
    const { w, d } = ROOM;
    this.parts.push(`<path class="sc-drop" filter="url(#sc-drop)" d="M${[[0.6, 0.6, -1.2], [w + 0.2, 0.6, -1.2], [w + 0.2, d + 0.2, -1.2], [0.6, d + 0.2, -1.2]].map((p) => this.at(...p)).join("L")}Z"/>`);
    this.box(-0.14, -0.14, -0.42, w + 0.28, d + 0.28, 0.42, "sc-slab");
    this.poly([[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0]], "sc-floor");
    for (let x = 1; x < w; x += 1) this.line([[x, 0, 0], [x, d, 0]], "sc-tile");
    for (let y = 1; y < d; y += 1) this.line([[0, y, 0], [w, y, 0]], "sc-tile");
    // Back walls with a thin cap, a skirting line and a light falloff.
    this.poly([[0, 0, 0], [0, d, 0], [0, d, wall], [0, 0, wall]], "sc-wall-l");
    this.poly([[0, 0, 0], [w, 0, 0], [w, 0, wall], [0, 0, wall]], "sc-wall-r");
    this.poly([[-0.14, -0.14, wall], [w, -0.14, wall], [w, 0, wall], [0, 0, wall], [0, d, wall], [-0.14, d, wall]], "sc-cap");
    this.poly([[w, -0.14, 0], [w, 0, 0], [w, 0, wall], [w, -0.14, wall]], "sc-cap-r");
    this.poly([[-0.14, d, 0], [0, d, 0], [0, d, wall], [-0.14, d, wall]], "sc-cap-l");
    this.line([[0, d, 0.18], [0, 0, 0.18], [w, 0, 0.18]], "sc-skirt");
    this.poly([[0, 0, 0], [w, 0, 0], [w, 0.55, 0], [0.55, 0.55, 0], [0.55, d, 0], [0, d, 0]], "sc-corner", ' filter="url(#sc-soft)"');
  }

  pallet(x, y, size) {
    this.shadow(x, y, size, size);
    for (const off of [0, 0.44, 0.88]) this.box(x, y + off * size, 0, size, size * 0.12, 0.14, "sc-wood");
    for (let i = 0; i < 5; i += 1) this.box(x + i * size * 0.205, y, 0.14, size * 0.18, size, 0.07, "sc-wood");
  }

  toString() {
    return `<g>${this.parts.join("")}</g>`;
  }
}

function stack(floor, { x, y, z, count, tone, w, d, h, cols = 2, rows = 2 }) {
  for (let index = 0; index < count; index += 1) {
    const layer = Math.floor(index / (cols * rows));
    const place = index % (cols * rows);
    floor.carton(x + (place % cols) * (w + 0.03), y + Math.floor(place / cols) * (d + 0.03), z + layer * (h + 0.01), w, d, h, tone);
  }
}

function storeroom({ onHandCases, transferCases, label }) {
  const floor = new Floor(0);
  floor.room(4.05);
  // Window light on the left wall.
  floor.poly([[0, 1.5, 1.95], [0, 4.6, 1.95], [0, 4.6, 3.35], [0, 1.5, 3.35]], "sc-pane");
  floor.line([[0, 3.05, 1.95], [0, 3.05, 3.35]], "sc-pane-bar");
  floor.line([[0, 1.5, 2.65], [0, 4.6, 2.65]], "sc-pane-bar");
  floor.poly([[0.95, 1.7, 0], [3.1, 2.3, 0], [3.1, 5.2, 0], [0.95, 4.6, 0]], "sc-beam", ' filter="url(#sc-soft)"');
  // Counter under the window with a screen and dispenser boxes.
  floor.shadow(0.1, 1.5, 0.95, 3.2, 0.45);
  floor.box(0.1, 1.55, 0, 0.85, 3.1, 1, "sc-unit");
  for (const y of [2.58, 3.61]) floor.line([[0.95, y, 0.08], [0.95, y, 0.95]], "sc-seam");
  for (const y of [2.06, 3.1, 4.13]) floor.line([[0.95, y - 0.16, 0.8], [0.95, y + 0.16, 0.8]], "sc-handle");
  floor.box(0.05, 1.5, 1, 0.97, 3.2, 0.09, "sc-top");
  floor.box(0.3, 1.75, 1.09, 0.3, 0.36, 0.05, "sc-steel");
  floor.box(0.42, 1.58, 1.18, 0.07, 0.86, 0.6, "sc-dark");
  floor.poly([[0.49, 1.64, 1.24], [0.49, 2.38, 1.24], [0.49, 2.38, 1.72], [0.49, 1.64, 1.72]], "sc-screen");
  floor.line([[0.49, 1.74, 1.6], [0.49, 2.1, 1.6]], "sc-screen-line");
  floor.line([[0.49, 1.74, 1.48], [0.49, 2.26, 1.48]], "sc-screen-line");
  floor.line([[0.49, 1.74, 1.36], [0.49, 1.98, 1.36]], "sc-screen-line");
  for (const y of [2.95, 3.42, 3.89]) {
    floor.box(0.25, y, 1.09, 0.5, 0.38, 0.28, "sc-bin");
    floor.poly([[0.38, y + 0.1, 1.37], [0.62, y + 0.1, 1.37], [0.62, y + 0.28, 1.37], [0.38, y + 0.28, 1.37]], "sc-slot");
  }
  // Rack along the right wall: 7 cartons across, 4 levels.
  const left = 1.02;
  const wide = 6.72;
  floor.shadow(left, 0.15, wide, 1.05, 0.2);
  const posts = [left, left + wide / 2 - 0.04, left + wide - 0.08];
  for (const x of posts) floor.box(x, 0.14, 0, 0.08, 0.08, 3.78, "sc-steel");
  const shown = Math.min(onHandCases, SHELF_LIMIT);
  for (let level = 0; level < 4; level += 1) {
    const z = 0.2 + level * 0.92;
    floor.box(left, 0.14, z - 0.08, wide, 1.02, 0.08, "sc-shelf");
    for (let slot = 0; slot < 7; slot += 1) {
      const place = level * 7 + slot;
      const x = left + 0.1 + slot * 0.94;
      if (place < shown) floor.carton(x, 0.24, z, 0.84, 0.84, 0.64, "sc-hand");
      else floor.poly([[x, 0.3, z + 0.005], [x + 0.84, 0.3, z + 0.005], [x + 0.84, 1.02, z + 0.005], [x, 1.02, z + 0.005]], "sc-empty");
    }
  }
  for (const x of posts) floor.box(x, 1.1, 0, 0.08, 0.08, 3.78, "sc-steel");
  // Transfer cart.
  const cx = 3.1;
  const cy = 3.5;
  floor.shadow(cx, cy, 2.3, 1.35, 0.5);
  for (const [x, y] of [[cx + 0.25, cy + 1.25], [cx + 2, cy + 1.25], [cx + 2.2, cy + 0.2]]) {
    const [wx, wy] = project(0, x, y, 0.13);
    floor.parts.push(`<ellipse class="sc-wheel" cx="${wx}" cy="${wy}" rx="4.4" ry="5"/><ellipse class="sc-hub" cx="${wx}" cy="${wy}" rx="1.6" ry="1.9"/>`);
  }
  floor.box(cx, cy, 0.28, 2.3, 1.35, 0.12, "sc-steel");
  floor.line([[cx, cy + 0.06, 0.4], [cx, cy + 0.06, 1.45], [cx, cy + 1.29, 1.45], [cx, cy + 1.29, 0.4]], "sc-rail");
  stack(floor, { x: cx + 0.16, y: cy + 0.16, z: 0.4, count: Math.min(transferCases, 4), tone: "sc-move", w: 0.96, d: 1, h: 0.66, cols: 2, rows: 1 });
  floor.floorText(label);
  return floor.toString();
}

function receiving({ pallets, label }) {
  const floor = new Floor(1);
  floor.room(2.7);
  // Dock door in the right wall, slats and a hazard sill.
  floor.poly([[4.35, 0, 0], [7.35, 0, 0], [7.35, 0, 2.2], [4.35, 0, 2.2]], "sc-door");
  for (let z = 0.3; z < 2.2; z += 0.27) floor.line([[4.35, 0, z], [7.35, 0, z]], "sc-seam");
  floor.line([[4.35, 0, 0], [4.35, 0, 2.2], [7.35, 0, 2.2], [7.35, 0, 0]], "sc-frame");
  floor.poly([[4.35, 0.05, 0], [7.35, 0.05, 0], [7.35, 0.4, 0], [4.35, 0.4, 0]], "sc-sill");
  // Scanner post.
  floor.shadow(0.55, 0.6, 0.4, 0.4, 0.3);
  floor.box(0.55, 0.6, 0, 0.34, 0.34, 1.25, "sc-unit");
  floor.box(0.5, 0.55, 1.25, 0.44, 0.44, 0.2, "sc-dark");
  // Parking marks, then the pallets from back to front.
  const spots = [[4.55, 0.95], [1.65, 2.75]];
  pallets.slice(0, 2).forEach((pallet, index) => {
    const [x, y] = spots[index];
    floor.line([[x - 0.25, y - 0.25, 0], [x + 2.35, y - 0.25, 0], [x + 2.35, y + 2.35, 0], [x - 0.25, y + 2.35, 0], [x - 0.25, y - 0.25, 0]], "sc-bay");
    floor.pallet(x, y, 2.1);
    stack(floor, { x: x + 0.05, y: y + 0.05, z: 0.21, count: Math.min(pallet.cases, PALLET_LIMIT), tone: index ? "sc-supb" : "sc-supa", w: 0.98, d: 0.98, h: 0.72 });
  });
  floor.floorText(label);
  return floor.toString();
}

function held({ blocked, label }) {
  const floor = new Floor(2);
  floor.room(2.2);
  const [x1, y1, x2, y2, top] = [1.15, 0.75, 6.9, 4.35, 2.1];
  floor.shadow(x1, y1, x2 - x1, y2 - y1, 0.3);
  const mesh = (from, to) => {
    const steps = 14;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = from[0] + (to[0] - from[0]) * t;
      const y = from[1] + (to[1] - from[1]) * t;
      floor.line([[x, y, 0], [x, y, top]], "sc-mesh");
    }
    for (let z = 0.35; z < top; z += 0.35) floor.line([[...from, z], [...to, z]], "sc-mesh");
  };
  mesh([x1, y1], [x2, y1]);
  mesh([x1, y1], [x1, y2]);
  floor.box(x1 - 0.04, y1 - 0.04, 0, 0.1, 0.1, top, "sc-steel");
  const spots = [[1.75, 1.35], [4.35, 1.35]];
  blocked.slice(0, 2).forEach((item, index) => {
    const [x, y] = blocked.length === 1 ? [3, 1.35] : spots[index];
    floor.pallet(x, y, 2.1);
    stack(floor, { x: x + 0.05, y: y + 0.05, z: 0.21, count: Math.min(item.cases, HELD_LIMIT), tone: "sc-held", w: 0.98, d: 0.98, h: 0.5 });
  });
  mesh([x1, y2], [x2, y2]);
  mesh([x2, y1], [x2, y2]);
  for (const [x, y] of [[x2, y1], [x1, y2], [x2, y2]]) floor.box(x - 0.05, y - 0.05, 0, 0.1, 0.1, top, "sc-steel");
  floor.line([[x1, y1, top], [x2, y1, top], [x2, y2, top], [x1, y2, top], [x1, y1, top]], "sc-rail");
  floor.floorText(label);
  return floor.toString();
}

/**
 * Draw the room.
 *
 * :param view: { onHandCases, transferCases, pallets: [{ cases }],
 *   blocked: [{ cases }], labels: [three floor names], title }.
 * :return: SVG markup. Labels must already be escaped.
 */
export function sceneSvg(view) {
  // Dotted lines tie the left and right corners of the floors together.
  const walls = [4.05, 2.7, 2.2];
  const guides = [0, 1].map((floor) => {
    const [lx, ly] = project(floor, 0, ROOM.d, -0.42);
    const [rx, ry] = project(floor, ROOM.w, 0, -0.42);
    const left = project(floor + 1, 0, ROOM.d, walls[floor + 1])[1];
    const right = project(floor + 1, ROOM.w, 0, walls[floor + 1])[1];
    return `<path class="sc-guide" d="M${lx} ${ly + 6}V${left - 5}M${rx} ${ry + 6}V${right - 5}"/>`;
  }).join("");
  return `<svg class="scene" viewBox="0 0 ${SCENE.width} ${SCENE.height}" role="img" aria-label="${view.title}">
    <defs>
      <filter id="sc-soft" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>
      <filter id="sc-drop" x="-30%" y="-50%" width="160%" height="200%"><feGaussianBlur stdDeviation="15"/></filter>
      <linearGradient id="sc-wall-left" x1="0" y1="0" x2="1" y2="0"><stop class="sc-g1" offset="0"/><stop class="sc-g2" offset="1"/></linearGradient>
      <linearGradient id="sc-wall-right" x1="0" y1="0" x2="1" y2="0"><stop class="sc-g3" offset="0"/><stop class="sc-g4" offset="1"/></linearGradient>
      <linearGradient id="sc-floor-fill" x1="0" y1="0" x2="1" y2="1"><stop class="sc-g5" offset="0"/><stop class="sc-g6" offset="1"/></linearGradient>
      <pattern id="sc-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="sc-hatch-bg" width="5" height="5"/><rect class="sc-hatch-ink" width="1.7" height="5"/></pattern>
    </defs>
    ${held({ blocked: view.blocked, label: view.labels[2] })}
    ${receiving({ pallets: view.pallets, label: view.labels[1] })}
    ${guides}
    ${storeroom({ onHandCases: view.onHandCases, transferCases: view.transferCases, label: view.labels[0] })}
  </svg>`;
}

/**
 * A tower of cubes, one for each target day. Days already covered are solid.
 *
 * :param covered: Days covered.
 * :param target: Target days.
 * :return: SVG markup, hidden from assistive technology. The gauge beside it
 *   says the same thing in text.
 */
export function dayTower(covered, target) {
  const size = 19;
  const dx = size * COS;
  const dy = size * SIN;
  const rise = 17;
  const perLayer = 4;
  const layers = Math.ceil(target / perLayer);
  const height = layers * rise + dy * 4 + 6;
  const spots = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const cubes = Array.from({ length: target }, (_, index) => {
    const [cx, cy] = spots[index % perLayer];
    const layer = Math.floor(index / perLayer);
    const x = dx * 2 + 3 + (cx - cy) * dx;
    const y = height - dy * 4 - 3 + (cx + cy) * dy - layer * rise;
    const on = index < covered ? "on" : "off";
    const face = (points, side) => `<path class="tw-${on}-${side}" d="M${points.map((p) => p.map((v) => Math.round(v * 10) / 10).join(" ")).join("L")}Z"/>`;
    return face([[x - dx, y + dy], [x, y + dy * 2], [x, y + dy * 2 - rise], [x - dx, y + dy - rise]], "l")
      + face([[x + dx, y + dy], [x, y + dy * 2], [x, y + dy * 2 - rise], [x + dx, y + dy - rise]], "r")
      + face([[x, y - rise], [x + dx, y + dy - rise], [x, y + dy * 2 - rise], [x - dx, y + dy - rise]], "t");
  }).join("");
  const width = dx * 4 + 6;
  return `<svg class="tower" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}" aria-hidden="true">${cubes}</svg>`;
}
