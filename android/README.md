# Project99 Android

在线版在系统 WebView 中打开 `unicloud/site.json` 指定的 HTTPS 站点。离线阅读版使用 `scripts/build-reader.mjs` 从公开内容构建，放在单独的本地来源下。应用不内置管理后台或云端凭据。

## 生成签名 APK

1. 安装 Node.js 24、JDK 21、Android SDK Platform 34 和 Build Tools 35.0.0。在仓库根目录运行 `npm ci`。
2. 将 JDK 的 bin 目录加入 PATH，并设置 `ANDROID_HOME`。用本机的机密管理工具提供 `P99_KEYSTORE`（仓库外的 PKCS12 文件路径）与 `P99_STORE_PASSWORD`。密钥别名为 `project99`，密钥与密钥库使用相同密码。自行构建时使用自己的签名。
3. 在仓库根目录执行 `node android/build.mjs`。生成的 APK 和 SHA-256 文件位于 `android/build/`，也可通过第一个参数指定输出目录。脚本校验离线资源路径、APK 签名和 ZIP 对齐。
4. 更新正式版时需沿用原签名并递增 `AndroidManifest.xml` 中的 versionCode 和 versionName。不要将签名文件、口令或应用数据上传到仓库。

## 发布检查

用隔离的测试环境验证图片选择、返回、切换分区和分享。断网检查内置的原文档与本地草稿，重新联网后从设置返回互动版。生产站仅做只读检查。
