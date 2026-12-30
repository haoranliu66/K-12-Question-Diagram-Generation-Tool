import { catalog, themes } from '#catalog';
import { derive } from '#model';

export const WIDTH = 720,
  HEIGHT = 500;
const ns = 'http://www.w3.org/2000/svg';
const fmt = (n) => {
  if (!Number.isFinite(n)) throw Error('计算结果无效，无法出图');
  return +n.toFixed(4);
};
const labelValue = (n) => String(+n.toPrecision(6)).replace('-', '−');
function node(name, attributes = {}, text) {
  const el = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  if (text != null) el.textContent = text;
  return el;
}
function byScale(x) {
  if (!x) return 1;
  const power = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 2.5, 5, 10].find((n) => n * power >= x - 1e-12) * power;
}

class Plot {
  constructor(q) {
    this.q = q;
    this.ink = themes[q.style.theme];
    this.stroke = q.style.weight;
    this.font = q.style.font;
    this.aux = q.stage === 'explain';
    this.labels = [];
    this.svg = node('svg', {
      xmlns: ns,
      viewBox: '0 0 720 500',
      width: WIDTH,
      height: HEIGHT,
      role: 'img',
      'aria-label': catalog[q.type].name,
    });
    this.svg.append(node('title', {}, catalog[q.type].name));
    this.layers = {};
    for (const name of ['grid', 'fill', 'body', 'extra', 'points', 'labels']) {
      const layer = node('g', {
        fill: 'none',
        stroke: this.ink,
        'stroke-width': this.stroke,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'data-layer': name,
      });
      this.layers[name] = layer;
      this.svg.append(layer);
    }
  }
  add(tag, attrs, layer = 'body') {
    const el = node(tag, attrs);
    this.layers[layer].append(el);
    return el;
  }
  line([x, y], [x2, y2], layer = 'body', more = {}) {
    return this.add('line', { x1: fmt(x), y1: fmt(y), x2: fmt(x2), y2: fmt(y2), ...more }, layer);
  }
  chain(points, layer = 'body', attrs = {}) {
    return this.add(
      'polyline',
      { points: points.map((p) => p.map(fmt).join(',')).join(' '), ...attrs },
      layer,
    );
  }
  dash(a, b) {
    this.line(a, b, 'extra', { 'stroke-dasharray': '8 6', 'stroke-width': this.stroke * 0.85 });
  }
  dot([x, y], r = 4.1) {
    this.add('circle', { cx: fmt(x), cy: fmt(y), r, stroke: 'none', fill: this.ink }, 'points');
  }
  tag(id, text, x, y, opts = {}) {
    if (id && !this.q.style.labels && !opts.required) return;
    const { size = this.font, italic = true, places = [[0, 0]], locked = false } = opts;
    this.labels.push({ id, text, x, y, size, italic, places, locked });
  }
  number(text, x, y, places = [[0, 0]]) {
    this.tag('', text, x, y, {
      size: Math.max(15, this.font * 0.8),
      italic: false,
      places,
      locked: true,
    });
  }
  arrow(a, b) {
    const [x, y] = b;
    this.line(a, b, 'body', { 'stroke-width': this.stroke * 0.78 });
    const pts =
      a[0] === x
        ? [
            [x - 5, y + 14],
            [x, y],
            [x + 5, y + 14],
          ]
        : [
            [x - 14, y - 5],
            [x, y],
            [x - 14, y + 5],
          ];
    this.chain(pts, 'body', { fill: this.ink, 'stroke-width': 1 });
  }
  axes(X, Y, x0, x1, y0, y1) {
    this.arrow([X(x0) - 7, Y(0)], [X(x1) + 24, Y(0)]);
    this.arrow([X(0), Y(y0) + 7], [X(0), Y(y1) - 24]);
    this.tag('X', 'x', X(x1) + 43, Y(0) + 3, { required: true });
    this.tag('Y', 'y', X(0) + 20, Y(y1) - 25, { required: true });
    this.tag('O', 'O', X(0), Y(0), {
      size: this.font * 0.92,
      places: [
        [-16, 18],
        [17, 18],
        [-18, -20],
        [18, -20],
      ],
    });
  }
  tickGrid(X, Y, left, right, bottom, top, step, frequency) {
    const minor = { stroke: '#c6d1da', 'stroke-width': 1.05 };
    const tick = { 'stroke-width': this.stroke * 0.65 };
    for (let i = Math.round(left / step); i <= Math.round(right / step); i++)
      if (i) {
        const v = i * step,
          x = X(v);
        if (this.q.style.grid) this.line([x, Y(top)], [x, Y(bottom)], 'grid', minor);
        this.line([x, Y(0)], [x, Y(0) - 5], 'body', tick);
        if (i % frequency === 0) this.number(labelValue(v), x, Y(bottom) + Math.max(24, this.font + 3));
      }
    for (let i = Math.round(bottom / step); i <= Math.round(top / step); i++)
      if (i) {
        const v = i * step,
          y = Y(v);
        if (this.q.style.grid) this.line([X(left), y], [X(right), y], 'grid', minor);
        this.line([X(0), y], [X(0) + 5, y], 'body', tick);
        if (i % frequency === 0) this.number(labelValue(v), X(left) - Math.max(32, 1.55 * this.font), y);
      }
  }
}

