# 可选的多桌宠联动

适用于 Windows 便携版 Coopanion 0.2.23。需要 Git、Node.js 22 和至少两个独立的桌宠实例。只使用装扮时，直接导入主目录的 ZIP 即可。

1. 退出桌宠，备份程序目录。以下步骤假设程序位于 `Coopanion/app/Coopanion.exe`，且 `app/resources/app` 是解包的目录。
2. 把 `optional` 中的 `social` 文件夹复制到 `Coopanion/social`。把补丁文件放在 `Coopanion` 目录下。
3. 在 `Coopanion/app` 下打开 PowerShell，依次执行下面两条命令。如果第一条报错，先核对版本和路径。

```powershell
git apply --check ../coopanion-0.2.23.patch
git apply ../coopanion-0.2.23.patch
```

4. 为各实例设置独立的数据目录、网页端口和桌宠端口。启动程序前设置环境变量 `CORTICO_COMPANION_DATA` 即可指定实例数据目录。示例配置中的桌宠端口依次是 7797、7798、7799、7800，分别对应恋恋、蕾米莉亚、琪露诺、露米娅。按本机实际角色修改 `social/settings.json` 中的 `peers`，其中 `petPort` 对应实例配置里的 `worlds.desktop-pet.port`。没有外部语音助手时可省略 `voiceStatus`。
5. 在 `Coopanion` 目录运行 `node social/server.mjs`，再启动各桌宠。打开[本机互动面板](http://127.0.0.1:17890/)，选择两位在线的角色。也可以直接对一位说「帮我问露米娅喜欢什么季节」。

默认开启触摸回应，自动闲聊默认关闭。交流使用各自已配置的模型额度。服务仅在本机监听，首次运行时会生成本机连接密钥。恢复原版可在同一 `app` 目录执行 `git apply -R ../coopanion-0.2.23.patch`。
