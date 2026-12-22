# 随机选一条合并兼容性检查

## 检查对象

- 上游 / fork 主分支基线：`0a2d6ab`。
- 合并前的功能分支：`feature`，提交 `78948cf`，其基础为 `486291f`。
- 合并结果：`main` 上新增合并提交 `617f3e3`。

本次使用 `git worktree` 在主分支的独立工作区里先做合并和验证，没有在正式合并前改动原工作区。

## 复现方法

```powershell
git worktree add ..\main-merge-check main
cd ..\main-merge-check
git merge --no-ff --no-commit feature
# 解决冲突
npm ci
npm test
npm run build
git commit
```

## 冲突与处理

### app.js

- 主分支删除了旧的「只看风景」`focus` 功能。
- 功能分支在同一段点击事件中增加了 `random` 和 `randomJump` 分支。
- 处理：以主分支为准，不恢复 `focus`；只保留随机功能的两个分支。

### index.html

- 两个分支都修改了资源版本参数。
- 处理：沿用主分支较新的 `network.js`、`settings.js`、`site-design.js` 版本；`book.css` 和 `app.js` 因本次合并重新修改，参数从主分支的 `1222i` 提升到 `1222k`，避免浏览器继续使用旧脚本。

其他文件自动合并完成；主分支的音乐、歌单和额度管理改动都保留，功能分支的随机、范围和跳转改动都保留。

## 检查结果

- `npm test`：9 个测试脚本全部通过；
- `npm run build`：通过；
- 检查时没有发现功能层面的冲突；
- 浏览器内的弹窗、跳转滚动和手机布局没有在本次沙箱中做视觉验证。

## 建议

- 合并后的主分支还需推送到 fork，再由 fork 向上游提交 PR；
- 发布互动版时同步发布云函数；
- 在桌面、手机和键盘操作下检查随机入口、背景模糊、重选和跳转位置，最后补充实际浏览器截图或人工记录。