// Clip finite graph segments to their window. Never connect disconnected branches.
function trace(plot, X, Y, left, right, low, high, fn, layer, attrs = {}, count = 600) {
  let path = [],
    prev,
    segments = 0;
  const flush = () => {
    if (path.length >= 2) {
      plot.chain(path, layer, attrs);
      segments++;
    }
    path = [];
  };
  for (let i = 0; i <= count; i++) {
    const x = left + ((right - left) * i) / count,
      y = fn(x);
    if (!Number.isFinite(y)) {
      flush();
      prev = null;
      continue;
    }
    if (prev) {
      const [a, b] = prev;
      const cut = (h) => [X(a + ((x - a) * (h - b)) / (y - b)), Y(h)];
      if ((b < low && y >= low) || (b > high && y <= high)) path.push(cut(b < low ? low : high));
      if ((y < low && b >= low) || (y > high && b <= high)) {
        path.push(cut(y < low ? low : high));
        flush();
      }
    }
    if (y >= low && y <= high) path.push([X(x), Y(y)]);
    prev = [x, y];
  }
  flush();
  if (!segments) throw Error('曲线不在当前坐标范围中，请调整范围');
}

function chord(g, p, m) {
  const s = 191 / p.radius;
  const t = Object.fromEntries(Object.entries(m).map(([k, [x, y]]) => [k, [360 + x * s, 250 - y * s]]));
  const { O, A, B, C, D, E, F, G } = t;
  g.add('circle', { cx: 360, cy: 250, r: 191 });
  g.line(A, D);
  g.line(B, C);
  g.chain([B, A, C]);
  g.dot(O, 3.5);
  const [x, y] = E,
    size = Math.min(15, (D[0] - x) * 0.65, (C[1] - y) * 0.48);
  if (size < 6 || E[0] - O[0] < 14) throw Error('弦太靠近圆心或端点，无法清晰表示垂足');
  g.chain(
    [
      [x, y - size],
      [x + size, y - size],
      [x + size, y],
    ],
    'body',
    { 'stroke-width': g.stroke * 0.78 },
  );
  if (g.aux) {
    g.dash(B, G);
    g.dash(G, C);
    g.dot(F, 3.2);
  }
  const positions = {
    A: [-24, 1],
    D: [24, 1],
    O: [-7, 22],
    E: [-19, 22],
    B: [16, -18],
    C: [16, 18],
    F: [-23, -4],
    G: [-14, 19],
  };
  for (const [k, places] of Object.entries(positions)) {
    if ((k === 'F' || k === 'G') && !g.aux) continue;
    g.tag(k, k, ...t[k], { places: [places] });
  }
}
function functions(g, p, m) {
  const step = byScale(Math.max(p.x, Math.abs(m.A[1]), Math.abs(p.intercept)) / 4);
  const left = -step,
    right = 6 * step,
    bottom = -Math.max(2, Math.ceil(-Math.min(p.intercept, m.A[1]) / step)) * step,
    top = 6 * step;
  const size = Math.min(52, 364 / ((top - bottom) / step));
  const X = (x) => 360 + size * (x / step - 2.5),
    Y = (y) => 62 + size * (6 - y / step);
  g.axes(X, Y, left, right, bottom, top);
  g.tickGrid(X, Y, left, right, bottom, top, step, 1);
  trace(g, X, Y, left, right, bottom, top, (x) => p.slope * x + p.intercept, 'body', {}, 1);
  if (p.reciprocal) trace(g, X, Y, m.factor / top, right, bottom, top, (x) => m.factor / x, 'body');
  const pos = [X(p.x), Y(m.A[1])];
  g.dot(pos);
  if (g.aux) {
    g.dash(pos, [pos[0], Y(0)]);
    g.dash(pos, [X(0), pos[1]]);
  }
  g.tag('A', 'A', ...pos, {
    places: [
      [5, -29],
      [34, -1],
      [-30, 0],
      [2, 29],
    ],
  });
}
function paper(g, p, m) {
  const r = p.extent,
    X = (x) => 360 + (183 * x) / r,
    Y = (y) => 245 - (183 * y) / r;
  g.axes(X, Y, -r, r, -r, r);
  g.tickGrid(X, Y, -r, r, -r, r, p.step, m.divisions >= 10 ? 5 : m.divisions >= 6 ? 2 : 1);
  if (g.aux) {
    trace(g, X, Y, -r, r, -r, r, (x) => p.a * x * x + p.b * x + p.c, 'extra');
    trace(
      g,
      X,
      Y,
      -r,
      r,
      -r,
      r,
      (x) => p.slope * x + p.intercept,
      'extra',
      { 'stroke-dasharray': '9 5' },
      1,
    );
  }
}
function ellipse(g, p, { a, b, c }) {
  const scale = Math.min(268 / a, 178 / b),
    rx = a * scale,
    ry = b * scale;
  if (ry < 20 || c * scale < 23 || rx - c * scale < 10)
    throw Error('离心率使焦点或椭圆过于拥挤，请调整参数');
  const X = (x) => 360 + x * scale,
    Y = (y) => 250 - y * scale;
  g.axes(X, Y, -a - 25 / scale, a + 21 / scale, -b - 21 / scale, b + 15 / scale);
  g.add('ellipse', { cx: 360, cy: 250, rx: fmt(rx), ry: fmt(ry) });
  if (g.aux)
    g.add(
      'path',
      {
        d: `M360 ${fmt(250 - ry)} A${fmt(ry)} ${fmt(ry)} 0 0 1 360 ${fmt(250 + ry)}`,
        'stroke-dasharray': '8 6',
      },
      'extra',
    );
  g.dot([X(c), 250]);
  g.tag('F', 'F', X(c), 250, {
    places: [
      [0, 22],
      [-12, 23],
      [-21, 24],
      [-22, -24],
    ],
  });
  g.tag('C', 'C', X(-a * 0.75), Y(b * Math.sqrt(1 - 0.75 ** 2)), {
    places: [
      [-18, -20],
      [-20, -24],
    ],
  });
}
function motion(g, p) {
  const last = p.points.at(-1)[0],
    vs = p.points.map((v) => v[1]);
  const dt = byScale(last / 5),
    tMax = Math.ceil(last / dt - 1e-10) * dt;
  const max = Math.max(0, ...vs),
    min = Math.min(0, ...vs);
  const dv = byScale((max - min || 1) / 4),
    vMax = Math.ceil(max / dv) * dv || dv,
    vMin = Math.floor(min / dv) * dv;
  const X = (t) => 103 + (t * 500) / tMax,
    Y = (v) => 84 + ((vMax - v) * 332) / (vMax - vMin);
  g.arrow([X(0) - 8, Y(0)], [632, Y(0)]);
  g.arrow([X(0), Y(vMin) + 12], [X(0), 48]);
  g.tag('T', 't / s', 668, Y(0), { italic: false, required: true });
  g.tag('V', 'v / (m·s⁻¹)', 165, 25, { size: g.font * 0.94, italic: false, required: true });
  g.tag('O', 'O', X(0) - 19, Y(0) + 20);
  const grid = { stroke: '#c3ced7', 'stroke-width': 1, 'stroke-dasharray': '5 5' };
  for (let i = 1; i <= Math.round(tMax / dt); i++) {
    const x = X(i * dt);
    if (g.q.style.grid) g.line([x, Y(vMin)], [x, Y(vMax)], 'grid', grid);
    g.line([x, Y(0)], [x, Y(0) - 6]);
    g.number(labelValue(i * dt), x, Y(vMin) + 26);
  }
  for (let j = Math.round(vMin / dv); j <= Math.round(vMax / dv); j++)
    if (j) {
      const y = Y(j * dv);
      if (g.q.style.grid) g.line([X(0), y], [X(tMax), y], 'grid', grid);
      g.line([X(0), y], [X(0) + 6, y]);
      g.number(labelValue(j * dv), X(0) - 33, y);
    }
  const data = p.points.map(([t, v]) => [X(t), Y(v)]);
  if (g.aux)
    g.chain([[data[0][0], Y(0)], ...data, [data.at(-1)[0], Y(0)]], 'fill', {
      stroke: 'none',
      fill: g.ink,
      'fill-opacity': 0.14,
    });
  g.chain(data, 'body', { 'stroke-width': g.stroke * 1.4 });
  for (const point of data) g.dot(point, 3.3);
}
function circuit(g, p, m) {
  const contacts = [100, 360, 620],
    [a, b] = m.across.map((i) => contacts[i]),
    center = (a + b) / 2;
  const top = 222;
  for (const [i, x] of [
    [1, 230],
    [2, 490],
  ]) {
    g.add('rect', { x: x - 65, y: top - 23, width: 130, height: 46 });
    g.line([x - 130, top], [x - 65, top]);
    g.line([x + 65, top], [x + 130, top]);
    g.tag('R' + i, i === 1 ? 'R₁' : 'R₂', x, top - 50);
  }
  g.chain([
    [a, top],
    [a, 97],
    [center - 31, 97],
  ]);
  g.chain([
    [center + 31, 97],
    [b, 97],
    [b, top],
  ]);
  g.add('circle', { cx: center, cy: 97, r: 31 });
  g.tag('V', 'V', center, 97, { italic: false, locked: true, required: true });
  for (const x of [a, b]) {
    g.dot([x, top], 5);
    if (g.aux) g.add('circle', { cx: x, cy: top, r: 14, 'stroke-dasharray': '4 4' }, 'extra');
  }
  g.chain([
    [100, top],
    [52, top],
    [52, 385],
    [279, 385],
  ]);
  g.chain([
    [300, 385],
    [450, 385],
  ]);
  g.line([279, 353], [279, 417]);
  g.line([300, 368], [300, 402], 'body', { 'stroke-width': g.stroke * 2.2 });
  g.tag('Plus', '+', 253, 361, { italic: false, required: true });
  g.tag('Minus', '−', 323, 361, { italic: false, required: true });
  g.chain([
    [525, 385],
    [668, 385],
    [668, top],
    [620, top],
  ]);
  g.line([450, 385], [525, p.closed ? 385 : 351]);
  g.dot([450, 385], 5);
  g.dot([525, 385], 5);
  g.tag('S', 'S', 488, 421);
}

