import { catalog } from '#catalog';
import { validate } from '#model';
import { draw, WIDTH, HEIGHT } from '#drawing';

export const sheetCss = `
.sheet{box-sizing:border-box;width:800px;padding:32px 44px 38px;color:#172532;background:white;text-align:left;font:22px/1.9 "Noto Serif SC",SimSun,serif}
.sheet .body,.sheet .opt{overflow-wrap:anywhere;white-space:pre-wrap;line-break:strict}
.sheet .katex{font-size:1.1em}
.sheet .choices{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px 26px;margin-top:20px}
.sheet .opt{display:flex;align-items:baseline;gap:10px}
.sheet .opt>div{min-width:0}
.sheet>svg{width:100%;height:auto;display:block;margin:14px auto 0}
`;

export function formulaText(value) {
  const fragment = document.createDocumentFragment();
  const segments = value.split('$');
  if (segments.length % 2 === 0) throw Error('题干或选项中的公式需要成对的 $ 符号');
  if (segments.length > 121) throw Error('单个文本块的公式过多');
  for (const [index, part] of segments.entries()) {
    if (index % 2 === 0) {
      fragment.append(document.createTextNode(part));
      continue;
    }
    if (!part.trim() || part.length > 512) throw Error('公式不能为空或超过 512 字符');
    const math = document.createElement('span');
    try {
      globalThis.katex.render(part, math, {
        output: 'html',
        throwOnError: true,
        strict: 'error',
        trust: false,
        maxSize: 8,
        maxExpand: 200,
        macros: {},
      });
      if (math.querySelector('a,img,[style*="color:red"],.katex-error')) throw Error();
    } catch {
      throw Error('公式无法排版，请检查 $' + part.slice(0, 36) + '$');
    }
    fragment.append(math);
  }
  return fragment;
}
export function compose(q, svg) {
  const sheet = document.createElement('article');
  sheet.className = 'sheet';
  const body = document.createElement('div');
  body.className = 'body';
  body.append(formulaText(q.stem || catalog[q.type].caption(q.params)));
  sheet.append(body, svg);
  if (q.choices.length) {
    const options = document.createElement('div');
    options.className = 'choices';
    for (const [i, choice] of q.choices.entries()) {
      const item = document.createElement('div'),
        value = document.createElement('div');
      item.className = 'opt';
      value.append(formulaText(choice));
      item.append(String.fromCharCode(65 + i) + '.', value);
      options.append(item);
    }
    sheet.append(options);
  }
  return sheet;
}

const xml = (el) => new XMLSerializer().serializeToString(el);
export function cleanSVG(svg) {
  const el = svg.cloneNode(true);
  for (const item of [el, ...el.querySelectorAll('*')]) {
    for (const attr of [...item.attributes])
      if (attr.name.startsWith('data-')) item.removeAttribute(attr.name);
  }
  return el;
}
async function pageImage(q, svg) {
  const sheet = compose(q, svg);
  const measure = document.createElement('div');
  measure.style.cssText = 'position:fixed;top:0;left:-5000px;visibility:hidden';
  measure.append(sheet);
  document.body.append(measure);
  let h;
  try {
    void sheet.offsetHeight;
    await document.fonts.ready;
    h = Math.ceil(sheet.getBoundingClientRect().height);
    if (h > 4000) throw Error('单题过长，请拆分为小题后再导出');
    for (const box of sheet.querySelectorAll('.body,.opt,.choices,.opt>div')) {
      if (box.scrollWidth > box.clientWidth + 2)
        throw Error('题面内容超出页面宽度，请缩短公式或拆分长选项');
    }
  } finally {
    measure.remove();
  }
  // The temporary XHTML container exists only in memory for PNG rasterisation.
  // Downloadable SVGs contain geometry and text only.
  const style = document.createElement('style');
  style.textContent = document.querySelector('#math-css').textContent + sheetCss;
  sheet.prepend(style);
  return {
    w: 800,
    h,
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${h}" viewBox="0 0 800 ${h}"><foreignObject width="100%" height="100%">${xml(sheet)}</foreignObject></svg>`,
  };
}
async function raster({ source, w, h }, scale, transparent) {
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
  try {
    await image.decode();
  } catch {
    throw Error('当前浏览器无法渲染题图，请使用新版 Edge 或 Chrome');
  }
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!transparent) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG 编码失败'))), 'image/png'),
  );
}
export async function artifact(q, format, scale = 2, transparent = false) {
  validate(q);
  if (![1, 2, 3].includes(scale)) throw Error('倍率只支持 1、2、3');
  if (format === 'json')
    return new Blob([JSON.stringify(q, null, 2) + '\n'], { type: 'application/json' });
  const svg = cleanSVG(draw(q).svg);
  if (format === 'svg') return new Blob([xml(svg)], { type: 'image/svg+xml' });
  if (format === 'png') return raster({ source: xml(svg), w: WIDTH, h: HEIGHT }, scale, transparent);
  if (format === 'sheet') return raster(await pageImage(q, svg), scale, false);
  throw Error('未知的导出格式');
}
export function download(blob, name) {
  const a = document.createElement('a'),
    uri = URL.createObjectURL(blob);
  a.download = name;
  a.href = uri;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(uri), 30000);
}
