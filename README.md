# Project99

[在线互动版](https://xinhua-rev.cn/) · [静态阅读版](https://foamfish01.github.io/Xinhua-Memories/) · [校园漫游](https://foamfish01.github.io/Xinhua-Rebuild/)

天津市新华中学 2026 届同学共同填写的非官方文字回忆录。保留 18 个话题、食堂专题、13 个班级专区和接龙顺序。手写编号可能重复或留白，跟帖按出现位置整理，个别姓名改用缩写。无原始照片、联系人表或本机投稿数据库。

[下载安卓应用](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/android-v1.0.0) · [安卓构建说明](android/README.md) · [查看历次更新](updates/README.md)

这里维护 Project99 的前端、后端和投稿管理界面。GitHub Pages 阅读版可以搜索历史留言和保存本机草稿，草稿不会上传。点击右上角「互动版」前往同一分区，查看新留言、匿名回复和投稿。照片墙在互动版浏览和投稿，建模投稿不公开。请勿在共享设备留存私人信息。

## 参与开发

从 [Fork](https://github.com/Foamfish01/Xinhua-Memories/fork) 创建个人副本，在自己的分支修改，向本仓库的 `main` 发起 Pull Request。请说明修改目的、影响范围和测试结果。界面改动可以附上已脱敏的手机和电脑截图。仅提交分析时，可以在副本的 `docs/` 下写一篇 Markdown 再发起 PR。

| 要修改的内容 | 源文件 |
| --- | --- |
| 主页、目录、话题、班级、照片墙 | `index.html`、`app.js`、`book.css` |
| 留言与照片接口 | `api/book.mjs`、`server/book-service.mjs`、`server/storage.mjs` |
| 投稿管理与 GitHub 登录 | `studio/`、`api/studio.mjs`、`server/studio-service.mjs`、`server/github.mjs` |
| 历史文字归档 | 已公开的 `archive.json` |
| 构建与测试 | `scripts/build.mjs`、`vercel.json`、`tests/` |

使用 Node.js 24，在仓库根目录运行以下命令。测试使用模拟数据和模拟登录，不需要站主的密钥或真实投稿。

```sh
npm ci
npm test
npm run build
```

GitHub Pages 提供静态阅读版。正式域名经 Vercel 跳转到支付宝云，互动网页、管理页、云函数和现用投稿均在同一 uniCloud 空间。旧域名下的 /previous 供原浏览器撤回早期投稿。维护者请参阅 [互动版发布流程](unicloud/README.md)。合并到 main 只会自动更新 GitHub 和 Vercel，云端版本需要单独发布。

请只使用虚构数据或已获许可的公开样例。不要把投稿原件、后台记录、数据库、环境文件、访问令牌或登录链接发到仓库、PR 和 AI 对话中。公开照片墙和私有建模投稿必须保持隔离。

文字由原作者保留权利。封面根据 [Foamfish01 的新华楼模型渲染图](https://github.com/Foamfish01/Xinhua-Rebuild/blob/main/web/art/xinhua.jpg) 用 AI 改编，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。Noto Serif SC 字体子集许可见 [OFL.txt](OFL.txt)。
