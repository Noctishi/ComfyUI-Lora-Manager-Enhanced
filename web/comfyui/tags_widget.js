import { app } from "../../scripts/app.js";
import { forwardMiddleMouseToCanvas, forwardWheelToCanvas } from "./utils.js";
import { copyToClipboard } from "./loras_widget_utils.js";
import { ensureLmStyles } from "./lm_styles_loader.js";

const MIN_HEIGHT = 150;
const GROUP_EDITOR_ID = "lm-trigger-group-editor";

function isGroupTag(tagData) {
  return Array.isArray(tagData?.items);
}

function cloneTagData(tagData) {
  if (!isGroupTag(tagData)) {
    return { ...tagData };
  }

  return {
    ...tagData,
    items: tagData.items.map((item) => ({ ...item })),
  };
}

function getGroupState(tagData) {
  const items = Array.isArray(tagData?.items) ? tagData.items : [];
  const hasChildren = items.length > 0;
  const activeChildren = items.filter((item) => item.active).length;
  const highlightedChildren = items.some((item) => item.highlighted);

  return {
    hasChildren,
    activeChildren,
    totalChildren: items.length,
    hasInactiveChildren: hasChildren && activeChildren < items.length,
    highlighted: Boolean(tagData?.highlighted) || highlightedChildren,
  };
}

function splitTopLevelCommas(text) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  const parts = [];
  let current = "";
  let depth = 0;

  for (const char of text) {
    if (char === "(") {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ")") {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }
    if (char === "," && depth === 0) {
      const trimmed = current.trim();
      if (trimmed) {
        parts.push(trimmed);
      }
      current = "";
      continue;
    }
    current += char;
  }

  const trimmed = current.trim();
  if (trimmed) {
    parts.push(trimmed);
  }

  return parts;
}

function createStrengthBadge() {
  const badge = document.createElement("span");
  badge.className = "comfy-tag-strength";
  Object.assign(badge.style, {
    fontSize: "11px",
    fontWeight: "600",
    padding: "1px 6px",
    borderRadius: "999px",
    letterSpacing: "0.2px",
    lineHeight: "normal",
    minWidth: "34px",
    textAlign: "center",
    pointerEvents: "none",
    opacity: "0",
    visibility: "hidden",
    transition: "opacity 0.2s ease",
  });
  return badge;
}

function formatStrengthValue(value) {
  if (value === undefined || value === null) {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }
  return num.toFixed(2);
}

function updateStrengthDisplay(tagEl, strength, baseText, showStrengthInfo, suppressTitle = false) {
  if (!showStrengthInfo) {
    if (suppressTitle) tagEl.removeAttribute("title");
    else tagEl.title = baseText;
    return;
  }
  const badge = tagEl.querySelector(".comfy-tag-strength");
  if (!badge) {
    if (suppressTitle) tagEl.removeAttribute("title");
    else tagEl.title = baseText;
    return;
  }
  const displayValue = strength === undefined || strength === null ? 1 : strength;
  const formatted = formatStrengthValue(displayValue);
  if (formatted !== null) {
    badge.textContent = formatted;
    badge.style.opacity = "1";
    badge.style.visibility = "visible";
    if (suppressTitle) tagEl.removeAttribute("title");
    else tagEl.title = `${baseText} (${formatted})`;
  } else {
    badge.textContent = "";
    badge.style.opacity = "0";
    badge.style.visibility = "hidden";
    if (suppressTitle) tagEl.removeAttribute("title");
    else tagEl.title = baseText;
  }
}

let sharedHoverCard = null;
function hideTriggerHoverCard() {
  if (sharedHoverCard) {
    sharedHoverCard.style.display = "none";
  }
}

