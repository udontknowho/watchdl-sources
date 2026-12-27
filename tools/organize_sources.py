#!/usr/bin/env python3
"""快速整理 Legado 书源：去重、校验、按 通用/番茄/Zlib 分模块并生成 manifest。

用法：
  python3 tools/organize_sources.py --repo-dir /path/to/repo --version 12 a.json b.json
  python3 tools/organize_sources.py --check a.json b.json

输出（--repo-dir 时写入）：
  legado.json            全量兼容包
  modules/generic.json   通用
  modules/fanqie.json    番茄
  modules/zlib.json      Zlib
  manifest.json          旧版 file/sha256 字段 + 新版 modules 字段
"""
import argparse
import hashlib
import json
import os
import sys

MODULES = [
    ("通用", "generic"),
    ("番茄", "fanqie"),
    ("Zlib", "zlib"),
]


def dumps(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def load_sources(path):
    with open(path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    if isinstance(data, dict):
        if isinstance(data.get("sources"), list):
            return data["sources"]
        if any(k.startswith("bookSource") for k in data):
            return [data]
        raise ValueError(f"{path}: 不是书源数组或单条书源")
    if not isinstance(data, list):
        raise ValueError(f"{path}: 顶层必须是数组")
    return data


def classify(src):
    text = " ".join(str(src.get(k, "")) for k in (
        "bookSourceName", "bookSourceUrl", "bookSourceGroup",
        "bookSourceComment", "searchUrl",
    )).lower()
    if any(k in text for k in ("zlib", "zlibrary", "z-library", "1lib")):
        return "Zlib"
    if any(k in text for k in ("番茄", "fanqie", "fqnovel", "tomato")):
        return "番茄"
    return "通用"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, data):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    raw = (dumps(data) + "\n").encode("utf-8")
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)
    return raw


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+")
    ap.add_argument("--repo-dir", help="写入该仓库目录；省略则只检查不写")
    ap.add_argument("--version", type=int, default=1)
    ap.add_argument("--check", action="store_true", help="只检查，不写文件")
    args = ap.parse_args()

    incoming = []
    invalid = 0
    missing_rules = 0
    for path in args.inputs:
        try:
            items = load_sources(path)
        except Exception as e:
            print(f"跳过 {path}: {e}", file=sys.stderr)
            invalid += 1
            continue
        for src in items:
            if not isinstance(src, dict):
                invalid += 1
                continue
            name = str(src.get("bookSourceName", "")).strip()
            url = str(src.get("bookSourceUrl", "")).strip()
            if not name or not url:
                invalid += 1
                continue
            if not all(isinstance(src.get(k), dict) for k in ("ruleSearch", "ruleToc", "ruleContent")):
                missing_rules += 1
            incoming.append(src)

    seen = set()
    modules = {name: [] for name, _ in MODULES}
    for src in incoming:
        # 同书名同地址只保留一条；同地址不同规则版本保留，避免误删多线路。
        key = (
            str(src.get("bookSourceName", "")).strip().lower(),
            str(src.get("bookSourceUrl", "")).strip().rstrip("/").lower(),
        )
        if key in seen:
            continue
        seen.add(key)
        modules[classify(src)].append(src)

    print(f"输入有效 {len(incoming)} 条，去重后 {sum(len(v) for v in modules.values())} 条")
    for name, _ in MODULES:
        print(f"  {name}: {len(modules[name])} 条")
    print(f"无效条目 {invalid}，缺少规则字段 {missing_rules}")
    if args.check or not args.repo_dir:
        return 0

    repo = os.path.abspath(args.repo_dir)
    all_sources = [s for name, _ in MODULES for s in modules[name]]
    legacy_raw = write_json(os.path.join(repo, "legado.json"), all_sources)
    mod_meta = {}
    for name, slug in MODULES:
        raw = write_json(os.path.join(repo, "modules", slug + ".json"), modules[name])
        mod_meta[name] = {
            "file": f"modules/{slug}.json",
            "count": len(modules[name]),
            "sha256": sha256(raw),
        }
    manifest = {
        "version": args.version,
        "file": "legado.json",
        "count": len(all_sources),
        "sha256": sha256(legacy_raw),
        "modules": mod_meta,
    }
    write_json(os.path.join(repo, "manifest.json"), manifest)
    print(f"已写入 {repo}: legado.json + modules/generic|fanqie|zlib.json + manifest.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
