# 小息 xiaoxi

[![Build Tauri](https://github.com/licc168/xiaoxi/actions/workflows/build-tauri.yml/badge.svg)](https://github.com/licc168/xiaoxi/actions/workflows/build-tauri.yml)

用 Tauri 做的工间休息提醒：到点弹出全屏课间操，跟着扭脖子、动动手、扩扩胸。

## 功能

- 自定义工作间隔（分钟）和休息时长（分钟）
- 快捷方案包括课间 45/10、番茄 25/5、专注 50/10、短休 30/5 和小腿保健 45/3
- 休息时全屏倒计时，跟做课间操教程（颈部、肩部、扩胸、体转、眼保健操等）
- 语音口令 + 节拍提示音
- 严格模式：休息结束前不能跳过
- 关闭主窗口会进入托盘，计时继续
- 右上角的绿色下载图标可检查新版并打开适合本机的安装包
- 主窗口和休息页跟随系统切换浅色与深色外观，山湖插画和动作动画均可离线显示

## 小腿保健

在主窗口点「小腿保健 45 / 3」，再点「开始专注」。每工作 45 分钟，休息 3 分钟。想沿用已有时长，可以只在「这轮课间操」里选「小腿保健」。点「试做 45 秒」可以预览全部动作。

先跟着动画做坐姿踝泵和扶稳提踵，然后离开屏幕轻松走走。走动时不再打节拍，休息结束会响铃。感到不适就停，严格模式下也能点「停止跟练」保留休息倒计时。动作参考 NHS 的[脚踝活动示范](https://www.kentcht.nhs.uk/leaflet/leg-ulcers-and-exercises/)和[提踵及步行建议](https://www.guysandstthomas.nhs.uk/health-information/post-thrombotic-syndrome-and-chronic-venous-insufficiency/improving-circulation)。

在「设置 → 弹力袜与复查提醒」中，可按医嘱分别开启两项提醒，默认都关闭。

- 每天提醒穿戴医用弹力袜。压力等级和穿戴时间请与医生确认。[穿戴说明](https://www.guysandstthomas.nhs.uk/health-information/compression-stockings)
- 填写上次检查日期，选择半年或一年。到期后每天显示提醒，复查后更新检查日期即可。遇到目标月份没有对应日期的情况，取当月最后一天。

提醒只保存在本机，在小息主窗口和全屏休息界面以文字显示。点「今天不再提醒」后，当天两项提醒都会收起。退出小息后不会发系统通知。

如果单腿突然肿胀或疼痛，请尽快就医。若伴胸痛或呼吸困难，立即呼叫急救。[NHS 血栓警示症状](https://www.nhs.uk/conditions/deep-vein-thrombosis-dvt/)

## 界面

在主窗口选择休息活动、调整时长，或直接使用下方的快捷方案。圆环显示剩余时间，空格键可以开始、暂停或继续专注。开启工作总结并产生记录后，点击顶部的今日用时可以查看统计。

![主窗口中的计时和小腿保健方案](docs/screenshots/main.png)

到点后跟着全屏动画和节拍做课间操。右上角显示剩余休息时间。未开启严格模式时，可以跳过当前动作或提前结束休息。

![课间休息：全屏跟做动作](docs/screenshots/break.png)

在设置里可以更换活动，调整语音、节拍、严格模式和工作总结，也可以开启弹力袜与复查提醒。按 Esc 关闭设置或今日统计。

![课间操与提醒设置](docs/screenshots/settings.png)

## 软件更新

小息启动时和运行期间每 12 小时检查一次 [GitHub 正式发布页](https://github.com/licc168/xiaoxi/releases/latest)。检查只访问发布地址，计时、统计和提醒数据留在本机。也可以随时点「设置」左侧的绿色箭头检查。

1. 新版可用时，箭头上会出现提示点。点「下载新版本」后可以关闭弹窗继续专注。
2. 下载完成并通过 SHA-256 校验后，再点「退出小息并打开安装包」。这会结束当前计时。
3. macOS 上将「小息」拖到「应用程序」并替换旧版。Windows 上按安装向导完成更新。然后重新打开小息。

下载包在本次运行期间保留，退出后需重新下载。若网络异常或发布文件尚未齐全，可稍后重试或从弹窗进入发布页。没有更新图标的旧版需先手动安装带有此功能的版本。

## 开发

需要：Node.js、Rust。Windows 上还要 Visual Studio C++ Build Tools；macOS 上还要 Xcode Command Line Tools。

```bash
npm install
npm run tauri dev
```

修改应用图标 `src/assets/mark.svg` 或 macOS 菜单栏图标 `src-tauri/icons/tray.svg` 后，运行 `npm run icons` 重新生成桌面图标。

打包：

```bash
npm run tauri build
```

安装包：

- Windows：`src-tauri/target/release/bundle/nsis/`
- macOS：`src-tauri/target/release/bundle/dmg/`

## GitHub Actions 打包

推送到 `main` 或手动运行 workflow 时，会同时打 Windows 安装包（NSIS）和 macOS 安装包（Apple 芯片 + Intel 两份 DMG）。打包结果在对应 [Actions](https://github.com/licc168/xiaoxi/actions) 运行的 Artifacts 里。

应用内检查只跟踪 [GitHub Releases](https://github.com/licc168/xiaoxi/releases) 的正式版本。发布前同步更新 npm、Cargo 和 Tauri 版本号，提交改动后再推送同名版本标签。工作流会检查标签与应用版本，并为三个安装包分别上传同名的 `.sha256` 校验文件。待校验文件上传成功，客户端即可下载并校验安装包。

```bash
tag="v$(node -p 'require("./src-tauri/tauri.conf.json").version')"
git tag "$tag"
git push origin "$tag"
```
