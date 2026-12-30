import { catalog, createProject, unchanged, themes } from '#catalog';
import { parseFile, extract } from '#model';
import { draw, WIDTH, HEIGHT } from '#drawing';
import { sheetCss, compose, download, artifact } from '#output';

const $ = (id) => document.getElementById(id);
const style = document.createElement('style');
style.textContent = sheetCss;
document.head.append(style);
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
const clone = (value) => structuredClone(value);
const describe = (error) => (error instanceof Error ? error.message : String(error));
const notice = (msg) => {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => ($('toast').hidden = true), 3600);
};
const memories = new Map();
let current = createProject('chord'),
  good = clone(current),
  history = [],
  future = [];
let view = 'figure',
  tab = 'params',
  manualZoom = null,
  valid = true,
  positions = {},
  width = 720,
  height = 500;
let mergeKey = '',
  lastEdit = 0,
  drag = null,
  unapplied = false;

function library() {
  for (const subject of ['数学', '物理']) {
    const label = document.createElement('div');
    label.className = 'eyebrow';
    label.textContent = subject;
    $('library').append(label);
    for (const [id, spec] of Object.entries(catalog))
      if (spec.subject === subject) {
        const button = document.createElement('button');
        button.dataset.diagram = id;
        button.innerHTML = icon(spec.icon) + spec.name;
        button.onclick = () => {
          if (id === current.type) return;
          if (!valid || unapplied) {
            notice('请先修正输入、应用 JSON 或还原更改');
            return;
          }
          memories.set(current.type, { current: clone(current), history, future });
          const saved = memories.get(id);
          history = saved?.history ?? [];
          future = saved?.future ?? [];
          current = saved?.current ?? createProject(id);
          good = clone(current);
          mergeKey = '';
          tab = 'params';
          manualZoom = null;
          refresh();
          button.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        };
        $('library').append(button);
      }
  }
}
function source() {
  const entry = catalog[current.type];
  $('source').href = entry.url;
  $('source').innerHTML = entry.source + ' · ' + entry.ref + ' ' + icon('link');
  $('source-note').textContent = unchanged(current) ? entry.usage : '内容已编辑，原题仅供参考';
  document
    .querySelectorAll('[data-diagram]')
    .forEach((b) => pressed(b, b.dataset.diagram === current.type));
}
function fit() {
  const port = $('viewport');
  const small = matchMedia('(max-width:710px)').matches;
  const side = small ? 24 : matchMedia('(max-width:1120px)').matches ? 32 : 56;
  const maxW = (port.clientWidth - side) / width;
  const maxH = (port.clientHeight - (small ? 76 : 118)) / height;
  const ratio = manualZoom ?? Math.max(0.12, Math.min(maxW, maxH, 1.38));
  $('page').style.width = width * ratio + 'px';
  $('page').style.height = height * ratio + 'px';
  $('art').style.transform = 'scale(' + ratio + ')';
  $('scale').textContent = Math.round(ratio * 100) + '%';
  $('scale').dataset.ratio = String(ratio);
  $('size').textContent = width + ' × ' + height + ' px';
  $('plus').disabled = ratio >= 3;
  $('minus').disabled = ratio <= 0.2;
}
function zoom(v) {
  const port = $('viewport');
  manualZoom = v === null ? null : Math.max(0.2, Math.min(3, v));
  fit();
  port.scrollLeft = (port.scrollWidth - port.clientWidth) / 2;
  port.scrollTop = (port.scrollHeight - port.clientHeight) / 2;
}
function sync() {
  $('doc-title').textContent = current.title;
  $('undo').disabled = valid && !history.length;
  $('redo').disabled = !valid || !future.length;
  $('export').disabled = $('save').disabled = !valid || unapplied;
  $('warning').hidden = valid;
  $('art').dataset.stale = !valid;
  $('status').innerHTML =
    (valid ? icon('ok') : '') + (unapplied ? 'JSON 待应用' : valid ? '图形检查通过' : '请检查输入');
  $('status').classList.toggle('bad', !valid);
  $('note').textContent =
    current.stage === 'explain'
      ? catalog[current.type].extra
      : view === 'sheet' && !current.stem
        ? '仅展示已知条件，可在题干面板补充原文'
        : '拖动文字调整标注';
  $('note').title = $('note').textContent;
  pressed($('base'), current.stage === 'base');
  pressed($('explain'), current.stage === 'explain');
  pressed($('figure-view'), view === 'figure');
  pressed($('sheet-view'), view === 'sheet');
  source();
}
function paint() {
  try {
    const result = draw(current);
    const sheet = compose(current, result.svg);
    $('art').replaceChildren(view === 'figure' ? result.svg : sheet);
    width = view === 'figure' ? WIDTH : 800;
    $('art').style.width = width + 'px';
    height = view === 'figure' ? HEIGHT : Math.ceil(sheet.offsetHeight);
    positions = result.positions;
    valid = true;
    fit();
  } catch (e) {
    valid = false;
    $('warning').textContent = describe(e);
  }
  sync();
  return valid;
}
function remember(key) {
  if (JSON.stringify(good) === JSON.stringify(current)) return;
  const now = Date.now();
  if (!key || key !== mergeKey || now - lastEdit > 900) {
    history.push(good);
    if (history.length > 60) history.shift();
  }
  mergeKey = key;
  lastEdit = now;
  good = clone(current);
  future = [];
}
function change(fn, key = '', rebuild = false) {
  if (unapplied) {
    notice('请先应用 JSON 或还原');
    return false;
  }
  fn(current);
  if (paint()) {
    remember(key);
    if (rebuild) renderPanel();
    else if (tab === 'json') $('json').value = JSON.stringify(current, null, 2);
    sync();
    return true;
  }
  if (rebuild) renderPanel();
  return false;
}
function undo() {
  if (unapplied) {
    discardJson();
    return;
  }
  if (!valid) current = clone(good);
  else if (history.length) {
    future.push(good);
    current = clone(history.pop());
  } else return;
  good = clone(current);
  mergeKey = '';
  refresh();
}
function redo() {
  if (!valid || !future.length || unapplied) return;
  history.push(good);
  current = clone(future.pop());
  good = clone(current);
  mergeKey = '';
  refresh();
}
const switchMarkup = (id, label, checked) =>
  `<label class="switch">${label}<input type="checkbox" id="${id}" ${checked ? 'checked' : ''}></label>`;
