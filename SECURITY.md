# 安全与隐私

星愿井的页面、数据和脚本都在这个仓库里。如果你发现了安全问题，请通过 GitHub 的私密漏洞报告告诉维护者：

**https://github.com/91-wu/wishwell/security/advisories/new**

请不要把 exploit 细节、访问令牌或他人的隐私贴在公开 Issue 里。

## 会认真看的问题

- Issue 标题、附言、`localStorage` 或 `#wish=…` 分享链接引发的脚本执行、注入或越权；
- GitHub Actions 中的表达式注入、令牌泄漏、供应链与权限问题；
- `#wish=…`、头像、Issue 链接或分享地址造成的隐私泄漏；
- 部署产物与仓库源码不一致，或站点加载了未声明的第三方资源。

普通的内容争议（比如某条心愿不礼貌）请按 README 的「如果有人骂人，怎么让星星熄灭」处理；GitHub 自身的安全问题请报告给 GitHub。

## 已经有的防线

- 所有用户文字都用 `textContent` 写入，颜色走五色白名单，链接只接受 `https:`；站点不使用 `innerHTML`。
- `#wish=…` 有大小和字段上限，署名固定为「远方的旅人」，不包含可点击链接；它不会被上传，也不是公共投稿。
- [site/index.html](site/index.html) 自带 CSP：脚本只能来自本站，禁止内联脚本、iframe、object 与表单提交；图片只允许本站与 GitHub 头像域。
- 工作流只在 `main` 的 push、Issue 事件和手动触发时运行；直接引用的五个 actions 固定到 commit SHA，依赖由 Dependabot 每月检查。
- 仓库已启用 secret scanning + push protection、Dependabot alerts、automated security fixes 与私密漏洞报告；Actions 只允许 GitHub 官方动作。平台级的「必须使用完整 SHA」开关与官方 `upload-pages-artifact` 内部仍引用 tag 的 `upload-artifact` 不兼容，因此没有开启平台强制；本工作流的所有顶层 `uses` 仍固定到 40 位 SHA，并由官方动作白名单兜底。

## 两句实话

- `#wish=…` 里的心愿和附言只是编码，**不是加密**。任何拿到链接的人都能解码阅读，请不要往里面放密码、住址或不想被转发的内容。
- 星愿井是静态站点，没有后端、数据库或分析脚本。想让不登录的星进入「所有人的公共星图」，会把问题变成匿名写入与反滥用，这不是当前架构承诺的能力。
