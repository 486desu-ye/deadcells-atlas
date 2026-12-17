#!/usr/bin/env python3
"""Read a Dead Cells save file and print the current run as JSON.

This only reads the save. It never writes to the game or to the save file.
The hxbit parser in ./hxbit is vendored from alivecells (MIT, see its LICENSE).
"""

from __future__ import annotations

import io
import json
import struct
import sys
import time
import zlib
from pathlib import Path
from typing import Any

from hxbit.core import HXSFile


MAGIC_NUMBER = 0x11CEADDE
HEADER_FORMAT = "<I B 20s 20s 10s I"
SAVE_CHUNK_MAP = {
    0: "user",
    1: "game",
    2: "user_game_data",
    3: "date",
    7: "version",
    8: "dlc_mask",
}


class SaveError(Exception):
    pass


def _parse_header_and_chunks(raw: bytes) -> tuple[dict[str, Any], dict[int, bytes]]:
    header_size = struct.calcsize(HEADER_FORMAT)
    if len(raw) < header_size:
        raise SaveError("存档文件太小，不是有效的死亡细胞存档")

    magic, version, checksum, git_hash, build_date, flags = struct.unpack(
        HEADER_FORMAT, raw[:header_size]
    )
    if magic != MAGIC_NUMBER:
        raise SaveError("存档魔数不匹配，可能不是 Dead Cells 的 user_*.dat")

    try:
        payload = zlib.decompress(raw[header_size:])
    except zlib.error as exc:
        raise SaveError(f"存档解压失败：{exc}") from exc

    reader = io.BytesIO(payload)
    chunks: dict[int, bytes] = {}
    for bit in range(32):
        if (flags >> bit) & 1 and bit in SAVE_CHUNK_MAP:
            length_bytes = reader.read(4)
            if len(length_bytes) != 4:
                raise SaveError("存档数据块不完整")
            length = struct.unpack("<I", length_bytes)[0]
            chunk = reader.read(length)
            if len(chunk) != length:
                raise SaveError("存档数据块长度不符")
            chunks[bit] = chunk

    header = {
        "version": version,
        "checksum": checksum.hex(),
        "git_hash": git_hash.hex(),
        "build_date": build_date.decode("utf-8", "replace").strip("\x00 "),
        "flags": flags,
    }
    return header, chunks


def _class_name(obj: Any) -> str | None:
    schema = getattr(obj, "schema", None)
    classdef = getattr(schema, "classdef", None)
    name = getattr(classdef, "name", None)
    return getattr(name, "value", None)


def _enum_parts(value: Any) -> tuple[Any, list[Any]] | tuple[None, list[Any]]:
    if isinstance(value, dict) and "__enum__" in value:
        return value.get("constructor"), list(value.get("args") or [])
    return None, []


def _primitive(value: Any) -> Any:
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return None


def _read_boss_cells(chunks: dict[int, bytes]) -> int | None:
    user_chunk = chunks.get(0) or chunks.get(2)
    if user_chunk is None:
        return None
    try:
        hxs = HXSFile.from_bytes(user_chunk, shims="deadcells")
    except Exception:
        return None
    if getattr(hxs, "object_parse_error", None) is not None:
        return None
    roots = [getattr(hxs, "obj", None), *(getattr(hxs, "roots", []) or [])]
    for root in roots:
        if root is None:
            continue
        if _class_name(root) == "User":
            value = _primitive((getattr(root, "fields", {}) or {}).get("bossRuneActivated"))
            if isinstance(value, (int, float)) and 0 <= int(value) <= 5:
                return int(value)
    return None


def _find_game(hxs: HXSFile) -> Any | None:
    # A normal in-progress save is rooted at pr.Game, or at pr.Level whose
    # `game` back-reference points at pr.Game.  Do NOT scan the whole object
    # graph here: empty/menu saves can contain a large Level graph and the
    # scan would add several seconds of latency for no result.
    roots = [getattr(hxs, "obj", None), *(getattr(hxs, "roots", []) or [])]
    for root in roots:
        if root is None:
            continue
        if _class_name(root) == "pr.Game":
            return root
        game_field = (getattr(root, "fields", {}) or {}).get("game")
        if game_field is not None and _class_name(game_field) == "pr.Game":
            return game_field
    return None


