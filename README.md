# Clawd Vault

一个非官方的 **Clawd 同人仓库收藏画廊 & 防丢归档**（收录 **14** 个可再分发开源仓库的完整快照，共约 **139 MB**，另附 1 个仅链接推荐的热门桌宠，快照日期 `2026-12-28`）。

因为这只橙色像素小螃蟹实在太可爱了，顺手把 GitHub 上高赞的动图素材、SVG 图标、微信/小红书表情包、手绘动画引擎、52 种艺术风格画廊、像素短片和客户端插件收到一起，方便大家按图索骥，也留一份独立备份。

> **致谢与使用提示**：本仓库是社区非官方归档，所有作品版权均归原作者所有；**如果你喜欢某个项目，请务必点进原仓库给作者一颗 Star！** 每个子目录均完整保留原作者的 `LICENSE`、`NOTICE` 与署名文件。Clawd 形象本身商标归 Anthropic。如果任何原作者不希望作品被归档于此，欢迎随时开 Issue 联系立即移除。

<p align="center">
  <img src="repos/art-and-assets/clawd-400/gifs/006_vibe_headphones.gif" width="84" alt="戴耳机摇摆">
  <img src="repos/art-and-assets/clawd-400/gifs/054_emo_joy_burst.gif" width="84" alt="开心炸裂">
  <img src="repos/art-and-assets/clawd-pet/public/pets/clawd-cool.svg" width="76" alt="Clawd Cool">
  <img src="repos/art-and-assets/ClawdMoji/emoji/fire/clawd_fire.gif" width="78" alt="This is Clawd">
  <img src="repos/art-and-assets/clawd-stickers/dev-life/gif/coffee.gif" width="80" alt="Coffee Break">
  <img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-photo.gif" width="80" alt="Photography Clawd">
  <img src="repos/art-and-assets/ClawdMoji/emoji/surf/clawd_surf.gif" width="78" alt="Clawd Surfing">
  <img src="repos/art-and-assets/clawd-400/gifs/009_astro_float.gif" width="84" alt="太空漂浮">
</p>

## 快速目录

