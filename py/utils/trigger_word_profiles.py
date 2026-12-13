"""
Persistent store for LoRA trigger word categories, hierarchical codes (e.g. 角色基础 1, 服装 1-1),
and combination presets (e.g. [角色基础1 + 服装1-1]).
Stored centrally in data/trigger_word_profiles.json AND mirrored into each LoRA's sidecar .metadata.json.
"""

import base64
import hashlib
import json
import logging
import os
import re
import threading
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

DEFAULT_CATEGORIES = ["角色基础", "服装", "配饰", "风格", "表情动作", "场景"]

CATEGORY_COLORS = {
    "角色基础": "#ef4444",
    "人物基础": "#ef4444",
    "服装": "#22c55e",
    "套装": "#22c55e",
    "配饰": "#f59e0b",
    "风格": "#a855f7",
    "表情动作": "#06b6d4",
    "场景": "#3b82f6",
}

FALLBACK_PALETTE = [
    "#ec4899",
    "#14b8a6",
    "#8b5cf6",
    "#f97316",
    "#84cc16",
    "#0ea5e9",
]

_LOCK = threading.RLock()
_CACHE: Optional[Dict[str, Any]] = None


def _store_path() -> str:
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    data_dir = os.path.join(root, "data")
    os.makedirs(data_dir, exist_ok=True)
    return os.path.join(data_dir, "trigger_word_profiles.json")


def get_preview_storage_dir() -> str:
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    preview_dir = os.path.join(root, "data", "trigger_previews")
    os.makedirs(preview_dir, exist_ok=True)
    return preview_dir


ALLOWED_PREVIEW_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
MIME_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


def save_preview_image_bytes(raw_bytes: bytes, ext: str = ".png") -> str:
    """Save uploaded trigger word preview image bytes under data/trigger_previews/ and return its URL path."""
    if not raw_bytes:
        raise ValueError("Empty image payload")
    clean_ext = (ext or ".png").lower().strip()
    if not clean_ext.startswith("."):
        clean_ext = "." + clean_ext
    if clean_ext not in ALLOWED_PREVIEW_EXTS:
        clean_ext = ".png"
    digest = hashlib.sha1(raw_bytes).hexdigest()[:16]
    filename = f"tw_{digest}{clean_ext}"
    out_path = os.path.join(get_preview_storage_dir(), filename)
    if not os.path.isfile(out_path):
        tmp_path = out_path + ".tmp"
        with open(tmp_path, "wb") as f:
            f.write(raw_bytes)
        os.replace(tmp_path, out_path)
    return f"/api/lm/loras/trigger-word-preview/{filename}"


def save_preview_data_url(data_url: str) -> str:
    m = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", (data_url or "").strip(), re.S)
    if not m:
        raise ValueError("Invalid image data URL")
    mime = m.group(1).lower()
    ext = MIME_TO_EXT.get(mime, ".png")
    raw = base64.b64decode(m.group(2))
    return save_preview_image_bytes(raw, ext)


def resolve_preview_file_path(filename: str) -> Optional[str]:
    clean = os.path.basename((filename or "").strip())
    if not clean or not re.match(r"^[a-zA-Z0-9_.-]+$", clean):
        return None
    _, ext = os.path.splitext(clean)
    if ext.lower() not in ALLOWED_PREVIEW_EXTS:
        return None
    full_path = os.path.join(get_preview_storage_dir(), clean)
    return full_path if os.path.isfile(full_path) else None


def _norm_path(file_path: str) -> str:
    return (file_path or "").replace("\\", "/").strip().lower()


def _base_name(name: str) -> str:
    s = (name or "").replace("\\", "/").strip()
    if "/" in s:
        s = s.rsplit("/", 1)[-1]
    for ext in (".safetensors", ".ckpt", ".pt", ".bin"):
        if s.lower().endswith(ext):
            s = s[: -len(ext)]
            break
    return s.lower()


def get_category_color(category: str) -> str:
    cat = (category or "").strip()
    if not cat:
        return "#64748b"
    if cat in CATEGORY_COLORS:
        return CATEGORY_COLORS[cat]
    for k, v in CATEGORY_COLORS.items():
        if k in cat:
            return v
    h = sum(ord(c) for c in cat)
    return FALLBACK_PALETTE[h % len(FALLBACK_PALETTE)]


