import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, catalog } from '#catalog';
import { derive, parseFile, extract, validate } from '#model';

// Only public-paper data from SOURCES.md. No synthetic question variants.
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
test('六份真题制图条件可往返 JSON', () => {
  assert.equal(Object.keys(catalog).length, 6);
  for (const [type, s] of Object.entries(catalog)) {
    const q = createProject(type);
    assert.match(s.url, /^https:\/\//);
    assert.deepEqual(parseFile(JSON.stringify(q)), q);
    assert.equal(new Set([s.source, s.ref]).size, 2);
    assert.equal(q.stage, 'base');
    assert.equal(q.stem, '');
    assert.deepEqual(q.choices, []);
  }
});
test('北京 2021 第 24 题 · 垂足及第二问交点', () => {
  const q = createProject('chord');
  const { B, C, E, F, G } = derive(q);
  assert.deepEqual(E, [3, 0]);
  assert.deepEqual(B, [3, 4]);
  assert.deepEqual(C, [3, -4]);
  for (const [x, y] of [B, C, G]) near(Math.hypot(x, y), 5);
  near(Math.hypot(...F), 25 / 11);
  near(Math.hypot(C[0] - G[0], C[1] - G[1]), 6);
  assert.deepEqual(extract('chord', '半径为5，OE＝3'), q.params);
});
test('北京 2017 第 23 题 · 交点同时在直线和双曲线上', () => {
  const q = createProject('functions'),
    m = derive(q);
  assert.deepEqual(m.A, [3, 1]);
  near(m.factor, 3);
  assert.deepEqual(extract('functions', String.raw`y=\dfrac{k}{x}，y=x-2，A(3，m)`), q.params);
});
test('2021 新高考Ⅱ卷第 20 题 · 焦点和离心率', () => {
  const q = createProject('ellipse'),
    m = derive(q);
  near(m.a * m.a, 3);
  near(m.b, 1);
  near(m.c * m.c, 2);
  assert.deepEqual(extract('ellipse', String.raw`F(\sqrt{2},0)，离心率为\dfrac{\sqrt{6}}{3}`), q.params);
});
test('纽约州 2024 年 6 月 Algebra I 第 31 题 · 两式的交点', () => {
  const q = createProject('paper'),
    { a, b, c, slope, intercept } = q.params;
  for (const x of [-1, 5]) near(a * x * x + b * x + c, slope * x + intercept);
  near(derive(q).divisions, 15);
});
test('浙江 2018 第 4 题 · 按图象面积验算位移', () => {
  const q = createProject('motion');
  assert.deepEqual(extract('motion', '0,0\n10,30\n20,30\n40,0'), q.params);
  near(derive(q).distanceSigned, 750);
  assert.equal(derive(q).changes, 0);
});
test('绥化 2023 图乙 · 电压表跨接 R₂', () => {
  const q = createProject('circuit');
  assert.deepEqual(derive(q).across, [1, 2]);
  near(q.params.supply - q.params.reading, 2);
});
test('拒绝缺字段、格式错误、额外字段与不完整摘录，不创建试题', () => {
  assert.throws(() => parseFile('{'));
  assert.throws(() => parseFile('null'));
  assert.throws(() => parseFile(' '.repeat(100001)));
  assert.throws(() => validate({ ...createProject('chord'), markup: '' }));
  assert.throws(() => validate({ ...createProject('ellipse'), params: {} }));
  assert.throws(() => extract('chord', 'OE=3'), /半径/);
  assert.throws(() => extract('ellipse', 'F(√2,0)'), /离心率/);
  assert.throws(() => extract('motion', '0,0\n10,'), /每行/);
});
