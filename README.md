# 黄鹤楼 · 三维漫游

**[打开在线预览 · 黄鹤楼三维漫游](https://linxmeng23.github.io/yellow-crane-tower-3d/)**

从蛇山的石阶仰望五层飞檐，转身越过屋脊，看看崔颢诗里的汉阳。这个网页用 Three.js 在浏览器中实时绘制黄鹤楼，镜头可以随时停下，也可以由你接管。

## 怎么逛

- 选「登楼正观」「重檐仰望」「层楼望江」或「江城远眺」，直接抵达想看的位置。
- 拖动环顾，用滚轮或双指缩放。切换清晨、白昼与黄昏，对比金瓦和江面的颜色。
- 开启自动漫游，沿预设路线看楼、看江。拖动画面可接管镜头，双击画面可回到当前视点。
- 键盘快捷键：`1` 至 `4` 切换视点，`R` 回到第一景的晨光。

## 本地运行

建议使用 Node.js 22.12 或更新的 LTS 版本，浏览器需支持 WebGL 2。在项目根目录运行：

```sh
npm ci && npm run dev
```

打开终端打印的本地地址。不要直接双击 `index.html`，浏览器需要通过 HTTP 加载模块。

```sh
npm test         # 核心逻辑测试
npm run build    # 生成 dist/ 静态站点
npm run preview  # 本地预览构建结果
npm run test:browser # Chromium 交互冒烟测试（需先 npx playwright install chromium）
```

部署时，把 `dist/` 中的完整内容放到静态网站目录，保留其内部路径。
运行 `npm run build:offline` 可生成双击即开的独立 HTML，不需要启动本地服务。


## 这座楼与这首诗

唐代的崔颢写下《黄鹤楼》时，眼前的楼与今天不同。网页以 **1985 年落成开放的当代黄鹤楼** 为原型，取其金色琉璃瓦、层层飞檐与攒尖顶。现代桥梁和江岸天际线也保留在景中。建筑细部、地形、江宽和相对位置都为画面作了取舍，本作是艺术化建筑漫游，不是测绘模型或唐代原貌复原。

- [武汉市人民政府：黄鹤楼重建档案与设计手稿](https://www.wuhan.gov.cn/zjwh/whrw/202608/t20260826_2838750.shtml) · 当代主楼的年代与形制。
- [武汉市人民政府：武汉长江大桥](https://www.wuhan.gov.cn/ztzl/25zt/qiao/whzjdq/index.shtml) · 公铁两层桥面与龟蛇两山的地理关系。
- [崔颢《黄鹤楼》，《全唐诗》卷一百三十](https://zh.wikisource.org/zh-hans/全唐詩/卷130) · 取“晴川历历汉阳树”一句入景。

## 创作说明

本项目由 [linxMeng23](https://github.com/linxMeng23) 发起，使用 GPT 辅助开发。交互灵感来自 [JimLiu 的《桃花源记 · 桃源漫游》](https://github.com/JimLiu/taohuayuan)：把一段古典文学带进可以自由环看的三维空间。黄鹤楼的场景、镜头和界面另行创作，未复用参考项目的代码、模型、图片或录音。

浏览器成品使用 [Three.js](https://threejs.org/)（MIT）。许可证见 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)，离线 HTML 也保留了该声明。

## 漫游设计与参考

[取景笔记](docs/design-notes.md) · [桃源漫游](https://jimliu.github.io/taohuayuan/) · [Way to Go](https://a-way-to-go.com/) · [Journey through Middle-earth](https://chrome.googleblog.com/2013/11/bringing-hobbits-dwarves-and-dragons-to.html)

## 在线发布

仓库的 GitHub Pages 使用 GitHub Actions。推送到 `main` 后，工作流先运行测试和 Vite 构建，再发布静态站点；只有构建和部署成功，公开链接才会更新。部署文件使用相对地址，可在项目子路径打开。影片由本项目的实时三维场景逐帧渲染，网页也支持不依赖影片文件的实时运镜。