def _load_store() -> Dict[str, Any]:
    global _CACHE
    with _LOCK:
        if _CACHE is not None:
            return _CACHE
        path = _store_path()
        if os.path.isfile(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    data.setdefault("global_categories", list(DEFAULT_CATEGORIES))
                    data.setdefault("by_path", {})
                    data.setdefault("by_name", {})
                    _CACHE = data
                    return _CACHE
            except Exception as exc:
                logger.warning("Failed to load trigger_word_profiles.json: %s", exc)
        _CACHE = {
            "global_categories": list(DEFAULT_CATEGORIES),
            "by_path": {},
            "by_name": {},
        }
        return _CACHE


def _save_store(store: Dict[str, Any]) -> None:
    path = _store_path()
    tmp_path = path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(store, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, path)


def _mirror_to_sidecar(file_path: str, profile: Dict[str, Any]) -> None:
    """Mirror trigger_word_profile into the LoRA's .metadata.json if it exists."""
    if not file_path:
        return
    try:
        base, _ = os.path.splitext(file_path)
        meta_path = base + ".metadata.json"
        if os.path.isfile(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
            if isinstance(meta, dict):
                meta["trigger_word_profile"] = profile
                tmp = meta_path + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(meta, f, ensure_ascii=False, indent=2)
                os.replace(tmp, meta_path)
    except Exception as exc:
        logger.debug("Sidecar mirror skipped for %s: %s", file_path, exc)


def _read_from_sidecar(file_path: str) -> Optional[Dict[str, Any]]:
    if not file_path:
        return None
    try:
        base, _ = os.path.splitext(file_path)
        meta_path = base + ".metadata.json"
        if os.path.isfile(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
            if isinstance(meta, dict) and isinstance(meta.get("trigger_word_profile"), dict):
                return meta["trigger_word_profile"]
    except Exception:
        pass
    return None


def get_global_categories() -> List[str]:
    with _LOCK:
        store = _load_store()
        cats = store.get("global_categories")
        if cats is None:
            cats = list(DEFAULT_CATEGORIES)
        out = []
        for c in cats:
            s = str(c).strip()
            if s and s not in out:
                out.append(s)
        return out


def save_global_categories(categories: List[str], reset_default: bool = False) -> List[str]:
    with _LOCK:
        store = _load_store()
        if reset_default:
            cleaned = list(DEFAULT_CATEGORIES)
        else:
            cleaned = []
            for c in categories or []:
                s = str(c).strip()
                if s and s not in cleaned:
                    cleaned.append(s)
        store["global_categories"] = cleaned
        _save_store(store)
        return cleaned


def _normalize_profile(raw: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        return {"items": {}, "presets": []}

    items_out: Dict[str, Dict[str, str]] = {}
    raw_items = raw.get("items")
    if isinstance(raw_items, dict):
        for word, info in raw_items.items():
            w = str(word).strip()
            if not w or not isinstance(info, dict):
                continue
            cat = str(info.get("category") or "").strip()
            code = str(info.get("code") or "").strip()
            note = str(info.get("note") or "").strip()
            preview_url = str(info.get("preview_url") or "").strip()
            if cat or code or note or preview_url:
                entry: Dict[str, str] = {
                    "category": cat,
                    "code": code,
                    "color": get_category_color(cat),
                }
                if note:
                    entry["note"] = note
                if preview_url:
                    entry["preview_url"] = preview_url
                items_out[w] = entry

    presets_out: List[Dict[str, Any]] = []
    raw_presets = raw.get("presets")
    if isinstance(raw_presets, list):
        for idx, p in enumerate(raw_presets):
            if not isinstance(p, dict):
                continue
            name = str(p.get("name") or f"预设 {idx + 1}").strip()
            words = [str(w).strip() for w in (p.get("words") or []) if str(w).strip()]
            if not words:
                continue
            preset_entry: Dict[str, Any] = {
                "id": str(p.get("id") or f"preset_{idx + 1}"),
                "name": name,
                "words": words,
            }
            p_preview = str(p.get("preview_url") or "").strip()
            p_note = str(p.get("note") or "").strip()
            if p_preview:
                preset_entry["preview_url"] = p_preview
            if p_note:
                preset_entry["note"] = p_note
            presets_out.append(preset_entry)

    return {"items": items_out, "presets": presets_out}


def get_profile_for_model(
    file_path: str = "", file_name: str = ""
) -> Dict[str, Any]:
    with _LOCK:
        store = _load_store()
        np = _norm_path(file_path)
        if np and np in store["by_path"]:
            return _normalize_profile(store["by_path"][np])

        bn = _base_name(file_name or file_path)
        if bn and bn in store["by_name"]:
            return _normalize_profile(store["by_name"][bn])

        # Fallback: check sidecar .metadata.json (portable across machines)
        sidecar = _read_from_sidecar(file_path)
        if sidecar:
            norm = _normalize_profile(sidecar)
            if np:
                store["by_path"][np] = norm
            if bn:
                store["by_name"][bn] = norm
            _save_store(store)
            return norm

        return {"items": {}, "presets": []}


def save_profile_for_model(
    file_path: str,
    items: Dict[str, Any],
    presets: List[Dict[str, Any]],
    global_categories: Optional[List[str]] = None,
) -> Dict[str, Any]:
    with _LOCK:
        store = _load_store()
        norm = _normalize_profile({"items": items, "presets": presets})

        # Respect explicit global_categories list (supports deleting unwanted categories!)
        if isinstance(global_categories, list):
            cats = []
            for c in global_categories:
                s = str(c).strip()
                if s and s not in cats:
                    cats.append(s)
            store["global_categories"] = cats
        else:
            cats = list(store.get("global_categories") if store.get("global_categories") is not None else DEFAULT_CATEGORIES)
            for info in norm["items"].values():
                c = info.get("category", "").strip()
                if c and c not in cats:
                    cats.append(c)
            store["global_categories"] = cats

        np = _norm_path(file_path)
        bn = _base_name(file_path)
        if np:
            store["by_path"][np] = norm
        if bn:
            store["by_name"][bn] = norm

        _save_store(store)
        _mirror_to_sidecar(file_path, norm)
        return norm


def _natural_code_key(code: str) -> Tuple:
    parts = re.split(r"(\d+)", (code or "").strip())
    return tuple(int(p) if p.isdigit() else p.lower() for p in parts if p != "")


def _primary_code(code: str) -> str:
    s = (code or "").strip()
    if not s:
        return ""
    m = re.match(r"^([^\-_\.\s/]+)", s)
    return m.group(1) if m else s


def generate_auto_presets(
    items: Dict[str, Dict[str, str]], ordered_words: Optional[List[str]] = None
) -> List[Dict[str, Any]]:
    """
    Build [角色基础N + 服装N-1/N-2/...] combination presets automatically from categorized trigger words.
    """
    entries: List[Tuple[str, str, str]] = []
    word_list = list(ordered_words) if ordered_words else list(items.keys())
    seen = set()
    for w in word_list:
        if w in items and w not in seen:
            seen.add(w)
            entries.append((w, items[w].get("category", ""), items[w].get("code", "")))
    for w, info in items.items():
        if w not in seen:
            entries.append((w, info.get("category", ""), info.get("code", "")))

    bases: Dict[str, List[Tuple[str, str, str]]] = {}
    outfits: Dict[str, List[Tuple[str, str, str]]] = {}
    accessories: List[Tuple[str, str, str]] = []

    def is_base_cat(cat: str) -> bool:
        return any(k in cat for k in ("角色基础", "人物基础", "基础", "base"))

    def is_outfit_cat(cat: str) -> bool:
        return any(k in cat for k in ("服装", "套装", "皮肤", "衣装", "outfit", "costume"))

    def is_acc_cat(cat: str) -> bool:
        return any(k in cat for k in ("配饰", "饰品", "accessory"))

    for w, cat, code in entries:
        if not cat:
            continue
        p = _primary_code(code) or "1"
        if is_base_cat(cat):
            bases.setdefault(p, []).append((w, cat, code or p))
        elif is_outfit_cat(cat):
            outfits.setdefault(p, []).append((w, cat, code or p))
        elif is_acc_cat(cat):
            accessories.append((w, cat, code))

    all_groups = sorted(set(bases.keys()) | set(outfits.keys()), key=_natural_code_key)
    presets: List[Dict[str, Any]] = []
    idx = 1

    for g in all_groups:
        g_bases = sorted(bases.get(g, []), key=lambda x: _natural_code_key(x[2]))
        g_outfits = sorted(outfits.get(g, []), key=lambda x: _natural_code_key(x[2]))
        base_words = [x[0] for x in g_bases]
        base_label = f"{g_bases[0][1]}{g_bases[0][2]}" if g_bases else ""

        if g_outfits:
            for ow, ocat, ocode in g_outfits:
                combo_words = list(base_words) + [ow]
                # Attach matching accessory if code matches exact ocode or primary group g
                acc_labels = []
                for aw, acat, acode in accessories:
                    if acode and (acode == ocode or acode == g):
                        combo_words.append(aw)
                        acc_labels.append(f"{acat}{acode}")
                parts = [p for p in [base_label, f"{ocat}{ocode}"] + acc_labels if p]
                presets.append(
                    {
                        "id": f"auto_{idx}",
                        "name": " + ".join(parts),
                        "words": combo_words,
                    }
                )
                idx += 1
        elif base_words:
            combo_words = list(base_words)
            acc_labels = []
            for aw, acat, acode in accessories:
                if acode and _primary_code(acode) == g:
                    combo_words.append(aw)
                    acc_labels.append(f"{acat}{acode}")
            parts = [p for p in [base_label] + acc_labels if p]
            presets.append(
                {
                    "id": f"auto_{idx}",
                    "name": " + ".join(parts),
                    "words": combo_words,
                }
            )
            idx += 1

    return presets


def collect_merged_metadata_for_loras(lora_names: List[str]) -> Dict[str, Any]:
    """Return merged word_meta and presets for a list of LoRA names (used by TriggerWord Toggle node)."""
    word_meta: Dict[str, Dict[str, str]] = {}
    presets: List[Dict[str, Any]] = []
    for name in lora_names or []:
        prof = get_profile_for_model(file_path=name, file_name=name)
        for w, info in prof.get("items", {}).items():
            word_meta[w] = info
        for p in prof.get("presets", []):
            presets.append(p)
        # If no manual presets saved yet, auto-derive presets from categorized items so Toggle node shows them immediately!
        if not prof.get("presets") and prof.get("items"):
            presets.extend(generate_auto_presets(prof["items"]))
    return {"word_meta": word_meta, "presets": presets}