function positionTriggerHoverCard(card, clientX, clientY, anchorEl) {
  const vw = window.innerWidth || 1200;
  const vh = window.innerHeight || 800;
  const rect = card.getBoundingClientRect();
  const anchorRect = anchorEl?.getBoundingClientRect?.();
  const w = rect.width || 240;
  const h = rect.height || 180;

  let left = (Number.isFinite(clientX) ? clientX + 14 : (anchorRect ? anchorRect.left : 20));
  let top = (Number.isFinite(clientY) ? clientY + 14 : (anchorRect ? anchorRect.bottom + 8 : 20));

  if (left + w > vw - 12) {
    left = Math.max(12, (Number.isFinite(clientX) ? clientX - w - 14 : vw - w - 12));
  }
  if (top + h > vh - 12) {
    top = Math.max(12, (anchorRect ? anchorRect.top - h - 8 : vh - h - 12));
  }
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

function showTriggerHoverCard(meta, clientX, clientY, anchorEl) {
  if (!meta || (!meta.preview_url && !meta.note)) {
    hideTriggerHoverCard();
    return;
  }
  if (!sharedHoverCard) {
    sharedHoverCard = document.createElement("div");
    sharedHoverCard.id = "lm-trigger-hover-card";
    Object.assign(sharedHoverCard.style, {
      position: "fixed",
      zIndex: "100080",
      pointerEvents: "none",
      background: "rgba(18, 22, 36, 0.96)",
      border: "1px solid rgba(124, 108, 255, 0.6)",
      borderRadius: "11px",
      padding: "10px",
      boxShadow: "0 14px 36px rgba(0, 0, 0, 0.68)",
      maxWidth: "270px",
      display: "none",
      flexDirection: "column",
      gap: "7px",
      color: "#f8fafc",
      fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    });
    document.body.appendChild(sharedHoverCard);
  }

  sharedHoverCard.innerHTML = "";

  if (meta.category || meta.code) {
    const col = meta.color || "#7c6cff";
    const head = document.createElement("div");
    head.textContent = `${meta.category || ""}${meta.code ? " " + meta.code : ""}`.trim();
    Object.assign(head.style, {
      alignSelf: "flex-start",
      fontSize: "11px",
      fontWeight: "700",
      padding: "2px 8px",
      borderRadius: "999px",
      background: `${col}33`,
      border: `1px solid ${col}aa`,
      color: "#f8fafc",
      lineHeight: "1.25",
    });
    sharedHoverCard.appendChild(head);
  }

  if (meta.preview_url) {
    const img = document.createElement("img");
    img.src = meta.preview_url;
    Object.assign(img.style, {
      maxWidth: "248px",
      maxHeight: "300px",
      width: "auto",
      height: "auto",
      objectFit: "contain",
      borderRadius: "8px",
      display: "block",
      background: "rgba(0,0,0,0.28)",
    });
    img.onload = () => {
      if (sharedHoverCard && sharedHoverCard.style.display !== "none") {
        positionTriggerHoverCard(sharedHoverCard, clientX, clientY, anchorEl);
      }
    };
    sharedHoverCard.appendChild(img);
  }

  if (meta.note) {
    const noteEl = document.createElement("div");
    noteEl.textContent = meta.note;
    Object.assign(noteEl.style, {
      fontSize: "12.5px",
      lineHeight: "1.45",
      color: "#f1f5f9",
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
    });
    sharedHoverCard.appendChild(noteEl);
  }

  sharedHoverCard.style.display = "flex";
  positionTriggerHoverCard(sharedHoverCard, clientX, clientY, anchorEl);
}

function attachTriggerHoverPreview(tagEl, meta) {
  const hasCustom = Boolean(meta && (meta.preview_url || meta.note));
  if (!hasCustom) return false;

  tagEl.removeAttribute("title");
  tagEl.addEventListener("mouseenter", (ev) => {
    showTriggerHoverCard(meta, ev.clientX, ev.clientY, tagEl);
  });
  tagEl.addEventListener("mousemove", (ev) => {
    if (sharedHoverCard && sharedHoverCard.style.display !== "none") {
      positionTriggerHoverCard(sharedHoverCard, ev.clientX, ev.clientY, tagEl);
    }
  });
  tagEl.addEventListener("mouseleave", hideTriggerHoverCard);
  tagEl.addEventListener("mousedown", hideTriggerHoverCard);
  return true;
}

function ensureGroupEditorState(widget) {
  if (!widget._groupEditorState) {
    widget._groupEditorState = {
      openIndex: null,
      anchorEl: null,
      panelEl: null,
      closeHandlersAttached: false,
      outsideClickHandler: null,
      keydownHandler: null,
      trackingFrame: null,
      lastUiScale: null,
      lastAnchorRect: null,
    };
  }
  return widget._groupEditorState;
}

function getCanvasUiScale() {
  const rawScale = Number(app?.canvas?.ds?.scale);
  if (!Number.isFinite(rawScale) || rawScale <= 0) {
    return 1;
  }
  return Math.min(1.35, Math.max(0.85, rawScale));
}

function roundScaled(value, scale) {
  return Math.round(value * scale * 100) / 100;
}

function getEditorMetrics(scale) {
  return {
    panelMinWidth: roundScaled(220, scale),
    panelMaxWidth: roundScaled(360, scale),
    panelMaxHeight: roundScaled(240, scale),
    panelPadding: roundScaled(10, scale),
    panelRadius: roundScaled(10, scale),
    panelGap: roundScaled(8, scale),
    headerGap: roundScaled(2, scale),
    titleFontSize: roundScaled(12, scale),
    subtitleFontSize: roundScaled(11, scale),
    itemsGap: roundScaled(6, scale),
    childTagFontSize: roundScaled(13, scale),
    childTagPaddingY: roundScaled(3, scale),
    childTagPaddingX: roundScaled(10, scale),
    childTagMinHeight: roundScaled(22, scale),
    childTagMaxWidth: roundScaled(200, scale),
    childTagRadius: roundScaled(6, scale),
  };
}

function getRectSnapshot(element) {
  if (!element || !document.body.contains(element)) {
    return null;
  }

  const rect = element.getBoundingClientRect();
  return {
    left: Math.round(rect.left * 100) / 100,
    top: Math.round(rect.top * 100) / 100,
    width: Math.round(rect.width * 100) / 100,
    height: Math.round(rect.height * 100) / 100,
  };
}

function closeGroupEditor(widget) {
  const state = ensureGroupEditorState(widget);
  state.openIndex = null;
  state.anchorEl = null;
  state.lastUiScale = null;
  state.lastAnchorRect = null;
  if (state.panelEl) {
    state.panelEl.remove();
    state.panelEl = null;
  }
  if (state.trackingFrame) {
    cancelAnimationFrame(state.trackingFrame);
    state.trackingFrame = null;
  }
  if (state.closeHandlersAttached) {
    document.removeEventListener("mousedown", state.outsideClickHandler, true);
    document.removeEventListener("keydown", state.keydownHandler, true);
    state.closeHandlersAttached = false;
  }
}

function attachGroupEditorCloseHandlers(widget) {
  const state = ensureGroupEditorState(widget);
  if (state.closeHandlersAttached) {
    return;
  }

  state.outsideClickHandler = (event) => {
    const panel = state.panelEl;
    const anchor = state.anchorEl;
    if (panel?.contains(event.target) || anchor?.contains(event.target)) {
      return;
    }
    closeGroupEditor(widget);
  };

  state.keydownHandler = (event) => {
    if (event.key === "Escape") {
      closeGroupEditor(widget);
    }
  };

  document.addEventListener("mousedown", state.outsideClickHandler, true);
  document.addEventListener("keydown", state.keydownHandler, true);
  state.closeHandlersAttached = true;
}

function updateWidgetValue(widget, updater) {
  const nextValue = updater((widget.value || []).map(cloneTagData));
  widget.value = nextValue;
}

function createTagElement({
  text,
  active,
  highlighted,
  group = false,
  mixed = false,
  styleScale = 1,
  textMaxWidth = null,
}) {
  const tagEl = document.createElement("div");
  tagEl.className = "comfy-tag";

  const baseStyles = {
    padding: `${roundScaled(group ? 5 : 3, styleScale)}px ${roundScaled(group ? 8 : 10, styleScale)}px`,
    borderRadius: `${roundScaled(6, styleScale)}px`,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: `${roundScaled(group ? 12 : 13, styleScale)}px`,
    cursor: "pointer",
    transition: "all 0.2s ease",
    display: "inline-flex",
    alignItems: "center",
    gap: `${roundScaled(6, styleScale)}px`,
    margin: "1px",
    userSelect: "none",
    WebkitUserSelect: "none",
    MozUserSelect: "none",
    msUserSelect: "none",
    minHeight: `${roundScaled(group ? 26 : 22, styleScale)}px`,
    boxSizing: "border-box",
    width: "fit-content",
    maxWidth: `${roundScaled(group ? 260 : 200, styleScale)}px`,
    lineHeight: `${roundScaled(16, styleScale)}px`,
    verticalAlign: "middle",
    textAlign: "center",
  };

  Object.assign(tagEl.style, baseStyles);

  // Colour, border and elevation come from `.comfy-tag[data-*]` rules in
  // lm_styles.css so the chips follow the active ComfyUI theme.
  tagEl.onmouseenter = () => {
    tagEl.style.transform = "translateY(-1px)";
  };

  tagEl.onmouseleave = () => {
    tagEl.style.transform = "translateY(0)";
  };

  tagEl.dataset.active = active ? "true" : "false";
  tagEl.dataset.highlighted = highlighted ? "true" : "false";
  tagEl.dataset.mixed = mixed ? "true" : "false";
  tagEl.dataset.group = group ? "true" : "false";

  if (text) {
    const textSpan = document.createElement("span");
    textSpan.className = "comfy-tag-text";
    textSpan.textContent = text;
    Object.assign(textSpan.style, {
      display: "inline-block",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      minWidth: "0",
      flexGrow: "1",
      maxWidth: textMaxWidth !== null
        ? `${roundScaled(textMaxWidth, styleScale)}px`
        : group
          ? `${roundScaled(170, styleScale)}px`
          : "inherit",
    });
    tagEl.appendChild(textSpan);
  }

  return tagEl;
}

function positionGroupEditor(widget) {
  const state = ensureGroupEditorState(widget);
  if (!state.panelEl || !state.anchorEl || !document.body.contains(state.anchorEl)) {
    closeGroupEditor(widget);
    return;
  }

  const anchorRect = state.anchorEl.getBoundingClientRect();
  const panel = state.panelEl;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const panelRect = panel.getBoundingClientRect();

  let left = anchorRect.left;
  let top = anchorRect.bottom + roundScaled(8, getCanvasUiScale());

  if (left + panelRect.width > viewportWidth - 8) {
    left = Math.max(8, viewportWidth - panelRect.width - 8);
  }

  if (top + panelRect.height > viewportHeight - 8) {
    top = Math.max(8, anchorRect.top - panelRect.height - 8);
  }

  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
  state.lastAnchorRect = getRectSnapshot(state.anchorEl);
}

function startGroupEditorTracking(widget) {
  const state = ensureGroupEditorState(widget);
  if (state.trackingFrame) {
    return;
  }

  const tick = () => {
    state.trackingFrame = null;

    if (state.openIndex === null || !state.anchorEl || !state.panelEl) {
      return;
    }

    const nextScale = getCanvasUiScale();
    const nextRect = getRectSnapshot(state.anchorEl);
    if (!nextRect) {
      closeGroupEditor(widget);
      return;
    }

    const scaleChanged = state.lastUiScale === null || Math.abs(nextScale - state.lastUiScale) > 0.001;
    const rectChanged =
      !state.lastAnchorRect ||
      nextRect.left !== state.lastAnchorRect.left ||
      nextRect.top !== state.lastAnchorRect.top ||
      nextRect.width !== state.lastAnchorRect.width ||
      nextRect.height !== state.lastAnchorRect.height;

    if (scaleChanged) {
      const currentTag = (widget.value || [])[state.openIndex];
      if (!currentTag || !isGroupTag(currentTag)) {
        closeGroupEditor(widget);
        return;
      }
      renderGroupEditor(widget, currentTag, state.openIndex);
    } else if (rectChanged) {
      positionGroupEditor(widget);
    }

    if (state.openIndex !== null && state.anchorEl && state.panelEl) {
      state.trackingFrame = requestAnimationFrame(tick);
    }
  };

  state.trackingFrame = requestAnimationFrame(tick);
}

function renderGroupEditor(widget, tagData, index) {
  const state = ensureGroupEditorState(widget);
  if (state.openIndex !== index || !state.anchorEl) {
    closeGroupEditor(widget);
    return;
  }

  // Preserve the scroll position across re-renders: toggling a child tag
  // rebuilds the whole panel, and a fresh panel would otherwise jump back
  // to the top.
  const previousScrollTop = state.panelEl ? state.panelEl.scrollTop : 0;
  const previousScrollLeft = state.panelEl ? state.panelEl.scrollLeft : 0;

  if (state.panelEl) {
    state.panelEl.remove();
  }

  const uiScale = getCanvasUiScale();
  const metrics = getEditorMetrics(uiScale);

  const panel = document.createElement("div");
  panel.id = GROUP_EDITOR_ID;
  panel.className = "lm-popover lm-trigger-group-editor";
  Object.assign(panel.style, {
    position: "fixed",
    zIndex: "10001",
    minWidth: `${metrics.panelMinWidth}px`,
    maxWidth: `${metrics.panelMaxWidth}px`,
    maxHeight: `${metrics.panelMaxHeight}px`,
    overflowY: "auto",
    padding: `${metrics.panelPadding}px`,
    borderRadius: `${metrics.panelRadius}px`,
    display: "flex",
    flexDirection: "column",
    gap: `${metrics.panelGap}px`,
  });

  const header = document.createElement("div");
  header.className = "lm-trigger-group-editor__header";
  Object.assign(header.style, {
    display: "flex",
    flexDirection: "column",
    gap: `${metrics.headerGap}px`,
    minWidth: "0",
  });

  const title = document.createElement("div");
  title.className = "lm-trigger-group-editor__title";
  title.textContent = tagData.text;
  Object.assign(title.style, {
    fontSize: `${metrics.titleFontSize}px`,
    fontWeight: "600",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });

  const groupState = getGroupState(tagData);
  const subtitle = document.createElement("div");
  subtitle.className = "lm-trigger-group-editor__subtitle";
  subtitle.textContent = `${groupState.activeChildren}/${groupState.totalChildren} active`;
  Object.assign(subtitle.style, {
    fontSize: `${metrics.subtitleFontSize}px`,
  });
  header.appendChild(title);
  header.appendChild(subtitle);
  panel.appendChild(header);

  const itemsWrap = document.createElement("div");
  itemsWrap.className = "lm-trigger-group-editor__items";
  Object.assign(itemsWrap.style, {
    display: "flex",
    flexWrap: "wrap",
    gap: `${metrics.itemsGap}px`,
  });

  tagData.items.forEach((item, itemIndex) => {
    const childEl = createTagElement({
      text: item.text,
      active: item.active,
      highlighted: item.highlighted,
      group: false,
      mixed: false,
      styleScale: uiScale,
      textMaxWidth: metrics.childTagMaxWidth,
    });
    childEl.title = item.text;
    childEl.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      updateWidgetValue(widget, (updatedTags) => {
        updatedTags[index].items[itemIndex].active = !updatedTags[index].items[itemIndex].active;
        return updatedTags;
      });
    });
    itemsWrap.appendChild(childEl);
  });

  if (!tagData.items.length) {
    const emptyHint = document.createElement("div");
    emptyHint.className = "lm-trigger-group-editor__empty";
    emptyHint.textContent = "No tags in this group";
    Object.assign(emptyHint.style, {
      fontSize: `${metrics.titleFontSize}px`,
      opacity: "0.7",
      fontStyle: "italic",
    });
    itemsWrap.appendChild(emptyHint);
  }

  panel.appendChild(itemsWrap);
  document.body.appendChild(panel);

  state.panelEl = panel;
  state.lastUiScale = uiScale;
  state.lastAnchorRect = getRectSnapshot(state.anchorEl);
  attachGroupEditorCloseHandlers(widget);
  positionGroupEditor(widget);
  panel.scrollTop = previousScrollTop;
  panel.scrollLeft = previousScrollLeft;
  startGroupEditorTracking(widget);
}

