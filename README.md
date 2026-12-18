# 露米娅 · Coopanion 像素桌宠

<p align="center">
  <img src="rumia-pixel/sprites/neutral.png" width="148" alt="伸开双臂的露米娅">
  <img src="rumia-pixel/sprites/curiously.png" width="148" alt="好奇地探头">
  <img src="rumia-pixel/sprites/happy.png" width="148" alt="开心举手">
  <img src="rumia-pixel/sprites/wink.png" width="148" alt="俏皮眨眼">
</p>

**[下载露米娅装扮 1.1.2](https://raw.githubusercontent.com/aya1494998458-sudo/Coopanion-Rumia-Pixel/main/rumia-pixel-1.1.2.zip)** · [移动预览](露米娅移动预览.html) · [人格卡](rumia-pixel/persona/CONSTITUTION.rumia.md)

露米娅会在桌面上迈着小碎步散步，赶路时张开双臂贴地滑翔。她还能爬上窗口，藏进黑暗里探头，捉住萤火虫再放飞，或者趁你不注意偷吃一块草莓蛋糕。

## 安装

1. 安装 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion)。本装扮在 Windows 便携版 0.2.23 上验证。
2. 下载上方的装扮 ZIP，在 Coopanion 的「装扮 → 形象」里导入，选择「露米娅（像素版）」和「夜色」配色。推荐大小为 0.5。
3. 想先看动作，可以在移动预览文件页点击 **Download raw file**，保存 HTML 后用浏览器打开，切换慢走、贴地滑翔和悬停。

要体验扒窗，打开一个未最大化的窗口，给桌宠留出攀爬空间。装扮会使用窗口边界信息。

## 试试这些话

| 对她说 | 动作 |
| --- | --- |
| 躲起来让我找找 | 黑暗捉迷藏 |
| 给你一块草莓蛋糕 | 偷吃蛋糕 |
| 去捉萤火虫吧 | 捧住光点再放飞 |
| 给我看看你的月影舞 | 月牙绕身旋转 |

![露米娅的捉迷藏、蛋糕、萤火虫和表情预览](露米娅专属动作预览.png)

## 人格和同伴互动

要使用露米娅的说话方式，退出程序并备份目标实例的 `workspace/CONSTITUTION.md`，再把[人格卡](rumia-pixel/persona/CONSTITUTION.rumia.md)复制到该位置，改名为 `CONSTITUTION.md`。Windows 便携版的工作区通常在程序目录下的 `data/home/companion/workspace`。重启后开启新会话，使用自己的模型登录。

运行多个实例时，可以安装[可选联动补丁](optional/README.md)，让露米娅和[琪露诺](https://github.com/aya1494998458-sudo/Coopanion-Cirno-Pixel)等同伴聊天、传话和追逐。已经安装过琪露诺同版补丁的用户，只需在联动配置中新增露米娅，保留原有端口设置。语音引擎和模型账号需自行配置。

## 来源与许可

角色原设 © 上海アリス幻樂団 / ZUN。本项目是《东方 Project》的非官方同人作品。19 张像素图由本项目作者绘制，代码许可不涵盖这些图片。

动作和窗口物理代码基于 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion)、[大肥鱼 Plus](https://github.com/xuejianxianzun/Coopanion-DeepSeek-Whale-Plus) 和 Remilia Scarlet v2 装扮的运行时，适配了露米娅的像素动作、暗夜特效和窗口互动。代码按 [AGPL-3.0-or-later](LICENSE) 提供。
