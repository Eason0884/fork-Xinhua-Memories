# Project99 Android

2.0.0 采用 Android 原生视图和 Canvas 绘制的液态玻璃组件。主界面直接使用 `unicloud/site.json` 中的 uniCloud 接口。安装包只收录公开文档、话题标题、校园图片和音乐等资源，不包含 HTML、网页脚本、管理后台或云端密钥。

[安装与升级提示](../updates/2026-12-23-android-native.md)

- `src/MainActivity.java` 负责导航、编辑器、图片查看、播放器和本机设置。
- `src/Surface.java` 与 `src/Glass.java` 负责原生控件、胶囊动效和动态背景模糊。
- `src/Campus.java` 负责云端读写、离线文档、分区标识与图片压缩。

## 生成签名 APK

1. 安装 Node.js 24、JDK 21、Android SDK Platform 34 和 Build Tools 35.0.0。在仓库根目录运行 `npm ci`。
2. 将 JDK 的 bin 目录加入 PATH，并设置 `ANDROID_HOME`。用本机的机密管理工具提供 `P99_KEYSTORE`（仓库外的 PKCS12 文件路径）与 `P99_STORE_PASSWORD`。密钥别名为 `project99`，密钥与密钥库使用相同密码。自行构建时使用自己的签名。
3. 在仓库根目录执行 `node android/build.mjs`。生成的 APK 和 SHA-256 文件位于 `android/build/`，也可通过第一个参数指定输出目录。脚本校验离线资源路径、APK 签名和 ZIP 对齐。
4. 更新正式版时需沿用原签名并递增 `AndroidManifest.xml` 中的 versionCode 和 versionName。不要将签名文件、口令或应用数据上传到仓库。

## 发布检查

用隔离的测试环境验证图片选择、返回、切换分区和分享。断网检查内置的原文档与本地草稿，重新联网后从设置返回互动版。生产站仅做只读检查。

`tests/NativeTest.java` 是 JUnit 4.13.2 与 Robolectric 4.14.1 的原生视图测试。使用 Android 14 SDK 和原生绘图模式，需把构建目录下的 classes 加入测试类路径，并在 Robolectric 的 com/android/tools/test_config.properties 中将 android_resource_apk 指向生成的 APK，android_merged_assets 指向构建目录的 assets，android_merged_manifest 和 android_merged_resources 指向本目录的清单与资源目录。测试在工作目录中输出渲染截图，使用离线分区，不向生产站投稿。
