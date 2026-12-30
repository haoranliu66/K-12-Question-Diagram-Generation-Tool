# K-12-Question-Diagram-Generation-Tool
K-12 Question Illustration Generator helps educators and edtech teams quickly create clear, accurate diagrams for K-12 questions across math, science, and other subjects. It automates routine illustration, ensures consistent classroom-ready visuals, and supports editing and export—reducing production time and maintaining curriculum alignment.

## 题图工坊

这是一个本地运行的中学数学与物理题图编辑器。选择图型、填写已知量、调整标注，输出可编辑的 JSON、独立 SVG、配图 PNG，或含中文题干、公式及选项的题面 PNG。基础图与讲解图可以分别保存。

**直接体验**　若已有构建产物，用 Edge 或 Chrome 打开 [dist/index.html](dist/index.html)。可以将这一个 HTML 文件复制到其他电脑离线使用。图稿在浏览器内存里编辑，关闭页面前请用“保存图稿”下载 JSON。编辑、绘图和导出都在本地完成。点击试卷来源时才会访问对应网站。

### 从源码运行

需要 Node.js 20 或更高版本。首次安装依赖后可离线构建。

```powershell
npm ci
npm run build
```

生成的 `dist/index.html` 可直接双击打开。也可以执行 `npm start`，在浏览器打开 [本机编辑器](http://127.0.0.1:4173/)。服务只监听本机，只返回构建后的页面。退出用 Ctrl+C。源码修改后重新构建或重启服务。

### 编辑和导出

1. 点击左栏图型，查看下方的试卷出处。每种图型有独立的编辑历史，可以来回切换。默认参数取自[公开试卷的作图条件](SOURCES.md)，未嵌入整套试卷。
2. 在“图形”里填写数据。按住字母标注拖动，不会改变几何点的位置。发生碰撞时自动回退。还可调整线宽、颜色、标签字号和网格。用 Ctrl+Z 撤销，Ctrl+Shift+Z 重做。
3. 切换“基础图”或“讲解图”。两者导出的内容不同。作图题的基础图保留空白坐标纸，第二阶段才叠加题设曲线。发给学生前请核对图层。
4. 在“题干”中粘贴原文，用成对的 `$` 包围行内 TeX 公式。每行一个选项，程序添加字母。留空时只排版已知条件。自由输入的题干与图形参数彼此独立，需人工核对其一致性。
5. “保存图稿”或 Ctrl+S 保存可重新导入的 JSON。“导出”可生成 SVG 以及 1、2、3 倍 PNG。配图的基础尺寸为 720 × 500，可选透明背景。题面宽度为 800 像素乘以倍率，高度自适应。
6. 可从“JSON”面板查看、修改并应用当前数据，或用“导入”载入 JSON 文件。校验未通过时，导出和保存按钮会停用。未保存的更改不会写入磁盘。

| 图型标识 | 主要输入 | 讲解内容 |
|---|---|---|
| `chord` | 圆半径与圆心至弦的距离，E 位于 O 和 D 之间 | 第二问辅助线与交点 |
| `functions` | 直线斜率、纵截距、点 A 横坐标，可选择反比例函数 | 坐标投影 |
| `paper` | 坐标范围、每格单位、二次函数和一次函数系数 | 在坐标纸上叠加两条曲线 |
| `ellipse` | 右焦点横坐标、离心率，支持根式和分数 | 右半圆 |
| `motion` | 递增的时间与对应速度，2 至 32 个顶点 | 折线与时间轴之间的面积 |
| `circuit` | 两电阻串联、电源电压、电压表示数、跨接对象及开关 | 测量节点 |

“从题干提取参数”支持部分明确格式的已知量，包括圆的半径和 OE、一次函数和 A 的横坐标、椭圆右焦点和离心率、逐行逗号分隔的时间与速度。速度点列在应用后转入参数表。复杂叙述、照片、未给出的条件和其他图型需要手动输入。当前版本没有接入 OCR、大模型、自动出题或判分服务。

### 用代码和命令行生成图片

浏览器批处理与界面测试使用 `playwright-core`。脚本在常用位置查找 Chromium、Chrome、Edge，可用 `CHROME_PATH` 指定可执行文件。若电脑没有可用浏览器，可以执行 `npx playwright-core install chromium`。日常使用离线编辑器无需额外安装 Playwright 浏览器。

以下命令先导出六份试卷条件，再把其中一个 JSON 重新渲染为讲解图。每个命令使用独立目录。

```powershell
npm run render -- --papers --out out/papers
npm run render -- --stage explain --formats svg,png,sheet --out out/explain out/papers/chord.json
npm run render -- --scale 3 --transparent --formats png --out out/transparent out/papers/motion.json out/papers/functions.json
```

- 可输入多个图稿路径。`--papers` 与输入路径二选一。`--stage` 接受 `base` 或 `explain`，省略时保留图稿原有阶段。
- `--formats` 用逗号分隔，默认 `svg,png,sheet,json`。`sheet` 生成题面 PNG。`--scale` 可选 1、2、3，默认 2。`--transparent` 只影响独立配图 PNG。
- 为保护之前的输出，已存在的成品默认不覆盖。确需重新生成时追加 `--force`。导出时会验证每份输入并使用与页面相同的布局检查。

Node.js 项目可直接调用数据模型生成图稿。下例读取 2021 北京中考第 24 题的条件，切换到该题第二问的图层。

```js
import { createProject } from './src/catalog.mjs';
import { validate } from './src/model.mjs';
import { writeFileSync } from 'node:fs';

const project = createProject('chord');
project.stage = 'explain';
writeFileSync('chord.json', JSON.stringify(validate(project), null, 2));
```

### 验证

```powershell
npm test
npm run test:ui
npm run check
```

`npm run check` 依次执行数据校验测试和真实浏览器测试。试题相关测试仅使用 [SOURCES.md](SOURCES.md) 中的公开试卷条件及原文节选，不随机生成题目。浏览器测试还会在 `test-results/` 下生成界面截图和浙江物理选考题节选的排版图，用于人工复查。

### 源码结构

- [catalog.mjs](src/catalog.mjs) 存放图型、输入字段、原题定位和条件说明。
- [model.mjs](src/model.mjs) 验证输入、提取有限格式的条件，计算数学坐标和物理量。
- [drawing.mjs](src/drawing.mjs) 将学科坐标投影到 SVG，测量文字并检查标注与线条的碰撞。
- [editor.mjs](src/editor.mjs) 管理编辑历史、图层、预览、手动标注和文件读写。
- [output.mjs](src/output.mjs) 完成公式与中文排版，以及浏览器导出。
- [build.mjs](scripts/build.mjs) 打包离线页面，[render.mjs](scripts/render.mjs) 提供批量导出。

项目代码遵循 [Apache-2.0](LICENSE)。构建产物内嵌 KaTeX 及其 MIT 许可说明。试卷出处和使用范围单列在 [SOURCES.md](SOURCES.md)。
