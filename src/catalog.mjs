// Only factual diagram inputs and excerpts from published papers. See SOURCES.md.
// Layout parameters (e.g. display window) are editor settings, not exam data.
const scalar = (key, label, tip, unit = '') => ({ key, label, tip, unit, type: 'number' });
const toggle = (key, label) => ({ key, label, type: 'toggle' });
const choose = (key, label, values) => ({ key, label, values, type: 'choice' });
export const catalog = {
  chord: {
    subject: '数学',
    name: '圆与垂径',
    icon: 'circle',
    source: '2021 北京中考数学',
    ref: '第 24 题',
    usage: '原题条件重绘',
    url: 'https://paper-airplane.oss-cn-beijing.aliyuncs.com/2024/12/07/1516162759be3f-4737-40a6-8e57-91b669b81981.pdf#page=5',
    defaults: { radius: 5, offset: 3 },
    fields: [
      scalar('radius', '圆的半径', '0 < R ≤ 10000', 'R'),
      scalar('offset', '圆心到弦的距离', '0 < OE < R', 'OE'),
    ],
    extra: '连接 BG、GC 并标出 F、G',
    caption: (p) => `$\\odot O$　直径 $AD$　$AD\\perp BC$ 于点 $E$　$R=${p.radius}$　$OE=${p.offset}$`,
    hint: '点 E 位于 O、D 之间。拖动图中的字母可以调整标注位置。',
  },
  functions: {
    subject: '数学',
    name: '一次与反比例函数',
    icon: 'curve',
    source: '2017 北京中考数学',
    ref: '第 23 题',
    usage: '原题条件重绘',
    url: 'https://www.kuaikao365.com/upfile/2023/11/17007228281295.pdf#page=7',
    defaults: { slope: 1, intercept: -2, x: 3, reciprocal: true },
    fields: [
      scalar('slope', '直线斜率', '非零', 'k₁'),
      scalar('intercept', '纵截距', '可正可负', 'b'),
      scalar('x', '点 A 的横坐标', '正数', 'xₐ'),
      toggle('reciprocal', '绘制反比例函数'),
    ],
    extra: '显示点 A 的坐标投影',
    caption: (p) =>
      `$y=${linear(p.slope, p.intercept)}$${p.reciprocal ? '　$y=\\dfrac{k}{x}\\ (x>0)$' : ''}　$A(${p.x},m)$`,
    hint: '以点 A 确定曲线。反比例函数只显示 x > 0 的分支。',
  },
  paper: {
    subject: '数学',
    name: '作图坐标纸',
    icon: 'grid',
    source: '2024 纽约州 Regents Algebra I',
    ref: '6 月 · 第 31 题',
    usage: '作答底图',
    url: 'https://www.nysedregents.org/algebraone/624/algone62024-exam.pdf#page=16',
    defaults: { extent: 15, step: 1, a: 1, b: -3, c: -6, slope: 1, intercept: -1 },
    fields: [
      scalar('extent', '坐标轴正向范围', '正负等长', '±'),
      scalar('step', '每格单位', '正数', 'Δ'),
      scalar('a', '二次项系数', '非零', 'a'),
      scalar('b', '一次项系数', '', 'b'),
      scalar('c', '常数项', '', 'c'),
      scalar('slope', '直线斜率', '非零', 'k'),
      scalar('intercept', '直线纵截距', '', 'd'),
    ],
    extra: '叠加题设直线与抛物线',
    caption: (p) => `$y=${quad(p.a, p.b, p.c)}$　$y=${linear(p.slope, p.intercept)}$`,
    hint: '同一比例的空白方格。仅在讲解模式中绘制函数曲线。',
  },
  ellipse: {
    subject: '数学',
    name: '椭圆与焦点',
    icon: 'ellipse',
    source: '2021 新高考Ⅱ卷数学',
    ref: '第 20 题',
    usage: '依题意绘制的教学示意图',
    url: 'https://www.91apu.cn/shuxue/gkt/2021/2021xgk2/2022-04-29/33176.html',
    defaults: { focus: '√2', ecc: '√6/3' },
    fields: [
      scalar('focus', '右焦点横坐标', '支持 √ 与分数', 'c'),
      scalar('ecc', '离心率', '0 < e < 1', 'e'),
    ],
    extra: '叠加第 Ⅱ 问的右半圆',
    caption: (p) =>
      `$\\dfrac{x^2}{a^2}+\\dfrac{y^2}{b^2}=1\\ (a>b>0)$　$F(${texNumber(p.focus)},0)$　$e=${texNumber(p.ecc)}$`,
    hint: '仅绘制已确定的曲线与焦点，不指定题意未唯一确定的切线。',
  },
  motion: {
    subject: '物理',
    name: '速度与时间',
    icon: 'motion',
    source: '2018 浙江物理选考',
    ref: '下半年 · 第 4 题',
    usage: '原图读数重绘',
    url: 'https://29129398.s21i.faiusr.com/61/ABUIABA9GAAgnfmwoQYo_Mqu7AE.pdf#page=4',
    defaults: {
      points: [
        [0, 0],
        [10, 30],
        [20, 30],
        [40, 0],
      ],
    },
    fields: [{ key: 'points', label: '折线顶点', type: 'points' }],
    extra: '标出图线与时间轴之间的面积',
    caption: (p) =>
      `$v$–$t$ 图象　$t=${p.points[0][0]}\\,\\mathrm{s}$ 到 $t=${p.points.at(-1)[0]}\\,\\mathrm{s}$`,
    hint: '时间按秒严格递增，速度可为负值。相邻顶点以线段连接。',
  },
  circuit: {
    subject: '物理',
    name: '串联电路',
    icon: 'circuit',
    source: '2023 黑龙江绥化中考物理',
    ref: '电学填空 · 图乙',
    usage: '按连接关系重绘',
    url: 'https://www.gcyls.cn/file/upload/202403/01/151112151.pdf#page=3',
    defaults: { supply: 5, reading: 3, meter: 'R2', closed: true },
    fields: [
      scalar('supply', '电源电压', '正数', 'V'),
      scalar('reading', '电压表示数', '闭合时严格小于电源电压', 'V'),
      choose('meter', '电压表测量对象', { R1: 'R₁', R2: 'R₂' }),
      toggle('closed', '闭合开关 S'),
    ],
    extra: '标示电压表对应的两个接点',
    caption: (p) =>
      p.closed
        ? `$R_1$、$R_2$ 串联　$U=${p.supply}\\,\\mathrm{V}$　电压表示数 $${p.reading}\\,\\mathrm{V}$`
        : `$R_1$、$R_2$ 串联　$U=${p.supply}\\,\\mathrm{V}$　开关断开`,
    hint: '固定为两电阻串联，电压表跨接选定电阻。图中符号表示连接关系。',
  },
};
function coef(n) {
  return n === 1 ? '' : n === -1 ? '-' : String(n);
}
function offset(n) {
  return n === 0 ? '' : n > 0 ? '+' + n : String(n);
}
function linear(k, b) {
  return coef(k) + 'x' + offset(b);
}
function quad(a, b, c) {
  return coef(a) + 'x^2' + (b ? (b > 0 ? '+' : '') + coef(b) + 'x' : '') + offset(c);
}
function texNumber(n) {
  const [a, b] = String(n).split('/');
  const x = a.replace(/^√(.+)$/, '\\sqrt{$1}');
  return b ? `\\frac{${x}}{${b}}` : x;
}
export const themes = { ink: '#172532', ocean: '#145697', teal: '#00796f', black: '#000000' };
export const defaults = { theme: 'ink', weight: 2.4, font: 23, grid: true, labels: true };
export function createProject(type) {
  if (!Object.hasOwn(catalog, type)) throw Error('不支持的图形类型');
  const entry = catalog[type];
  return {
    version: 1,
    type,
    title: entry.name,
    params: structuredClone(entry.defaults),
    style: { ...defaults },
    stage: 'base',
    offsets: {},
    stem: '',
    choices: [],
  };
}
export function unchanged(q) {
  const d = catalog[q.type].defaults;
  return (
    !q.stem &&
    !q.choices.length &&
    Object.keys(d).every((k) => JSON.stringify(q.params[k]) === JSON.stringify(d[k]))
  );
}