// Sample outlines in SVG units, independent of zoom. Text is measured after fonts load.
function obstacles(g) {
  const samples = [];
  for (const layer of ['body', 'extra', 'points'])
    for (const el of g.layers[layer].children) {
      const len = el.getTotalLength(),
        n = Math.max(1, Math.ceil(len / 1.6));
      const r = Number(el.getAttribute('stroke-width') || g.stroke) / 2 + 1;
      for (let i = 0; i <= n; i++) {
        const { x, y } = el.getPointAtLength((i * len) / n);
        samples.push([x, y, r]);
      }
    }
  return samples;
}
const morePositions = [
  [18, -20],
  [-18, -20],
  [-18, 21],
  [18, 21],
  [0, -28],
  [0, 28],
  [-27, 0],
  [27, 0],
  [30, -24],
  [-30, 24],
  [30, 24],
  [-30, -24],
  [0, 38],
  [0, -38],
  [-37, 0],
  [37, 0],
  [7, -41],
  [-7, 41],
  [-40, -16],
  [40, 16],
  [0, -46],
  [0, 46],
];
function arrange(g) {
  const samples = obstacles(g),
    taken = [],
    errors = [],
    positions = {};
  const fits = ({ x, y, width: w, height: h }) =>
    w > 0 &&
    h > 0 &&
    x > 2 &&
    y > 2 &&
    x + w < WIDTH - 2 &&
    y + h < HEIGHT - 2 &&
    taken.every(
      (r) => r.x + r.width + 2 < x || r.x > x + w + 2 || r.y + r.height + 2 < y || r.y > y + h + 2,
    ) &&
    samples.every(([u, v, r]) => u < x - r || u > x + w + r || v < y - r || v > y + h + r);
  // Manual placements take priority over automatically movable annotations.
  const priority = (l) => (l.locked ? 2 : g.q.offsets[l.id] ? 1 : 0);
  for (const l of g.labels.sort((a, b) => priority(b) - priority(a))) {
    const text = node(
      'text',
      {
        fill: g.ink,
        stroke: 'none',
        'font-size': l.size,
        'font-family': 'Times New Roman, Cambria, serif',
        'font-style': l.italic ? 'italic' : 'normal',
        'dominant-baseline': 'central',
        'text-anchor': 'middle',
      },
      l.text,
    );
    g.layers.labels.append(text);
    if (l.id && !l.locked) text.setAttribute('data-tag', l.id);
    const custom = g.q.offsets[l.id],
      choices = custom ? [custom] : l.places.concat(l.locked ? [] : morePositions);
    let done = false;
    for (const [dx, dy] of choices) {
      text.setAttribute('x', fmt(l.x + dx));
      text.setAttribute('y', fmt(l.y + dy));
      const box = text.getBBox();
      if (!fits(box)) continue;
      if (g.layers.grid.childElementCount)
        g.add(
          'rect',
          {
            x: box.x - 1,
            y: box.y - 1,
            width: box.width + 2,
            height: box.height + 2,
            fill: 'white',
            stroke: 'none',
          },
          'grid',
        );
      taken.push(box);
      if (l.id) positions[l.id] = [dx, dy];
      done = true;
      break;
    }
    if (!done) errors.push(l.text);
  }
  if (errors.length)
    throw Error('标注 ' + errors.join('、') + ' 遮挡或超出画布，请减小字号、移动标注或恢复位置');
  return positions;
}
const drawers = { chord, functions, paper, ellipse, motion, circuit };
export function draw(q) {
  const m = derive(q),
    g = new Plot(q);
  drawers[q.type](g, q.params, m);
  g.svg.style.cssText = 'position:fixed;left:-2000px;top:0;visibility:hidden';
  document.body.append(g.svg);
  try {
    const positions = arrange(g);
    g.svg.removeAttribute('style');
    return { svg: g.svg, positions };
  } finally {
    g.svg.remove();
  }
}
