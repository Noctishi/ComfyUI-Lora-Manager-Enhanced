/**
 * TriggerWordProfilesUI.js
 * Adds per-trigger-word category + hierarchical numbering (e.g. 角色基础 1, 服装 1-1, 服装 1-2),
 * preview image & text note (shown on hover in TriggerWord Toggle node),
 * category management (add/delete/reset), and combination presets inside the LoRA detail modal.
 */
import { showToast, copyToClipboard } from '../../utils/uiHelpers.js';

const DEFAULT_CATEGORIES = ['角色基础', '服装', '配饰', '风格', '表情动作', '场景'];

const CATEGORY_COLORS = {
    '角色基础': '#ef4444',
    '人物基础': '#ef4444',
    '服装': '#22c55e',
    '套装': '#22c55e',
    '配饰': '#f59e0b',
    '风格': '#a855f7',
    '表情动作': '#06b6d4',
    '场景': '#3b82f6',
};

const FALLBACK_COLORS = ['#ec4899', '#14b8a6', '#8b5cf6', '#f97316', '#84cc16', '#0ea5e9'];

function getCategoryColor(cat) {
    const c = (cat || '').trim();
    if (!c) return '#64748b';
    if (CATEGORY_COLORS[c]) return CATEGORY_COLORS[c];
    for (const [k, v] of Object.entries(CATEGORY_COLORS)) {
        if (c.includes(k)) return v;
    }
    let sum = 0;
    for (let i = 0; i < c.length; i++) sum += c.charCodeAt(i);
    return FALLBACK_COLORS[sum % FALLBACK_COLORS.length];
}

function normWordKey(w) {
    return String(w ?? '').trim();
}

function normalizeItemsMap(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== 'object') return out;
    for (const [k, v] of Object.entries(rawMap)) {
        const nk = normWordKey(k);
        if (nk && v && typeof v === 'object') {
            out[nk] = v;
        }
    }
    return out;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function naturalCodeCompare(a, b) {
    const pa = String(a || '').trim().split(/(\d+)/).filter(Boolean);
    const pb = String(b || '').trim().split(/(\d+)/).filter(Boolean);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        if (i >= pa.length) return -1;
        if (i >= pb.length) return 1;
        const na = /^\d+$/.test(pa[i]) ? Number(pa[i]) : null;
        const nb = /^\d+$/.test(pb[i]) ? Number(pb[i]) : null;
        if (na !== null && nb !== null) {
            if (na !== nb) return na - nb;
        } else {
            const cmp = pa[i].localeCompare(pb[i]);
            if (cmp !== 0) return cmp;
        }
    }
    return 0;
}

function primaryCode(code) {
    const s = String(code || '').trim();
    if (!s) return '';
    const m = s.match(/^([^\-_\.\s/]+)/);
    return m ? m[1] : s;
}

function ensureStylesInjected() {
    if (document.getElementById('tw-profile-styles')) return;
    const style = document.createElement('style');
    style.id = 'tw-profile-styles';
    style.textContent = `
        .tw-cat-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 600;
            line-height: 1.3;
            white-space: nowrap;
            flex-shrink: 0;
            cursor: pointer;
            border: 1px solid rgba(255,255,255,0.18);
            background: rgba(100,116,139,0.22);
            color: #cbd5e1;
            transition: transform 0.12s ease, filter 0.12s ease;
            margin-right: 4px;
        }
        .tw-cat-badge:hover {
            filter: brightness(1.18);
            transform: translateY(-1px);
        }
        .tw-cat-badge.is-empty {
            border-style: dashed;
            opacity: 0.72;
        }
        .tw-meta-trigger {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 2px 7px;
            border-radius: 7px;
            font-size: 11px;
            cursor: pointer;
            flex-shrink: 0;
            border: 1px solid rgba(255,255,255,0.14);
            background: rgba(255,255,255,0.05);
            color: #94a3b8;
            margin-left: 4px;
            margin-right: 4px;
            max-width: 170px;
            transition: all 0.14s ease;
        }
        .tw-meta-trigger:hover {
            border-color: rgba(124,108,255,0.6);
            background: rgba(124,108,255,0.14);
            color: #f1f5f9;
        }
        .tw-meta-trigger.has-data {
            border-color: rgba(56,189,248,0.42);
            background: rgba(56,189,248,0.12);
            color: #e0f2fe;
        }
        .tw-inline-thumb {
            width: 22px;
            height: 22px;
            border-radius: 4px;
            object-fit: cover;
            flex-shrink: 0;
            border: 1px solid rgba(255,255,255,0.25);
        }
        .tw-inline-note {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 11px;
        }
        .tw-cat-popover {
            position: fixed;
            z-index: 100050;
            width: 365px;
            max-width: calc(100vw - 20px);
            max-height: calc(100vh - 20px);
            overflow-y: auto;
            background: #161b29;
            color: #f1f5f9;
            border: 1px solid rgba(124,108,255,0.48);
            border-radius: 13px;
            padding: 13px;
            box-shadow: 0 14px 36px rgba(0,0,0,0.62);
            font-size: 12.5px;
        }
        .tw-pop-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 8px;
        }
        .tw-cat-popover h4 {
            margin: 0;
            font-size: 13.5px;
            font-weight: 600;
            color: #f8fafc;
        }
        .tw-reset-cats-btn {
            background: transparent;
            border: none;
            color: #94a3b8;
            font-size: 11px;
            cursor: pointer;
            padding: 2px 4px;
            text-decoration: underline;
        }
        .tw-reset-cats-btn:hover { color: #e2e8f0; }
        .tw-cat-pills {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-bottom: 8px;
        }
        .tw-cat-pill {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 9px;
            border-radius: 999px;
            font-size: 11.5px;
            cursor: pointer;
            border: 1px solid rgba(255,255,255,0.16);
            background: rgba(255,255,255,0.06);
            color: #e2e8f0;
            user-select: none;
        }
        .tw-cat-pill.active {
            border-color: #7c6cff;
            background: rgba(124,108,255,0.28);
            color: #fff;
            font-weight: 600;
        }
        .tw-cat-del {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 15px;
            height: 15px;
            border-radius: 999px;
            font-size: 11px;
            line-height: 1;
            color: #94a3b8;
            margin-right: -4px;
            transition: background 0.12s ease, color 0.12s ease;
        }
        .tw-cat-del:hover {
            background: rgba(239,68,68,0.32);
            color: #fecaca;
        }
        .tw-cat-row {
            display: flex;
            gap: 6px;
            align-items: center;
            margin-bottom: 8px;
        }
        .tw-section-label {
            font-size: 11.5px;
            font-weight: 600;
            color: #94a3b8;
            margin: 8px 0 5px 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .tw-cat-input {
            flex: 1;
            min-width: 0;
            padding: 5px 8px;
            border-radius: 7px;
            border: 1px solid rgba(255,255,255,0.16);
            background: #0d111d;
            color: #f8fafc;
            font-size: 12px;
            outline: none;
        }
        .tw-cat-input:focus {
            border-color: #7c6cff;
        }
        .tw-preview-panel {
            display: flex;
            gap: 10px;
            align-items: stretch;
            padding: 8px;
            border-radius: 9px;
            background: rgba(0,0,0,0.26);
            border: 1px dashed rgba(255,255,255,0.18);
            margin-bottom: 10px;
            transition: border-color 0.15s ease, background 0.15s ease;
        }
        .tw-preview-panel.drag-over {
            border-color: #7c6cff;
            background: rgba(124,108,255,0.15);
        }
        .tw-preview-box {
            width: 84px;
            height: 84px;
            border-radius: 8px;
            background: rgba(255,255,255,0.04);
            border: 1px solid rgba(255,255,255,0.12);
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            flex-shrink: 0;
            cursor: pointer;
            color: #64748b;
            font-size: 11px;
            text-align: center;
            padding: 4px;
            box-sizing: border-box;
        }
        .tw-preview-box img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .tw-preview-controls {
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
            gap: 5px;
            min-width: 0;
        }
        .tw-example-picker {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin: 0 0 8px 0;
            max-height: 120px;
            overflow-y: auto;
            padding: 6px;
            border-radius: 8px;
            background: rgba(0,0,0,0.3);
            border: 1px solid rgba(255,255,255,0.1);
        }
        .tw-example-pick-img {
            width: 52px;
            height: 52px;
            object-fit: cover;
            border-radius: 6px;
            cursor: pointer;
            border: 2px solid transparent;
            transition: transform 0.12s ease, border-color 0.12s ease;
        }
        .tw-example-pick-img:hover {
            border-color: #7c6cff;
            transform: scale(1.06);
        }
        .tw-autosave-status {
            font-size: 11px;
            color: #4ade80;
            margin-right: auto;
            white-space: nowrap;
        }
        .tw-autosave-status.is-saving {
            color: #38bdf8;
        }
        .tw-batch-bar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            margin: 6px 0 8px 0;
            padding: 6px 9px;
            border-radius: 9px;
            background: rgba(15, 20, 34, 0.55);
            border: 1px solid rgba(255, 255, 255, 0.09);
            font-size: 11.5px;
        }
        .tw-batch-bar.is-active {
            border-color: rgba(124, 108, 255, 0.5);
            background: rgba(124, 108, 255, 0.1);
        }
        .tw-batch-sep {
            width: 1px;
            height: 16px;
            background: rgba(255, 255, 255, 0.14);
            margin: 0 2px;
        }
        .tw-multi-cb {
            width: 15px;
            height: 15px;
            accent-color: #7c6cff;
            cursor: pointer;
            flex-shrink: 0;
            margin: 0 5px 0 0;
        }
        .trigger-word-tag.tw-multi-selected {
            border-color: rgba(124, 108, 255, 0.85) !important;
            background: rgba(124, 108, 255, 0.18) !important;
            box-shadow: 0 0 0 1px rgba(124, 108, 255, 0.35);
        }
        .tw-cat-btn {
            padding: 5px 10px;
            border-radius: 7px;
            border: 1px solid rgba(255,255,255,0.15);
            background: rgba(255,255,255,0.08);
            color: #f1f5f9;
            font-size: 12px;
            cursor: pointer;
            white-space: nowrap;
        }
        .tw-cat-btn:hover { background: rgba(255,255,255,0.15); }
        .tw-cat-btn.sm { padding: 3px 8px; font-size: 11px; }
        .tw-cat-btn.primary {
            background: #7c6cff;
            border-color: #7c6cff;
            color: #fff;
            font-weight: 600;
        }
        .tw-cat-btn.primary:hover { background: #9082ff; }
        .tw-cat-btn.danger {
            color: #fca5a5;
            border-color: rgba(239,68,68,0.45);
        }
        .tw-presets-box {
            margin-top: 12px;
            padding: 10px 12px;
            border-radius: 10px;
            background: rgba(15,20,34,0.65);
            border: 1px solid rgba(255,255,255,0.10);
        }
        .tw-presets-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 8px;
            margin-bottom: 8px;
        }
        .tw-presets-title {
            font-size: 12.5px;
            font-weight: 600;
            color: #e2e8f0;
        }
        .tw-presets-actions {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
        }
        .tw-presets-list {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .tw-preset-card {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 7px 10px;
            border-radius: 8px;
            background: rgba(255,255,255,0.045);
            border: 1px solid rgba(255,255,255,0.08);
        }
        .tw-preset-card:hover {
            border-color: rgba(124,108,255,0.5);
        }
        .tw-preset-thumb-btn {
            width: 38px;
            height: 38px;
            border-radius: 7px;
            border: 1px dashed rgba(255,255,255,0.22);
            background: rgba(0,0,0,0.24);
            color: #94a3b8;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            cursor: pointer;
            overflow: hidden;
            font-size: 14px;
            padding: 0;
            transition: border-color 0.15s ease, transform 0.12s ease;
        }
        .tw-preset-thumb-btn:hover {
            border-color: #7c6cff;
            transform: scale(1.04);
        }
        .tw-preset-thumb-btn.has-img {
            border-style: solid;
            border-color: rgba(124,108,255,0.55);
        }
        .tw-preset-thumb-btn img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .tw-preset-info {
            min-width: 0;
            flex: 1;
            cursor: pointer;
        }
        .tw-preset-name {
            font-size: 12.5px;
            font-weight: 600;
            color: #f8fafc;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .tw-preset-preview {
            font-size: 11px;
            color: #94a3b8;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 2px;
        }
        .tw-preset-editor {
            margin-top: 10px;
            padding: 10px;
            border-radius: 9px;
            background: rgba(124,108,255,0.08);
            border: 1px solid rgba(124,108,255,0.35);
        }
        .tw-preset-check-list {
            display: flex;
            flex-direction: column;
            gap: 5px;
            max-height: 200px;
            overflow-y: auto;
            overflow-x: hidden;
            margin: 8px 0;
        }
        .tw-preset-check-item {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 4px 6px;
            border-radius: 6px;
            background: rgba(0,0,0,0.22);
            cursor: pointer;
            font-size: 11.5px;
            color: #e2e8f0;
            min-width: 0;
            max-width: 100%;
            box-sizing: border-box;
        }
        .tw-preset-check-text {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
            min-width: 0;
        }
        .tw-modal-hover-preview {
            position: fixed;
            z-index: 100090;
            pointer-events: none;
            background: #131826;
            border: 1px solid rgba(124,108,255,0.55);
            border-radius: 10px;
            padding: 8px;
            box-shadow: 0 12px 32px rgba(0,0,0,0.65);
            max-width: 240px;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .tw-modal-hover-preview img {
            max-width: 220px;
            max-height: 260px;
            object-fit: contain;
            border-radius: 7px;
            display: block;
        }
        .tw-modal-hover-preview .tw-hover-note {
            font-size: 12px;
            color: #f1f5f9;
            white-space: pre-wrap;
            word-break: break-word;
            line-height: 1.4;
        }
    `;
    document.head.appendChild(style);
}

