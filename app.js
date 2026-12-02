/**
 * 霞间凪烂梗库 · 前端交互脚本（已接入数据库与直播状态接口）
 * - 通过 http:// 或 https:// 访问时（本地 server.js 或 Cloudflare Pages）：自动读写 /api/memes 数据库，并轮询 /api/live-status
 * - 直接双击本地 file:// 打开时：自动降级为纯前端本地预览模式
 */

(() => {
  const IS_HTTP_MODE =
    window.location.protocol === "http:" || window.location.protocol === "https:";

  const API_CONFIG = {
    memesUrl: IS_HTTP_MODE ? "/api/memes" : "",
    liveStatusUrl: IS_HTTP_MODE ? "/api/live-status" : "",
    pollIntervalMs: 60000,
  };

  const TAGS = [
    { id: "kao-shubao", label: "考书包" },
    { id: "nuan-shubao", label: "暖书包" },
    { id: "chuan-shubao", label: "串书包" },
    { id: "hei-shubao", label: "黑书包" },
    { id: "huang-shubao", label: "黄书包" },
    { id: "lv-shubao", label: "绿书包" },
    { id: "other", label: "其他" },
  ];

  // 运行时状态
  const state = {
    memes: [],
    loading: false,
    submitting: false,
    randomMemeId: null,
    search: "",
    includedTags: new Set(),
    excludedTags: new Set(),
    composerSelectedTags: new Set(),
  };

  // DOM 节点缓存
  const els = {
    totalMemeCount: document.getElementById("total-meme-count"),
    visibleMemeCount: document.getElementById("visible-meme-count"),
    randomDisplay: document.getElementById("random-meme-display"),
    btnRandomReroll: document.getElementById("btn-random-reroll"),
    btnRandomCopy: document.getElementById("btn-random-copy"),
    searchInput: document.getElementById("meme-search-input"),
    tagFilterList: document.getElementById("tag-filter-list"),
    btnResetFilters: document.getElementById("btn-reset-filters"),
    btnClearPreview: document.getElementById("btn-clear-preview"),
    memeList: document.getElementById("meme-list"),
    // 投稿弹窗
    composerModal: document.getElementById("composer-modal"),
    composerSub: document.getElementById("composer-sub"),
    composerForm: document.getElementById("composer-form"),
    composerTextarea: document.getElementById("composer-textarea"),
    composerCharCount: document.getElementById("composer-char-count"),
    composerTagList: document.getElementById("composer-tag-list"),
    btnOpenComposer: document.getElementById("btn-open-composer"),
    btnCloseComposer: document.getElementById("btn-close-composer"),
    btnCancelComposer: document.getElementById("btn-cancel-composer"),
    btnSubmitComposer: document.getElementById("btn-submit-composer"),
    // 直播状态
    liveStatusPill: document.getElementById("live-status-pill"),
    liveStatusText: document.getElementById("live-status-text"),
    // 桌宠与 Toast
    desktopPet: document.getElementById("desktop-pet"),
    petCharacter: document.getElementById("pet-character"),
    petBubble: document.getElementById("pet-bubble"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  let bubbleTimer = null;
  const defaultRandomPlaceholderHtml = els.randomDisplay.innerHTML;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2200);
  }

  function escapeHtml(text) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  /* ==================== 数据库接口读写 ==================== */
  async function loadMemesFromDb() {
    if (!API_CONFIG.memesUrl) return;
    state.loading = true;
    renderMemeList();
    try {
      const res = await fetch(API_CONFIG.memesUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const items = Array.isArray(json.items) ? json.items : [];
      state.memes = items.map((item) => ({
        id: item.id,
        content: item.content,
        tags: Array.isArray(item.tags) ? item.tags : [],
        createdAt: Number(item.createdAt) || Date.now(),
        timeText: formatTime(Number(item.createdAt) || Date.now()),
      }));
    } catch {
      showToast("数据库连接失败，请确认已启动本地服务");
    } finally {
      state.loading = false;
      renderRandomCard();
      renderMemeList();
    }
  }

  /* ==================== 标签筛选渲染 ==================== */
  function renderFilterTags() {
    els.tagFilterList.innerHTML = "";
    TAGS.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag-chip";
      btn.dataset.tagId = tag.id;

      if (state.includedTags.has(tag.id)) {
        btn.classList.add("is-included");
        btn.textContent = `+ ${tag.label}`;
      } else if (state.excludedTags.has(tag.id)) {
        btn.classList.add("is-excluded");
        btn.textContent = `− ${tag.label}`;
      } else {
        btn.textContent = tag.label;
      }

      // 左键：包含 / 取消
      btn.addEventListener("click", () => {
        state.excludedTags.delete(tag.id);
        if (state.includedTags.has(tag.id)) {
          state.includedTags.delete(tag.id);
        } else {
          state.includedTags.add(tag.id);
        }
        renderFilterTags();
        renderMemeList();
      });

      // 右键：排除 / 取消
      btn.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        state.includedTags.delete(tag.id);
        if (state.excludedTags.has(tag.id)) {
          state.excludedTags.delete(tag.id);
        } else {
          state.excludedTags.add(tag.id);
        }
        renderFilterTags();
        renderMemeList();
      });

      els.tagFilterList.appendChild(btn);
    });

    const hasActiveFilter =
      state.search.trim() !== "" ||
      state.includedTags.size > 0 ||
      state.excludedTags.size > 0;
    els.btnResetFilters.hidden = !hasActiveFilter;
  }

  function renderComposerTags() {
    els.composerTagList.innerHTML = "";
    TAGS.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag-chip";
      if (state.composerSelectedTags.has(tag.id)) {
        btn.classList.add("is-included");
      }
      btn.textContent = tag.label;
      btn.addEventListener("click", () => {
        if (state.composerSelectedTags.has(tag.id)) {
          state.composerSelectedTags.delete(tag.id);
        } else {
          state.composerSelectedTags.add(tag.id);
        }
        renderComposerTags();
      });
      els.composerTagList.appendChild(btn);
    });
  }

  /* ==================== 烂梗过滤与渲染 ==================== */
  function getFilteredMemes() {
    const keyword = state.search.trim().toLowerCase();
    return state.memes
      .filter((item) => {
        if (keyword && !item.content.toLowerCase().includes(keyword)) {
          return false;
        }
        for (const tagId of state.includedTags) {
          if (!item.tags.includes(tagId)) return false;
        }
        for (const tagId of state.excludedTags) {
          if (item.tags.includes(tagId)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function renderRandomCard() {
    if (state.memes.length === 0) {
      state.randomMemeId = null;
      els.btnRandomCopy.disabled = true;
      els.randomDisplay.innerHTML = defaultRandomPlaceholderHtml;
      return;
    }

    let current = state.memes.find((m) => m.id === state.randomMemeId);
    if (!current) {
      current = state.memes[Math.floor(Math.random() * state.memes.length)];
      state.randomMemeId = current.id;
    }

    els.btnRandomCopy.disabled = false;
    els.randomDisplay.innerHTML = `<p class="random-card__text">${escapeHtml(current.content)}</p>`;
  }

  function renderMemeList() {
    const filtered = getFilteredMemes();
    els.totalMemeCount.textContent = String(state.memes.length);
    els.visibleMemeCount.textContent = String(filtered.length);
    els.btnClearPreview.hidden = IS_HTTP_MODE || state.memes.length === 0;

    if (state.loading) {
      els.memeList.innerHTML = `
        <div class="meme-card-ghost" aria-hidden="true">
          <div class="meme-card-ghost__lines">
            <div class="skeleton-line skeleton-line--lg"></div>
            <div class="skeleton-line skeleton-line--sm"></div>
          </div>
          <div class="skeleton-btn"></div>
        </div>
        <div class="meme-card-ghost" aria-hidden="true">
          <div class="meme-card-ghost__lines">
            <div class="skeleton-line skeleton-line--md"></div>
            <div class="skeleton-line skeleton-line--sm"></div>
          </div>
          <div class="skeleton-btn"></div>
        </div>
      `;
      return;
    }

    if (state.memes.length === 0) {
      els.memeList.innerHTML = `
        <article class="card empty-state-card">
          <div class="empty-state__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              <line x1="9" y1="10" x2="15" y2="10" />
            </svg>
          </div>
          <h3 class="empty-state__title">烂梗库暂未收录内容</h3>
          <p class="empty-state__desc">
            ${
              IS_HTTP_MODE
                ? "数据库已就绪！点击下方按钮即可投稿并永久收录第一条烂梗。"
                : "当前为本地文件直接预览模式；启动本地服务或部署上线后，投稿将永久写入数据库。"
            }
          </p>
          <div class="empty-state__actions">
            <button type="button" class="btn btn--primary" id="btn-empty-open-composer">投稿第一条烂梗</button>
          </div>
        </article>
      `;

      const emptyBtn = document.getElementById("btn-empty-open-composer");
      if (emptyBtn) {
        emptyBtn.addEventListener("click", openComposer);
      }
      return;
    }

    if (filtered.length === 0) {
      els.memeList.innerHTML = `
        <article class="card empty-state-card">
          <h3 class="empty-state__title">没有符合当前筛选条件的烂梗</h3>
          <p class="empty-state__desc">试试放宽关键词或点击「重置筛选」。</p>
        </article>
      `;
      return;
    }

    const tagMap = Object.fromEntries(TAGS.map((t) => [t.id, t.label]));
    els.memeList.innerHTML = "";

    filtered.forEach((item) => {
      const card = document.createElement("article");
      card.className = "card meme-card";

      const tagBadges = item.tags
        .map((id) => `<span class="meme-card__tag">#${escapeHtml(tagMap[id] || id)}</span>`)
        .join("");

      card.innerHTML = `
        <div class="meme-card__main">
          <p class="meme-card__text">${escapeHtml(item.content)}</p>
          <div class="meme-card__meta">
            ${tagBadges}
            <span>${item.timeText}</span>
          </div>
        </div>
        <div class="meme-card__side">
          <button type="button" class="btn btn--secondary btn-copy-item">复制</button>
        </div>
      `;

      const copyBtn = card.querySelector(".btn-copy-item");
      copyBtn.addEventListener("click", () => copyMeme(item, copyBtn));
      els.memeList.appendChild(card);
    });
  }

  async function copyMeme(item, triggerBtn) {
    try {
      await navigator.clipboard.writeText(item.content);
    } catch {
      // 本地非 HTTPS 环境下静默兼容
    }
    if (triggerBtn) {
      triggerBtn.textContent = "已复制 ✓";
      setTimeout(() => {
        triggerBtn.textContent = "复制";
      }, 900);
    }
    showToast("已复制到剪贴板");
  }

  /* ==================== 投稿弹窗控制 ==================== */
  function openComposer() {
    els.composerModal.hidden = false;
    els.composerTextarea.focus();
  }

  function closeComposer() {
    els.composerModal.hidden = true;
  }

  /* ==================== 右下角桌宠拖拽与互动 ==================== */
  function initDesktopPet() {
    const pet = els.desktopPet;
    const btn = els.petCharacter;
    const bubble = els.petBubble;

    const lines = [
      "晚霞正好，等一条新烂梗～",
      "按住我可以随便拖到角落里哦",
      "以后这里可以换成小凪雪碧图帧动画！",
      "欢迎给霞间凪烂梗库投稿！",
    ];

    let isPointerDown = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    btn.addEventListener("pointerdown", (e) => {
      isPointerDown = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = pet.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      btn.setPointerCapture(e.pointerId);
    });

    btn.addEventListener("pointermove", (e) => {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        moved = true;
      }
      if (!moved) return;

      const maxLeft = window.innerWidth - pet.offsetWidth - 8;
      const maxTop = window.innerHeight - pet.offsetHeight - 8;
      const nextLeft = Math.max(8, Math.min(maxLeft, origLeft + dx));
      const nextTop = Math.max(8, Math.min(maxTop, origTop + dy));

      pet.style.left = `${nextLeft}px`;
      pet.style.top = `${nextTop}px`;
      pet.style.right = "auto";
      pet.style.bottom = "auto";
    });

    btn.addEventListener("pointerup", () => {
      isPointerDown = false;
      if (!moved) {
        bubble.textContent = lines[Math.floor(Math.random() * lines.length)];
        bubble.hidden = false;
        clearTimeout(bubbleTimer);
        bubbleTimer = setTimeout(() => {
          bubble.hidden = true;
        }, 2800);
      }
    });
  }

  /* ==================== 直播状态指示与轮询 ==================== */
  function applyLiveStatus(statusCode, liveTitle = "") {
    if (!els.liveStatusPill || !els.liveStatusText) return;

    if (statusCode === 1) {
      els.liveStatusPill.dataset.liveStatus = "live";
      els.liveStatusText.textContent = "直播中";
      els.liveStatusPill.title = liveTitle
        ? `正在直播：${liveTitle}`
        : "正在直播中，点击前往直播间";
    } else if (statusCode === 2) {
      els.liveStatusPill.dataset.liveStatus = "round";
      els.liveStatusText.textContent = "轮播中";
      els.liveStatusPill.title = liveTitle
        ? `轮播中：${liveTitle}`
        : "直播间轮播中，点击前往";
    } else {
      els.liveStatusPill.dataset.liveStatus = "offline";
      els.liveStatusText.textContent = "未开播";
      els.liveStatusPill.title = API_CONFIG.liveStatusUrl
        ? "当前未开播，点击前往直播间"
        : "当前未开播（右键可切换预览直播状态样式）";
    }
  }

  async function fetchLiveStatus() {
    if (!API_CONFIG.liveStatusUrl) return;
    try {
      const res = await fetch(API_CONFIG.liveStatusUrl, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const payload = json.data || json;
      applyLiveStatus(Number(payload.live_status) || 0, payload.title || "");
    } catch {
      // 网络异常时静默保留上一次状态
    }
  }

  function initLiveStatus() {
    if (!els.liveStatusPill) return;

    if (API_CONFIG.liveStatusUrl) {
      fetchLiveStatus();
      setInterval(fetchLiveStatus, API_CONFIG.pollIntervalMs);
      return;
    }

    const previewCycle = [0, 1, 2];
    let previewIndex = 0;
    applyLiveStatus(0);

    els.liveStatusPill.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      previewIndex = (previewIndex + 1) % previewCycle.length;
      const nextCode = previewCycle[previewIndex];
      const labels = { 0: "未开播", 1: "直播中", 2: "轮播中" };
      applyLiveStatus(nextCode, nextCode === 1 ? "界面样式预览" : "");
      showToast(`已切换预览状态：${labels[nextCode]}`);
    });
  }

  /* ==================== 事件绑定与初始化 ==================== */
  function bindEvents() {
    if (els.composerSub && !IS_HTTP_MODE) {
      els.composerSub.textContent =
        "本地文件预览模式：提交后仅暂存在当前页面（启动 server.js 即可永久写入数据库）";
    }

    els.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      renderFilterTags();
      renderMemeList();
    });

    els.btnResetFilters.addEventListener("click", () => {
      state.search = "";
      state.includedTags.clear();
      state.excludedTags.clear();
      els.searchInput.value = "";
      renderFilterTags();
      renderMemeList();
    });

    els.btnRandomReroll.addEventListener("click", () => {
      if (state.memes.length === 0) {
        showToast("当前烂梗库为空，暂无法抽取");
        return;
      }
      const candidates =
        state.memes.length > 1
          ? state.memes.filter((m) => m.id !== state.randomMemeId)
          : state.memes;
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      state.randomMemeId = picked.id;
      renderRandomCard();
    });

    els.btnRandomCopy.addEventListener("click", () => {
      const current = state.memes.find((m) => m.id === state.randomMemeId);
      if (current) copyMeme(current);
    });

    els.btnClearPreview.addEventListener("click", () => {
      state.memes = [];
      state.randomMemeId = null;
      renderRandomCard();
      renderMemeList();
      showToast("已恢复为空库状态");
    });

    // 弹窗事件
    els.btnOpenComposer.addEventListener("click", openComposer);
    els.btnCloseComposer.addEventListener("click", closeComposer);
    els.btnCancelComposer.addEventListener("click", closeComposer);
    els.composerModal.addEventListener("click", (e) => {
      if (e.target === els.composerModal) closeComposer();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.composerModal.hidden) closeComposer();
    });

    els.composerTextarea.addEventListener("input", () => {
      els.composerCharCount.textContent = String(els.composerTextarea.value.length);
    });

    els.composerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (state.submitting) return;
      const content = els.composerTextarea.value.trim();
      if (!content) return;

      const selectedTags = Array.from(state.composerSelectedTags);

      if (API_CONFIG.memesUrl) {
        state.submitting = true;
        els.btnSubmitComposer.disabled = true;
        els.btnSubmitComposer.textContent = "发布中...";
        try {
          const res = await fetch(API_CONFIG.memesUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content, tags: selectedTags }),
          });
          const json = await res.json();
          if (!res.ok) {
            throw new Error(json.error || "提交失败");
          }
          const created = json.item;
          state.memes.unshift({
            id: created.id,
            content: created.content,
            tags: Array.isArray(created.tags) ? created.tags : [],
            createdAt: Number(created.createdAt) || Date.now(),
            timeText: formatTime(Number(created.createdAt) || Date.now()),
          });
          showToast("发布成功，已存入数据库");
        } catch (err) {
          showToast(err.message || "发布失败，请稍后重试");
          state.submitting = false;
          els.btnSubmitComposer.disabled = false;
          els.btnSubmitComposer.textContent = "发布";
          return;
        } finally {
          state.submitting = false;
          els.btnSubmitComposer.disabled = false;
          els.btnSubmitComposer.textContent = "发布";
        }
      } else {
        const now = Date.now();
        state.memes.unshift({
          id: `preview-${now}`,
          content,
          tags: selectedTags,
          createdAt: now,
          timeText: `${formatTime(now)} 本地预览`,
        });
        showToast("已添加本地预览（启动 server.js 即可永久入库）");
      }

      els.composerTextarea.value = "";
      els.composerCharCount.textContent = "0";
      state.composerSelectedTags.clear();
      renderComposerTags();
      closeComposer();
      renderRandomCard();
      renderMemeList();
    });
  }

  function init() {
    renderFilterTags();
    renderComposerTags();
    renderRandomCard();
    renderMemeList();
    bindEvents();
    initDesktopPet();
    initLiveStatus();
    loadMemesFromDb();
  }

  init();
})();