function openGroupEditor(widget, index, anchorEl) {
  const state = ensureGroupEditorState(widget);
  state.openIndex = index;
  state.anchorEl = anchorEl;
}

function toggleGroupEditor(widget, index, anchorEl) {
  const state = ensureGroupEditorState(widget);
  if (state.openIndex === index && state.panelEl) {
    closeGroupEditor(widget);
    return;
  }
  openGroupEditor(widget, index, anchorEl);
}

function showTagContextMenu(event, tagData, index, widget, anchorEl) {
  event.preventDefault();
  event.stopPropagation();

  closeGroupEditor(widget);

  const existingMenu = document.querySelector('.lm-lora-context-menu');
  if (existingMenu) {
    existingMenu.remove();
  }

  const menu = document.createElement('div');
  menu.className = 'lm-popover lm-lora-context-menu';
  menu.style.left = `${event.clientX}px`;
  menu.style.top = `${event.clientY}px`;

  const copyOption = document.createElement('div');
  copyOption.className = 'lm-lora-menu-item';
  copyOption.innerHTML = `<span class="lm-lora-menu-item-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></span>Copy`;
  copyOption.addEventListener('click', () => {
    menu.remove();
    document.removeEventListener('click', closeMenu);
    copyToClipboard(tagData.text, 'Copied to clipboard');
  });
  menu.appendChild(copyOption);

  if (isGroupTag(tagData) && Array.isArray(tagData.items) && tagData.items.length > 1) {
    const editOption = document.createElement('div');
    editOption.className = 'lm-lora-menu-item';
    editOption.innerHTML = `<span class="lm-lora-menu-item-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></span>Edit Group`;
    editOption.addEventListener('click', () => {
      menu.remove();
      document.removeEventListener('click', closeMenu);
      toggleGroupEditor(widget, index, anchorEl);
      renderGroupEditor(widget, tagData, index);
    });
    menu.appendChild(editOption);
  }

  document.body.appendChild(menu);

  const closeMenu = (e) => {
    if (!menu.contains(e.target)) {
      menu.remove();
      document.removeEventListener('click', closeMenu);
    }
  };
  setTimeout(() => document.addEventListener('click', closeMenu), 0);
}

