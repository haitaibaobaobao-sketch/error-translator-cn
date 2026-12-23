# 报错中文翻译

把报错信息翻译成中文大白话：哪里错了、报错在说啥、怎么解决。

## 用法

1. 用鼠标选中一段报错文字 → 右键 → **翻译这段报错（中文大白话）**；
   或者编辑器里有红波浪线报错时直接运行（会取当前文件的报错信息）
2. 按 `Ctrl+Shift+P` → 输入「报错中文翻译」→ 回车
3. 右边弹出面板，先显示报错原文，下面就是中文解释

## 设置（只需要填一个 Key）

`Ctrl+,` 打开设置，搜 `errorTranslator`：

| 设置 | 说明 |
|---|---|
| `errorTranslator.apiKey` | 大模型 API Key。默认用 DeepSeek：去 platform.deepseek.com 注册 → API keys → 创建一个填这里 |
| `errorTranslator.baseUrl` | 接口地址，默认 `https://api.deepseek.com`（任何 OpenAI 兼容接口都行） |
| `errorTranslator.model` | 模型名，默认 `deepseek-chat` |

## 作者

小猫Lolita日记 · 个人项目 · MIT 协议
