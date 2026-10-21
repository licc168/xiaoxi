# 小息 xiaoxi

[![Build Tauri](https://github.com/licc168/xiaoxi/actions/workflows/build-tauri.yml/badge.svg)](https://github.com/licc168/xiaoxi/actions/workflows/build-tauri.yml)

用 Tauri 做的工间休息提醒：到点弹出全屏课间操，跟着扭脖子、动动手、扩扩胸。

## 功能

- 自定义工作间隔（分钟）和休息时长（分钟）
- 快捷方案：课间 45/10、番茄 25/5、专注 50/10、短休 30/5
- 休息时全屏倒计时，跟做课间操教程（颈部、肩部、扩胸、体转、眼保健操等）
- 语音口令 + 节拍提示音
- 严格模式：休息结束前不能跳过
- 关闭主窗口会进入托盘，计时继续
- 可选坐姿监控：本机摄像头检测低头、驼背、离屏太近、歪头等，画面不上传。检测算法参考 [Upright](https://github.com/LinklyAI/upright)

## 界面

主窗口放倒计时、这轮课间操、坐姿监控，以及工作间隔和休息时长。快捷方案在下面一排。

![主窗口：计时、坐姿监控和工作间隔](docs/screenshots/main.png)

到点后全屏跟做课间操。画面上有倒计时、当前动作和组数，可以跳过这个动作，或提前结束休息。

![课间休息：全屏跟做动作](docs/screenshots/break.png)

不常改的项在设置里：这轮活动、语音口令、节拍提示音、严格模式、工作总结，以及坐姿灵敏度、距离、歪头范围和摄像头。

![设置：提醒和坐姿参数](docs/screenshots/settings.png)

## 开发

需要：Node.js、Rust。Windows 上还要 Visual Studio C++ Build Tools；macOS 上还要 Xcode Command Line Tools。

```bash
npm install
npm run tauri dev
```

打包：

```bash
npm run tauri build
```

安装包：

- Windows：`src-tauri/target/release/bundle/nsis/`
- macOS：`src-tauri/target/release/bundle/dmg/`

主窗口点「试做 45 秒」可以立刻预览全屏课间操。打开「坐姿监控」后允许摄像头，端正坐好点「校准 3 秒」，之后歪了会语音/提示音提醒。课间操期间会自动暂停检测。

首次 `npm run tauri dev` / `npm run build` 会下载约 9 MB 的 MediaPipe 模型到 `public/models/`（仅本机使用）。

## GitHub Actions 打包

推送到 `main` 或手动运行 workflow 时，会同时打 Windows 安装包（NSIS）和 macOS 安装包（Apple 芯片 + Intel 两份 DMG）。打包结果在对应 [Actions](https://github.com/licc168/xiaoxi/actions) 运行的 Artifacts 里。

打版本标签会发布到 [GitHub Releases](https://github.com/licc168/xiaoxi/releases)：

```bash
git tag v0.1.1
git push origin v0.1.1
```
