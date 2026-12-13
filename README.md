# ComfyUI-Lora-Manager-Enhanced（触发词分类 / 角色预设 / 预览图增强魔改版）

> **原版出处声明 / Attribution & License Notice**
>
> 本项目是基于 [**willmiao/ComfyUI-Lora-Manager**](https://github.com/willmiao/ComfyUI-Lora-Manager) 的二次开发增强版本（魔改版），完整保留原版全部功能与 **GNU General Public License v3.0 (GPL-3.0)** 开源协议。
> 原版项目的全部核心架构、模型管理、配方与 ComfyUI 节点生态均归原作者 [@willmiao](https://github.com/willmiao) 及上游贡献者所有，特此致谢！
>
> This is an enhanced fork/mod based on [**willmiao/ComfyUI-Lora-Manager**](https://github.com/willmiao/ComfyUI-Lora-Manager), licensed under the same **GPL-3.0** license. All credit for the original architecture and core features belongs to the upstream author and contributors.

---

## ✨ 魔改增强内容 (What's New in This Mod)

针对多皮肤/多服装合一的角色 LoRA 及高频工作流使用场景，本魔改版新增了以下核心能力：

1. **提示词自定义分类与自动联动编号**
   - 在 LoRA 详情页可为每条触发词指定分类（内置「角色基础」「服装」「配饰」等，并支持自由新增/删除自定义分类；删除前需点击「编辑」防误触）。
   - 采用 `1-x` / `2-x` / `3-x` 联动编号规则：当「角色基础」编号变化时，后续服装/配饰子编号的首位自动跟随联动。
2. **多选批量分类顺延**
   - 支持批量勾选多条提示词（支持 `Shift` 连选），一次性按从上到下的顺序自动分配递进编号（如 `角色基础 1`、`角色基础 2` 或 `服装 1-1`、`服装 1-2`）。
3. **触发词文字备注与预览图**
   - 可为每条触发词及每个「角色预设组合」绑定文字备注与预览图（支持本地上传、拖拽、`Ctrl+V` 剪贴板粘贴或直接从模型示例图中选取）。
   - 所有分类、备注、预览图与预设改动均**即时自动保存**，无需反复手动点击保存。
4. **角色预设组合管理**
   - 支持按编号规则一键自动生成预设组合（如 `[角色基础 1 + 服装 1-1]`、`[角色基础 1 + 服装 1-2]`），也可手动自由拼装、自定义名称（如「套装1」「校园服」）并绑定预览图。
   - 完整开放后端 REST API（`/api/lm/loras/trigger-profiles`、`/api/lm/loras/trigger-previews`），无缝适配 [**ComfyEverywhere**](https://github.com/Noctishi/ComfyEverywhere) 桌面端与手机端的「自动化批量生图」与自动回填预设名/预览图脚本。
5. **`[触发词切换 (Lora管理器)]` 节点前端升级**
   - 放大预设组合选择栏，支持更多角色服装预设一屏展示；**点击已选中的预设组合可再次点击取消选中**。
   - 触发词按分类徽章清晰呈现；鼠标悬停在触发词或预设上时，直接弹出**预览图 / 文字备注悬浮卡片**，替代冗长的原始英文提示词全文。

### 主要修改文件一览
- `py/utils/trigger_word_profiles.py`（新增：触发词分类、预设组合、预览图存储与标准化逻辑）
- `py/routes/lora_routes.py` & `py/services/lora_service.py`（扩展触发词配置与预览图上传/读取 API）
- `static/js/components/shared/TriggerWordProfilesUI.js` & `TriggerWords.js`（新增/增强详情页分类、批量多选、预览图、预设组合自动保存 UI）
- `web/comfyui/tags_widget.js` & `web/comfyui/trigger_word_toggle.js`（增强 ComfyUI 节点内预设栏、反选交互与悬浮预览卡片）

---

## 📦 安装方式 (Installation)

### 方式一：通过 ComfyEverywhere Windows 客户端一键安装（推荐）
打开 [**ComfyEverywhere**](https://github.com/Noctishi/ComfyEverywhere) 桌面端 → 进入 **LoRA 管理器** → 点击顶部 **「✨ 魔改版插件」** 按钮 → 一键安装（如本地已装原版，将自动备份原版后再切换为魔改版，并自动安装 `requirements.txt`）。

### 方式二：手动 Git 安装
```bash
cd ComfyUI/custom_nodes
# 如已安装原版，建议先移走备份原 comfyui-lora-manager 目录
git clone https://github.com/Noctishi/ComfyUI-Lora-Manager-Enhanced.git comfyui-lora-manager
cd comfyui-lora-manager
pip install -r requirements.txt
```
安装完成后重启 ComfyUI 即可使用。

---

# ComfyUI LoRA Manager (Original Documentation)

> **Revolutionize your workflow with the ultimate LoRA companion for ComfyUI!**

[![Discord](https://img.shields.io/discord/1346296675538571315?color=7289DA&label=Discord&logo=discord&logoColor=white)](https://discord.gg/vcqNrWVFvM)
[![Release](https://img.shields.io/github/v/release/willmiao/ComfyUI-Lora-Manager?include_prereleases&color=blue&logo=github)](https://github.com/willmiao/ComfyUI-Lora-Manager/releases)
[![Release Date](https://img.shields.io/github/release-date/willmiao/ComfyUI-Lora-Manager?color=green&logo=github)](https://github.com/willmiao/ComfyUI-Lora-Manager/releases)

**A visual model, recipe, and workflow manager with deep ComfyUI integration.**

Organize and download assets, send models and recipes directly to workflows, and reuse generation metadata through custom loader and metadata nodes. LoRA Manager also runs as a standalone application.

[Getting Started](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Getting-Started) ·
[Documentation](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki) ·
[Releases](https://github.com/willmiao/ComfyUI-Lora-Manager/releases) ·
[Browser Extension](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/LoRA-Manager-Civitai-Extension-(Chrome-Extension))

![LoRA Manager interface](static/images/screenshot.png)

## Features

### Model library

- Manage LoRAs, checkpoints, diffusion models, and embeddings in one visual interface.
- Optionally manage VAE, Upscaler, Text Encoder, CLIP Vision, and ControlNet files.
- Browse multiple model roots with folder trees, search, filters, tags, previews, and metadata editing.
- Find LoRAs by filename, model name, tags, creator, or trigger words.
- Refresh a whole library, one model root, or one folder; temporarily offline drives remain represented in the library.
- Store metadata sidecars and previews beside models or in a centralized directory.

### Downloads and organization

- Download from CivitAI, Hugging Face, ModelScope, and OpenModelDB for Upscalers.
- Choose default roots and route downloads with ordered base-model or tag rules.
- Organize downloads and existing files with per-type path and filename templates.
- Use the built-in Python downloader or aria2.
- Optionally enrich linked Hugging Face and ModelScope metadata with an LLM provider.

### ComfyUI integration

- Send models and recipes to compatible ComfyUI nodes without manual copy-paste.
- Use LoRA Loader, LoRA Text Loader, Lora Stacker, Prompt, Text, Pool, Randomizer, Cycler, and other specialized nodes.
- Control LoRA strengths and trigger words, use autocomplete, and choose filename or model-name labels on nodes.
- Schedule each LoRA's model strength over the run with a curve editor in its LoRA info card, in LoRA Loader and Lora Stacker. Curves live in the workflow row only: they are not written into `<lora:...>` text, recipes, or image metadata.
- Save generation metadata, override metadata per save stage, and restore prompts and settings from images.
- Expand prompts with wildcard files and generate dynamic output filenames.

### Recipes

- Save, import, export, and share LoRA combinations with weights, prompts, and generation parameters.
- Import recipes from image files or CivitAI image URLs.
- Reconnect missing models and download available ones.
- Save a ComfyUI workflow with a recipe or restore a workflow embedded in an imported recipe.

### Workflow library

- Optionally manage ComfyUI `.json` workflows, workflow archives, and images with embedded workflows.
- Create and update managed workflows from ComfyUI, or open and copy library entries.
- Browse, search, organize, link metadata, and restore downloaded versions.
- Copy Workflow remains available when running LoRA Manager in standalone mode.

## Installation

### ComfyUI Manager — recommended

1. Open **ComfyUI → Manager → Custom Node Manager**.
2. Search for `lora-manager`.
3. Install **ComfyUI LoRA Manager**, restart ComfyUI, and refresh the browser.

### Manual ComfyUI installation

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/willmiao/ComfyUI-Lora-Manager.git
cd ComfyUI-Lora-Manager
pip install -r requirements.txt
```

Restart ComfyUI after installation.

### Portable standalone for Windows

1. Download and extract the [latest portable package](https://github.com/willmiao/ComfyUI-Lora-Manager/releases/latest/download/lora_manager_portable.7z).
2. Run `run.bat`.
3. Open [http://localhost:8188/loras](http://localhost:8188/loras).
4. Configure model folders under **Settings → Model Paths**, then restart the standalone server when prompted.

### Standalone from source

```bash
git clone https://github.com/willmiao/ComfyUI-Lora-Manager.git
cd ComfyUI-Lora-Manager
pip install -r requirements.txt
python standalone.py
```

Use `python standalone.py --host 127.0.0.1 --port 9000` to change the listening address or port.

See [Getting Started](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Getting-Started) for model paths, portable settings, and first-run configuration.

## Quick start

1. Click **Launch LoRA Manager** in ComfyUI, or open `http://localhost:8188/loras`.
2. In plugin mode, confirm the model roots inherited from ComfyUI. In standalone mode, configure **Settings → Model Paths**.
3. For CivitAI downloads, add your CivitAI API key in LoRA Manager Settings.
4. Find a model and use **Send to ComfyUI**, or copy its LoRA syntax into a compatible LoRA Manager node.

LoRA tags such as `<lora:name:1.0>` belong in LoRA Manager's own node inputs, not a standard `CLIP Text Encode` prompt.

After changing files outside LoRA Manager, use **Refresh**. **Rebuild Cache** is intended for cache inconsistencies, not routine file discovery.

## Optional browser extension

The LM Civitai Extension adds library status and download actions to Civitai and CivArchive, including model and file downloads, recipe import, Required Components downloads, and workflow downloads.

The extension is optional and includes a 7-day full-feature trial; continued use requires a valid Supporter license. Core LoRA Manager does not require the extension.

- [Install for Chrome and compatible browsers](https://chromewebstore.google.com/detail/lm-civitai-extension/capigligggeijgmocnaflanlbghnamgm)
- [Install the Mozilla-reviewed Firefox extension](https://github.com/willmiao/lm-civitai-extension-firefox/releases/latest/download/extension.xpi)
- [Browser Extension guide](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/LoRA-Manager-Civitai-Extension-(Chrome-Extension))

## Documentation

The Wiki contains the complete user guides. The in-app **Help → Documentation** tab links to the same canonical pages.

### User guides

- [Getting Started](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Getting-Started)
- [Model Library](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Model-Library)
- [Downloading and Organizing Models](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Downloading-and-Organizing-Models)
- [ComfyUI Integration](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/ComfyUI-Integration)
- [Recipes](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Recipes-Feature-Tutorial-%E2%80%93-ComfyUI-LoRA-Manager)
- [Workflow Library](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Workflow-Library)
- [Configuration](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Configuration)
- [FAQ](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/FAQ-(Frequently-Asked-Questions)) and [Troubleshooting](https://github.com/willmiao/ComfyUI-Lora-Manager/wiki/Troubleshooting-Tips)

### Technical references

- [Load Image Metadata node](docs/load-image-metadata.md)
- [Metadata sidecar schema](docs/metadata-json-schema.md)
- [Third-party LoRA node integration](docs/third-party-lora-node-integration.md)
- [Anima LoRA compatibility](docs/anima-lora-compat.md)
- [Development and testing](docs/development.md)

## Contributing

**Feature requests and bug reports are the preferred ways to contribute. They are usually able to move forward more quickly than code pull requests, especially when a change needs design or architecture discussion.**

- For a new capability or workflow improvement, prefer a [feature request](https://github.com/willmiao/ComfyUI-Lora-Manager/issues/new?template=feature_request.md). Describe the problem, your use case, and the outcome you need; implementation proposals are optional.
- For incorrect behavior, use a [bug report](https://github.com/willmiao/ComfyUI-Lora-Manager/issues/new?template=bug_report.md). Include reproduction steps and the environment information from **Settings → About → Copy**.
- Pull requests are still welcome. For non-trivial changes, open an issue first to align on the scope and approach before investing in implementation.
- Search [existing issues](https://github.com/willmiao/ComfyUI-Lora-Manager/issues) before creating a new one, and add useful context to an existing report when possible.
- Documentation feedback and corrections are also welcome through GitHub Issues.

Do not include API keys, access tokens, or other secrets in issues or logs.

## Credits

LoRA Manager has drawn inspiration from:

- [ComfyUI-QwenImageLoraLoader](https://github.com/ussoewwin/ComfyUI-QwenImageLoraLoader) — experimental Nunchaku Qwen-Image LoRA support
- [ComfyUI-SaveImageWithMetaData](https://github.com/nkchocoai/ComfyUI-SaveImageWithMetaData) — image metadata functionality
- [rgthree-comfy](https://github.com/rgthree/rgthree-comfy) — LoRA loader functionality

## Community and support

- [Discord community](https://discord.gg/vcqNrWVFvM)
- [Ko-fi](https://ko-fi.com/pixelpawsai)
- [Patreon](https://patreon.com/PixelPawsAI)
- [WeChat QR code](static/images/wechat-qr.webp)

Thank you to everyone who supports development. See the [Supporter Recognition list](SUPPORTERS.md).
