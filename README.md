# watchdl-sources

公开 Legado 书源库，按模块拆分，兼容旧版 `legado.json` 整包。

## 目录

- `manifest.json`：版本、全量与模块清单、SHA-256 校验。
- `legado.json`：全量兼容包（旧客户端继续使用）。
- `modules/generic.json`：通用书源。
- `modules/fanqie.json`：番茄书源。
- `modules/zlib.json`：Zlib 书源（暂无，可后续加入）。
- `tools/organize_sources.py`：快速整理脚本：去重、校验、分类、生成模块与 manifest。

## 快速整理

```bash
python3 tools/organize_sources.py --repo-dir . --version 13 \
  legado.json modules/generic.json modules/fanqie.json modules/zlib.json 新书源.json
```

脚本输出：`legado.json`、`modules/generic.json`、`modules/fanqie.json`、`modules/zlib.json`、`manifest.json`。
分类规则：名称/地址/注释含 `zlib`/`zlibrary` → Zlib；含 `番茄`/`fanqie`/`fqnovel` → 番茄；其余 → 通用。