// Singleton window capture-phase wheel hook: focuses the tags container when a
// wheel event occurs inside it, so that ComfyUI's wheelCapturedByFocusedElement
// recognises this zone and does NOT forward the event to canvas (which would
// trigger zoom and stopPropagation, preventing the strength-adjustment handler).
/** @type {boolean} */
let tagWheelCaptureHookInstalled = false;
function installTagWheelCaptureHook() {
  if (tagWheelCaptureHookInstalled) return;
  tagWheelCaptureHookInstalled = true;

  window.addEventListener(
    "wheel",
    (event) => {
      // Only handle vertical mouse wheel (not pinch-zoom or horizontal swipe)
      if (event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      const target = /** @type {Element} */ (event.target);
      if (!target?.closest) return;
      const targetContainer = target.closest(
        '.comfy-tags-container[data-capture-wheel="true"]'
      );
      if (!targetContainer) return;

      targetContainer.focus({ preventScroll: true });
    },
    { capture: true, passive: true }
  );
}

export function addTagsWidget(node, name, opts, callback, wheelSensitivity = 0.02, options = {}) {
  const container = document.createElement("div");
  container.className = "lm-widget-root comfy-tags-container";

  const { allowStrengthAdjustment = true } = options;

  forwardMiddleMouseToCanvas(container);
  forwardWheelToCanvas(container);

  // Vue render mode: ComfyUI's TransformPane uses a capture-phase wheel handler
  // (TransformPane @wheel.capture) that checks wheelCapturedByFocusedElement.
  // For that check to return true (preventing canvas zoom and allowing our
  // strength-adjustment wheel handler to fire), the container needs both
  // data-capture-wheel AND document.activeElement inside it.
  // We make the container focusable and auto-focus it on wheel events via a
  // window capture-phase hook.
  container.dataset.captureWheel = "true";
  container.tabIndex = -1;

  // Blur on mouseleave to avoid lingering focus side effects.
  container.addEventListener("mouseleave", () => {
    hideTriggerHoverCard();
    if (document.activeElement === container) {
      container.blur();
    }
  });

  // Singleton window capture-phase wheel handler: focuses our container when
  // a wheel event occurs inside it, so that wheelCapturedByFocusedElement
  // recognises this zone and does NOT forward the event to canvas (which would
  // trigger zoom and stopPropagation, preventing our strength handler).
  installTagWheelCaptureHook();

  Object.assign(container.style, {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    padding: "6px",
    borderRadius: "6px",
    width: "100%",
    height: "100%",
    boxSizing: "border-box",
    overflow: "auto",
    alignItems: "flex-start",
    alignContent: "flex-start",
    outline: "none",
  });

  // Set a fixed minimum height so the node has a reasonable starting size.
  // Adding or removing tags does NOT change the node size — the container
  // scrolls when content exceeds the allocated space.
  ensureLmStyles();
  container.style.setProperty("--comfy-widget-min-height", `${MIN_HEIGHT}px`);

  if (typeof LiteGraph !== "undefined" && LiteGraph.vueNodesMode) {
    container.classList.add("lm-vue-node");
  }

  const initialTagsData = opts?.defaultVal || [];

  function lookupWordMeta(widget, rawText) {
    const map = widget?.wordMeta;
    if (!map || typeof map !== "object" || !rawText) return null;
    const trimmed = String(rawText).trim();
    if (map[trimmed]) return map[trimmed];
    const lower = trimmed.toLowerCase();
    for (const [k, v] of Object.entries(map)) {
      if (String(k).trim().toLowerCase() === lower) return v;
    }
    return null;
  }

  function createCategoryBadge(meta) {
    if (!meta || (!meta.category && !meta.code)) return null;
    const badge = document.createElement("span");
    badge.className = "lm-trigger-cat-badge";
    const col = meta.color || "#7c6cff";
    badge.textContent = `${meta.category || ""}${meta.code ? " " + meta.code : ""}`.trim();
    Object.assign(badge.style, {
      fontSize: "10px",
      fontWeight: "700",
      padding: "1px 5px",
      borderRadius: "4px",
      background: `${col}38`,
      border: `1px solid ${col}aa`,
      color: "#f8fafc",
      whiteSpace: "nowrap",
      flexShrink: "0",
      lineHeight: "1.2",
    });
    return badge;
  }

  function renderSimpleTag(tagData, index, widget, showStrengthInfo) {
    const { text, active, highlighted, strength } = tagData;
    const tagEl = createTagElement({
      text,
      active,
      highlighted,
      group: false,
      mixed: false,
    });
    const wordMeta = lookupWordMeta(widget, text);
    const catBadge = createCategoryBadge(wordMeta);
    if (catBadge) {
      tagEl.insertBefore(catBadge, tagEl.firstChild);
      tagEl.style.maxWidth = "270px";
    }

    const hasCustomPreview = attachTriggerHoverPreview(tagEl, wordMeta);

    const strengthBadge = showStrengthInfo ? createStrengthBadge() : null;
    if (strengthBadge) {
      tagEl.appendChild(strengthBadge);
    }
    updateStrengthDisplay(tagEl, strength, text, showStrengthInfo, hasCustomPreview);

    tagEl.addEventListener("click", (e) => {
      e.stopPropagation();
      updateWidgetValue(widget, (updatedTags) => {
        updatedTags[index].active = !updatedTags[index].active;
        return updatedTags;
      });
    });

    tagEl.addEventListener("contextmenu", (e) => {
      showTagContextMenu(e, tagData, index, widget, tagEl);
    });

    if (showStrengthInfo) {
      tagEl.addEventListener("wheel", (e) => {
        e.preventDefault();
        e.stopPropagation();

        updateWidgetValue(widget, (updatedTags) => {
          let currentStrength = updatedTags[index].strength;
          if (currentStrength === undefined || currentStrength === null) {
            currentStrength = 1.0;
          }

          currentStrength += e.deltaY < 0 ? wheelSensitivity : -wheelSensitivity;
          updatedTags[index].strength = Math.max(0, currentStrength);
          return updatedTags;
        });
      });
    }

    return tagEl;
  }

  function renderGroupTag(tagData, index, widget, showStrengthInfo) {
    const groupState = getGroupState(tagData);
    const groupChip = createTagElement({
      text: tagData.text,
      active: tagData.active,
      highlighted: groupState.highlighted,
      group: true,
      mixed: groupState.hasInactiveChildren,
    });
    Object.assign(groupChip.style, {
      maxWidth: "280px",
      paddingRight: "6px",
    });

    const textEl = groupChip.querySelector(".comfy-tag-text");
    if (textEl) {
      textEl.style.maxWidth = "140px";
    }
    const wordMeta = lookupWordMeta(widget, tagData.text);
    const catBadge = createCategoryBadge(wordMeta);
    if (catBadge) {
      groupChip.insertBefore(catBadge, groupChip.firstChild);
      groupChip.style.maxWidth = "340px";
    }
    const hasCustomPreview = attachTriggerHoverPreview(groupChip, wordMeta);

    if (tagData.items.length > 1) {
      const countBadge = document.createElement("span");
      countBadge.className = "lm-trigger-count-badge";
      countBadge.textContent = `${groupState.activeChildren}/${groupState.totalChildren}`;
      Object.assign(countBadge.style, {
        fontSize: "11px",
        padding: "1px 6px",
        borderRadius: "999px",
        flexShrink: "0",
        boxSizing: "border-box",
        minWidth: "42px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: "1",
        fontVariantNumeric: "tabular-nums",
      });
      if (groupState.hasInactiveChildren) {
        countBadge.classList.add("lm-trigger-count-badge--edited");
      }
      groupChip.appendChild(countBadge);
    }

    if (showStrengthInfo) {
      const strengthBadge = createStrengthBadge();
      groupChip.appendChild(strengthBadge);
      updateStrengthDisplay(groupChip, tagData.strength, tagData.text, showStrengthInfo, hasCustomPreview);
    } else if (hasCustomPreview) {
      groupChip.removeAttribute("title");
    } else {
      const activePreview = tagData.items
        .filter((item) => item.active)
        .map((item) => item.text)
        .join(", ");
      groupChip.title = activePreview ? `${tagData.text}\nActive: ${activePreview}` : tagData.text;
    }

    let editButton = null;

    if (tagData.items.length > 1) {
      editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "lm-trigger-group-edit-button";
      editButton.textContent = "⋯";
      Object.assign(editButton.style, {
        border: "none",
        background: "transparent",
        color: "inherit",
        cursor: "pointer",
        fontSize: "14px",
        lineHeight: "1",
        padding: "0 2px",
        marginLeft: "2px",
        opacity: groupState.hasInactiveChildren ? "0.9" : "0.72",
        flexShrink: "0",
      });
      editButton.title = "Edit group tags";

      const openEditor = (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleGroupEditor(widget, index, groupChip);
        renderGroupEditor(widget, tagData, index);
      };

      editButton.addEventListener("click", openEditor);
      groupChip.appendChild(editButton);
    }

    groupChip.addEventListener("contextmenu", (e) => {
      showTagContextMenu(e, tagData, index, widget, groupChip);
    });

    groupChip.addEventListener("click", (e) => {
      e.stopPropagation();
      if (editButton && e.target === editButton) {
        return;
      }
      updateWidgetValue(widget, (updatedTags) => {
        updatedTags[index].active = !updatedTags[index].active;
        return updatedTags;
      });
    });

    if (showStrengthInfo) {
      groupChip.addEventListener("wheel", (e) => {
        if (editButton && e.target === editButton) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();

        updateWidgetValue(widget, (updatedTags) => {
          let currentStrength = updatedTags[index].strength;
          if (currentStrength === undefined || currentStrength === null) {
            currentStrength = 1.0;
          }

          currentStrength += e.deltaY < 0 ? wheelSensitivity : -wheelSensitivity;
          updatedTags[index].strength = Math.max(0, currentStrength);
          return updatedTags;
        });
      });
    }

    return groupChip;
  }

  const renderTags = (tagsData, widget) => {
    hideTriggerHoverCard();
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const existingMenu = document.querySelector('.lm-lora-context-menu');
    if (existingMenu) {
      existingMenu.remove();
    }

    const normalizedTags = Array.isArray(tagsData) ? tagsData : [];
    const showStrengthInfo = widget.allowStrengthAdjustment ?? allowStrengthAdjustment;
    const groupAnchors = new Map();

    if (normalizedTags.length === 0) {
      closeGroupEditor(widget);
      const emptyMessage = document.createElement("div");
      emptyMessage.className = "lm-tags-empty";
      emptyMessage.textContent = "No trigger words detected";
      container.appendChild(emptyMessage);
      return;
    }

    // Render top Preset Combination section (sized generously to match category tag blocks below)
    const presets = Array.isArray(widget.presets) ? widget.presets : [];
    if (presets.length > 0) {
      const presetSection = document.createElement("div");
      presetSection.className = "lm-trigger-preset-bar";
      Object.assign(presetSection.style, {
        flexBasis: "100%",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        paddingBottom: "8px",
        marginBottom: "6px",
        borderBottom: "1px solid rgba(255,255,255,0.12)",
      });

      const presetHeader = document.createElement("div");
      Object.assign(presetHeader.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        paddingLeft: "2px",
      });

      const titleSpan = document.createElement("span");
      titleSpan.textContent = `预设组合 (${presets.length})`;
      Object.assign(titleSpan.style, {
        fontSize: "12px",
        fontWeight: "700",
        color: "#c4b5fd",
        letterSpacing: "0.3px",
      });
      presetHeader.appendChild(titleSpan);

      const quickActions = document.createElement("div");
      Object.assign(quickActions.style, {
        display: "flex",
        alignItems: "center",
        gap: "5px",
      });

      const makeToggleAllBtn = (lbl, val) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = lbl;
        Object.assign(b.style, {
          fontSize: "11px",
          padding: "2px 8px",
          borderRadius: "6px",
          cursor: "pointer",
          border: "1px solid rgba(255,255,255,0.16)",
          background: "rgba(255,255,255,0.04)",
          color: "#cbd5e1",
        });
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          updateWidgetValue(widget, (tags) => tags.map((t) => ({ ...t, active: val })));
        });
        return b;
      };
      quickActions.appendChild(makeToggleAllBtn("全开", true));
      quickActions.appendChild(makeToggleAllBtn("全关", false));
      presetHeader.appendChild(quickActions);
      presetSection.appendChild(presetHeader);

      const presetGrid = document.createElement("div");
      Object.assign(presetGrid.style, {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "6px",
        maxHeight: "170px",
        overflowY: "auto",
        padding: "1px 0",
      });

      const activeKeySet = new Set(
        normalizedTags
          .filter((t) => t.active)
          .map((t) => String(t.text || "").trim().toLowerCase())
      );

      presets.forEach((preset) => {
        const pWords = Array.isArray(preset.words) ? preset.words : [];
        const pSet = new Set(pWords.map((w) => String(w || "").trim().toLowerCase()).filter(Boolean));
        const pTokenSet = new Set();
        pWords.forEach((w) => {
          splitTopLevelCommas(String(w || "")).forEach((tok) => {
            const k = tok.trim().toLowerCase();
            if (k) pTokenSet.add(k);
          });
        });
        const exactGroupMatch =
          pSet.size > 0 && pSet.size === activeKeySet.size && [...pSet].every((k) => activeKeySet.has(k));
        const exactTokenMatch =
          pTokenSet.size > 0 && pTokenSet.size === activeKeySet.size && [...pTokenSet].every((k) => activeKeySet.has(k));
        const isMatched = exactGroupMatch || exactTokenMatch;

        const pBtn = document.createElement("button");
        pBtn.type = "button";
        Object.assign(pBtn.style, {
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "12.5px",
          fontWeight: isMatched ? "700" : "500",
          padding: "5px 12px",
          minHeight: "28px",
          borderRadius: "7px",
          cursor: "pointer",
          border: isMatched ? "1px solid #8b7cff" : "1px solid rgba(255,255,255,0.18)",
          background: isMatched ? "rgba(124,108,255,0.42)" : "rgba(255,255,255,0.08)",
          color: isMatched ? "#ffffff" : "#e2e8f0",
          lineHeight: "1.3",
          transition: "transform 0.15s ease, background 0.15s ease, border-color 0.15s ease",
          boxSizing: "border-box",
        });

        // Prioritize preset's own preview_url / note; otherwise fall back to its outfit/word preview & notes
        const wordMetas = pWords.map((w) => lookupWordMeta(widget, w)).filter(Boolean);
        const fallbackPreviewMeta =
          wordMetas.find((m) => m.preview_url && (m.category?.includes("服装") || m.category?.includes("套装"))) ||
          wordMetas.find((m) => m.preview_url) ||
          null;
        const resolvedPreviewUrl = (preset.preview_url || "").trim() || fallbackPreviewMeta?.preview_url || "";
        const resolvedNote = (preset.note || "").trim() || wordMetas.map((m) => m.note).filter(Boolean).join(" / ");

        if (resolvedPreviewUrl) {
          const miniImg = document.createElement("img");
          miniImg.src = resolvedPreviewUrl;
          Object.assign(miniImg.style, {
            width: "18px",
            height: "18px",
            borderRadius: "4px",
            objectFit: "cover",
            flexShrink: "0",
            border: "1px solid rgba(255,255,255,0.3)",
          });
          pBtn.appendChild(miniImg);
        }
        const labelSpan = document.createElement("span");
        labelSpan.textContent = preset.name || "预设";
        pBtn.appendChild(labelSpan);

        if (resolvedPreviewUrl || resolvedNote) {
          attachTriggerHoverPreview(pBtn, {
            category: preset.name || "预设组合",
            code: "",
            color: "#7c6cff",
            preview_url: resolvedPreviewUrl,
            note: resolvedNote,
          });
        } else {
          pBtn.title = pWords.join(", ");
        }

        pBtn.addEventListener("mouseenter", () => { pBtn.style.transform = "translateY(-1px)"; });
        pBtn.addEventListener("mouseleave", () => { pBtn.style.transform = "translateY(0)"; });
        pBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          hideTriggerHoverCard();
          if (isMatched) {
            // Clicking an already-selected preset toggles it OFF
            if (typeof node.applyTriggerPresetWords === "function") {
              node.applyTriggerPresetWords([]);
            } else {
              updateWidgetValue(widget, (tags) => tags.map((t) => ({ ...t, active: false })));
            }
            return;
          }
          if (typeof node.applyTriggerPresetWords === "function") {
            node.applyTriggerPresetWords(pWords);
          } else {
            updateWidgetValue(widget, (tags) =>
              tags.map((t) => {
                const k = String(t.text || "").trim().toLowerCase();
                return { ...t, active: pSet.has(k) || pTokenSet.has(k) };
              })
            );
          }
        });
        presetGrid.appendChild(pBtn);
      });

      presetSection.appendChild(presetGrid);
      container.appendChild(presetSection);
    }

    // Group tags cleanly by category if any category metadata is present
    const hasCategories = normalizedTags.some((t) => Boolean(lookupWordMeta(widget, t.text)?.category));
    if (!hasCategories) {
      normalizedTags.forEach((tagData, index) => {
        const tagEl = isGroupTag(tagData)
          ? renderGroupTag(tagData, index, widget, showStrengthInfo)
          : renderSimpleTag(tagData, index, widget, showStrengthInfo);
        container.appendChild(tagEl);
        if (isGroupTag(tagData)) {
          groupAnchors.set(index, tagEl);
        }
      });
    } else {
      const catPriority = (cat) => {
        if (!cat || cat === "未分类") return 999;
        if (cat.includes("角色基础") || cat.includes("人物基础") || cat.includes("基础")) return 1;
        if (cat.includes("服装") || cat.includes("套装")) return 2;
        if (cat.includes("配饰")) return 3;
        return 50;
      };
      const grouped = new Map();
      normalizedTags.forEach((tagData, index) => {
        const meta = lookupWordMeta(widget, tagData.text);
        const cat = meta?.category || "未分类";
        if (!grouped.has(cat)) grouped.set(cat, { color: meta?.color || "#64748b", entries: [] });
        grouped.get(cat).entries.push({ tagData, index, code: meta?.code || "" });
      });

      const sortedCats = Array.from(grouped.entries()).sort((a, b) => {
        const pa = catPriority(a[0]);
        const pb = catPriority(b[0]);
        return pa !== pb ? pa - pb : a[0].localeCompare(b[0]);
      });

      for (const [catName, bucket] of sortedCats) {
        const sectionWrap = document.createElement("div");
        Object.assign(sectionWrap.style, {
          flexBasis: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          marginBottom: "4px",
        });

        const header = document.createElement("div");
        header.textContent = catName;
        Object.assign(header.style, {
          fontSize: "10.5px",
          fontWeight: "700",
          color: bucket.color,
          letterSpacing: "0.3px",
          paddingLeft: "2px",
        });
        sectionWrap.appendChild(header);

        const row = document.createElement("div");
        Object.assign(row.style, {
          display: "flex",
          flexWrap: "wrap",
          gap: "5px",
          alignItems: "center",
        });
        bucket.entries.sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
        bucket.entries.forEach(({ tagData, index }) => {
          const tagEl = isGroupTag(tagData)
            ? renderGroupTag(tagData, index, widget, showStrengthInfo)
            : renderSimpleTag(tagData, index, widget, showStrengthInfo);
          row.appendChild(tagEl);
          if (isGroupTag(tagData)) {
            groupAnchors.set(index, tagEl);
          }
        });
        sectionWrap.appendChild(row);
        container.appendChild(sectionWrap);
      }
    }

    const state = ensureGroupEditorState(widget);
    if (state.openIndex !== null) {
      const activeGroup = normalizedTags[state.openIndex];
      const anchorEl = groupAnchors.get(state.openIndex);
      if (!activeGroup || !anchorEl || !isGroupTag(activeGroup)) {
        closeGroupEditor(widget);
      } else {
        state.anchorEl = anchorEl;
        renderGroupEditor(widget, activeGroup, state.openIndex);
      }
    } else if (state.panelEl) {
      closeGroupEditor(widget);
    }
  };

  let widgetValue = initialTagsData;

  const widget = node.addDOMWidget(name, "custom", container, {
    getValue: function() {
      return widgetValue;
    },
    setValue: function(v) {
      widgetValue = Array.isArray(v) ? v : [];
      renderTags(widgetValue, widget);
    },
    getMinHeight: () => MIN_HEIGHT,
    hideOnZoom: true,
    selectOn: ["click", "focus"],
    // Keep this DOM widget out of the right-side Properties Panel: the panel
    // falls back to WidgetLegacy for unknown widget types and writes
    // widget.width, which squashes the canvas overlay (frontend #11574).
    hideInPanel: true,
  });

  widget.value = initialTagsData;
  widget.callback = callback;
  widget.serializeValue = () => widgetValue;
  widget.splitTopLevelCommas = splitTopLevelCommas;
  widget.closeGroupEditor = () => closeGroupEditor(widget);

  return { minWidth: 300, minHeight: MIN_HEIGHT, widget };
}