| 分类 | 项目 | 一句话亮点 | 快照 | 体积 | 协议 |
| --- | --- | --- | --- | --- | --- |
| 素材/引擎 | [clawd-400](#1-clawd-400) | 400 张 480×480 透明 GIF + Python 引擎 + 2 个 Skill + 2 部短片脚本 | `a06aef4` | 34.0 MB | MIT / CC BY 4.0 |
| SVG 动效 | [clawd-pet](#2-clawd-pet) | 164 只纯 CSS 动效 SVG（AI 全工作状态 + HTTP 状态码） | `0abf2ef` | 1.0 MB | MIT |
| 表情动图 | [ClawdMoji](#3-clawdmoji) | Python + NumPy 数学算出来的 20+ 无缝循环 Slack 动图 | `f87fc75` | 1.5 MB | MIT |
| 细线图标 | [clawd-icons](#4-clawd-icons) | 111 个 24×24 细线风动效 SVG 图标 + 6 只灵动岛像素小螃蟹 | `5bb1484` | 12.4 MB | MIT |
| 技能/实拍 | [clawd-emotes-skill](#5-clawd-emotes-skill) | SVG+CSS 表情技能 + 把正版 Clawd 合成进实拍照片的 Skill | `beb24b8` | 8.2 MB | MIT |
| 聊天贴纸 | [clawd-stickers](#6-clawd-stickers) | 「克码人生」40 张 288×288 透明微信/小红书动图（浅/深双套） | `3afca79` | 9.8 MB | MIT / CC BY-NC-SA 4.0 |
| 宠物图鉴 | [petdex](#7-petdex) | 面向 Claude Code / Codex / DSH / Gemini CLI 的动效宠物图鉴 | `917ede6` | 18.1 MB | MIT |
| 手绘动画 | [ClaudeAnimationBase](#8-claudeanimationbase) | p5.js + p5.brush 手绘水彩风动画套件（31 种情绪 + 导演指南） | `0ac8bf2` | 7.5 MB | MIT |
| 艺术画廊 | [Claude-Mascot-Style-Gallery](#9-claude-mascot-style-gallery) | 52 种艺术风格实时代码绘制（浮世绘、包豪斯、镭射、Vista 等） | `14d3a0b` | 17.9 MB | MIT |
| 动画短片 | [claude-vs-codex](#10-claude-vs-codex) | 纯 Python 一镜生成的 93 秒 2.5D 像素短片 + 芯片音乐源码 | `0a73cb3` | 4.4 MB | MIT |
| 桌面插件 | [busy-clawd](#11-busy-clawd) | 蹲在 Claude Desktop 输入框上实时演戏、会换装的小 Clawd | `57a34bd` | 3.9 MB | MIT |
| 手机插件 | [operit-clawd](#12-operit-clawd) | Android 端 Operit AI Agent 专用像素桌宠插件 | `a900c0f` | 1.0 MB | AGPL-3.0 |
| 网页主题 | [dsh-claude-theme](#13-dsh-claude-theme) | DeepSeek Harness（DSH）奶油纸风主题 + 可点击互动小螃蟹 | `2444965` | 5.0 MB | MIT |
| 客户端插件 | [agy-claude-studio](#14-agy-claude-studio) | Google Antigravity 原生美学插件 + Clawd 吉祥物集成 | `e80237f` | 14.6 MB | MIT |
| 链接推荐 | [clawd-on-desk](#仅收录链接推荐) | 6.9k 星热门像素桌宠（美术保留版权，仅放原仓链接） | — | — | AGPL-3.0 / 美术保留版权 |

---

## 一、素材、图标与表情包（`repos/art-and-assets/`）

### 1. clawd-400
> 原仓：[khiqwq/clawd-400](https://github.com/khiqwq/clawd-400) · [在线预览画廊](https://khiqwq.github.io/clawd-400/) · 本地目录：[`repos/art-and-assets/clawd-400/`](repos/art-and-assets/clawd-400/) · 署名：`Clawd 400 by 风花叶 — CC BY 4.0`

400 张 480×480 透明底像素动图（涵盖视频、夏日、情绪、生活、开发、运动、变装、节日八大主题），自带 Python 绘画引擎（含 12px 中文字体）、两个 Claude Code Skill（`clawd-pixel` / `clawd-halftone`）和《末班车》等两部短片脚本。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/001_cook_veggies.gif" width="110" alt="颠锅炒青菜"><br><sub>颠锅炒青菜</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/041_dj_deck.gif" width="110" alt="打碟"><br><sub>打碟</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/056_emo_victory_dance.gif" width="110" alt="胜利之舞"><br><sub>胜利之舞</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/114_life_pizza_munch.gif" width="110" alt="大口吃披萨"><br><sub>大口吃披萨</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/174_dev_terminal.gif" width="110" alt="终端敲命令"><br><sub>终端敲命令</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/233_sport_bicycle_kick.gif" width="110" alt="倒挂金钩"><br><sub>倒挂金钩</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/293_cos_wizard_spell.gif" width="110" alt="巫师施法"><br><sub>巫师施法</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-400/gifs/350_sea_ghost_sheet.gif" width="110" alt="床单幽灵"><br><sub>床单幽灵</sub></td>
  </tr>
</table>

---

### 2. clawd-pet
> 原仓：[abderrahimghazali/clawd-pet](https://github.com/abderrahimghazali/clawd-pet) · [在线画廊](https://clawd-pet.vercel.app) · 本地目录：[`repos/art-and-assets/clawd-pet/`](repos/art-and-assets/clawd-pet/) · 协议：MIT

164 只纯 CSS 驱动的 SVG 像素 Clawd，零 JavaScript 依赖、体积超轻，把日常情绪、活动、全套 AI 工作状态（thinking / tool-calling / subagents / firefighting / awaiting-approval）和 HTTP 状态码（200 ~ 504）全都画齐了，直接内联或丢网页里就能动。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-happy.svg" width="90" alt="happy"><br><sub>happy</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-coding.svg" width="90" alt="coding"><br><sub>coding</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-working-thinking.svg" width="90" alt="thinking"><br><sub>working-thinking</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-working-subagents.svg" width="90" alt="subagents"><br><sub>working-subagents</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-working-firefighting.svg" width="90" alt="firefighting"><br><sub>working-firefighting</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-astronaut.svg" width="90" alt="astronaut"><br><sub>astronaut</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-photography.svg" width="90" alt="photography"><br><sub>photography</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-pet/public/pets/clawd-404.svg" width="90" alt="404"><br><sub>HTTP 404</sub></td>
  </tr>
</table>

---

### 3. ClawdMoji
> 原仓：[afspies/ClawdMoji](https://github.com/afspies/ClawdMoji) · [在线画廊](https://afspies.github.io/ClawdMoji/) · 本地目录：[`repos/art-and-assets/ClawdMoji/`](repos/art-and-assets/ClawdMoji/) · 协议：MIT

完全用 Python + Pillow + NumPy 数学函数算出来的无缝循环 Slack 动图表情，不依赖任何绘图软件，每一张都戏很足。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/fire/clawd_fire.gif" width="96" alt="This is Clawd"><br><sub>This is Clawd</sub></td>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/surf/clawd_surf.gif" width="96" alt="Clawd Surfing"><br><sub>Clawd Surfing</sub></td>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/rain/clawd_rain.gif" width="96" alt="London Clawd"><br><sub>London Clawd</sub></td>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/dealwithit/clawd_dealwithit.gif" width="96" alt="Clawd Life"><br><sub>Clawd Life</sub></td>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/melting/clawd_melting.gif" width="96" alt="Melting"><br><sub>Melting</sub></td>
    <td align="center"><img src="repos/art-and-assets/ClawdMoji/emoji/love/clawd_love.gif" width="96" alt="Love"><br><sub>Love</sub></td>
  </tr>
</table>

---

### 4. clawd-icons
> 原仓：[TangfanOVO/clawd-icons](https://github.com/TangfanOVO/clawd-icons) · [在线图标库](https://TangfanOVO.github.io/clawd-icons/) · 本地目录：[`repos/art-and-assets/clawd-icons/`](repos/art-and-assets/clawd-icons/) · 协议：MIT（基础图形源自 `marciogranzotto/clawd-tank`）

111 个 24×24 画布、0.7 线宽的「方块小螃蟹与细线物件」SVG 图标（静态 / 雪碧图 / CSS 动效，零运行时依赖），点一下就会做专属动作；另外附带 6 只灵动岛像素小螃蟹动图。

<p align="center">
  <img src="repos/art-and-assets/clawd-icons/preview/cover.gif" width="440" alt="Clawd Icons Cover">
  <img src="repos/art-and-assets/clawd-icons/preview/phone-demo.gif" width="240" alt="Phone Demo">
</p>
<p align="center">
  <img src="repos/art-and-assets/clawd-icons/island/crabs/fish/island-expanded.gif" width="210" alt="灵动岛钓鱼">
  <img src="repos/art-and-assets/clawd-icons/island/crabs/food/island-expanded.gif" width="210" alt="灵动岛干饭">
  <img src="repos/art-and-assets/clawd-icons/island/crabs/care/island-expanded.gif" width="210" alt="灵动岛贴贴">
</p>

---

### 5. clawd-emotes-skill
> 原仓：[xixicc186/clawd-emotes-skill](https://github.com/xixicc186/clawd-emotes-skill) · 本地目录：[`repos/art-and-assets/clawd-emotes-skill/`](repos/art-and-assets/clawd-emotes-skill/) · 协议：MIT

打包好的两个 Agent Skill：`clawd-emotes` 用纯 SVG+CSS 画像素表情并附透明循环 GIF 导出脚本（内含 24 张节日/日常/爱好动图）；`clawd-photo-compositor` 可以把正版比例的 Clawd 合成进你的实拍照片里。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-coffee.gif" width="96" alt="coffee"><br><sub>coffee</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-photo.gif" width="96" alt="photo"><br><sub>photo</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-coding.gif" width="96" alt="coding"><br><sub>coding</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-gaming.gif" width="96" alt="gaming"><br><sub>gaming</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-dragon-boat.gif" width="96" alt="dragon boat"><br><sub>dragon-boat</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-emotes/gallery/clawd-sleeping.gif" width="96" alt="sleeping"><br><sub>sleeping</sub></td>
  </tr>
</table>
<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-photo-compositor/gallery/demo-hug-cable.png" width="230" alt="抱数据线"><br><sub>实拍合成 · 抱数据线</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-photo-compositor/gallery/demo-peek-laptop.png" width="230" alt="电脑后探头"><br><sub>实拍合成 · 电脑后探头</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-emotes-skill/clawd-photo-compositor/gallery/demo-sleep-macmini.png" width="230" alt="睡在 Mac mini 上"><br><sub>实拍合成 · 睡在 Mac mini 上</sub></td>
  </tr>
</table>

---

### 6. clawd-stickers
> 原仓：[alwinecor/clawd-stickers](https://github.com/alwinecor/clawd-stickers) · 本地目录：[`repos/art-and-assets/clawd-stickers/`](repos/art-and-assets/clawd-stickers/) · 协议：代码 MIT / 动图 CC BY-NC-SA 4.0（仅限非商用）

「克码人生 Dev Life」40 张 288×288 透明底循环 GIF 贴纸，专为微信/小红书/聊天气泡适配，分浅色底和深色底两套，同时还打包成了 `clawd-on-desk` 的社区皮肤。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/hello.gif" width="105" alt="hello, world"><br><sub>hello, world</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/thinking.gif" width="105" alt="Thinking"><br><sub>Thinking</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/ultrathink.gif" width="105" alt="ultrathink"><br><sub>ultrathink</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/subagents.gif" width="105" alt="Subagents"><br><sub>Subagents</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/right.gif" width="105" alt="You're Absolutely Right!"><br><sub>Absolutely Right!</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/compact.gif" width="105" alt="/compact"><br><sub>/compact</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/coffee.gif" width="105" alt="Coffee Break"><br><sub>Coffee Break</sub></td>
    <td align="center"><img src="repos/art-and-assets/clawd-stickers/dev-life/gif/fish.gif" width="105" alt="Slacking Off"><br><sub>摸鱼中</sub></td>
  </tr>
</table>

---

### 7. petdex
> 原仓：[crafter-station/petdex](https://github.com/crafter-station/petdex) · [petdex.dev](https://petdex.dev) · 本地目录：[`repos/art-and-assets/petdex/`](repos/art-and-assets/petdex/) · 协议：MIT

面向 Claude Code、Codex、DeepSeek Harness、Gemini CLI 等多款 AI Agent 的开源宠物图鉴（网页图鉴 + CLI 安装器 + 桌面悬浮宠物端完整源码）。

<table>
  <tr>
    <td align="center"><img src="repos/art-and-assets/petdex/public/brand/announce/desktop-v030.png" width="320" alt="Petdex Desktop"></td>
    <td align="center"><img src="repos/art-and-assets/petdex/public/built-with/desktop-pet.png" width="220" alt="Built with Petdex"></td>
    <td align="center"><img src="repos/art-and-assets/petdex/public/brand/petdex-desktop-icon.png" width="140" alt="Petdex Icon"></td>
  </tr>
</table>

---

## 二、动画套件、风格画廊与短片（`repos/animation-and-galleries/`）

### 8. ClaudeAnimationBase
> 原仓：[JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase) · 本地目录：[`repos/animation-and-galleries/ClaudeAnimationBase/`](repos/animation-and-galleries/ClaudeAnimationBase/) · 协议：MIT

p5.js + p5.brush **手绘水彩笔触风** Clawd 动画起手套件，含 31 种演绎情绪、多视角与帽子设定图、无头渲染出 MP4 的脚本和一套完整的动画导演指南。

<p align="center">
  <img src="repos/animation-and-galleries/ClaudeAnimationBase/docs/emotions.webp" width="380" alt="Clawd 31 种水彩情绪动画">
  <img src="repos/animation-and-galleries/ClaudeAnimationBase/docs/views.jpg" width="330" alt="多视角与帽子设定图">
</p>

---

### 9. Claude-Mascot-Style-Gallery
> 原仓：[henrik-thevibe/Claude-Mascot-Style-Gallery](https://github.com/henrik-thevibe/Claude-Mascot-Style-Gallery) · [在线画廊](https://henrik-thevibe.github.io/Claude-Mascot-Style-Gallery/) · 本地目录：[`repos/animation-and-galleries/Claude-Mascot-Style-Gallery/`](repos/animation-and-galleries/Claude-Mascot-Style-Gallery/) · 协议：MIT

**52 种艺术风格**的 Clawd，从史前洞窟壁画、浮世绘、包豪斯、哥特彩绘玻璃，一路画到 Frutiger Aero、千禧液态金属、镭射贴纸和 Windows Vista 桌面，全部由浏览器代码实时绘制且附有完整 GIF 预览。

<table>
  <tr>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/cave.gif" width="155" alt="Cave Painting"><br><sub>01 洞窟壁画</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/sukiyoe.gif" width="155" alt="Ukiyo-e"><br><sub>36 浮世绘</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/bauhaus.gif" width="155" alt="Bauhaus"><br><sub>12 包豪斯</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/sglass.gif" width="155" alt="Stained Glass"><br><sub>32 彩绘玻璃</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/eaero.gif" width="155" alt="Frutiger Aero"><br><sub>29 Frutiger Aero</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/schrome.gif" width="155" alt="Liquid Chrome"><br><sub>49 液态金属</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/sholo.gif" width="155" alt="Holo Sticker"><br><sub>51 镭射贴纸</sub></td>
    <td align="center"><img src="repos/animation-and-galleries/Claude-Mascot-Style-Gallery/media/svista.gif" width="155" alt="Windows Vista"><br><sub>52 Windows Vista</sub></td>
  </tr>
</table>

---

### 10. claude-vs-codex
> 原仓：[kirillshsh/claude-vs-codex](https://github.com/kirillshsh/claude-vs-codex) · 本地目录：[`repos/animation-and-galleries/claude-vs-codex/`](repos/animation-and-galleries/claude-vs-codex/) · 协议：代码 MIT / 配乐 CC BY-SA 4.0

93 秒、1080p 30fps 的像素动画短片《Clawd vs Codex》完整源码——从 Mode-7 2.5D 透视镜头、八个场景到芯片音乐合成器和混音，全由约 15,000 行 Python + NumPy 写成。

<p align="center">
  <img src="repos/animation-and-galleries/claude-vs-codex/cover.jpg" width="520" alt="Claude vs Codex Cover">
</p>

---

## 三、桌宠与客户端主题插件（`repos/pets-and-ui-plugins/`）

### 11. busy-clawd
> 原仓：[samyin999/busy-clawd](https://github.com/samyin999/busy-clawd) · 本地目录：[`repos/pets-and-ui-plugins/busy-clawd/`](repos/pets-and-ui-plugins/busy-clawd/) · 协议：MIT

蹲在 Claude Desktop 输入框边缘的小 Clawd，随着对话状态实时演戏，还会换装、招呼子代理、在压缩上下文时抱头打工。

<table>
  <tr>
    <td align="center"><img src="repos/pets-and-ui-plugins/busy-clawd/docs/wardrobe.gif" width="175" alt="wardrobe"><br><sub>换装衣橱</sub></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/busy-clawd/docs/agents.gif" width="175" alt="agents"><br><sub>多 Agent 协作</sub></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/busy-clawd/docs/arrivals.gif" width="175" alt="arrivals"><br><sub>登场动画</sub></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/busy-clawd/docs/compact.gif" width="175" alt="compact"><br><sub>压缩上下文</sub></td>
  </tr>
</table>

---

### 12. operit-clawd
> 原仓：[watersalt0305/operit-clawd](https://github.com/watersalt0305/operit-clawd) · 本地目录：[`repos/pets-and-ui-plugins/operit-clawd/`](repos/pets-and-ui-plugins/operit-clawd/) · 协议：AGPL-3.0

Android 端 Operit AI Agent 专用的 Clawd 像素桌宠插件，带完整像素精灵生成脚本与多种待机/工作动作。

<p align="center">
  <img src="repos/pets-and-ui-plugins/operit-clawd/docs/clawd_showcase.gif" width="340" alt="Operit Clawd Showcase">
  <img src="repos/pets-and-ui-plugins/operit-clawd/docs/clawd_rest_showcase.gif" width="340" alt="Operit Clawd Rest Showcase">
</p>

---

### 13. dsh-claude-theme
> 原仓：[aklnaaw/dsh-claude-theme](https://github.com/aklnaaw/dsh-claude-theme) · 本地目录：[`repos/pets-and-ui-plugins/dsh-claude-theme/`](repos/pets-and-ui-plugins/dsh-claude-theme/) · 协议：MIT

给 DeepSeek Harness（DSH）Web GUI 做的奶油纸风 Claude 质感主题，附带一只可以戳来戳去互动的像素小螃蟹插件。

<table>
  <tr>
    <td align="center"><img src="repos/pets-and-ui-plugins/dsh-claude-theme/cover/orange-reading.png" width="260" alt="Orange Reading"></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/dsh-claude-theme/cover/cover-light.png" width="260" alt="Light Theme"></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/dsh-claude-theme/crab-plugin/docs/preview.png" width="190" alt="Crab Plugin"></td>
  </tr>
</table>

---

### 14. agy-claude-studio
> 原仓：[eosglyph/agy-claude-studio](https://github.com/eosglyph/agy-claude-studio) · 本地目录：[`repos/pets-and-ui-plugins/agy-claude-studio/`](repos/pets-and-ui-plugins/agy-claude-studio/) · 协议：MIT

面向 Google Antigravity 的原生界面美学插件，提供 Claude 配色体系、毛玻璃质感以及吉祥物互动集成。

<table>
  <tr>
    <td align="center"><img src="repos/pets-and-ui-plugins/agy-claude-studio/assets/agy-gemini-clawd.png" width="210" alt="AGY Clawd"></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/agy-claude-studio/assets/screenshots/gemini-mascot.gif" width="230" alt="Mascot Demo"></td>
    <td align="center"><img src="repos/pets-and-ui-plugins/agy-claude-studio/assets/screenshots/studio-overview.png" width="260" alt="Studio Overview"></td>
  </tr>
</table>

---

## 仅收录链接推荐

- **[rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk)**（[官网 clawdondesk.com](https://clawdondesk.com/)）  
  GitHub 上最火的 Clawd 像素桌宠（实时监控 Claude Code / Codex / Cursor 等多款编程 Agent，支持多屏和多套主题皮肤）。因该仓库的 `assets/LICENSE` 明确声明其美术素材（包括作者鹿鹿原创的三花猫、云宝等）为 **All Rights Reserved**、不可未经书面许可再分发，本公开归档仓不镜像其文件，请直接前往原仓库下载安装并点 Star 支持作者。

---

## 增量同步与文件结构

- `MANIFEST.json` — 记录全部 14 个归档仓库的原仓链接、快照 commit SHA、授权协议与体积。
- `scripts/sync.ps1` — Windows PowerShell 安全增量更新脚本（先克隆到临时目录，上游若 404/不可达则自动保留旧档不覆盖）：
  ```powershell
  # 刷新全部归档仓库
  .\scripts\sync.ps1

  # 只刷新单个仓库
  .\scripts\sync.ps1 -Slug clawd-400
  ```

## 版权与声明

完整分项许可清单见 [LICENSE.md](LICENSE.md)：

1. 本仓库是个人整理的社区同人归档合集，**根目录的整理说明与同步脚本（`README.md`、`MANIFEST.json`、`scripts/sync.ps1`）按 MIT 开源**；`repos/` 下所有项目的版权均归各自上游仓库作者所有，不适用根目录许可。
2. 二次使用任何子目录素材时，请遵守该目录下的 `LICENSE` / `LICENSE-ART` / `NOTICE.md`（例如 `clawd-400` 动图需署名 `Clawd 400 by 风花叶 — CC BY 4.0`，`clawd-stickers` 动图为 `CC BY-NC-SA 4.0` 仅限非商用，`operit-clawd` 为 `AGPL-3.0`）。
3. **Clawd** 角色形象、**Claude** 与 **Claude Code** 商标归 Anthropic 所有；本合集与 Anthropic 无任何关联或背书。
4. 如任何仓库作者希望将作品从此归档库中移除，请直接开 Issue，收到后会第一时间删除并清理历史。