def _read_equipment(hero: Any) -> list[dict[str, Any]]:
    inventory = getattr(hero, "fields", {}).get("inventory")
    items = getattr(inventory, "fields", {}).get("items") if inventory is not None else None
    if not isinstance(items, list):
        return []

    kind_names = {0: "weapon", 1: "skill", 2: "amulet"}
    order = {"weapon": 0, "skill": 1, "amulet": 2}
    equipment: list[dict[str, Any]] = []
    for item in items:
        fields = getattr(item, "fields", {}) or {}
        affixes_raw = fields.get("affixes") or []
        affixes = [str(a) if not isinstance(a, str) else a for a in affixes_raw]
        if "Equipped" not in affixes:
            continue

        constructor, args = _enum_parts(fields.get("kind"))
        if constructor is None:
            continue
        try:
            kind_index = int(constructor)
        except (TypeError, ValueError):
            kind_index = -1
        category = kind_names.get(kind_index)
        if category is None:
            continue
        item_id = args[0] if args and isinstance(args[0], str) else None
        if not item_id:
            continue

        slot_value = _primitive(fields.get("posID"))
        slot = slot_value if isinstance(slot_value, int) and slot_value >= 0 else None
        equipment.append(
            {
                "kind": kind_index,
                "category": category,
                "slot": slot,
                "itemId": item_id,
                "itemLevel": _primitive(fields.get("_itemLevel")),
                "affixes": affixes,
                "permanentId": _primitive(fields.get("permanentId")),
            }
        )

    equipment.sort(
        key=lambda item: (
            order.get(item["category"], 9),
            item["slot"] if item["slot"] is not None else -1,
            item["itemId"],
        )
    )
    return equipment


def _read_run(game: Any) -> dict[str, Any]:
    fields = getattr(game, "fields", {}) or {}
    data = fields.get("data")
    data_fields = getattr(data, "fields", {}) or {}
    level = fields.get("curLevel")
    level_fields = getattr(level, "fields", {}) or {}
    level_map = level_fields.get("map")
    level_map_fields = getattr(level_map, "fields", {}) or {}
    hero = fields.get("hero")

    if hero is None:
        raise SaveError("存档里没有角色数据（可能不在进行中的对局）")
    hero_fields = getattr(hero, "fields", {}) or {}

    def int_field(obj_fields: dict[str, Any], key: str, default: int = 0) -> int:
        value = _primitive(obj_fields.get(key))
        return int(value) if isinstance(value, (int, float)) else default

    main_level = _primitive(data_fields.get("mainLevel"))
    if not isinstance(main_level, str) or not main_level:
        main_level = _primitive(level_map_fields.get("id"))

    stats = {
        "brutality": int_field(hero_fields, "brutalityTier"),
        "tactics": int_field(hero_fields, "tacticTier"),
        "survival": int_field(hero_fields, "survivalTier"),
    }
    if not any(stats.values()):
        stats = {
            "brutality": int_field(data_fields, "brutalityTier", 1),
            "tactics": int_field(data_fields, "tacticTier", 1),
            "survival": int_field(data_fields, "survivalTier", 1),
        }

    game_time = _primitive(data_fields.get("gameTimeS"))
    return {
        "hasRun": True,
        "level": {
            "id": main_level if isinstance(main_level, str) else None,
            "mapId": _primitive(level_map_fields.get("id")),
        },
        "stats": stats,
        "equipment": _read_equipment(hero),
        "run": {
            "seed": _primitive(data_fields.get("gameSeed")),
            "gameTimeS": round(game_time, 1) if isinstance(game_time, (int, float)) else None,
            "kills": int_field(data_fields, "killCount"),
            "gold": int_field(data_fields, "money"),
            "cells": int_field(data_fields, "cells"),
        },
    }


def read_save(path: Path) -> dict[str, Any]:
    last_error: Exception | None = None
    raw: bytes | None = None
    for attempt in range(4):
        try:
            raw = path.read_bytes()
            break
        except OSError as exc:
            last_error = exc
            if attempt < 3:
                time.sleep(0.12)
    if raw is None:
        raise SaveError(f"无法读取存档：{last_error}")

    header, chunks = _parse_header_and_chunks(raw)
    result: dict[str, Any] = {
        "ok": True,
        "format": {
            "version": header["version"],
            "buildDate": header["build_date"],
            "usesMods": bool(header["flags"] & (1 << 5)),
        },
        "bossCells": _read_boss_cells(chunks),
        "hasRun": False,
        "level": None,
        "stats": None,
        "equipment": [],
        "run": None,
    }

    game_chunk = chunks.get(1)
    if game_chunk is None:
        return result

    hxs = HXSFile.from_bytes(game_chunk, shims="deadcells")
    if getattr(hxs, "object_parse_error", None) is not None:
        raise SaveError(
            "当前游戏版本的存档结构无法解析（可能是游戏更新导致）："
            f"{hxs.object_parse_error}"
        )

    game = _find_game(hxs)
    if game is None:
        return result

    result.update(_read_run(game))
    return result


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    if len(argv) != 2:
        print(json.dumps({"ok": False, "error": "用法：save_reader <user_0.dat>"}, ensure_ascii=False))
        return 2

    save_path = Path(argv[1])
    try:
        payload = read_save(save_path)
        payload["path"] = str(save_path)
        print(json.dumps(payload, ensure_ascii=False))
        return 0
    except Exception as exc:  # noqa: BLE001 - the desktop host turns this into UI state
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