function buildAutoPresetsClient(itemsMap, orderedWords) {
    const entries = [];
    const seen = new Set();
    for (const w of orderedWords) {
        if (itemsMap[w] && !seen.has(w)) {
            seen.add(w);
            entries.push({ word: w, category: itemsMap[w].category || '', code: itemsMap[w].code || '' });
        }
    }
    const isBase = (c) => ['角色基础', '人物基础', '基础', 'base'].some((k) => c.toLowerCase().includes(k));
    const isOutfit = (c) => ['服装', '套装', '皮肤', '衣装', 'outfit', 'costume'].some((k) => c.toLowerCase().includes(k));
    const isAcc = (c) => ['配饰', '饰品', 'accessory'].some((k) => c.toLowerCase().includes(k));

    const bases = new Map();
    const outfits = new Map();
    const accs = [];

    for (const e of entries) {
        if (!e.category) continue;
        const p = primaryCode(e.code) || '1';
        if (isBase(e.category)) {
            if (!bases.has(p)) bases.set(p, []);
            bases.get(p).push({ ...e, code: e.code || p });
        } else if (isOutfit(e.category)) {
            if (!outfits.has(p)) outfits.set(p, []);
            outfits.get(p).push({ ...e, code: e.code || p });
        } else if (isAcc(e.category)) {
            accs.push(e);
        }
    }

    const groups = Array.from(new Set([...bases.keys(), ...outfits.keys()])).sort(naturalCodeCompare);
    const result = [];
    let idx = 1;
    for (const g of groups) {
        const gBases = (bases.get(g) || []).sort((a, b) => naturalCodeCompare(a.code, b.code));
        const gOutfits = (outfits.get(g) || []).sort((a, b) => naturalCodeCompare(a.code, b.code));
        const baseWords = gBases.map((x) => x.word);
        const baseLabel = gBases.length ? `${gBases[0].category}${gBases[0].code}` : '';

        if (gOutfits.length) {
            for (const o of gOutfits) {
                const words = [...baseWords, o.word];
                const labels = [];
                if (baseLabel) labels.push(baseLabel);
                labels.push(`${o.category}${o.code}`);
                for (const a of accs) {
                    if (a.code && (a.code === o.code || a.code === g)) {
                        words.push(a.word);
                        labels.push(`${a.category}${a.code}`);
                    }
                }
                result.push({ id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${idx++}`, name: labels.join(' + '), words });
            }
        } else if (baseWords.length) {
            const words = [...baseWords];
            const labels = [baseLabel];
            for (const a of accs) {
                if (a.code && primaryCode(a.code) === g) {
                    words.push(a.word);
                    labels.push(`${a.category}${a.code}`);
                }
            }
            result.push({ id: `preset_${Date.now()}_${idx++}`, name: labels.join(' + '), words });
        }
    }
    return result;
}

let activePopover = null;
let activePasteHandler = null;
let activeEditorPasteHandler = null;
let activeModalHoverCard = null;

function detachEditorPasteHandler() {
    if (activeEditorPasteHandler) {
        document.removeEventListener('paste', activeEditorPasteHandler);
        activeEditorPasteHandler = null;
    }
}

function hideModalHoverPreview() {
    if (activeModalHoverCard) {
        activeModalHoverCard.remove();
        activeModalHoverCard = null;
    }
}

function showModalHoverPreview(anchorEl, info) {
    hideModalHoverPreview();
    if (!info || (!info.preview_url && !info.note)) return;
    const card = document.createElement('div');
    card.className = 'tw-modal-hover-preview';
    if (info.preview_url) {
        const img = document.createElement('img');
        img.src = info.preview_url;
        card.appendChild(img);
    }
    if (info.note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'tw-hover-note';
        noteEl.textContent = info.note;
        card.appendChild(noteEl);
    }
    document.body.appendChild(card);
    activeModalHoverCard = card;

    const r = anchorEl.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    let left = r.left;
    let top = r.bottom + 6;
    if (left + cr.width > window.innerWidth - 10) left = Math.max(10, window.innerWidth - cr.width - 10);
    if (top + cr.height > window.innerHeight - 10) top = Math.max(10, r.top - cr.height - 6);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
}

function closePopover() {
    if (activePasteHandler) {
        document.removeEventListener('paste', activePasteHandler);
        activePasteHandler = null;
    }
    if (activePopover) {
        activePopover.remove();
        activePopover = null;
    }
}

async function uploadPreviewFile(file) {
    const formData = new FormData();
    formData.append('file', file, file.name || 'preview.png');
    const resp = await fetch('/api/lm/loras/trigger-word-preview', {
        method: 'POST',
        body: formData,
    });
    const data = await resp.json();
    if (!data?.success || !data?.preview_url) {
        throw new Error(data?.error || '上传预览图失败');
    }
    return data.preview_url;
}

function collectModalExampleImageUrls() {
    const urls = [];
    const seen = new Set();
    const selectors = [
        '.modal img.example-image',
        '.modal .example-images img',
        '.modal .showcase-item img',
        '.modal .carousel img',
        '#loraModal img',
        '.model-modal img',
    ];
    for (const sel of selectors) {
        document.querySelectorAll(sel).forEach((img) => {
            const src = img.currentSrc || img.getAttribute('src') || '';
            if (!src || src.startsWith('data:image/svg') || img.classList.contains('tw-inline-thumb') || img.classList.contains('tw-example-pick-img')) {
                return;
            }
            // Skip tiny icons
            if ((img.naturalWidth && img.naturalWidth < 60) || (img.width && img.width < 32 && img.height < 32)) {
                return;
            }
            if (!seen.has(src)) {
                seen.add(src);
                urls.push(src);
            }
        });
    }
    return urls.slice(0, 24);
}

export async function initTriggerWordProfilesUI() {
    ensureStylesInjected();
    closePopover();
    detachEditorPasteHandler();
    hideModalHoverPreview();

    const section = document.querySelector('.trigger-words');
    const editBtn = section?.querySelector('.edit-trigger-words-btn');
    const filePath = editBtn?.dataset?.filePath;
    if (!section || !filePath) return;

    const state = {
        filePath,
        items: {},
        presets: [],
        globalCategories: [...DEFAULT_CATEGORIES],
    };
    let saveSeq = 0;
    let saveQueue = Promise.resolve();
    let multiSelectMode = false;
    const selectedWords = new Set();
    let lastSelectedIdx = null;
    let batchPrefixOverride = 'auto';

    try {
        const resp = await fetch(`/api/lm/loras/trigger-word-profile?file_path=${encodeURIComponent(filePath)}`);
        const data = await resp.json();
        if (data?.success) {
            state.items = normalizeItemsMap(data.profile?.items);
            state.presets = data.profile?.presets || [];
            if (Array.isArray(data.global_categories)) {
                state.globalCategories = data.global_categories;
            }
        }
    } catch (e) {
        console.warn('[TriggerWordProfilesUI] Failed to load profile:', e);
    }

    async function persistCategoriesOnly(resetDefault = false) {
        try {
            const resp = await fetch('/api/lm/loras/trigger-word-categories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    categories: state.globalCategories,
                    reset_default: resetDefault,
                }),
            });
            const data = await resp.json();
            if (data?.success && Array.isArray(data.global_categories)) {
                state.globalCategories = data.global_categories;
            }
        } catch (err) {
            console.error('[TriggerWordProfilesUI] Save categories error:', err);
        }
    }

    async function persistProfile(silent = false) {
        const mySeq = ++saveSeq;
        // Snapshot current payload immediately and serialize requests so consecutive edits never race or overwrite each other
        const payload = JSON.stringify({
            file_path: state.filePath,
            items: state.items,
            presets: state.presets,
            global_categories: state.globalCategories,
        });

        const runSave = async () => {
            try {
                const resp = await fetch('/api/lm/loras/trigger-word-profile', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: payload,
                });
                const data = await resp.json();
                if (data?.success) {
                    // Only sync normalized response back if no newer local edit happened in the meantime
                    if (mySeq === saveSeq) {
                        if (data.profile?.items) state.items = normalizeItemsMap(data.profile.items);
                        if (Array.isArray(data.profile?.presets)) state.presets = data.profile.presets;
                        if (Array.isArray(data.global_categories)) state.globalCategories = data.global_categories;
                    }
                    if (!silent) showToast('触发词设置已保存', {}, 'success');
                } else {
                    showToast(data?.error || '保存触发词设置失败', {}, 'error');
                }
            } catch (err) {
                console.error('[TriggerWordProfilesUI] Save error:', err);
                showToast('保存触发词设置失败', {}, 'error');
            }
        };

        saveQueue = saveQueue.then(runSave, runSave);
        return saveQueue;
    }

    function getOrderedWords() {
        return Array.from(section.querySelectorAll('.trigger-word-tag'))
            .map((el) => normWordKey(el.dataset.word))
            .filter(Boolean);
    }

    function isBaseCategory(cat) {
        const c = String(cat || '').trim().toLowerCase();
        if (!c) return false;
        return ['角色基础', '人物基础', '基础', 'base'].some((k) => c.includes(k));
    }

    function extractLeadingNumber(code) {
        const m = String(code || '').trim().match(/^(\d+)/);
        return m ? m[1] : '';
    }

    /**
     * Find the active 角色基础 leading number governing `word` based on its position
     * in the ordered trigger word list (nearest preceding 角色基础 row, defaulting to "1").
     */
    function getGoverningBasePrefix(word) {
        const ordered = getOrderedWords();
        const idx = ordered.indexOf(word);
        const searchEnd = idx >= 0 ? idx : ordered.length;
        for (let i = searchEnd - 1; i >= 0; i--) {
            const info = state.items[ordered[i]];
            if (info && isBaseCategory(info.category)) {
                const lead = extractLeadingNumber(info.code);
                if (lead) return lead;
            }
        }
        // Fallback: first existing base group number or "1"
        for (const w of ordered) {
            const info = state.items[w];
            if (info && isBaseCategory(info.category)) {
                const lead = extractLeadingNumber(info.code);
                if (lead) return lead;
            }
        }
        return '1';
    }

    /**
     * Suggest the next hierarchical code:
     * - For 角色基础: next integer 1, 2, 3...
     * - For all other categories (服装/配饰/etc.): strictly `<basePrefix>-x` (1-1, 1-2, 2-1, 2-2...)
     */
    function suggestNextCode(category, currentWord = '') {
        const curKey = normWordKey(currentWord);
        const liveWords = getOrderedWords();
        if (isBaseCategory(category)) {
            let maxBase = 0;
            for (const w of liveWords) {
                const info = state.items[w];
                if (w === curKey || !info || !isBaseCategory(info.category)) continue;
                const n = Number(extractLeadingNumber(info.code));
                if (Number.isFinite(n) && n > maxBase) maxBase = n;
            }
            return String(maxBase + 1);
        }

        const basePrefix = getGoverningBasePrefix(curKey);
        let maxSub = 0;
        const prefixRe = new RegExp(`^${basePrefix}-(\\d+)$`);
        for (const w of liveWords) {
            const info = state.items[w];
            if (w === curKey || !info || info.category !== category) continue;
            const m = String(info.code || '').trim().match(prefixRe);
            if (m) {
                const sub = Number(m[1]);
                if (Number.isFinite(sub) && sub > maxSub) maxSub = sub;
            }
        }
        return `${basePrefix}-${maxSub + 1}`;
    }

    /**
     * When a 角色基础 row changes (category set to 角色基础 or its leading number changes),
     * automatically update the leading number (`N-x`) of all subsequent non-base rows
     * until the next 角色基础 row!
     */
    function cascadeFollowingCodesFromBase(baseWord, newBaseCode) {
        const newLead = extractLeadingNumber(newBaseCode);
        if (!newLead) return false;
        const ordered = getOrderedWords();
        const startIdx = ordered.indexOf(baseWord);
        if (startIdx < 0) return false;

        let changed = false;
        const perCatFallbackIdx = {};

        for (let i = startIdx + 1; i < ordered.length; i++) {
            const w = ordered[i];
            const info = state.items[w];
            if (!info) continue;
            // Stop at the next 角色基础 boundary
            if (isBaseCategory(info.category)) break;
            if (!info.category && !info.code) continue;

            const oldCode = String(info.code || '').trim();
            let nextCode = '';
            const hyphenMatch = oldCode.match(/^(\d+)-(.+)$/);
            if (hyphenMatch) {
                nextCode = `${newLead}-${hyphenMatch[2]}`;
            } else if (/^\d+$/.test(oldCode)) {
                nextCode = `${newLead}-${oldCode}`;
            } else {
                const catKey = info.category || '_';
                perCatFallbackIdx[catKey] = (perCatFallbackIdx[catKey] || 0) + 1;
                nextCode = `${newLead}-${perCatFallbackIdx[catKey]}`;
            }

            if (nextCode !== oldCode) {
                info.code = nextCode;
                changed = true;
            }
        }
        return changed;
    }

    function openCategoryPopover(anchorEl, rawWord) {
        closePopover();
        hideModalHoverPreview();

        const word = normWordKey(rawWord);
        if (!word) return;
        const existing = state.items[word] || { category: '', code: '', note: '', preview_url: '' };
        let selectedCat = existing.category || '';
        let codeVal = existing.code || '';
        let noteVal = existing.note || '';
        let previewUrlVal = existing.preview_url || '';
        let showExamplePicker = false;
        let editingCategories = false;
        let uploading = false;
        let saveDebounceTimer = null;
        let statusText = '自动保存已开启';
        let isSavingNow = false;

        const pop = document.createElement('div');
        pop.className = 'tw-cat-popover';
        pop.addEventListener('click', (e) => e.stopPropagation());

        const updateStatusEl = () => {
            const st = pop.querySelector('.tw-autosave-status');
            if (!st) return;
            st.textContent = statusText;
            st.classList.toggle('is-saving', isSavingNow);
        };

        const commitAndAutoSave = async (immediate = true) => {
            if (saveDebounceTimer) {
                clearTimeout(saveDebounceTimer);
                saveDebounceTimer = null;
            }
            const doSave = async () => {
                const finalCat = selectedCat.trim();
                const finalCode = (codeVal || '').trim();
                const finalNote = (noteVal || '').trim();
                const finalPreview = (previewUrlVal || '').trim();

                if (!finalCat && !finalCode && !finalNote && !finalPreview) {
                    delete state.items[word];
                } else {
                    const entry = {
                        category: finalCat,
                        code: finalCode,
                        color: getCategoryColor(finalCat),
                    };
                    if (finalNote) entry.note = finalNote;
                    if (finalPreview) entry.preview_url = finalPreview;
                    state.items[word] = entry;
                }

                // If this row is 角色基础, cascade its leading number to all subsequent non-base rows!
                if (isBaseCategory(finalCat) && extractLeadingNumber(finalCode)) {
                    cascadeFollowingCodesFromBase(word, finalCode);
                }

                renderAllBadges();
                renderBatchBar();
                renderPresetsListOnly();

                isSavingNow = true;
                statusText = '保存中...';
                updateStatusEl();
                await persistProfile(true);
                isSavingNow = false;
                statusText = '✓ 已自动保存';
                updateStatusEl();
            };

            if (immediate) {
                await doSave();
            } else {
                isSavingNow = true;
                statusText = '输入中...';
                updateStatusEl();
                saveDebounceTimer = setTimeout(() => {
                    saveDebounceTimer = null;
                    doSave();
                }, 260);
            }
        };

        const flushAndClose = () => {
            if (saveDebounceTimer) {
                clearTimeout(saveDebounceTimer);
                saveDebounceTimer = null;
                commitAndAutoSave(true);
            }
            closePopover();
        };

        const positionPopover = () => {
            const rect = anchorEl.getBoundingClientRect();
            const popRect = pop.getBoundingClientRect();
            const w = popRect.width || 365;
            const h = popRect.height || 420;
            let left = Math.min(window.innerWidth - w - 10, Math.max(10, rect.left));
            let top = rect.bottom + 6 + h > window.innerHeight
                ? Math.max(10, window.innerHeight - h - 10)
                : rect.bottom + 6;
            pop.style.left = `${left}px`;
            pop.style.top = `${top}px`;
        };

        const handleFileUpload = async (file) => {
            if (!file || !file.type?.startsWith('image/')) {
                showToast('请选择有效的图片文件', {}, 'warning');
                return;
            }
            uploading = true;
            renderPop();
            try {
                previewUrlVal = await uploadPreviewFile(file);
                showExamplePicker = false;
                await commitAndAutoSave(true);
            } catch (err) {
                showToast(err.message || '预览图上传失败', {}, 'error');
            } finally {
                uploading = false;
                renderPop();
            }
        };

        const renderPop = () => {
            const exampleUrls = showExamplePicker ? collectModalExampleImageUrls() : [];
            const isBase = isBaseCategory(selectedCat);
            const activeBasePrefix = getGoverningBasePrefix(word);
            const quickCodes = isBase
                ? ['1', '2', '3', '4', '5', '6']
                : Array.from({ length: 8 }, (_, idx) => `${activeBasePrefix}-${idx + 1}`);

            pop.innerHTML = `
                <div class="tw-pop-head">
                    <h4>设置分类、编号与悬浮预览</h4>
                    <div style="display:flex;align-items:center;gap:6px;">
                        ${editingCategories ? `<button type="button" class="tw-reset-cats-btn" title="恢复默认分类列表">恢复默认</button>` : ''}
                        <button type="button" class="tw-cat-btn sm ${editingCategories ? 'primary' : ''} tw-edit-cats-btn" title="开启/退出分类删除编辑模式">${editingCategories ? '完成编辑' : '✎ 编辑分类'}</button>
                    </div>
                </div>
                <div class="tw-cat-pills">
                    ${state.globalCategories.map((c) => {
                        const col = getCategoryColor(c);
                        const active = selectedCat === c ? 'active' : '';
                        return `
                            <span class="tw-cat-pill ${active}" data-cat="${escapeHtml(c)}" style="border-color:${active ? col : 'rgba(255,255,255,0.16)'};">
                                <span class="tw-cat-name">${escapeHtml(c)}</span>
                                ${editingCategories ? `<span class="tw-cat-del" data-del-cat="${escapeHtml(c)}" title="删除分类「${escapeHtml(c)}」">×</span>` : ''}
                            </span>`;
                    }).join('')}
                    ${state.globalCategories.length === 0 ? `<span style="font-size:11.5px;color:#64748b;">暂无分类，请在下方添加或点「编辑分类 → 恢复默认」</span>` : ''}
                </div>
                <div class="tw-cat-row">
                    <input type="text" class="tw-cat-input tw-new-cat-input" placeholder="自定义分类名（如：发型/武器）" />
                    <button type="button" class="tw-cat-btn tw-add-cat-btn">+ 添加</button>
                </div>
                <div class="tw-cat-row">
                    <span style="font-size:11.5px;color:#94a3b8;white-space:nowrap;">编号：</span>
                    <input type="text" class="tw-cat-input tw-code-input" value="${escapeHtml(codeVal)}" placeholder="${isBase ? '如 1、2、3（修改后下方编号首位数自动跟随）' : `如 ${activeBasePrefix}-1、${activeBasePrefix}-2、${activeBasePrefix}-3`}" />
                </div>
                <div class="tw-cat-pills" style="margin-bottom:8px;">
                    ${quickCodes.map((n) =>
                        `<span class="tw-cat-pill tw-quick-code ${codeVal === n ? 'active' : ''}" data-code="${n}">${n}</span>`
                    ).join('')}
                </div>

                <div class="tw-section-label">
                    <span>悬浮文字备注（移到节点触发词时优先显示）</span>
                </div>
                <div class="tw-cat-row">
                    <input type="text" class="tw-cat-input tw-note-input" value="${escapeHtml(noteVal)}" placeholder="例如：默认皮肤 / 泳装蓝发 / 护士装（留空不显示）" />
                </div>

                <div class="tw-section-label">
                    <span>悬浮预览图（支持上传 / 拖入 / Ctrl+V 粘贴截图）</span>
                </div>
                <div class="tw-preview-panel">
                    <div class="tw-preview-box" title="点击上传预览图">
                        ${uploading
                            ? `<span>上传中...</span>`
                            : previewUrlVal
                                ? `<img src="${escapeHtml(previewUrlVal)}" alt="preview" />`
                                : `<span>点击/拖入<br/>或 Ctrl+V</span>`}
                    </div>
                    <div class="tw-preview-controls">
                        <input type="file" class="tw-file-input" accept="image/*" style="display:none;" />
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                            <button type="button" class="tw-cat-btn sm tw-upload-btn">📁 上传图片</button>
                            <button type="button" class="tw-cat-btn sm tw-pick-example-btn">🖼️ 从示例图选取</button>
                        </div>
                        <div style="display:flex;gap:5px;align-items:center;">
                            <input type="text" class="tw-cat-input tw-preview-url-input" style="font-size:11px;padding:4px 7px;" value="${escapeHtml(previewUrlVal)}" placeholder="或粘贴图片链接 URL..." />
                            ${previewUrlVal ? `<button type="button" class="tw-cat-btn sm danger tw-clear-img-btn">清图</button>` : ''}
                        </div>
                    </div>
                </div>
                ${showExamplePicker ? `
                    <div class="tw-example-picker">
                        ${exampleUrls.length
                            ? exampleUrls.map((u) => `<img class="tw-example-pick-img" src="${escapeHtml(u)}" data-url="${escapeHtml(u)}" title="点击选为该提示词的预览图" />`).join('')
                            : `<div style="font-size:11px;color:#94a3b8;">当前页面未检测到示例图，请先展开下方「显示示例」或直接上传/粘贴图片。</div>`}
                    </div>
                ` : ''}

                <div class="tw-cat-row" style="justify-content:flex-end;margin-bottom:0;margin-top:4px;">
                    <span class="tw-autosave-status ${isSavingNow ? 'is-saving' : ''}">${escapeHtml(statusText)}</span>
                    <button type="button" class="tw-cat-btn danger tw-clear-btn">清除全部</button>
                    <button type="button" class="tw-cat-btn primary tw-done-btn">完成</button>
                </div>
            `;

            // Category select -> auto-fill hierarchical code & auto-save immediately
            pop.querySelectorAll('.tw-cat-pill[data-cat]').forEach((el) => {
                el.addEventListener('click', async (ev) => {
                    if (ev.target.closest('.tw-cat-del')) return;
                    const clickedCat = el.dataset.cat;
                    const wasBase = isBaseCategory(selectedCat);
                    if (selectedCat === clickedCat) {
                        selectedCat = '';
                    } else {
                        selectedCat = clickedCat;
                        const nowBase = isBaseCategory(selectedCat);
                        const govPrefix = getGoverningBasePrefix(word);
                        // Auto-assign code if empty, or if switching between base and non-base, or if non-base doesn't match `N-x`
                        if (!codeVal || wasBase !== nowBase || (!nowBase && !codeVal.startsWith(`${govPrefix}-`))) {
                            codeVal = suggestNextCode(selectedCat, word);
                        }
                    }
                    renderPop();
                    await commitAndAutoSave(true);
                });
            });

            // Category delete button
            pop.querySelectorAll('.tw-cat-del[data-del-cat]').forEach((delBtn) => {
                delBtn.addEventListener('click', async (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    const catToDel = delBtn.dataset.delCat;
                    state.globalCategories = state.globalCategories.filter((c) => c !== catToDel);
                    if (selectedCat === catToDel) selectedCat = '';
                    renderPop();
                    await persistCategoriesOnly(false);
                    await commitAndAutoSave(true);
                });
            });

            // Toggle category edit/delete mode
            pop.querySelector('.tw-edit-cats-btn').addEventListener('click', () => {
                editingCategories = !editingCategories;
                renderPop();
            });

            // Reset default categories (only shown in edit mode)
            const resetBtn = pop.querySelector('.tw-reset-cats-btn');
            if (resetBtn) {
                resetBtn.addEventListener('click', async () => {
                    const merged = [...DEFAULT_CATEGORIES];
                    state.globalCategories.forEach((c) => { if (!merged.includes(c)) merged.push(c); });
                    state.globalCategories = merged;
                    renderPop();
                    await persistCategoriesOnly(false);
                });
            }

            const codeInput = pop.querySelector('.tw-code-input');
            codeInput.addEventListener('input', () => {
                codeVal = codeInput.value;
                commitAndAutoSave(false);
            });

            const noteInput = pop.querySelector('.tw-note-input');
            noteInput.addEventListener('input', () => {
                noteVal = noteInput.value;
                commitAndAutoSave(false);
            });

            const urlInput = pop.querySelector('.tw-preview-url-input');
            urlInput.addEventListener('change', async () => {
                previewUrlVal = (urlInput.value || '').trim();
                renderPop();
                await commitAndAutoSave(true);
            });
            urlInput.addEventListener('input', () => {
                previewUrlVal = (urlInput.value || '').trim();
                commitAndAutoSave(false);
            });

            pop.querySelectorAll('.tw-quick-code').forEach((el) => {
                el.addEventListener('click', async () => {
                    codeVal = el.dataset.code;
                    codeInput.value = codeVal;
                    renderPop();
                    await commitAndAutoSave(true);
                });
            });

            const newCatInput = pop.querySelector('.tw-new-cat-input');
            const addCustomCat = async () => {
                const v = (newCatInput.value || '').trim();
                if (!v) return;
                if (!state.globalCategories.includes(v)) state.globalCategories.push(v);
                selectedCat = v;
                codeVal = suggestNextCode(v, word);
                renderPop();
                await persistCategoriesOnly(false);
                await commitAndAutoSave(true);
            };
            pop.querySelector('.tw-add-cat-btn').addEventListener('click', addCustomCat);
            newCatInput.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') { ev.preventDefault(); addCustomCat(); }
            });

            // File upload & drag-drop
            const fileInput = pop.querySelector('.tw-file-input');
            pop.querySelector('.tw-upload-btn').addEventListener('click', () => fileInput.click());
            pop.querySelector('.tw-preview-box').addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', () => {
                const f = fileInput.files?.[0];
                if (f) handleFileUpload(f);
            });

            const previewPanel = pop.querySelector('.tw-preview-panel');
            previewPanel.addEventListener('dragover', (ev) => {
                ev.preventDefault();
                previewPanel.classList.add('drag-over');
            });
            previewPanel.addEventListener('dragleave', () => previewPanel.classList.remove('drag-over'));
            previewPanel.addEventListener('drop', (ev) => {
                ev.preventDefault();
                previewPanel.classList.remove('drag-over');
                const f = ev.dataTransfer?.files?.[0];
                if (f) handleFileUpload(f);
            });

            pop.querySelector('.tw-pick-example-btn').addEventListener('click', () => {
                showExamplePicker = !showExamplePicker;
                renderPop();
            });

            pop.querySelectorAll('.tw-example-pick-img').forEach((img) => {
                img.addEventListener('click', async () => {
                    previewUrlVal = img.dataset.url || img.src;
                    showExamplePicker = false;
                    renderPop();
                    await commitAndAutoSave(true);
                });
            });

            const clearImgBtn = pop.querySelector('.tw-clear-img-btn');
            if (clearImgBtn) {
                clearImgBtn.addEventListener('click', async () => {
                    previewUrlVal = '';
                    renderPop();
                    await commitAndAutoSave(true);
                });
            }

            pop.querySelector('.tw-clear-btn').addEventListener('click', async () => {
                selectedCat = '';
                codeVal = '';
                noteVal = '';
                previewUrlVal = '';
                await commitAndAutoSave(true);
                closePopover();
            });

            pop.querySelector('.tw-done-btn').addEventListener('click', flushAndClose);

            requestAnimationFrame(positionPopover);
        };

        // Clipboard Ctrl+V screenshot paste while popover is open
        activePasteHandler = (ev) => {
            if (!activePopover) return;
            const items = ev.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type && item.type.startsWith('image/')) {
                    const f = item.getAsFile();
                    if (f) {
                        ev.preventDefault();
                        handleFileUpload(f);
                        break;
                    }
                }
            }
        };
        document.addEventListener('paste', activePasteHandler);

        document.body.appendChild(pop);
        activePopover = pop;
        renderPop();

        const outsideHandler = (ev) => {
            if (activePopover && !activePopover.contains(ev.target) && ev.target !== anchorEl) {
                flushAndClose();
                document.removeEventListener('mousedown', outsideHandler, true);
            }
        };
        setTimeout(() => document.addEventListener('mousedown', outsideHandler, true), 0);
    }

    function getExistingBaseNumbers() {
        const nums = new Set();
        for (const w of getOrderedWords()) {
            const info = state.items[w];
            if (info && isBaseCategory(info.category)) {
                const lead = extractLeadingNumber(info.code);
                if (lead) nums.add(lead);
            }
        }
        return Array.from(nums).sort(naturalCodeCompare);
    }

    async function applyBatchCategory(category) {
        const ordered = getOrderedWords();
        const chosen = ordered.filter((w) => selectedWords.has(w));
        if (chosen.length === 0) {
            showToast('请先勾选至少一条提示词', {}, 'warning');
            return;
        }

        const chosenSet = new Set(chosen);
        const col = getCategoryColor(category);
        const assignedCodes = [];

        if (isBaseCategory(category)) {
            let maxBase = 0;
            for (const w of ordered) {
                const info = state.items[w];
                if (chosenSet.has(w) || !info || !isBaseCategory(info.category)) continue;
                const n = Number(extractLeadingNumber(info.code));
                if (Number.isFinite(n) && n > maxBase) maxBase = n;
            }
            for (const w of chosen) {
                maxBase += 1;
                const code = String(maxBase);
                const prev = state.items[w] || {};
                const entry = { category, code, color: col };
                if (prev.note) entry.note = prev.note;
                if (prev.preview_url) entry.preview_url = prev.preview_url;
                state.items[w] = entry;
                assignedCodes.push(code);
            }
            // Cascade any following non-base items under newly updated bases
            for (let i = 0; i < chosen.length; i++) {
                cascadeFollowingCodesFromBase(chosen[i], assignedCodes[i]);
            }
        } else {
            const perPrefixMax = {};
            const getPrefixNextSub = (prefix) => {
                if (perPrefixMax[prefix] === undefined) {
                    let maxSub = 0;
                    const re = new RegExp(`^${prefix}-(\\d+)$`);
                    for (const w of ordered) {
                        const info = state.items[w];
                        if (chosenSet.has(w) || !info || info.category !== category) continue;
                        const m = String(info.code || '').trim().match(re);
                        if (m) {
                            const sub = Number(m[1]);
                            if (Number.isFinite(sub) && sub > maxSub) maxSub = sub;
                        }
                    }
                    perPrefixMax[prefix] = maxSub;
                }
                perPrefixMax[prefix] += 1;
                return perPrefixMax[prefix];
            };

            for (const w of chosen) {
                const prefix = batchPrefixOverride === 'auto'
                    ? getGoverningBasePrefix(w)
                    : batchPrefixOverride;
                const sub = getPrefixNextSub(prefix);
                const code = `${prefix}-${sub}`;
                const prev = state.items[w] || {};
                const entry = { category, code, color: col };
                if (prev.note) entry.note = prev.note;
                if (prev.preview_url) entry.preview_url = prev.preview_url;
                state.items[w] = entry;
                assignedCodes.push(code);
            }
        }

        selectedWords.clear();
        lastSelectedIdx = null;
        renderAllBadges();
        renderBatchBar();
        renderPresetsListOnly();
        await persistProfile(true);

        const rangeLabel = assignedCodes.length > 1
            ? `${assignedCodes[0]} ~ ${assignedCodes[assignedCodes.length - 1]}`
            : assignedCodes[0];
        showToast(`已从上到下设置 ${chosen.length} 项为「${category}」(${rangeLabel})`, {}, 'success');
    }

    async function clearBatchSelectedCategories() {
        const chosen = getOrderedWords().filter((w) => selectedWords.has(w));
        if (!chosen.length) return;
        for (const w of chosen) {
            const prev = state.items[w];
            if (!prev) continue;
            if (prev.note || prev.preview_url) {
                const entry = { category: '', code: '', color: getCategoryColor('') };
                if (prev.note) entry.note = prev.note;
                if (prev.preview_url) entry.preview_url = prev.preview_url;
                state.items[w] = entry;
            } else {
                delete state.items[w];
            }
        }
        selectedWords.clear();
        lastSelectedIdx = null;
        renderAllBadges();
        renderBatchBar();
        renderPresetsListOnly();
        await persistProfile(true);
        showToast(`已清除 ${chosen.length} 项分类`, {}, 'info');
    }

    function renderBatchBar() {
        const tagsContainer = section.querySelector('.trigger-words-tags');
        if (!tagsContainer) return;
        let bar = section.querySelector('.tw-batch-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'tw-batch-bar';
            tagsContainer.parentNode.insertBefore(bar, tagsContainer);
        }

        bar.classList.toggle('is-active', multiSelectMode);
        if (!multiSelectMode) {
            bar.innerHTML = `
                <button type="button" class="tw-cat-btn sm tw-enter-batch-btn" title="多选提示词，从上到下一次性按顺序设置分类与编号">☑ 批量设置分类</button>
                <span style="color:#64748b;font-size:11px;">支持多选从上到下自动顺延编号（如 角色基础 1/2、服装 1-1/1-2...）</span>
            `;
            bar.querySelector('.tw-enter-batch-btn').addEventListener('click', () => {
                multiSelectMode = true;
                selectedWords.clear();
                lastSelectedIdx = null;
                renderBatchBar();
                renderAllBadges();
            });
            return;
        }

        const ordered = getOrderedWords();
        // Clean up any stale selected words no longer in DOM
        for (const w of Array.from(selectedWords)) {
            if (!ordered.includes(w)) selectedWords.delete(w);
        }
        const baseNums = getExistingBaseNumbers();
        if (batchPrefixOverride !== 'auto' && !baseNums.includes(batchPrefixOverride)) {
            batchPrefixOverride = 'auto';
        }

        bar.innerHTML = `
            <span style="font-weight:600;color:#c4b5fd;">已选 ${selectedWords.size} 项</span>
            <button type="button" class="tw-cat-btn sm tw-batch-sel-all">全选</button>
            <button type="button" class="tw-cat-btn sm tw-batch-sel-unclassified">选未分类</button>
            <button type="button" class="tw-cat-btn sm tw-batch-sel-clear">清空</button>
            <span class="tw-batch-sep"></span>
            <span style="color:#94a3b8;">设为：</span>
            ${state.globalCategories.map((c) => {
                const col = getCategoryColor(c);
                return `<button type="button" class="tw-cat-btn sm tw-batch-apply-cat" data-cat="${escapeHtml(c)}" style="border-color:${col}99;background:${col}28;color:#f8fafc;">${escapeHtml(c)}</button>`;
            }).join('')}
            ${baseNums.length > 0 ? `
                <span class="tw-batch-sep"></span>
                <span style="color:#94a3b8;" title="非角色基础分类的编号首位数">首位数:</span>
                <button type="button" class="tw-cat-btn sm ${batchPrefixOverride === 'auto' ? 'primary' : ''} tw-batch-prefix-btn" data-prefix="auto" title="按上方最近的角色基础自动确定">自动</button>
                ${baseNums.map((n) => `<button type="button" class="tw-cat-btn sm ${batchPrefixOverride === n ? 'primary' : ''} tw-batch-prefix-btn" data-prefix="${escapeHtml(n)}" title="统一使用 ${escapeHtml(n)}-x 编号">${escapeHtml(n)}-x</button>`).join('')}
            ` : ''}
            <span class="tw-batch-sep"></span>
            <button type="button" class="tw-cat-btn sm danger tw-batch-clear-cat">清分类</button>
            <button type="button" class="tw-cat-btn sm tw-exit-batch-btn" style="margin-left:auto;">退出批量</button>
            <div style="flex-basis:100%;font-size:10.5px;color:#94a3b8;margin-top:2px;">提示：点击行即可勾选，按住 <kbd style="padding:0 4px;border-radius:3px;background:rgba(255,255,255,0.1);">Shift</kbd> 点击可连续范围多选；点击分类即按从上到下顺序自动编号并保存。</div>
        `;

        bar.querySelector('.tw-batch-sel-all').addEventListener('click', () => {
            ordered.forEach((w) => selectedWords.add(w));
            renderBatchBar();
            renderAllBadges();
        });
        bar.querySelector('.tw-batch-sel-unclassified').addEventListener('click', () => {
            selectedWords.clear();
            ordered.forEach((w) => {
                const info = state.items[w];
                if (!info || !info.category) selectedWords.add(w);
            });
            renderBatchBar();
            renderAllBadges();
        });
        bar.querySelector('.tw-batch-sel-clear').addEventListener('click', () => {
            selectedWords.clear();
            lastSelectedIdx = null;
            renderBatchBar();
            renderAllBadges();
        });
        bar.querySelectorAll('.tw-batch-apply-cat').forEach((btn) => {
            btn.addEventListener('click', () => applyBatchCategory(btn.dataset.cat));
        });
        bar.querySelectorAll('.tw-batch-prefix-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                batchPrefixOverride = btn.dataset.prefix || 'auto';
                renderBatchBar();
            });
        });
        bar.querySelector('.tw-batch-clear-cat').addEventListener('click', clearBatchSelectedCategories);
        bar.querySelector('.tw-exit-batch-btn').addEventListener('click', () => {
            multiSelectMode = false;
            selectedWords.clear();
            lastSelectedIdx = null;
            renderBatchBar();
            renderAllBadges();
        });
    }

    function renderAllBadges() {
        const tagEls = Array.from(section.querySelectorAll('.trigger-word-tag'));
        tagEls.forEach((tagEl, rowIndex) => {
            const word = normWordKey(tagEl.dataset.word);
            if (!word) return;

            // 0. Multi-select checkbox & row click handler (when in batch mode)
            let cb = tagEl.querySelector('.tw-multi-cb');
            if (multiSelectMode) {
                if (!cb) {
                    cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.className = 'tw-multi-cb';
                    tagEl.prepend(cb);
                    cb.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const allEls = Array.from(section.querySelectorAll('.trigger-word-tag'));
                        const curIdx = allEls.indexOf(tagEl);
                        const w = normWordKey(tagEl.dataset.word);
                        if (e.shiftKey && lastSelectedIdx !== null && curIdx >= 0) {
                            const lo = Math.min(lastSelectedIdx, curIdx);
                            const hi = Math.max(lastSelectedIdx, curIdx);
                            const targetChecked = cb.checked;
                            for (let k = lo; k <= hi; k++) {
                                const kw = normWordKey(allEls[k]?.dataset?.word);
                                if (kw) {
                                    if (targetChecked) selectedWords.add(kw);
                                    else selectedWords.delete(kw);
                                }
                            }
                        } else if (w) {
                            if (cb.checked) selectedWords.add(w);
                            else selectedWords.delete(w);
                        }
                        lastSelectedIdx = curIdx;
                        renderBatchBar();
                        renderAllBadges();
                    });
                }
                cb.checked = selectedWords.has(word);
                tagEl.classList.toggle('tw-multi-selected', selectedWords.has(word));
            } else {
                if (cb) cb.remove();
                tagEl.classList.remove('tw-multi-selected');
            }

            if (!tagEl._twBatchClickBound) {
                tagEl._twBatchClickBound = true;
                tagEl.addEventListener('click', (e) => {
                    if (!multiSelectMode) return;
                    if (e.target.closest('.tw-cat-badge, .tw-meta-trigger, .tw-multi-cb, .trigger-word-copy, .copy-btn')) {
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    const allEls = Array.from(section.querySelectorAll('.trigger-word-tag'));
                    const curIdx = allEls.indexOf(tagEl);
                    const w = normWordKey(tagEl.dataset.word);
                    if (!w) return;
                    const nextChecked = !selectedWords.has(w);
                    if (e.shiftKey && lastSelectedIdx !== null && curIdx >= 0) {
                        const lo = Math.min(lastSelectedIdx, curIdx);
                        const hi = Math.max(lastSelectedIdx, curIdx);
                        for (let k = lo; k <= hi; k++) {
                            const kw = normWordKey(allEls[k]?.dataset?.word);
                            if (kw) {
                                if (nextChecked) selectedWords.add(kw);
                                else selectedWords.delete(kw);
                            }
                        }
                    } else {
                        if (nextChecked) selectedWords.add(w);
                        else selectedWords.delete(w);
                    }
                    lastSelectedIdx = curIdx;
                    renderBatchBar();
                    renderAllBadges();
                }, true);
            }

            // 1. Left Category + Number badge
            let badge = tagEl.querySelector('.tw-cat-badge');
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'tw-cat-badge';
                const contentEl = tagEl.querySelector('.trigger-word-content');
                if (contentEl) tagEl.insertBefore(badge, contentEl);
                else tagEl.prepend(badge);
                badge.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openCategoryPopover(badge, normWordKey(tagEl.dataset.word));
                });
                badge.addEventListener('dblclick', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                });
            }

            const info = state.items[word];
            if (info && (info.category || info.code)) {
                const col = info.color || getCategoryColor(info.category);
                badge.classList.remove('is-empty');
                badge.textContent = `${info.category || ''}${info.code ? ' ' + info.code : ''}`.trim();
                badge.style.background = `${col}2e`;
                badge.style.borderColor = `${col}99`;
                badge.style.color = '#f8fafc';
                badge.title = '点击修改分类、编号、预览图与备注';
            } else {
                badge.classList.add('is-empty');
                badge.textContent = '+ 分类';
                badge.style.background = 'rgba(100,116,139,0.22)';
                badge.style.borderColor = 'rgba(255,255,255,0.22)';
                badge.style.color = '#cbd5e1';
                badge.title = '点击设置分类、编号、预览图或备注';
            }

            // 2. Right Preview Image / Note quick indicator & editor button
            let metaBtn = tagEl.querySelector('.tw-meta-trigger');
            if (!metaBtn) {
                metaBtn = document.createElement('span');
                metaBtn.className = 'tw-meta-trigger';
                const copyEl = tagEl.querySelector('.trigger-word-copy, .copy-btn, i.fa-copy, svg');
                if (copyEl && copyEl.parentNode === tagEl) {
                    tagEl.insertBefore(metaBtn, copyEl);
                } else {
                    tagEl.appendChild(metaBtn);
                }
                metaBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openCategoryPopover(metaBtn, normWordKey(tagEl.dataset.word));
                });
                metaBtn.addEventListener('dblclick', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                });
                metaBtn.addEventListener('mouseenter', () => {
                    const cur = state.items[normWordKey(tagEl.dataset.word)];
                    if (cur && (cur.preview_url || cur.note)) {
                        showModalHoverPreview(metaBtn, cur);
                    }
                });
                metaBtn.addEventListener('mouseleave', hideModalHoverPreview);
            }

            const hasPreview = Boolean(info?.preview_url);
            const hasNote = Boolean(info?.note);
            metaBtn.innerHTML = '';
            if (hasPreview || hasNote) {
                metaBtn.classList.add('has-data');
                metaBtn.title = '点击编辑预览图与备注';
                if (hasPreview) {
                    const img = document.createElement('img');
                    img.className = 'tw-inline-thumb';
                    img.src = info.preview_url;
                    metaBtn.appendChild(img);
                }
                if (hasNote) {
                    const span = document.createElement('span');
                    span.className = 'tw-inline-note';
                    span.textContent = info.note;
                    metaBtn.appendChild(span);
                }
            } else {
                metaBtn.classList.remove('has-data');
                metaBtn.textContent = '🖼 备注/图';
                metaBtn.title = '为该提示词设置悬浮预览图或文字备注';
            }
        });
    }

    function ensurePresetsBoxShell() {
        let box = section.querySelector('.tw-presets-box');
        if (!box) {
            box = document.createElement('div');
            box.className = 'tw-presets-box';
            box.innerHTML = `
                <div class="tw-presets-header">
                    <span class="tw-presets-title">预设组合（0）</span>
                    <div class="tw-presets-actions">
                        <button type="button" class="tw-cat-btn tw-auto-presets-btn" title="按 [角色基础N + 服装N-1/N-2...] 编号规则一键生成">⚡ 按编号自动生成</button>
                        <button type="button" class="tw-cat-btn primary tw-new-preset-btn">+ 新建组合</button>
                    </div>
                </div>
                <div class="tw-presets-list"></div>
                <div class="tw-preset-editor-host"></div>
            `;
            section.appendChild(box);

            box.querySelector('.tw-auto-presets-btn').addEventListener('click', async () => {
                const generated = buildAutoPresetsClient(state.items, getOrderedWords());
                if (!generated.length) {
                    showToast('请先为提示词设置「角色基础」或「服装」分类及编号', {}, 'warning');
                    return;
                }
                const existingSigs = new Set(state.presets.map((p) => (p.words || []).join('||')));
                let added = 0;
                for (const g of generated) {
                    const sig = g.words.join('||');
                    if (!existingSigs.has(sig)) {
                        state.presets.push(g);
                        existingSigs.add(sig);
                        added++;
                    }
                }
                renderPresetsListOnly();
                await persistProfile(true);
                showToast(added > 0 ? `已按编号自动生成 ${added} 个预设组合` : '已有相同编号组合，无需重复添加', {}, 'success');
            });

            box.querySelector('.tw-new-preset-btn').addEventListener('click', () => {
                openPresetEditor(box.querySelector('.tw-preset-editor-host'), null);
            });
        }
        return box;
    }

    function renderPresetsListOnly() {
        const box = ensurePresetsBoxShell();
        const titleEl = box.querySelector('.tw-presets-title');
        const listEl = box.querySelector('.tw-presets-list');
        if (titleEl) titleEl.textContent = `预设组合（${state.presets.length}）`;
        if (!listEl) return;

        listEl.innerHTML = state.presets.length === 0
            ? `<div style="font-size:11.5px;color:#94a3b8;">暂未创建组合预设。可先给上方提示词标记「角色基础 1」「服装 1-1 / 1-2」，再点「按编号自动生成」或「新建组合」。</div>`
            : state.presets.map((p) => {
                const combined = (p.words || []).join(', ');
                const hasImg = Boolean(p.preview_url);
                return `
                <div class="tw-preset-card" data-preset-id="${escapeHtml(p.id)}">
                    <button type="button" class="tw-preset-thumb-btn ${hasImg ? 'has-img' : ''}" title="${hasImg ? '点击更换/清除该预设的预览图' : '点击为该预设设置预览图'}">
                        ${hasImg ? `<img src="${escapeHtml(p.preview_url)}" alt="preset" />` : '🖼'}
                    </button>
                    <div class="tw-preset-info" title="点击复制组合提示词：\n${escapeHtml(combined)}">
                        <div class="tw-preset-name">
                            <span>${escapeHtml(p.name)}</span>
                            <span style="font-size:10.5px;font-weight:500;color:#a5b4fc;background:rgba(124,108,255,0.18);padding:1px 6px;border-radius:999px;">${(p.words || []).length} 项</span>
                        </div>
                        <div class="tw-preset-preview">${escapeHtml(p.note ? `[${p.note}] ${combined}` : combined)}</div>
                    </div>
                    <div style="display:flex;gap:4px;">
                        <button type="button" class="tw-cat-btn tw-preset-copy-btn" title="复制组合提示词">复制</button>
                        <button type="button" class="tw-cat-btn tw-preset-edit-btn" title="编辑组合与预览图">编辑</button>
                        <button type="button" class="tw-cat-btn danger tw-preset-del-btn" title="删除组合">删</button>
                    </div>
                </div>`;
            }).join('');

        listEl.querySelectorAll('.tw-preset-card').forEach((card) => {
            const id = card.dataset.presetId;
            if (!id) return;

            const getLivePreset = () => state.presets.find((p) => p.id === id);

            const doCopy = () => {
                const live = getLivePreset();
                if (live) copyToClipboard((live.words || []).join(', '), `已复制预设「${live.name}」`);
            };
            const thumbBtn = card.querySelector('.tw-preset-thumb-btn');
            thumbBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                openPresetPreviewPopover(thumbBtn, id);
            });
            thumbBtn.addEventListener('mouseenter', () => {
                const live = getLivePreset();
                if (live && (live.preview_url || live.note)) {
                    showModalHoverPreview(thumbBtn, { preview_url: live.preview_url, note: live.note || live.name });
                }
            });
            thumbBtn.addEventListener('mouseleave', hideModalHoverPreview);
            card.querySelector('.tw-preset-info').addEventListener('click', doCopy);
            card.querySelector('.tw-preset-copy-btn').addEventListener('click', doCopy);
            card.querySelector('.tw-preset-edit-btn').addEventListener('click', () => {
                openPresetEditor(box.querySelector('.tw-preset-editor-host'), id);
            });
            card.querySelector('.tw-preset-del-btn').addEventListener('click', async () => {
                detachEditorPasteHandler();
                state.presets = state.presets.filter((p) => p.id !== id);
                renderPresetsSection();
                await persistProfile(true);
            });
        });
    }

    function renderPresetsSection() {
        const box = ensurePresetsBoxShell();
        renderPresetsListOnly();
        const host = box.querySelector('.tw-preset-editor-host');
        if (host) {
            detachEditorPasteHandler();
            host.innerHTML = '';
        }
    }

    function openPresetPreviewPopover(anchorEl, presetId) {
        closePopover();
        hideModalHoverPreview();

        const initPreset = state.presets.find((p) => p.id === presetId);
        if (!initPreset) return;

        let previewUrlVal = initPreset.preview_url || '';
        let noteVal = initPreset.note || '';
        let showExamplePicker = false;
        let editingCategories = false;
        let uploading = false;
        let saveDebounceTimer = null;
        let statusText = '自动保存已开启';
        let isSavingNow = false;

        const pop = document.createElement('div');
        pop.className = 'tw-cat-popover';
        pop.addEventListener('click', (e) => e.stopPropagation());

        const updateStatusEl = () => {
            const st = pop.querySelector('.tw-autosave-status');
            if (!st) return;
            st.textContent = statusText;
            st.classList.toggle('is-saving', isSavingNow);
        };

        const commitAndAutoSave = async (immediate = true) => {
            if (saveDebounceTimer) {
                clearTimeout(saveDebounceTimer);
                saveDebounceTimer = null;
            }
            const doSave = async () => {
                const target = state.presets.find((p) => p.id === presetId);
                if (!target) return;
                const finalPreview = (previewUrlVal || '').trim();
                const finalNote = (noteVal || '').trim();
                if (finalPreview) target.preview_url = finalPreview;
                else delete target.preview_url;
                if (finalNote) target.note = finalNote;
                else delete target.note;

                renderPresetsListOnly();

                isSavingNow = true;
                statusText = '保存中...';
                updateStatusEl();
                await persistProfile(true);
                isSavingNow = false;
                statusText = '✓ 已自动保存';
                updateStatusEl();
            };

            if (immediate) {
                await doSave();
            } else {
                isSavingNow = true;
                statusText = '输入中...';
                updateStatusEl();
                saveDebounceTimer = setTimeout(() => {
                    saveDebounceTimer = null;
                    doSave();
                }, 260);
            }
        };

        const flushAndClose = () => {
            if (saveDebounceTimer) {
                clearTimeout(saveDebounceTimer);
                saveDebounceTimer = null;
                commitAndAutoSave(true);
            }
            closePopover();
        };

        const positionPopover = () => {
            const rect = anchorEl.getBoundingClientRect();
            const popRect = pop.getBoundingClientRect();
            const w = popRect.width || 365;
            const h = popRect.height || 260;
            let left = Math.min(window.innerWidth - w - 10, Math.max(10, rect.left));
            let top = rect.bottom + 6 + h > window.innerHeight
                ? Math.max(10, window.innerHeight - h - 10)
                : rect.bottom + 6;
            pop.style.left = `${left}px`;
            pop.style.top = `${top}px`;
        };

        const handleFileUpload = async (file) => {
            if (!file || !file.type?.startsWith('image/')) {
                showToast('请选择有效的图片文件', {}, 'warning');
                return;
            }
            uploading = true;
            renderPop();
            try {
                previewUrlVal = await uploadPreviewFile(file);
                showExamplePicker = false;
                await commitAndAutoSave(true);
            } catch (err) {
                showToast(err.message || '预览图上传失败', {}, 'error');
            } finally {
                uploading = false;
                renderPop();
            }
        };

        const renderPop = () => {
            const livePreset = state.presets.find((p) => p.id === presetId) || initPreset;
            const exampleUrls = showExamplePicker ? collectModalExampleImageUrls() : [];
            pop.innerHTML = `
                <div class="tw-pop-head">
                    <h4>预设预览图与备注：${escapeHtml(livePreset.name)}</h4>
                </div>
                <div class="tw-section-label">
                    <span>预览图（支持上传 / 拖入 / Ctrl+V 粘贴截图）</span>
                </div>
                <div class="tw-preview-panel">
                    <div class="tw-preview-box" title="点击上传预览图">
                        ${uploading
                            ? `<span>上传中...</span>`
                            : previewUrlVal
                                ? `<img src="${escapeHtml(previewUrlVal)}" alt="preview" />`
                                : `<span>点击/拖入<br/>或 Ctrl+V</span>`}
                    </div>
                    <div class="tw-preview-controls">
                        <input type="file" class="tw-file-input" accept="image/*" style="display:none;" />
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                            <button type="button" class="tw-cat-btn sm tw-upload-btn">📁 上传图片</button>
                            <button type="button" class="tw-cat-btn sm tw-pick-example-btn">🖼️ 从示例图选取</button>
                        </div>
                        <div style="display:flex;gap:5px;align-items:center;">
                            <input type="text" class="tw-cat-input tw-preview-url-input" style="font-size:11px;padding:4px 7px;" value="${escapeHtml(previewUrlVal)}" placeholder="或粘贴图片链接 URL..." />
                            ${previewUrlVal ? `<button type="button" class="tw-cat-btn sm danger tw-clear-img-btn">清图</button>` : ''}
                        </div>
                    </div>
                </div>
                ${showExamplePicker ? `
                    <div class="tw-example-picker">
                        ${exampleUrls.length
                            ? exampleUrls.map((u) => `<img class="tw-example-pick-img" src="${escapeHtml(u)}" data-url="${escapeHtml(u)}" title="点击选为该预设的预览图" />`).join('')
                            : `<div style="font-size:11px;color:#94a3b8;">当前页面未检测到示例图，请先展开下方「显示示例」或直接上传/粘贴图片。</div>`}
                    </div>
                ` : ''}
                <div class="tw-section-label">
                    <span>悬浮备注（可选）</span>
                </div>
                <div class="tw-cat-row">
                    <input type="text" class="tw-cat-input tw-note-input" value="${escapeHtml(noteVal)}" placeholder="例如：默认套装 / 夏日泳装（留空自动回退触发词备注）" />
                </div>
                <div class="tw-cat-row" style="justify-content:flex-end;margin-bottom:0;margin-top:4px;">
                    <span class="tw-autosave-status ${isSavingNow ? 'is-saving' : ''}">${escapeHtml(statusText)}</span>
                    <button type="button" class="tw-cat-btn primary tw-done-btn">完成</button>
                </div>
            `;

            const urlInput = pop.querySelector('.tw-preview-url-input');
            urlInput.addEventListener('change', async () => {
                previewUrlVal = (urlInput.value || '').trim();
                renderPop();
                await commitAndAutoSave(true);
            });
            urlInput.addEventListener('input', () => {
                previewUrlVal = (urlInput.value || '').trim();
                commitAndAutoSave(false);
            });

            const noteInput = pop.querySelector('.tw-note-input');
            noteInput.addEventListener('input', () => {
                noteVal = noteInput.value;
                commitAndAutoSave(false);
            });

            const fileInput = pop.querySelector('.tw-file-input');
            pop.querySelector('.tw-upload-btn').addEventListener('click', () => fileInput.click());
            pop.querySelector('.tw-preview-box').addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', () => {
                const f = fileInput.files?.[0];
                if (f) handleFileUpload(f);
            });

            const previewPanel = pop.querySelector('.tw-preview-panel');
            previewPanel.addEventListener('dragover', (ev) => { ev.preventDefault(); previewPanel.classList.add('drag-over'); });
            previewPanel.addEventListener('dragleave', () => previewPanel.classList.remove('drag-over'));
            previewPanel.addEventListener('drop', (ev) => {
                ev.preventDefault();
                previewPanel.classList.remove('drag-over');
                const f = ev.dataTransfer?.files?.[0];
                if (f) handleFileUpload(f);
            });

            pop.querySelector('.tw-pick-example-btn').addEventListener('click', () => {
                showExamplePicker = !showExamplePicker;
                renderPop();
            });
            pop.querySelectorAll('.tw-example-pick-img').forEach((img) => {
                img.addEventListener('click', async () => {
                    previewUrlVal = img.dataset.url || img.src;
                    showExamplePicker = false;
                    renderPop();
                    await commitAndAutoSave(true);
                });
            });

            const clearImgBtn = pop.querySelector('.tw-clear-img-btn');
            if (clearImgBtn) {
                clearImgBtn.addEventListener('click', async () => {
                    previewUrlVal = '';
                    renderPop();
                    await commitAndAutoSave(true);
                });
            }

            pop.querySelector('.tw-done-btn').addEventListener('click', flushAndClose);

            requestAnimationFrame(positionPopover);
        };

        activePasteHandler = (ev) => {
            if (!activePopover) return;
            const items = ev.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type && item.type.startsWith('image/')) {
                    const f = item.getAsFile();
                    if (f) {
                        ev.preventDefault();
                        handleFileUpload(f);
                        break;
                    }
                }
            }
        };
        document.addEventListener('paste', activePasteHandler);

        document.body.appendChild(pop);
        activePopover = pop;
        renderPop();

        const outsideHandler = (ev) => {
            if (activePopover && !activePopover.contains(ev.target) && ev.target !== anchorEl) {
                flushAndClose();
                document.removeEventListener('mousedown', outsideHandler, true);
            }
        };
        setTimeout(() => document.addEventListener('mousedown', outsideHandler, true), 0);
    }

    function openPresetEditor(host, existingPresetId) {
        detachEditorPasteHandler();
        let activePresetId = existingPresetId || null;
        const initPreset = activePresetId ? state.presets.find((p) => p.id === activePresetId) : null;
        const orderedWords = getOrderedWords();
        const selectedSet = new Set(initPreset?.words || []);
        let nameVal = initPreset?.name || '';
        let previewUrlVal = initPreset?.preview_url || '';
        let noteVal = initPreset?.note || '';
        let showExamplePicker = false;
        let editingCategories = false;
        let uploading = false;
        let saveDebounceTimer = null;
        let statusText = activePresetId ? '修改即自动保存' : '勾选提示词后自动创建并保存';
        let isSavingNow = false;

        const updateStatusEl = () => {
            const st = host.querySelector('.tw-autosave-status');
            if (!st) return;
            st.textContent = statusText;
            st.classList.toggle('is-saving', isSavingNow);
        };

        const commitEditorAutoSave = async (immediate = true) => {
            if (saveDebounceTimer) {
                clearTimeout(saveDebounceTimer);
                saveDebounceTimer = null;
            }
            const doSave = async () => {
                const chosen = orderedWords.filter((w) => selectedSet.has(w));
                if (!chosen.length) {
                    statusText = '请至少勾选一条提示词';
                    isSavingNow = false;
                    updateStatusEl();
                    return;
                }
                let finalName = (nameVal || '').trim();
                if (!finalName) {
                    const autoParts = chosen
                        .map((w) => state.items[w] ? `${state.items[w].category || ''}${state.items[w].code || ''}` : '')
                        .filter(Boolean);
                    finalName = autoParts.length ? autoParts.join(' + ') : `自定义组合 ${state.presets.length + 1}`;
                }
                const finalPreview = (previewUrlVal || '').trim();
                const finalNote = (noteVal || '').trim();

                let target = activePresetId ? state.presets.find((p) => p.id === activePresetId) : null;
                if (target) {
                    target.name = finalName;
                    target.words = chosen;
                    if (finalPreview) target.preview_url = finalPreview;
                    else delete target.preview_url;
                    if (finalNote) target.note = finalNote;
                    else delete target.note;
                } else {
                    activePresetId = `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    const newPreset = { id: activePresetId, name: finalName, words: chosen };
                    if (finalPreview) newPreset.preview_url = finalPreview;
                    if (finalNote) newPreset.note = finalNote;
                    state.presets.push(newPreset);
                }

                // Refresh ONLY the preset cards list above without disturbing the open editor inputs!
                renderPresetsListOnly();

                isSavingNow = true;
                statusText = '保存中...';
                updateStatusEl();
                await persistProfile(true);
                isSavingNow = false;
                statusText = '✓ 已自动保存';
                updateStatusEl();
            };

            if (immediate) {
                await doSave();
            } else {
                isSavingNow = true;
                statusText = '输入中...';
                updateStatusEl();
                saveDebounceTimer = setTimeout(() => {
                    saveDebounceTimer = null;
                    doSave();
                }, 260);
            }
        };

        const handleFileUpload = async (file) => {
            if (!file || !file.type?.startsWith('image/')) {
                showToast('请选择有效的图片文件', {}, 'warning');
                return;
            }
            uploading = true;
            renderEditor();
            try {
                previewUrlVal = await uploadPreviewFile(file);
                showExamplePicker = false;
                await commitEditorAutoSave(true);
            } catch (err) {
                showToast(err.message || '预览图上传失败', {}, 'error');
            } finally {
                uploading = false;
                renderEditor();
            }
        };

        activeEditorPasteHandler = (ev) => {
            if (!document.body.contains(host) || !host.querySelector('.tw-preset-editor') || activePopover) return;
            const items = ev.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type && item.type.startsWith('image/')) {
                    const f = item.getAsFile();
                    if (f) {
                        ev.preventDefault();
                        handleFileUpload(f);
                        break;
                    }
                }
            }
        };
        document.addEventListener('paste', activeEditorPasteHandler);

        const renderEditor = () => {
            const exampleUrls = showExamplePicker ? collectModalExampleImageUrls() : [];
            host.innerHTML = `
                <div class="tw-preset-editor">
                    <div class="tw-cat-row">
                        <input type="text" class="tw-cat-input tw-pe-name" value="${escapeHtml(nameVal)}" placeholder="组合名称（留空自动按所选分类编号命名）" />
                    </div>
                    <div class="tw-cat-row">
                        <input type="text" class="tw-cat-input tw-pe-note" value="${escapeHtml(noteVal)}" placeholder="预设悬浮备注（可选）" />
                    </div>
                    <div class="tw-preview-panel tw-pe-dropzone" style="margin-bottom:8px;">
                        <div class="tw-preview-box tw-pe-preview-box" style="width:68px;height:68px;" title="点击上传预设预览图">
                            ${uploading
                                ? `<span>上传中...</span>`
                                : previewUrlVal
                                    ? `<img src="${escapeHtml(previewUrlVal)}" alt="preview" />`
                                    : `<span>预设图<br/>点击/拖入<br/>或 Ctrl+V</span>`}
                        </div>
                        <div class="tw-preview-controls">
                            <input type="file" class="tw-pe-file-input" accept="image/*" style="display:none;" />
                            <div style="display:flex;gap:5px;flex-wrap:wrap;">
                                <button type="button" class="tw-cat-btn sm tw-pe-upload-btn">📁 上传预览图</button>
                                <button type="button" class="tw-cat-btn sm tw-pe-example-btn">🖼️ 从示例图选取</button>
                                ${previewUrlVal ? `<button type="button" class="tw-cat-btn sm danger tw-pe-clear-img">清图</button>` : ''}
                            </div>
                            <input type="text" class="tw-cat-input tw-pe-url" style="font-size:11px;padding:4px 7px;" value="${escapeHtml(previewUrlVal)}" placeholder="或粘贴图片链接 URL..." />
                        </div>
                    </div>
                    ${showExamplePicker ? `
                        <div class="tw-example-picker">
                            ${exampleUrls.length
                                ? exampleUrls.map((u) => `<img class="tw-example-pick-img" src="${escapeHtml(u)}" data-url="${escapeHtml(u)}" title="点击选为该预设的预览图" />`).join('')
                                : `<div style="font-size:11px;color:#94a3b8;">当前页面未检测到示例图，请先展开下方「显示示例」或直接上传/粘贴图片。</div>`}
                        </div>
                    ` : ''}
                    <div class="tw-preset-check-list">
                        ${orderedWords.map((w, i) => {
                            const info = state.items[w];
                            const col = info ? (info.color || getCategoryColor(info.category)) : '#64748b';
                            const badgeText = info && (info.category || info.code)
                                ? `${info.category || ''}${info.code ? ' ' + info.code : ''}`.trim()
                                : '未分类';
                            const displayDesc = info?.note ? `[${info.note}] ${w}` : w;
                            const checked = selectedSet.has(w) ? 'checked' : '';
                            return `
                            <label class="tw-preset-check-item">
                                <input type="checkbox" data-idx="${i}" ${checked} />
                                <span style="padding:1px 6px;border-radius:999px;font-size:10.5px;background:${col}33;border:1px solid ${col}88;white-space:nowrap;flex-shrink:0;">${escapeHtml(badgeText)}</span>
                                <span class="tw-preset-check-text" title="${escapeHtml(w)}">${escapeHtml(displayDesc)}</span>
                            </label>`;
                        }).join('')}
                    </div>
                    <div class="tw-cat-row" style="justify-content:flex-end;margin-bottom:0;">
                        <span class="tw-autosave-status ${isSavingNow ? 'is-saving' : ''}">${escapeHtml(statusText)}</span>
                        <button type="button" class="tw-cat-btn primary tw-pe-done">完成</button>
                    </div>
                </div>
            `;

            const peName = host.querySelector('.tw-pe-name');
            const peNote = host.querySelector('.tw-pe-note');
            const peUrl = host.querySelector('.tw-pe-url');
            peName.addEventListener('input', () => { nameVal = peName.value; commitEditorAutoSave(false); });
            peNote.addEventListener('input', () => { noteVal = peNote.value; commitEditorAutoSave(false); });
            peUrl.addEventListener('input', () => { previewUrlVal = (peUrl.value || '').trim(); commitEditorAutoSave(false); });
            peUrl.addEventListener('change', async () => {
                previewUrlVal = (peUrl.value || '').trim();
                renderEditor();
                await commitEditorAutoSave(true);
            });

            host.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
                cb.addEventListener('change', async () => {
                    const w = orderedWords[Number(cb.dataset.idx)];
                    if (!w) return;
                    if (cb.checked) selectedSet.add(w);
                    else selectedSet.delete(w);
                    await commitEditorAutoSave(true);
                });
            });

            const fileInput = host.querySelector('.tw-pe-file-input');
            host.querySelector('.tw-pe-upload-btn').addEventListener('click', () => fileInput.click());
            host.querySelector('.tw-pe-preview-box').addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', () => {
                const f = fileInput.files?.[0];
                if (f) handleFileUpload(f);
            });

            const dropZone = host.querySelector('.tw-pe-dropzone');
            dropZone.addEventListener('dragover', (ev) => { ev.preventDefault(); dropZone.classList.add('drag-over'); });
            dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
            dropZone.addEventListener('drop', (ev) => {
                ev.preventDefault();
                dropZone.classList.remove('drag-over');
                const f = ev.dataTransfer?.files?.[0];
                if (f) handleFileUpload(f);
            });

            host.querySelector('.tw-pe-example-btn').addEventListener('click', () => {
                showExamplePicker = !showExamplePicker;
                renderEditor();
            });
            host.querySelectorAll('.tw-example-pick-img').forEach((img) => {
                img.addEventListener('click', async () => {
                    previewUrlVal = img.dataset.url || img.src;
                    showExamplePicker = false;
                    renderEditor();
                    await commitEditorAutoSave(true);
                });
            });
            const clearImgBtn = host.querySelector('.tw-pe-clear-img');
            if (clearImgBtn) {
                clearImgBtn.addEventListener('click', async () => {
                    previewUrlVal = '';
                    renderEditor();
                    await commitEditorAutoSave(true);
                });
            }

            host.querySelector('.tw-pe-done').addEventListener('click', async () => {
                if (saveDebounceTimer) {
                    clearTimeout(saveDebounceTimer);
                    saveDebounceTimer = null;
                    await commitEditorAutoSave(true);
                }
                detachEditorPasteHandler();
                host.innerHTML = '';
            });
        };

        renderEditor();
    }

    renderBatchBar();
    renderAllBadges();
    renderPresetsSection();

    const tagsContainer = section.querySelector('.trigger-words-tags');
    if (tagsContainer && !tagsContainer._twProfileObs) {
        const obs = new MutationObserver(() => {
            renderBatchBar();
            renderAllBadges();
        });
        obs.observe(tagsContainer, { childList: true });
        tagsContainer._twProfileObs = obs;
    }
}
