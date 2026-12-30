import { catalog, defaults, themes, createProject } from '#catalog';

const requireThat = (ok, reason) => {
  if (!ok) throw new Error(reason);
};
const numeric = (v, limit = 10000) => Number.isFinite(v) && Math.abs(v) <= limit;
const plain = (o) => o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
const sameKeys = (obj, ref) =>
  plain(obj) &&
  Object.keys(obj).length === Object.keys(ref).length &&
  Object.keys(obj).every((k) => Object.hasOwn(ref, k));
const okText = (x, max) =>
  typeof x === 'string' && x.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(x);

export function readScalar(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.length > 25) return NaN;
  const parts = /^(√)?(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/.exec(value);
  if (!parts) return NaN;
  return (parts[1] ? Math.sqrt(+parts[2]) : +parts[2]) / Number(parts[3] ?? 1);
}

// Validate the complete record first, including file imports. The data schema cannot contain SVG or JS.
export function validate(q) {
  requireThat(
    plain(q) && q.version === 1 && typeof q.type === 'string' && Object.hasOwn(catalog, q.type),
    '无效的图稿版本或图形类型',
  );
  requireThat(sameKeys(q, createProject(q.type)), '图稿字段不完整或含有未知字段');
  requireThat(okText(q.title, 70) && q.title.trim(), '图稿名称须为 1 至 70 个字符');
  requireThat(
    okText(q.stem, 3000) &&
      Array.isArray(q.choices) &&
      q.choices.length <= 8 &&
      q.choices.every((c) => okText(c, 360) && c.trim()),
    '题干最多 3000 字符，选项最多 8 个，每项 360 字符以内',
  );
  requireThat(['base', 'explain'].includes(q.stage), '无效的显示阶段');
  const { style: s, params: p } = q,
    spec = catalog[q.type];
  requireThat(
    sameKeys(s, defaults) &&
      typeof s.theme === 'string' &&
      Object.hasOwn(themes, s.theme) &&
      numeric(s.font, 30) &&
      s.font >= 16 &&
      numeric(s.weight, 4) &&
      s.weight >= 1 &&
      typeof s.grid === 'boolean' &&
      typeof s.labels === 'boolean',
    '图形样式无效',
  );
  requireThat(
    plain(q.offsets) &&
      Object.keys(q.offsets).length <= 24 &&
      Object.entries(q.offsets).every(
        ([key, v]) =>
          /^[A-Z][A-Za-z0-9]{0,9}$/.test(key) &&
          Array.isArray(v) &&
          v.length === 2 &&
          v.every((x) => numeric(x, 150)),
      ),
    '标注偏移无效',
  );
  requireThat(sameKeys(p, spec.defaults), '请检查绘图参数名称和数量');
  for (const f of spec.fields) {
    const v = p[f.key];
    if (f.type === 'number') {
      const n = q.type === 'ellipse' ? readScalar(v) : v;
      requireThat(numeric(n) && (!n || Math.abs(n) >= 0.0001), f.label + ' 数值无效或超出范围');
    }
    if (f.type === 'toggle') requireThat(typeof v === 'boolean', '开关参数无效');
    if (f.type === 'choice') requireThat(typeof v === 'string' && Object.hasOwn(f.values, v), '选项无效');
  }
  switch (q.type) {
    case 'chord':
      requireThat(p.radius > 0 && p.offset > 0 && p.offset < p.radius, '请保证 0 < OE < 圆的半径');
      break;
    case 'functions':
      requireThat(p.slope !== 0, '一次函数斜率不能为 0');
      requireThat(
        p.x > 0 && (!p.reciprocal || p.x * p.slope + p.intercept > 0),
        '请使交点 A 位于第一象限，横纵坐标均应大于 0',
      );
      break;
    case 'paper': {
      const n = p.extent / p.step;
      requireThat(
        p.extent > 0 && p.step > 0 && n >= 2 && n <= 20 && Math.abs(n - Math.round(n)) < 1e-8,
        '坐标范围除以每格单位应为 2 至 20 的整数',
      );
      requireThat(p.a !== 0 && p.slope !== 0, '二次项系数和直线斜率不能为 0');
      break;
    }
    case 'ellipse':
      requireThat(
        readScalar(p.focus) > 0 && readScalar(p.ecc) > 0 && readScalar(p.ecc) < 1,
        '右焦点横坐标须为正数，离心率须在 0 与 1 之间',
      );
      break;
    case 'motion':
      requireThat(
        Array.isArray(p.points) && p.points.length >= 2 && p.points.length <= 32,
        '请提供 2 至 32 个速度图顶点',
      );
      for (const [i, row] of p.points.entries()) {
        requireThat(
          Array.isArray(row) && row.length === 2 && row.every((x) => numeric(x)),
          '每行都需要有效的时间和速度',
        );
        requireThat(row[0] >= 0 && (!i || row[0] > p.points[i - 1][0]), '时间必须非负且严格递增');
      }
      requireThat(p.points.at(-1)[0] >= 0.001, '时间范围过小');
      break;
    case 'circuit':
      requireThat(
        p.supply > 0 && (!p.closed || (p.reading > 0 && p.reading < p.supply)),
        '请检查电压，闭合时示数须大于 0 且小于电源电压',
      );
      break;
  }
  return q;
}

