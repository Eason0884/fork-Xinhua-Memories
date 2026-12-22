# Project99 支付宝云部署

现用互动站的公开地址见 [site.json](site.json)。网页托管和云函数部署到同一支付宝云空间，读写原有加密记录和文件。访客身份保存在当前站点的浏览器本地存储，管理会话只保存在当前标签页的会话存储中。新域名不能读取原域名的匿名身份。

## 构建与上线

1. 在仓库根目录运行 `npm ci`、`npm ci --prefix unicloud` 和 `npm test`。构建云函数需要 Node.js 18 或更高版本。
2. 用 HBuilderX 在仓库之外创建关联正确空间的 p99-live 云函数（更新时可使用 p99-live-日期数字 作为独立版本名，URL 保留 p99-live- 加随机十六进制串），使用 Node.js 18 或兼容版本。运行 `node unicloud/build-function.mjs <云函数目录>`，再运行 `node unicloud/test.mjs <云函数目录>`。后者使用内存数据库及模拟存储，无需真实密钥。
3. 发布时，在云函数目录内临时写入服务端专用的 runtime.json，字段为 dataKey、studioKey、verifier 、origin 和 customOrigins。前三项分别沿用现有数据密钥、管理签名密钥和密码校验值，origin 填网页协议与域名，不含路径或末尾斜线。customOrigins 为允许调用的正式 HTTPS 来源数组，需逐个核实域名归属。切勿重置原密钥或将配置放入网页或版本库。上传云函数并配置 HTTPS URL，随后清理本地临时配置，密钥另行安全备份。
4. 用 `node unicloud/build-site.mjs <新的空目录路径> <云函数HTTPS地址>` 生成网页。父目录须存在，输出目录由脚本新建。先上传到新版本路径测试，再将经过校验的网页文件发布到托管根目录。检查 index.html 的话题和照片墙、studio.html 登录、投稿列表、日志及退出。使用正式数据时不要写入测试投稿。
5. 更新 site.json、vercel.json 的跳转目标及 updates/，提交 main 后运行 `node scripts/check-live.mjs`。Vercel 保留原域名跳转与 /previous 撤回页，回滚时可将跳转改回上个已验证的版本。HBuilderX 仅在开发和发布时使用。

## 首屏资源与计费控制

更换校园底图后运行 `node scripts/cover-assets.mjs`，一并提交移动版、横版和装饰小图。首页副标题从原字库提取，可使用带 Brotli 的 FontTools 运行 `pyftsubset serif.woff2 --text=留在马场道号的回忆 --flavor=woff2 --output-file=cover.woff2`。新增汉字时请确认原字库有相应字形。部署构建会压缩互动版的 CSS 和 JS，需要先在 unicloud 目录安装锁定的依赖。

分区计数和话题只在当前标签页短暂复用。投稿或撤回、手动重试、切到后台都会清除。照片墙、建模记录、管理接口和失败响应不进入这份缓存。当前配置为默认值时，浏览器保存五分钟的确认时间，后台发布会清除本机标记。照片按可视区域加载，单页最多同时请求四张缩略图，打开大图无需排队。

## 巡检

GitHub Actions 每小时直连 site.json 对应的网页、网络配置、云端计数和管理健康接口。失败后会重试一次。只记录状态码和耗时，不打印投稿。托管默认域名用于过渡，配置正式域名时需同时更新云函数允许的来源和跨域配置，并考虑保留原浏览器的撤回通道。
