# Project99 Android 2.0.0 · 原生液态玻璃版

[下载签名 APK](https://github.com/Foamfish01/Xinhua-Memories/releases/download/android-v2.0.0/Project99-2.0.0.apk) · Android 8.0 及以上

**升级提醒**　可以直接覆盖安装 1.0.0。升级前请先复制旧版未发布的草稿，如需撤回旧版匿名投稿，请先在旧版完成。原生版使用独立的本机投稿身份，无法读取旧 WebView 的匿名撤回凭据或草稿。已经发布的内容仍保留在云端。

## 使用体验

- 用手指沿底部玻璃胶囊滑动，松手即可切换分区。中央的加号专门用于发布，滑过时不会弹出编辑器。
- 首页使用校园照片和带折射高光的半透明卡片。底栏会采样并模糊滑过的内容，选中胶囊跟随手指移动。
- 在班级专区切换 2026、2027、2028 届。长按班级可固定到首页，进入班级后点加号直接在本班写回忆。
- 原生编辑器支持匿名、手动署名、回复、选择图片、自动保存正文和撤回。照片墙公开展示，建模照片单独提交给复原团队。看大图时可双击或双指缩放。
- 在首页右上角调整字号与楼层间距，也可打开点歌台。原文档和三首校园音乐可离线使用。
- 主界面使用 Android 原生控件，直接读写现有 uniCloud 服务。GitHub 身份投稿及校园漫游仍在系统浏览器内完成。

## 验证

在 Android 14 的 Robolectric 测试环境中验证了 320dp 和 390dp 界面、底栏拖动、班级选择、草稿入口与音乐列表。在隔离云函数中测试了发帖、回复、撤回和图片读写。线上只读检查通过。尚未在安卓真机上验证。

APK 包名为 `io.github.foamfish01.project99`，版本号为 2，签名证书延续 1.0.0。附件含 SHA-256 校验文件及两张 Android 渲染预览。

[首页预览](https://github.com/Foamfish01/Xinhua-Memories/releases/download/android-v2.0.0/Project99-2.0.0-Home.png) · [班级预览](https://github.com/Foamfish01/Xinhua-Memories/releases/download/android-v2.0.0/Project99-2.0.0-Classes.png)