// Mathematical coordinates, independent of the viewport. No values are taken from pixels.
export function derive(q) {
  const p = validate(q).params;
  switch (q.type) {
    case 'chord': {
      const r = p.radius,
        d = p.offset,
        h = Math.sqrt((r - d) * (r + d)),
        t = -r / (r + 2 * d);
      return {
        O: [0, 0],
        A: [-r, 0],
        D: [r, 0],
        E: [d, 0],
        B: [d, h],
        C: [d, -h],
        G: [-d, -h],
        F: [t * d, t * h],
      };
    }
    case 'functions': {
      const y = p.slope * p.x + p.intercept;
      return { A: [p.x, y], factor: p.x * y };
    }
    case 'ellipse': {
      const c = readScalar(p.focus),
        a = c / readScalar(p.ecc);
      return { a, b: Math.sqrt((a - c) * (a + c)), c };
    }
    case 'motion': {
      let distanceSigned = 0,
        changes = 0,
        previous = 0;
      for (const [i, [t, v]] of p.points.entries()) {
        if (v && previous * v < 0) changes++;
        if (v) previous = v;
        if (i) distanceSigned += ((t - p.points[i - 1][0]) * (v + p.points[i - 1][1])) / 2;
      }
      return { distanceSigned, changes };
    }
    case 'circuit':
      return { across: p.meter === 'R1' ? [0, 1] : [1, 2] };
    case 'paper':
      return { divisions: Math.round(p.extent / p.step) };
  }
}

export function parseFile(text) {
  requireThat(typeof text === 'string' && text.length <= 100000, '文件过大，请使用小于 100 KB 的图稿');
  let q;
  try {
    q = JSON.parse(text);
  } catch {
    throw Error('无法解析 JSON，请检查引号、逗号和括号');
  }
  return validate(q);
}

// Optional extraction is conservative. Insufficient givens must not silently reuse old numbers.
export function extract(type, raw) {
  const s = raw
    .normalize('NFKC')
    .replaceAll('−', '-')
    .replaceAll('，', ',')
    .replaceAll(' ', '')
    .replaceAll('$', '')
    .replace(/\\sqrt\{([\d.]+)\}/g, '√$1')
    .replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2');
  const grab = (pattern, field) => {
    const ms = [...s.matchAll(new RegExp(pattern, 'g'))].map((m) => m[1]);
    requireThat(ms.length > 0, '未找到' + field + '，请手动填写');
    requireThat(new Set(ms).size === 1, field + '存在冲突，请核实原文');
    return ms[0];
  };
  const q = createProject(type);
  const num = '(\\d+(?:\\.\\d+)?)(?![.\\d/√])';
  switch (type) {
    case 'chord':
      q.params = {
        radius: Number(grab('(?:半径(?:为|是|=)?|[Rr]=)' + num, '半径')),
        offset: Number(grab('OE=' + num, 'OE 长度')),
      };
      break;
    case 'motion': {
      const rows = s
        .trim()
        .split(/\n|;/)
        .map((line) => line.replace(/^\(|\)$/g, '').split(','));
      requireThat(
        rows.every((row) => row.length === 2 && row.every((x) => /^-?\d+(?:\.\d+)?$/.test(x))),
        '每行请写一对时间和速度，以逗号分隔',
      );
      q.params = { points: rows.map((row) => row.map(Number)) };
      break;
    }
    case 'ellipse': {
      const value = '(√?\\d+(?:\\.\\d+)?(?:/\\d+(?:\\.\\d+)?)?)(?![\\d./√])';
      q.params = {
        focus: grab('F\\(' + value + ',0\\)', '右焦点 F'),
        ecc: grab('(?:离心率(?:为|是|=)?|e=)' + value, '离心率'),
      };
      break;
    }
    case 'functions': {
      const m = grab(
        'y=([+-]?(?:\\d+(?:\\.\\d+)?)?x(?:[+-]\\d+(?:\\.\\d+)?)?)(?![\\d.+*/^²-])',
        '一次函数',
      );
      const [k, b] = m.split('x');
      q.params = {
        slope: k === '-' ? -1 : k === '+' || !k ? 1 : Number(k),
        intercept: Number(b || 0),
        x: Number(grab('A\\(' + num + ',', '点 A 横坐标')),
        reciprocal: /[kK]\/x|反比例/.test(s),
      };
      break;
    }
    default:
      throw Error('此图型请使用参数面板输入已知条件');
  }
  return validate(q).params;
}
