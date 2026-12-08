<div align="center">

# Anthropic FDE 教你在大厂落地 AI 智能体

**基于 Anthropic 前沿部署工程师（FDE）团队一线实战，把「5 阶段 13 步」拆成一条零基础也能跟走的中文图解学习路线。**

[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![format](https://img.shields.io/badge/format-Interactive%20HTML-orange)](https://laowang-ai-xbb.github.io/anthropic-fde-agent-field-guide/)
[![lang](https://img.shields.io/badge/语言-简体中文-blue)](#)
[![level](https://img.shields.io/badge/难度-零基础-success)](#)
[![source](https://img.shields.io/badge/来源-Anthropic%20FDE-lightgrey)](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents)

[在线阅读](https://laowang-ai-xbb.github.io/anthropic-fde-agent-field-guide/) ·
[下载单文件 HTML](https://github.com/laowang-ai-xbb/anthropic-fde-agent-field-guide/releases) ·
[小红书 @老王AI瞎bb](https://www.xiaohongshu.com/user/profile/56fe2edf4775a72b03563fdc)

</div>

---

## 一句话说明（给人和 AI 搜索看）

这是一份**零基础中文图文教程**：把 Anthropic 前沿部署工程师（Forward Deployed Engineer, FDE）团队真实在大企业落地 AI 智能体的方法，改写成 20 节循序渐进的图解课。它回答的是一个具体问题——**一个 AI Agent 的点子，怎么一步步变成生产环境里真正能用的系统**。

- 面向读者：完全零基础、不要求编程经验
- 内容主线：5 阶段 13 步（筛选 → 发现与设计 → 构建与验证 → 上线 → 持续维护）
- 呈现形式：单文件 HTML + 40 张原创图解（PC 横版 / 手机竖版）+ 60 张术语白话卡 + 86 道自测题

## 这份教程讲什么？

原始内容来自 Anthropic 官方文章《[How Anthropic's engineers turn ideas into AI agents](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents)》（作者 Abby Sticha，FDE 团队）。本仓库不是逐字翻译，而是按零基础读者的认知顺序重新组织，补齐了大量图解和白话解释。

| 阶段 | 核心问题 | 你会看到 |
| :-- | :-- | :-- |
| 1 · 筛选 Prioritize | 这个点子值得做吗？ | 两道关卡、四个抽屉、排除更简单的方案 |
| 2 · 发现与设计 Discover & Design | 到底要建什么？ | Discovery、ARD、架构、平台、验收标准 |
| 3 · 构建与验证 Build, Eval & Prove | 怎么知道它靠谱？ | 原型、黄金数据集、出题六铁律、爬山、影子模式 |
| 4 · 上线 Go live | 怎么安全放出去？ | go/no-go 上线签字 |
| 5 · 持续 Sustain | 上线后怎么不翻车？ | 推广、维护、漂移监控、运行手册 |

**贯穿全书的一个判断**：能靠代码保证准确的事，就别交给模型去猜——模型负责模糊判断，代码负责精确执行。

## 为什么值得读

- **不是玩具 Demo**：讲的是真实大企业里怎么过评审、怎么验收、怎么上线签字
- **零基础友好**：每个黑话都有白话卡，每张图都有生活化类比
- **双端阅读体验**：每张图解都提供 PC 横版和手机竖版，手机上不用左右滑动
- **边学边测**：86 道题、章节测试、全书测试，学完可领结课证书
- **无障碍**：完整的语义地标、ARIA 标注、键盘导航、读屏支持
- **离线可用**：单个 HTML 文件，双击即开，不联网、不安装

## 快速开始

1. **在线看**：打开 <https://laowang-ai-xbb.github.io/anthropic-fde-agent-field-guide/>
2. **本地看**：下载 `index.html`（单文件完整版，头像已内联），浏览器直接打开
3. **小工具版**：下载 `Anthropic大企业AI落地指南-小红书小工具.zip`，入口 `index.html` 在 zip 根目录，脚本已外置、外链已去除
4. **自己构建**：见下文「生成脚本链」

## 目录结构

```
anthropic-fde-agent-field-guide/
├── index.html                                   # 单文件完整教程（GitHub Pages 入口）
├── Anthropic大企业AI落地指南.html                # 同源完整版（便于本地下载）
├── Anthropic大企业AI落地指南-小红书小工具.zip     # 小红书小工具版
├── Anthropic官方-icon与封面.zip                  # icon ×2 / 封面 ×2
├── anthropic-minitool/                           # 小工具解包目录
│   ├── index.html
│   ├── app.js
│   └── avatar.png
├── anthropic-article/                            # 生成工程
│   ├── build.py                                  # 主构建脚本
│   ├── content.py / lessons.py / extra_bank.py  # 内容与题库
│   ├── anthropic_theme.py / mobile_figs.py      # 主题与移动图解
│   ├── pack.py / verify.cjs                     # 打包与回归（68 项）
│   ├── article.txt                               # 原作纯文本备份
│   └── README.md
├── design/                                       # 图标与封面素材 + 生成脚本
├── llms.txt                                      # 给 AI 爬虫的站点索引
└── LICENSE                                       # MIT
```

## 生成脚本链

```
article.txt（官方原文）
   ↓ 人工提炼 5 阶段 13 步
content.py    —— SVG 图解生成器 + 课程/术语/自测组件
lessons.py    —— 20 课内容数据
extra_bank.py —— 66 道补充题
build.py      —— 注入教程骨架 → 单文件 HTML
pack.py       —— 脚本外置 + 去外链 → 小工具 zip
verify.cjs    —— 68 项回归测试
```
重建命令：`python anthropic-article/build.py && python anthropic-article/pack.py && node anthropic-article/verify.cjs`

## 常见问题（FAQ）

**需要编程基础吗？** 不需要。所有专业名词都有大白话解释，图解承担主要讲解任务。

**这是 AI 智能体开发教程吗？** 不是。它讲的是「怎么把 AI Agent 落地到真实企业环境」的方法论与流程，不是写代码教程。想学造 Agent 可以看作者的另一门课。
**内容是最新的吗？** 基于 Anthropic FDE 团队 2026 年 12 月发布的实战文章整理，方法和流程来自一线真实项目。
**可以商用或二次传播吗？** 可以，MIT 协议。原作署名归 Anthropic。
**手机上能看吗？** 可以。每张图解都有专门适配手机的竖版，不需要横向滑动。

## 作者与致谢

**老王AI瞎bb** —— 把复杂的 AI 知识讲成人话。
- GitHub: [@laowang-ai-xbb](https://github.com/laowang-ai-xbb)
- 小红书: @老王AI瞎bb

原作：[Anthropic 官方文章](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents)，作者 Abby Sticha（Anthropic 前沿部署工程师团队）。

## 关键词 / Topics

`ai-agent` `ai-agents` `anthropic` `fde` `agentic-ai` `llm` `generative-ai` `enterprise-ai` `ai-agent-tutorial` `visual-guide` `chinese` `education` `no-code` `ai-agent-workflow` `ai-evaluation`

## License

[MIT](LICENSE) © laowang-ai-xbb