function fieldMarkup(f, v) {
  const id = 'p-' + f.key;
  switch (f.type) {
    case 'choice':
      return `<label class="field">${f.label}<select id="${id}">${Object.entries(f.values)
        .map(([k, title]) => `<option value="${k}">${title}</option>`)
        .join('')}</select></label>`;
    case 'toggle':
      return switchMarkup(id, f.label, v);
    case 'points':
      return (
        `<div class="pt"><span>时间 t / s</span><span>速度 v / (m·s⁻¹)</span></div>` +
        v
          .map(
            (row, i) =>
              `<div class="pt">${row.map((x, j) => `<input type="number" step="any" data-row="${i}" data-col="${j}" aria-label="第 ${i + 1} 行${j ? '速度' : '时间'}">`).join('')}<button aria-label="移除第 ${i + 1} 行" data-del="${i}" ${v.length <= 2 ? 'disabled' : ''}>${icon('x')}</button></div>`,
          )
          .join('') +
        `<button class="border full" id="add-point" ${v.length >= 32 ? 'disabled' : ''}>${icon('plus')}添加顶点</button>`
      );
    default:
      return `<label class="field">${f.label}<span class="input-wrap"><input id="${id}" title="${f.tip}" ${current.type === 'ellipse' ? 'type="text"' : 'type="number" step="any"'} aria-label="${f.label}"><span>${f.unit}</span></span></label>`;
  }
}
function renderPanel() {
  const { params: p, style: s, type } = current,
    entry = catalog[type];
  $('parameters').innerHTML = `
    <div class="row"><h2>图形参数</h2><button class="small-btn" id="reset">${icon('reset')}重置</button></div>
    ${entry.fields.map((f) => fieldMarkup(f, p[f.key])).join('')}
    <p class="tip">${entry.hint}</p>
    <div class="section">
      <h2>显示设置</h2>
      ${switchMarkup('labels', '显示标注', s.labels)}
      ${['functions', 'paper', 'motion'].includes(type) ? switchMarkup('grid', '显示网格', s.grid) : ''}
      ${switchMarkup('guides', '显示讲解图层', current.stage === 'explain')}
      <p class="tip">${entry.extra}</p>
      <button id="recover" class="small-btn" ${Object.keys(current.offsets).length ? '' : 'hidden'}>${icon('reset')}恢复标注位置</button>
    </div>
    <div class="section">
      <h2>线条与文字</h2>
      <div class="field">颜色</div>
      <div class="swatches">${Object.entries(themes)
        .map(
          ([id, color], i) =>
            `<button class="swatch" data-color="${id}" aria-pressed="${s.theme === id}" aria-label="${['墨蓝', '靛蓝', '松绿', '纯黑'][i]}" style="--c:${color}"></button>`,
        )
        .join('')}</div>
      <label class="range"><span class="row">线宽<output id="weight-val">${s.weight} px</output></span><input id="weight" type="range" min="1" max="4" step=".1" value="${s.weight}"></label>
      <label class="range"><span class="row">标注字号<output id="font-val">${s.font} px</output></span><input id="font" type="range" min="16" max="30" step="1" value="${s.font}"></label>
    </div>`;
  $('reset').onclick = () => {
    current = createProject(type);
    if (paint()) {
      remember('');
      refresh();
    }
  };
  $('recover').onclick = () => change((q) => (q.offsets = {}), '', true);
  $('guides').onchange = (e) => setStage(e.target.checked ? 'explain' : 'base');
  for (const f of entry.fields) {
    if (f.type === 'points') continue;
    const input = $('p-' + f.key);
    if (f.type !== 'toggle') input.value = p[f.key];
    const handler = () => {
      const v =
        f.type === 'toggle'
          ? input.checked
          : input.type === 'number'
            ? input.valueAsNumber
            : input.value.trim();
      change((q) => {
        q.params[f.key] = v;
        q.offsets = {};
      }, f.key);
      $('recover').hidden = true;
      if (type === 'circuit') $('p-reading').disabled = !p.closed;
    };
    input.addEventListener(f.type === 'number' ? 'input' : 'change', handler);
  }
  if (type === 'circuit') $('p-reading').disabled = !p.closed;
  for (const input of document.querySelectorAll('[data-row]')) {
    const { row, col } = input.dataset;
    input.value = p.points[row][col];
    input.oninput = () =>
      change((q) => (q.params.points[row][col] = input.valueAsNumber), 'pt' + row + '-' + col);
  }
  for (const button of document.querySelectorAll('[data-del]'))
    button.onclick = () => change((q) => q.params.points.splice(+button.dataset.del, 1), '', true);
  if ($('add-point'))
    $('add-point').onclick = () => change((q) => q.params.points.push([NaN, NaN]), '', true);
  for (const key of ['grid', 'labels']) {
    if ($(key)) $(key).onchange = (e) => change((q) => (q.style[key] = e.target.checked));
  }
  for (const key of ['weight', 'font'])
    $(key).oninput = (e) => {
      const val = e.target.valueAsNumber;
      $(key + '-val').textContent = val + ' px';
      change((q) => (q.style[key] = val), key);
    };
  for (const b of document.querySelectorAll('[data-color]'))
    b.onclick = () => {
      change((q) => (q.style.theme = b.dataset.color));
      document.querySelectorAll('[data-color]').forEach((item) => pressed(item, item === b));
    };
  $('stem').value = current.stem;
  $('choices').value = current.choices.join('\n');
  const notes = {
    chord: '识别半径 R 和 OE 的数值。',
    functions: '识别 y = kx + b 的数值形式、点 A 的横坐标与 k/x。',
    ellipse: '识别右焦点 F 和离心率 e，支持根式和分数。',
    motion: '可在这里临时粘贴点列，每行一对时间和速度，以逗号分隔。应用后清空输入区。',
  };
  $('extract').hidden = !notes[type];
  $('extraction-note').textContent = notes[type] || '此图型请在图形面板输入参数。';
  $('extraction-note').hidden = !notes[type];
  $('json').value = JSON.stringify(current, null, 2);
}
function showTab(id) {
  if (unapplied && id !== 'json') {
    notice('请先应用 JSON 或还原');
    return;
  }
  if (id === 'json' && !valid) {
    notice('请先修正参数或撤销');
    return;
  }
  tab = id;
  document.querySelectorAll('[data-tab]').forEach((button) => pressed(button, button.dataset.tab === id));
  $('parameters').hidden = id !== 'params';
  $('text-edit').hidden = id !== 'body';
  $('json-edit').hidden = id !== 'json';
  if (id === 'json' && !unapplied) $('json').value = JSON.stringify(current, null, 2);
  if (id === 'body') setView('sheet');
  document.querySelector('.scroll').scrollTop = 0;
}
function setStage(stage) {
  if (unapplied) {
    notice('请先应用 JSON 或还原');
    return;
  }
  change((q) => {
    q.stage = stage;
  });
  $('guides').checked = stage === 'explain';
}
function setView(mode) {
  view = mode;
  manualZoom = null;
  paint();
  $('viewport').scrollTo(0, 0);
}
function refresh() {
  unapplied = false;
  renderPanel();
  showTab(tab);
  paint();
}
function importProject(text) {
  try {
    const incoming = parseFile(text);
    compose(incoming, draw(incoming).svg);
    if (incoming.type !== current.type) {
      memories.set(current.type, { current: clone(good), history, future });
      const saved = memories.get(incoming.type);
      good = saved?.current ?? createProject(incoming.type);
      history = saved?.history ?? [];
      future = [];
    }
    current = incoming;
    remember('');
    manualZoom = null;
    refresh();
    notice('已载入图稿');
  } catch (e) {
    notice(describe(e));
  }
}
function discardJson() {
  unapplied = false;
  $('json').value = JSON.stringify(current, null, 2);
  sync();
}
function bindEditor() {
  for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => showTab(b.dataset.tab);
  $('base').onclick = () => setStage('base');
  $('explain').onclick = () => setStage('explain');
  $('figure-view').onclick = () => setView('figure');
  $('sheet-view').onclick = () => setView('sheet');
  $('undo').onclick = undo;
  $('redo').onclick = redo;
  $('fit').onclick = () => zoom(null);
  $('scale').onclick = () => zoom(1);
  $('plus').onclick = () => zoom(+$('scale').dataset.ratio * 1.2);
  $('minus').onclick = () => zoom(+$('scale').dataset.ratio / 1.2);
  new ResizeObserver(fit).observe($('viewport'));
  $('stem').oninput = (e) => change((q) => (q.stem = e.target.value), 'stem');
  $('choices').oninput = (e) =>
    change(
      (q) =>
        (q.choices = e.target.value
          .split('\n')
          .map((c) => c.trim())
          .filter(Boolean)),
      'choices',
    );
  $('extract').onclick = () => {
    try {
      const params = extract(current.type, $('stem').value);
      const q = { ...current, params, offsets: {}, stem: current.type === 'motion' ? '' : current.stem };
      compose(q, draw(q).svg);
      change((d) => Object.assign(d, q), '', true);
      showTab('params');
      notice('已提取参数，请与原题核对');
    } catch (e) {
      notice(describe(e));
    }
  };
  $('json').oninput = () => {
    unapplied = $('json').value !== JSON.stringify(current, null, 2);
    sync();
  };
  $('apply').onclick = () => importProject($('json').value);
  $('discard').onclick = discardJson;
  $('open').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 100000) return notice('请导入小于 100 KB 的 JSON 图稿');
    try {
      importProject(await file.text());
    } catch {
      notice('读取文件失败');
    }
  };
  $('rename').onclick = () => {
    $('name').value = current.title;
    $('name-dialog').showModal();
    $('name').select();
  };
  $('rename-form').onsubmit = (e) => {
    e.preventDefault();
    if (!$('name').value.trim()) return;
    change((q) => (q.title = $('name').value.trim()));
    $('name-dialog').close();
  };
  $('close-name').onclick = () => $('name-dialog').close();
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key === 's') {
      e.preventDefault();
      $('save').click();
      return;
    }
    if (e.target.closest('input,textarea,select')) return;
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
    }
  });
}
function bindDrag() {
  const root = $('art');
  root.addEventListener('pointerdown', (e) => {
    const label = e.target.closest('[data-tag]');
    if (!label || !valid || unapplied || e.button !== 0 || drag) return;
    e.preventDefault();
    const id = label.dataset.tag;
    drag = {
      id,
      label,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      factor: label.ownerSVGElement.getBoundingClientRect().width / WIDTH,
      dx: 0,
      dy: 0,
    };
    root.setPointerCapture(e.pointerId);
    label.classList.add('dragging');
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.dx = Math.round((e.clientX - drag.x) / drag.factor);
    drag.dy = Math.round((e.clientY - drag.y) / drag.factor);
    drag.label.setAttribute('transform', `translate(${drag.dx} ${drag.dy})`);
  });
  root.addEventListener('lostpointercapture', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag = null;
    paint();
  });
  root.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { dx, dy, id } = drag;
    drag = null;
    if (!dx && !dy) {
      paint();
      return;
    }
    const [x, y] = positions[id],
      next = clone(current);
    next.offsets[id] = [x + dx, y + dy];
    try {
      draw(next);
      change((q) => (q.offsets = next.offsets));
      $('recover').hidden = false;
    } catch (e) {
      paint();
      notice(describe(e));
    }
  });
}
function filename(q, fmt) {
  const name = q.title.replace(/[\\/:*?"<>|]/g, '_');
  if (fmt === 'json') return name + '.json';
  return name + (q.stage === 'explain' ? '-讲解' : '') + (fmt === 'sheet' ? '-题面.png' : '.' + fmt);
}
function bindExport() {
  const kind = () => document.querySelector('input[name=kind]:checked').value;
  const update = () => {
    const f = kind(),
      n = Number($('density').value);
    $('raster-settings').hidden = f === 'svg';
    $('transparent-setting').hidden = f !== 'png';
    $('export-meta').textContent =
      (current.stage === 'explain' ? '含讲解图层 · ' : '基础图 · ') +
      (f === 'svg'
        ? '可缩放，透明背景'
        : f === 'sheet'
          ? `宽 ${800 * n} px，${current.stem ? '含题干与配图' : '题干留空，仅排已知条件与配图'}`
          : `${WIDTH * n} × ${HEIGHT * n} px`);
    $('export-error').textContent = '';
  };
  $('save').onclick = async () => {
    try {
      download(await artifact(current, 'json'), filename(current, 'json'));
    } catch (e) {
      notice(describe(e));
    }
  };
  $('export').onclick = () => {
    document.querySelector('input[value="' + (view === 'sheet' ? 'sheet' : 'png') + '"]').checked = true;
    update();
    $('export-dialog').showModal();
  };
  $('formats').onchange = $('density').onchange = update;
  $('download').onclick = async () => {
    const button = $('download'),
      fmt = kind(),
      q = clone(current);
    button.disabled = true;
    try {
      const data = await artifact(q, fmt, +$('density').value, $('transparent').checked);
      download(data, filename(q, fmt));
      $('export-dialog').close();
    } catch (e) {
      $('export-error').textContent = describe(e);
    } finally {
      button.disabled = false;
    }
  };
}

library();
bindEditor();
bindDrag();
bindExport();
await document.fonts.ready;
refresh();
globalThis.diagramTool = {
  artifact,
  createProject,
  importProject,
  project: () => clone(current),
  valid: () => valid && !unapplied,
};
