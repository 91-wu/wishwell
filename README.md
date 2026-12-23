<div align="center">
  <img src="docs/preview.jpg" alt="星愿井：深蓝夜空、手绘的石井，以及标题「把一句心愿，交给一片夜空」" width="100%">
  <h1>星愿井 · Wishwell</h1>
  <p><strong>一口用 GitHub Issue 许愿的井。</strong><br>
  Issue 是许愿笺，Actions 是守井人，GitHub Pages 是每晚都会亮起的星图。</p>
  <p><a href="https://91-wu.github.io/wishwell/"><strong>✦ 现在就去看今夜的星图 →</strong></a></p>
</div>

> 「把一句心愿，交给一片夜空。」

星愿井是一个可以直接住进 GitHub 的小项目：不用服务器、不用数据库、不用 npm 依赖。
每个打开的真实 Issue 都会被 GitHub Actions 收进星图，变成 Canvas 夜空里一颗能点开的星。
陌生人抬头时，会看见你写下的那句话。不用登录，也能先点亮一颗只属于此刻的星，再把它的链接寄给朋友。

<p align="center">
  <img src="docs/star-letter.jpg" alt="星笺弹窗：一颗玫红色的星，旁边写着一段关于写作的心愿" width="88%">
</p>

## ✦ 夜空里有什么

- **一颗星，就是一个真实的心愿。** 打开一个 Issue，它的标题是心愿，正文是附言，GitHub 用户名则自动成为落款。
- **能点开的星笺。** 轻触任何一颗星，会打开一张星笺：心愿、附言、落款、日期，以及这颗星在 Issue 里的来历。
- **不登录，也能先点亮。** 点「投下一颗星」写下心愿，按「不登录，直接点亮」，它就会立刻从井口升起，存在这个浏览器里。打开这颗星点「复制链接」，会得到一条 `#wish=…` 星笺；朋友打开链接就能看见你的那句话。不需要 GitHub 账号，也不用下载任何东西。
- **想让陌生人看见，再交给 GitHub。** 许愿窗里的第二个按钮「用 GitHub 发布到公共星图」会把心愿变成 Issue；约一分钟，它就会成为星图与星名录里的公共星。
- **满了，就让旧星化作流星。** 常驻星超过 60 颗（含永远在场的 12 颗开井星愿）时，较旧的非开井星不再占固定位置，而是隔一会儿划过夜空。它们没有消失：仍留在星名录里，带「流星」标签，可以搜索、点开读。新星到来时，会看到刚让位的旧星化成流星的那一道光。
- **每颗星都有自己的地址。** 翻开一颗星时，地址栏会记下它：真实与开井星是 `#star=…`，不登录点亮或从朋友那里寄来的星是 `#wish=…`。点星笺上的「复制链接」就能把这张星笺寄出去，打开链接的人会直接落在那颗星上。
- **五束可以挑的光。** 月金、潮青、霞粉、夜紫、灯火。星星的位置、亮度与呼吸节奏，都由它的 Issue 编号和文字确定。
- **星名录是另一种入口，也是一张可以搜索的索引。** 右上角的「星名录」把每颗星排成一列；可以搜索心愿、附言和作者，也可以只看「还亮着」或「已圆满」。结果数量会随着键入实时更新。
- **星星会跟着 Issue 生长。** 改写标题或附言，星星也会换句话；关闭 Issue，它会多一枚「已圆满」的印记；重新打开，又继续亮着。
- **开井的星，不等人。** 就算还没有任何真实 Issue，夜空也不会黑着：十二颗「开井星愿」先亮着，其中三颗是守井人写下的开场白。它们会一直在夜空里，带着「开井星愿」的标签，不是 GitHub Issue；真实心愿会从今天起与它们并肩。
- **本地也可以先玩。** 没有连上 GitHub 的时候，这十二颗开井星和一整个本地试夜都在。在那里许下的愿会立刻从井口升起，只保存在当前浏览器里，不会被上传。
- **可选的「星声」。** 打开右上角的小喇叭，点开星星或投下一颗星时，会听见一段用 Web Audio 合成的轻铃。默认安静。
- **夜空有人守夜。** 常见的辱骂短语会在入册前被过滤掉；任何 Issue 只要贴上一个 `wishwell:hidden` 标签，就会从星图和星名录里被摘下来。
- **安静、克制、没有追踪。** 没有分析脚本、没有 Cookie、没有外部 CDN。连插画和字体子集都在仓库里。

