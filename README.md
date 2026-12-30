# dsh-zf-assistant · 内置智能串口助手

DeepSeek Harness（DSH）的设备调试插件：经 **WiFi(TCP/UDP)** 或 **串口** 与单片机收发数据，按可配置协议解析成多通道波形 / 摄像头图像，实时显示，并支持 **AI 自动化调参**（Agent 读数据 → 分析 → 下发）。

## 功能

### 四个面板（左侧栏「设备调试」→ 浮窗）
- **串口助手**：收发日志、ASCII/HEX、时间戳、自动发送、保存数据。
- **示波器**：多通道实时曲线，0 点居中、x=0 红线；滚轮等比缩放、拖拽平移；四个坐标量（X/Y 起点、长度）可手动输入并可「锁定」；通道开关（点亮/熄灭，熄灭的通道不画线、也不计入自动范围）；配色跟随主题深浅自动切换。
- **图像传输**：实时帧显示、保存图片（PNG）、录制视频（WebM）、二值化预览、原始尺寸/自适应/百分比三种显示模式，底部状态栏显示宽高 / FPS / 字节每秒。
- **参数调试**：8 通道滑块 + 微调 + 单通道「下发」或「全部下发」，下发格式为逐飞 `0x55` 参数帧；每个通道可自定义名称、最小值、最大值、步进（存 localStorage）。
- **通道设置**：参数调试页顶部按钮，展开后可改每个通道的命名 / 最小 / 最大 / 步进，`重建默认` 恢复内置值。

### 浮窗与外观
- 侧栏「设备调试」打开浮窗；标题栏可拖动、八向拖边缩放，位置与尺寸记忆。
- 右上角 `🎨` 打开调色盘：12 个预设色 + 自定义取色，背景与文字自动适配明暗，示波器配色跟着一起变。
- 标题栏 `−/+` 缩放整个面板（40%–130%），主窗与参数窗各自独立记忆。

### 传输
`tcp-server`（本机监听，单片机 WiFi 模块连入）、`tcp-client`（主动连）、`udp`、`serial`（串口桥接，经 PowerShell `System.IO.Ports`，需 COM 口 + 波特率）。

### 协议
`json`（含图像）、`custom`（自定义二进制帧）、`zf`（逐飞 `0xAA` 示波器帧 / `0x55` 参数帧）、`text`（单片机 printf 的键值行，如 `L:0, R:0, Kp:13.0`）。

### AI 工具
`mcu_connect / mcu_disconnect / mcu_status / mcu_send / mcu_read_wave`（含每通道 min/max/mean/std/last 指标）`/ mcu_capture_img / mcu_list_ports / mcu_scope_read / mcu_scope_list`。

## 安装

把本目录作为一个 DSH 插件包安装，并确保 profile 的 `dsh.profile.bundles` 里含 `dsh-zf-assistant`：

```bash
dsh plugin add <path-to-this-package>
```

重启 DSH 后打开左侧栏「设备调试」，选连接方式与协议，点「连接」。

> 串口桥接需要 PowerShell（`powershell.exe`，可用环境变量 `ZF_POWERSHELL` 覆盖为 `pwsh`）；真实串口数据需连上单片机 COM 口实测。

## JSON 协议示例（单片机上行）
```text
{"ch":[1.0,2.0,3.0]}\n            # 波形，各通道值
{"type":"image","width":320,"height":240,"data":"<base64>"}\n   # 图像帧
```

## 自定义二进制帧
在 `mcu_connect` 的 `frame` 参数配置：
```json
{
  "header":[0xAA,0x55],
  "frameLength":7,
  "channels":[{"offset":0,"type":"u16"},{"offset":2,"type":"s16"}],
  "endian":"little",
  "checksum":"sum8"
}
```

## 写入协议（下发通道值时选择哪种编码）
面板顶部有 **写入协议** 下拉：`跟随接收`（用当前协议 encode）/ `JSON`（发一行 `{"ch":[...]}`）/ `二进制帧`（按帧配置打包）。`mcu_send` 的 `format` 参数对应 `follow|json|binary`。

## 文本键值行（text）
单片机用 `printf` 打印一行 `name:value, name:value\r\n` 就能直接出示波器，不必改二进制帧：

```text
L:0, R:0, GL:113, GR:127, Kp:13.0, Ki:0.9, Kd:0.0, ch:1.2
```

- 面板选协议「文本键值行」后，会多出一行 **字段顺序**（默认 `L,R,GL,GR,Kp,Ki,Kd,ch`），它就是示波器通道的顺序与名称；`mcu_connect` 对应参数是 `fields`。
- 不填 `fields` 时按字段首次出现的顺序自动建通道；某行缺字段则沿用上一次的值，曲线不断档。
- `name=value` 与 `name:value` 都认，支持负数、小数、科学计数。无法识别的行只计入解析失败数，不影响后续行。

## 收到字节却不出波形？
`mcu_status` 与面板状态行都会显示 **解析帧数 / 失败次数**。若「字节在涨、解析 0 帧」，说明协议和数据格式不匹配（例如设备在 printf 键值行，而协议选成了 `zf`），面板会直接红字提示并把 `text` 作为建议。

## 逐飞协议（已从 STC32G144K 开源库 seekfree_assistant.c/.h 核准）
- **上行示波器帧**（单片机→PC）：`[0xAA, 0x10|通道数, 和校验, 长度, float 大端 × 通道数]`。选协议 `zf` 时插件按此解析，示波器出波形。
- **下行参数帧**（PC→单片机，即下发调参）：`[0x55, 0x20, 通道号(1-based), 和校验, float 大端 4B]`。选协议 `zf` + 写入 `跟随接收/二进制帧` 时，`mcu_send` / 参数调试面板按此下发，`0x55` 帧头 + `0x20` 参数功能。

### 通道→参数映射（king_project Motor.c，下发调参时请把「通道」设为 7）
| 通道 | 参数 |
|---|---|
| 0 | 左轮 Kp |
| 1 | 左轮 Ki |
| 2 | 左轮 Kd |
| 3 | 右轮 Kp |
| 4 | 右轮 Ki |
| 5 | 右轮 Kd |
| 6 | 目标速度 |
| 7 | 暂未用 |

参数调试面板与示波器通道按钮会显示这些名称（`cfg.channelNames`，可在面板「通道」数设为 7 后看到全部）。

## 开发
```powershell
npm test                         # 显式清单：协议、传输、工具输出契约、客户端装载，再跑示波器存储冒烟
node test/scope-store.smoke.mjs  # 单跑示波器存储 20 项冒烟
node tools/sim-text.mjs 39501    # 手工模拟器：本机 TCP 定时发 printf 键值行（不纳入自动测试）
```

- 依赖范围：Cordis 4.x、`@deepseek-ai/dsh-tools` 0.2.1-rc.5–0.4.x。已在 DSH 0.3.0-rc.5 与 0.4.0-rc.2 的
  `defineTool` 与 `validateJsonSchemaValue` 下跑工具注册/输出校验冒烟。
- `node tools/check-client-served.mjs http://127.0.0.1:<PORT>` 是连到正在运行的宿主检查
  前端资源的**手工探针**，不在单测中执行（默认端口只是示例，可能需要鉴权，未必可用）。
- 手工探针与 TCP 模拟器放在 `tools/`，避免 `node --test` 自动发现 `test/` 下的常驻脚本后挂起。
- 自动化单测不依赖真实 COM 设备；`test/serial.test.mjs` 只验证 PowerShell `System.IO.Ports`
  能枚举本机端口。真实串口收发与浏览器内浮窗交互仍需实机验证。
