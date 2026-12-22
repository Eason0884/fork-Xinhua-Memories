# Project99 独立部署

目标是让访客、网站服务和支付宝云的主要请求都在中国内地完成。沿用当前域名、加密数据、会话和撤回权限。切换前先确认域名在目标服务商的备案及接入状态，参考[阿里云说明](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/icp-filing-server-access-information-check)。

## 服务器准备

使用受支持的 Linux、Node.js 24、systemd 和 Caddy 2。优先选择靠近支付宝云空间的机房。先在候选机房测试到现有云函数的连接质量。服务账户为无交互登录权限的 project99，代码目录为 /opt/project99，须允许该账号读取。仅对公网开放 HTTPS 和签发证书所需的 HTTP，管理入口单独限制来源。不要将 Node 的 3099 端口暴露到公网。

在项目根目录执行以下命令。静态资源来自构建目录，接口继续使用同一套业务代码。

```sh
npm ci
npm test
npm run build
node deploy/test.mjs
```

## 配置

通过受保护的服务器环境配置原有四项变量。systemd 示例从仅 root 可读的 /etc/project99.env 读取。请勿把任何值提交到仓库、命令行参数、日志或网页中。

| 名称 | 用途 |
| --- | --- |
| P99_CLOUD | 既有云函数 HTTPS 地址与请求签名密钥 |
| P99_DATA_KEY | 原始数据密钥，必须沿用，丢失将无法解读历史数据 |
| MEMORY99_STUDIO_KEY | 原后台签名、匿名编号及受限查询密钥 |
| P99_STUDIO_VERIFIER | 原管理密码校验值 |

在切换前核实密钥确实可用。不要从示例值生成替换密钥。若原后台密钥不可导出，需单独安排会话失效和历史受限字段的兼容方案。勿把旧 Vercel Blob 当成新库覆盖写入。

将 deploy/project99.service 放到 /etc/systemd/system/，核对 Node 路径和账号。使用 deploy/Caddyfile 作为站点配置，已有其他站点时仅合并本站配置。Caddy 必须直接接收客户端请求并覆盖专用地址头。前面若另有代理，需要重新配置可信来源。核对后执行以下命令。

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now project99
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

## 切换与回退

1. 在服务器本机向 127.0.0.1 的 3099 端口发起只读检查，使用正式 Host 和测试地址头。健康检查应返回 ok，分区统计不得带有 X-Project99-Archive 标识。
2. 为主域名和 www 准备有效 HTTPS 证书，可先通过 DNS 验证签发。用测试机的临时域名映射访问候选服务器，保留证书验证。检查前台话题、照片墙、后台登录、列表、日志、退出及撤回权限，写入验证限隔离的测试环境。
3. 保存旧解析记录，确认备案接入、证书和跨网络测试通过后再切换主域名与 www。保留 Vercel 项目和原有空间用于回退，避免新旧服务使用不同密钥。
4. 运行 `node scripts/check-live.mjs` 并观察本地网络及 GitHub Actions。若出现故障，恢复原解析，保留同一个数据源，无需覆盖导入。
