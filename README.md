# watchdl-sources

公开 Legado 书源库，按模块拆分，兼容旧版 `legado.json` 整包；同时提供 Venera 源仓库。

## Venera 源仓库

Venera 的 Repo URL 填下面任一地址，即可列出全部 51 个源：

- `https://cdn.jsdelivr.net/gh/udontknowho/watchdl-sources@main/index.json`
- `https://raw.githubusercontent.com/udontknowho/watchdl-sources/main/index.json`

Venera 中依次打开：设置 → 漫画源 → Repo URL，粘贴上述地址。

- `index.json`：源列表，每条含 `name`、`fileName`、`key`、`version`。
- `venera/<key>.js`：51 个 Venera 源文件。其中 `manwa` 为本仓库把多镜像与 AES 图片解密改写后的漫蛙源（version 2.0.0），其余 50 个为镜像收录（含 `rumanhua_fixed_v15`、`mumucomic`）。
- `venera-special-sources.json`：带标签与分类证据的源元数据清单，供检索与复核，不用于导入。

注意：`ManHuaGui`（漫画柜）文件语法正常，主站受当前代理节点 TLS 限制；`GfmhApp`、`happy`、`sixmh` 上游域名失联，可导入但站点不可达。

## 目录

- `manifest.json`：版本、全量与模块清单、SHA-256 校验。
- `legado.json`：全量兼容包（旧客户端继续使用）。
- `modules/generic.json`：通用书源。
- `modules/fanqie.json`：番茄书源。
- `modules/zlib.json`：Zlib 书源（暂无，可后续加入）。
- `index.json`：Venera 源仓库清单。
- `venera/`：Venera 源 JS 文件（51 个）。
- `tools/organize_sources.py`：快速整理脚本：去重、校验、分类、生成模块与 manifest。

## 快速整理

```bash
python3 tools/organize_sources.py --repo-dir . --version 13 \
  legado.json modules/generic.json modules/fanqie.json modules/zlib.json 新书源.json
```

脚本输出：`legado.json`、`modules/generic.json`、`modules/fanqie.json`、`modules/zlib.json`、`manifest.json`。
分类规则：名称/地址/注释含 `zlib`/`zlibrary` → Zlib；含 `番茄`/`fanqie`/`fqnovel` → 番茄；其余 → 通用。