<p align="center">
  <img src="docs/atlas.jpg" alt="星名录：搜索「好」之后筛出五颗星，并在结果上方显示全部、还亮着和已圆满的数量" width="72%">
</p>

<p align="center">
  <img src="docs/composer.jpg" alt="许愿窗：主要的金色按钮写着「不登录，直接点亮」，下面还有一个「用 GitHub 发布到公共星图」的次要按钮" width="68%">
</p>

<p align="center">
  <img src="docs/meteor.jpg" alt="常驻星超过 60 颗后，旧星化作流星划过夜空；状态栏写着 142 颗星亮着 · 82 颗化作流星" width="100%">
</p>

## ✦ 节日限定夜空

星愿井会在本地节日自动换装，其他日子保持普通夜空。两个场景互不叠加：

### 圣诞限定 · 12 月 24–25 日

- 标题上方出现 **「圣诞限定 · 今夜有雪，也许个愿吧」** 的小徽章，金色更暖，配一点酒红与松绿；
- 夜空里慢慢飘雪：细雪和较大的六角雪晶都由 Canvas 绘制，不加载外部图片；
- 井边多了一棵手绘的[圣诞树](site/assets/christmas-tree.svg)：层层深绿松枝、薄雪、星芒顶灯和点点暖色彩灯；只在圣诞限定里出现；
- 开启系统的「减少动态效果」时，雪会停在原地，不播放飘落动画。

<p align="center">
  <img src="docs/christmas.jpg" alt="圣诞限定夜空：标题上方是圣诞限定徽章，井边站着一棵金顶圣诞树，夜空中飘着雪花和六角雪晶" width="100%">
</p>

### 元旦限定 · 1 月 1 日

