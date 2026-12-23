# Project99 网页备份与恢复

## 还原点

| 网页版本 | 变更 | GitHub 备份 |
| --- | --- | --- |
| 1.2.0 | [玻璃白边可调](2026-12-23-web-rim.md) | [web-v1.2.0](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/web-v1.2.0) |
| 1.1.2 | [修复默认域名打开旧页面](2026-12-23-web-entry.md) | [web-v1.1.2](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/web-v1.1.2) |
| 1.1.1 | [轻量档恢复经典磨砂玻璃](2026-12-23-web-frost.md) | [web-v1.1.1](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/web-v1.1.1) |
| 1.1.0 | [液态玻璃与宋体界面](2026-12-23-web-glass.md) | [web-v1.1.0](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/web-v1.1.0) |
| 1.0.0 | 本次改版前的网页，含 2026 至 2028 届班级专区 | [web-v1.0.0](https://github.com/Foamfish01/Xinhua-Memories/releases/tag/web-v1.0.0) |

每个版本都有对应源码标签。Release 中的 `Project99-web-vX.Y.Z.zip` 包含 uniCloud 互动版页面、管理后台、字体、音频、样式和脚本，附同名 `.sha256` 文件。GitHub 自动生成的 Source code 用于查看源码，部署时使用 Project99 开头的压缩包。

界面还原不会撤回投稿或重置线上编辑器配置。投稿内容、私人图片、在线设计和权限配置保留在云端。云函数、数据库和安卓应用独立管理。如果后续更换了云函数地址，请先核对接口兼容性，再用对应源码构建兼容版本。

## 维护者发布流程

1. 修改网页前，核对当前部署的版本、标签和 GitHub 附件。用下方命令下载并校验还原点。若线上存在未归档的变动，先保存对应源码和完整静态产物，创建独立版本并写明备份内容，核对上传成功后再改网页。
2. 每次变更更新资源版本号。首页或后台 HTML 变更时，分别递增 `book.css` 或 `studio.css` 的版本参数，并同步 `vercel.json` 对应的默认跳转目标。运行 `npm test`、`npm run build`，在隔离环境验证桌面、手机触控、键盘及减少动效。用 `unicloud/build-site.mjs` 和当前公开服务地址生成完整的互动版目录。发布包只接收脚本列出的公开文件。
3. 增加中文更新说明，更新本页和[版本目录](README.md)。按下方示例打包，再用新标签发布与源码提交对应的 GitHub Release。上传 ZIP 和校验文件，注明变化、兼容性、恢复范围和上一版本。网页版本不占用安卓最新版下载标记。
4. 核对 GitHub 返回的附件摘要和本地 SHA-256，实际下载演练。正式上线先上传资源并验证，再上传 HTML。验证带版本的目标页面后发布对应的域名入口。直连检查不带参数的正式域名、跳转目标以及普通和压缩响应。还原跳转规则需要取出目标源码标签下的 `vercel.json` 并发布，静态包不包含跳转配置。每次恢复前同样保留当前版本，恢复后另记一次变更，勿覆盖历史标签。

在仓库根目录使用 PowerShell 7。示例中的路径变量由维护者指定，目标版本号须为新版本。

```powershell
./scripts/backup-web.ps1 -Site $BuildDirectory -Version $NewVersion -OutputDirectory $BackupDirectory
```

## 按版本恢复

以下命令从公开 Release 下载 1.0.0，核对 GitHub 摘要、校验文件、公开文件清单和网页入口，仅在本机新目录解包。

```powershell
./scripts/restore-web.ps1 -Version web-v1.0.0
```

本地已有 ZIP 和校验文件时，可加 `-ArchiveDirectory $BackupDirectory`。离线使用时建议同时传入已核对的 `-ExpectedSha256`。脚本默认只演练。需要正式恢复互动版时，先确认当前版本已经归档、目标版本兼容、HBuilderX 已登录并导入 Project99-Cloud 项目。下方命令会校验目标空间并按资源、入口的顺序覆盖静态文件。

```powershell
./scripts/restore-web.ps1 -Version web-v1.0.0 -Deploy -ProjectDirectory $CloudProject -HBuilderCli $CliPath
```

若还要恢复 GitHub Pages 阅读版，在独立工作目录取出相同标签，核对该版本的根目录网页、阅读版资源和归档文件。只将确认的网页改动作为新提交发布，保留其他项目代码与版本记录。测试通过后检查公开链接和静态资源缓存。