- 标题上方的小徽章换成 **「元旦限定 · 把新年的第一个心愿放进井里」**，金色偏暖橘；
- 夜空里隔一会儿绽开一朵 **Canvas 烟花**，金、玫红、青、紫、灯火色随机；
- 开启系统的「减少动态效果」时，只保留徽章，不播放烟花；
- 想提前看：打开 **[带 `?season=newyear` 的预览](https://91-wu.github.io/wishwell/?season=newyear)**。

<p align="center">
  <img src="docs/newyear.jpg" alt="元旦限定夜空：金色标题上方有「元旦限定」徽章，右上角绽开一朵彩色烟花" width="100%">
</p>

圣诞可以打开 **[带 `?season=christmas` 的预览](https://91-wu.github.io/wishwell/?season=christmas)**；节日当天想回到普通夜空，在网址后加 `?season=off`。

## ✦ 在本地遇见它

需要 Node.js 20 或更新版本，不过不需要安装任何依赖：

```bash
node scripts/preview.mjs
# ✦ 星愿井正在本地亮着： http://127.0.0.1:8000/
```

也可以 `npm run preview`，或者用任意静态服务器指向 `site/`，例如
`python -m http.server 8000 --directory site`。

> 页面用的是浏览器原生 ES Modules，所以请让它在一个 HTTP 地址上被打开，不要直接双击 `site/index.html`。

本地预览时，你会看到：

- 十二颗带「开井星愿」标签的开井星星（它们是写好的开场白，不是真实 Issue）；
- 完整的许愿、点星、可搜索的星名录、星笺、「再听一颗」、复制星笺链接和可选星声；
- 你投下的本地心愿会存进 `localStorage`，刷新后仍在；你可以在星名录底部把它们清空。

运行那口井自己的小规则：

```bash
node --test
```

## ✦ 让它成为你自己的星愿井

只需要一个公开的 GitHub 仓库。新建时保持空仓库（不要勾选 Add README、.gitignore 或 license），然后把整套东西推到 `main`：

```bash
git init -b main
git add .
git commit -m "✦ 星愿井第一次亮灯"
git remote add origin https://github.com/YOUR_NAME/wishwell.git
git push -u origin main
```

（如果文件夹里已经有 `.git`，从 `git remote add origin ...` 这一步继续就好。）

接着做两件小事：

1. **打开 Pages。** 在仓库的 **Settings → Pages → Build and deployment** 里，把 **Source** 设为 **GitHub Actions**。  
   工作流会尝试替你打开它；如果仓库规则不允许，手动设一下就好。
2. **看看 Actions。** 推上去之后，仓库的 **Actions** 页面会出现一个叫 **「✦ 星愿井」** 的工作流。  
   如果它恰好在 Pages 打开前就开始跑并停在第一步，点 **Re-run all jobs**（或 **Run workflow**）再来一次。等它变绿，在部署摘要里能找到 `github-pages` 的网址。把它填进仓库的 **About → Website**，分享出去。

然后，点击页面上的 **「投下一颗星」**，或者去仓库的 **Issues → New issue**，选 **「✦ 投下一颗星」** 模板。  
在 GitHub 上按下 **Create issue** 之后，大约一两分钟，你的心愿就会出现在星图里。守井人还会在 Issue 下面回一句：

> ✦ 你的星，升起来了。

<details>
<summary>如果工作流没有变成绿色……</summary>

1. **Pages 没有开**：按上面的第 1 步手动设置，再重跑工作流。
2. **Actions 不能提交数据**：到 **Settings → Actions → General → Workflow permissions**，选 **Read and write permissions**。工作流本身已在 `.github/workflows/stars.yml` 里声明了它需要的权限：`contents: write`、`issues: write`、`pages: write`、`id-token: write`。
3. **默认分支不叫 `main`**：把 `.github/workflows/stars.yml` 顶部的 `branches: [main]` 改成你的默认分支名。
4. **分支保护拦住了机器人**：允许 GitHub Actions 向默认分支提交。守井人只会改 `site/data/wishes.json` 和 `site/data/wishes.js` 两个文件。
5. **用的是自定义域名**：在 Pages 设置里绑定域名即可。第一次工作流跑过之后，`site/data/wishes.json` 会记住 `owner/repo`，页面不依赖 `github.io` 域名来找到你的仓库。
6. **这是 fork 来的仓库**：如果 Actions 被默认停用，到 Actions 页面点一下启用工作流。

</details>

### 可选的小旋钮

- **指定仓库**：在 [site/config.js](site/config.js) 里填 `repository: "owner/repo"`。留空时，GitHub Pages 会自动认出自己的仓库；本地测试时也可以填上它来预览「已连接」的样子。
- **换一束星色**：颜色表在 [site/lib/wishes.js](site/lib/wishes.js) 的 `STAR_COLORS`。请保留已有的五个键，或者连同 `COLOR_KEYS`、样式类一起改。
- **换掉开井星愿**：在 [site/data/seeds.js](site/data/seeds.js) 里替换、增删那十二句开井心愿。
- **调整流星门槛**：在 [site/lib/wishes.js](site/lib/wishes.js) 里改 `SKY_STAR_LIMIT`（默认 60 颗，含 12 颗开井星愿）。超过上限时保留最新的常驻星，较早的非开井星化作流星。
- **换掉文案、社交卡片**：页面结构在 [site/index.html](site/index.html)，样式在 [site/styles.css](site/styles.css)，分享图在 [docs/social-preview.jpg](docs/social-preview.jpg)（同时用作 `site/assets/og-card.jpg`）。`index.html` 里的 `og:url` 和 `og:image` 已指向当前线上地址；如果你换了域名，记得一起改。

## ✦ 心愿的去向

**请把它当成公开的树洞。** 用 GitHub 发布的心愿是公开的：Issue 的标题、正文和作者的 GitHub 用户名都会公开，也会被写进公开的 `site/data/wishes.json`。不登录点亮的星只在你自己的浏览器里，只有拿到 `#wish=…` 链接的人才能看见。

- **改写 Issue** → 下一次守井人醒来时，星星的文字、附言、颜色和状态都会更新。
- **关闭 Issue** → 星星不会熄灭，只会带上一枚「已圆满」的徽记。
- **删除 Issue** → 下一次运行时，它会从星图数据中消失，回到更深的夜里。
- **开井星愿** → 是写给夜空的开场白，永远带着「开井星愿」标签；它们不是 GitHub Issue，不计入真实许愿人，可以自由改写。
- **不登录的星** → 存在当前浏览器的 `localStorage`。把星笺链接发给朋友时，心愿内容会编码在 URL 的 `#wish=…` 片段里；谁拿到链接谁就能看见，但它不会进入公共星图与星名录。清除浏览器数据或换个浏览器，之前的本地星就会消失。
- **不要在 Issue 里写密码、住址或任何不想被公开的内容。** 遇到辱骂或不合适的句子，见下一节：可以自动过滤，也可以手动下架。

## ✦ 如果有人骂人，怎么让星星熄灭

两把扫帚，都只要动 GitHub 上的配置或标签，不用改代码：

- **自动过滤。** [moderation.json](moderation.json) 里的 `blockedPhrases` 是一份大小写不敏感的短语表。每次生成星图前，[.github/scripts/build-wishes.mjs](.github/scripts/build-wishes.mjs) 会把标题或附言命中短语的 Issue 跳过：它不会进入 `site/data/wishes.json`，不会出现在星图与星名录里，也不会收到「你的星升起来了」的回复。默认表只拦常见的明显辱骂；遇到变体或误伤，请用下面两招。
- **手动下架。** 在仓库的 **Labels** 里建一个名为 `wishwell:hidden` 的标签。给任何一个 Issue 贴上它，工作流会重新画一次夜空，那颗星就会消失；摘掉标签，它又会回来。`labeled` 和 `unlabeled` 已经加入工作流的 `issues` 事件。
- **直接删掉也可以。** 删除 Issue 同样会在下一次运行时除掉那颗星；关闭 Issue 只会让它变成「已圆满」，不会隐藏它。
- **误伤了怎么办？** 改一下 Issue 里触发过滤的字眼，或把它从 `blockedPhrases` 里删掉。想完全只靠手动，就把 `blockedPhrases` 设为 `[]`，保留标签机制即可。开井星愿是仓库里的开场白，不经过这套过滤——直接编辑 [site/data/seeds.js](site/data/seeds.js) 就好。

## ✦ 安全与隐私

- **文字只当文字读。** Issue 标题、附言、署名、`localStorage` 和 `#wish=…` 里的内容，都通过 `textContent`、白名单颜色和校验过的链接进入页面；仓库里没有把用户文字塞进 `innerHTML` 的路径。`url`、头像等链接只接受 `https:`。
- **分享链接是内容，不是指令。** `#wish=…` 是一个大小上限 2,000 字符的 base64url 文本；解码后的心愿最多 60 字、附言最多 120 字、颜色五选一，署名固定为「远方的旅人」，也不带可点击链接。它不会进公共星图，但**任何拿到链接的人都能解码阅读**——别把密码、住址或不想被转发的话放进去。
- **分享链接会清掉查询参数。** 「复制链接」只保留站点的 origin、路径和 `#wish=`/`#star=` 片段，不会把当前地址里的其他参数一起带走。
- **页面带 Content Security Policy。** [site/index.html](site/index.html) 限制脚本只能来自本站（`script-src 'self'`），不允许内联脚本、iframe、object 和表单提交；图片只允许本站与 `avatars.githubusercontent.com`。没有分析脚本、Cookie、外部 CDN 或数据库。GitHub Pages 不能设置响应头，所以这项防护写在 `<meta>` 里，不能替代浏览器强制响应头的部分（如防点击劫持）。
- **GitHub Actions 只信 `main` 里的代码。** 工作流不接收外部 pull request 事件，不把 Issue 标题/正文插进 shell 或 `eval`；工作流直接引用的五个 actions 固定到 commit SHA，仓库的 Actions 只允许 GitHub 官方动作，权限只交给 `GITHUB_TOKEN`，不会进入浏览器或星图数据。仓库已启用 secret scanning + push protection、Dependabot alerts、automated security fixes 与私密漏洞报告，Dependabot 每月检查 actions。发现漏洞请走 [SECURITY.md](SECURITY.md) 里的私密报告入口。

## ✦ 夜空是怎么做出来的

```text
你写下 Issue
      │  opened / edited / reopened / closed / deleted / labeled / unlabeled
      ▼
GitHub Actions · .github/workflows/stars.yml
      │  1. 跑一遍单元测试
      │  2. 读取全部 Issues（含已关闭的分页），跳过隐藏标签与屏蔽短语
      │  3. 生成 site/data/wishes.json 与 wishes.js
      │  4. 只有星图变了，才让机器人提交这两个文件
      │  5. 部署 site/ 到 GitHub Pages，回一句轻轻的话
      ▼
gh-pages 上的静态夜空
      │  原生 Canvas · 原生 ES Modules · 零运行时依赖
      ▼
每个抬头的人
```

几个藏在井底的小设计：

- **同一套愿望语法。** [site/lib/wishes.js](site/lib/wishes.js) 同时被浏览器和自动化使用：清理标题前缀、解析选色标记、处理附言、生成 GitHub Issue 预填链接，只有一份来源。
- **星星不会挡住你读字。** [site/lib/sky-layout.js](site/lib/sky-layout.js) 会避开标题、水井和页脚，用确定性随机数把每颗星放在可读的夜空里；同一天空每次打开，星座都在同一个地方。
- **会呼吸的 Canvas。** [site/sky.js](site/sky.js) 先把星尘画在离屏画布上，再用加色混合的发光精灵画心愿；新星会从井口沿着一条小弧线升起。指针移动时，不同深度的星会有不同幅度的视差。
- **不用登录的门牌号。** 不登录的星被折叠成 URL 片段（最多 60 字心愿、120 字附言、五色白名单），没有后端写入，也没有悄悄的公开发布。分享链接只是带朋友看见那颗星。
- **不失控的自动化。** [.github/scripts/build-wishes.mjs](.github/scripts/build-wishes.mjs) 用内置 `fetch` 读取 Issues 并翻页；没有变化时不会产生提交。[.github/scripts/reply-to-issue.mjs](.github/scripts/reply-to-issue.mjs) 用隐藏标记保证同一个 Issue 只会收到一次问候。
- **键盘、读屏和忙碌的人都能读。** 页面用原生 `<dialog>` 管理星笺、许愿窗与星名录；搜索有实时读屏反馈，`Esc` 会先清空搜索、再关闭抽屉；支持键盘访问、`:focus-visible`，并在 `prefers-reduced-motion` 下让所有星星直接落位、停止 Canvas 动画。
- **字体是带上的。** 标题与界面字使用从 Noto Serif SC / Noto Sans SC 压出的 WOFF2 子集，共约 250 KB；完整许可与来源见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。心意愿外的汉字会自然回退到系统宋体 / 黑体。

目录地图：

```text
wishwell/
├── site/                       ← GitHub Pages 发布的整个目录
│   ├── index.html  styles.css  app.js  sky.js
│   ├── lib/wishes.js           愿望语法与数据规整
│   ├── lib/sky-layout.js       星星的落点与外观
│   ├── data/seeds.js           开井的十二颗星愿（常驻夜空）
│   ├── data/wishes.json|.js    由 Action 写入的真实星图
│   └── assets/                 手绘 SVG 水井、字体子集、社交卡片
├── .github/
│   ├── workflows/stars.yml     守井人的一天
│   ├── dependabot.yml          每月检查固定 SHA 的 actions
│   ├── scripts/                Issue → 星图，以及 Issue 里的回信
│   └── ISSUE_TEMPLATE/wish.md  「✦ 投下一颗星」模板
├── scripts/preview.mjs         零依赖本地服务器
├── moderation.json             屏蔽短语与隐藏标签（内容审核配置）
├── SECURITY.md                安全边界与私密报告方式
├── tests/                      31 个不联网的单元测试
└── docs/                       README 与星名录截图、社交预览
```

## ✦ 可以继续玩的魔法

- 让有缘的几颗星连成**星座**，连线只在鼠标停驻时浮现；
- 每年冬至生成一页**年度星空**，把这一年落下的心愿装订成册；
- 给「已圆满」的星星加一圈细小的金色光环；
- 为星笺做一张可以保存的图片，让某句话离开网页也能被带走。

如果你做了其中任何一件，欢迎开一个 PR，或者直接在这个仓库里投下一颗星。

---

<details>
<summary><b>In English — a tiny wishwell on GitHub</b></summary>

**Wishwell** is a small, zero-dependency GitHub-native toy: open an issue with a
wish, and a GitHub Action turns it into a star on a hand-painted canvas sky,
published with GitHub Pages. Edit an issue to change its star, close it to mark
the wish as fulfilled, delete it to let the star return to the night.
Twelve fictional opening wishes are written into the repo and stay labelled
as such in every sky, so a newly deployed night is never empty; real issues
join them. Visitors can also light a star without signing in: it rises
instantly, lives in their browser, and travels as a compact `#wish=…` link;
publishing it to the public map through GitHub is an optional second action.
The atlas can be searched or filtered by state. Deployment takes two clicks —
enable GitHub Pages (Source:
GitHub Actions), then run the **✦ 星愿井** workflow.

When the fixed sky reaches its limit (60 by default, including the 12 opening
wishes), older non-opening wishes become occasional meteors instead of taking
a permanent spot. They stay searchable in the atlas with a 流星 tag.

Two limited scenes visit local holidays: December 24–25 brings a quiet Canvas
snowfall and a Christmas badge; January 1 brings occasional Canvas fireworks
and a New Year's Day badge. Preview either with `?season=christmas` or
`?season=newyear`; add `?season=off` to return to ordinary nights.

Moderation is two-layered: blocked phrases are skipped before a star is written,
and a maintainer can hide any issue by adding the `wishwell:hidden` label.

Made for quiet corners of the internet. Code under MIT; embedded Noto font
subsets under SIL OFL 1.1 (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

</details>

<div align="center">
  <sub>愿每一句心声，都有回声。</sub>
</div>
