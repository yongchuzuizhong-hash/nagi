/**
 * 霞间凪烂梗库 · 前端交互脚本（sbhzm / sb9on0 风格首页 + D1 数据库 + 直播状态）
 */

(() => {
  const IS_HTTP_MODE =
    window.location.protocol === "http:" || window.location.protocol === "https:";

  const API_CONFIG = {
    memesUrl: IS_HTTP_MODE ? "/api/memes" : "",
    liveStatusUrl: IS_HTTP_MODE ? "/api/live-status" : "",
    pollIntervalMs: 60000,
    pageSize: 20,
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

  const TAG_MAP = Object.fromEntries(TAGS.map((t) => [t.id, t.label]));

  const state = {
    memes: [],
    loading: false,
    submitting: false,
    randomMemeId: null,
    search: "",
    includedTags: new Set(),
    excludedTags: new Set(),
    composerSelectedTags: new Set(),
    currentPage: 1,
  };

  const els = {
    // 随机卡片
    randomCard: document.getElementById("random-card"),
    randomDisplay: document.getElementById("random-meme-display"),
    randomTags: document.getElementById("random-meme-tags"),
    randomId: document.getElementById("random-meme-id"),
    randomTime: document.getElementById("random-meme-time"),
    btnRandomReroll: document.getElementById("btn-random-reroll"),
    btnRandomCopy: document.getElementById("btn-random-copy"),
    // 搜索与筛选
    searchForm: document.getElementById("search-form"),
    searchInput: document.getElementById("meme-search-input"),
    totalMemeCount: document.getElementById("total-meme-count"),
    visibleCountWrap: document.getElementById("visible-count-wrap"),
    visibleMemeCount: document.getElementById("visible-meme-count"),
    tagFilterList: document.getElementById("tag-filter-list"),
    btnResetFilters: document.getElementById("btn-reset-filters"),
    btnClearPreview: document.getElementById("btn-clear-preview"),
    // 列表与分页
    memeList: document.getElementById("meme-list"),
    btnPrevPage: document.getElementById("btn-prev-page"),
    btnNextPage: document.getElementById("btn-next-page"),
    paginationStatus: document.getElementById("pagination-status"),
    pageJumpForm: document.getElementById("page-jump-form"),
    pageJumpInput: document.getElementById("page-jump-input"),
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
    // 品牌头像 & 直播状态 & Toast
    siteFavicon: document.getElementById("site-favicon"),
    brandAvatar: document.getElementById("brand-avatar"),
    liveStatusPill: document.getElementById("live-status-pill"),
    liveStatusText: document.getElementById("live-status-text"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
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

  /* ==================== 数据库接口读取 ==================== */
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
      showToast("数据库连接失败，请确认已启动服务");
    } finally {
      state.loading = false;
      renderRandomCard();
      renderMemeList();
    }
  }

  /* ==================== 标签渲染 ==================== */
  function renderFilterTags() {
    els.tagFilterList.innerHTML = "";
    TAGS.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag-chip";

      if (state.includedTags.has(tag.id)) {
        btn.classList.add("is-included");
        btn.textContent = `${tag.label} ✓`;
      } else if (state.excludedTags.has(tag.id)) {
        btn.classList.add("is-excluded");
        btn.textContent = `${tag.label} ✕`;
      } else {
        btn.textContent = `${tag.label} +`;
      }

      btn.addEventListener("click", () => {
        state.excludedTags.delete(tag.id);
        if (state.includedTags.has(tag.id)) {
          state.includedTags.delete(tag.id);
        } else {
          state.includedTags.add(tag.id);
        }
        state.currentPage = 1;
        renderFilterTags();
        renderMemeList();
      });

      btn.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        state.includedTags.delete(tag.id);
        if (state.excludedTags.has(tag.id)) {
          state.excludedTags.delete(tag.id);
        } else {
          state.excludedTags.add(tag.id);
        }
        state.currentPage = 1;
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

  /* ==================== 筛选、分页与列表渲染 ==================== */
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
      els.randomTags.hidden = true;
      els.randomTags.innerHTML = "";
      els.randomId.textContent = "";
      els.randomTime.textContent = "";
      return;
    }

    let current = state.memes.find((m) => m.id === state.randomMemeId);
    if (!current) {
      current = state.memes[Math.floor(Math.random() * state.memes.length)];
      state.randomMemeId = current.id;
    }

    els.btnRandomCopy.disabled = false;
    els.randomDisplay.innerHTML = `<p class="random-card__text">${escapeHtml(current.content)}</p>`;
    els.randomId.textContent = `#${current.id}`;
    els.randomTime.textContent = current.timeText;

    if (current.tags.length > 0) {
      els.randomTags.hidden = false;
      els.randomTags.innerHTML = current.tags
        .map((id) => `<span class="tag-pill-static">${escapeHtml(TAG_MAP[id] || id)}</span>`)
        .join("");
    } else {
      els.randomTags.hidden = true;
      els.randomTags.innerHTML = "";
    }
  }

  function renderPagination(totalPages) {
    els.paginationStatus.textContent = `第 ${state.currentPage} / ${totalPages} 页`;
    els.btnPrevPage.disabled = state.currentPage <= 1;
    els.btnNextPage.disabled = state.currentPage >= totalPages;
    els.pageJumpInput.max = String(totalPages);
    els.pageJumpInput.value = String(state.currentPage);
  }

  function renderMemeList() {
    const filtered = getFilteredMemes();
    const totalPages = Math.max(1, Math.ceil(filtered.length / API_CONFIG.pageSize));
    if (state.currentPage > totalPages) state.currentPage = totalPages;

    els.totalMemeCount.textContent = String(state.memes.length);
    els.visibleMemeCount.textContent = String(filtered.length);
    els.visibleCountWrap.hidden = filtered.length === state.memes.length;
    els.btnClearPreview.hidden = IS_HTTP_MODE || state.memes.length === 0;
    renderPagination(totalPages);

    if (state.loading) {
      els.memeList.innerHTML = `
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
      `;
      return;
    }

    if (state.memes.length === 0) {
      els.memeList.innerHTML = `
        <article class="empty-card">
          <h3 class="empty-card__title">烂梗库暂未收录内容</h3>
          <p class="empty-card__desc">
            ${
              IS_HTTP_MODE
                ? "数据库已接通！点击下方按钮即可上传第一条烂梗。"
                : "当前为本地文件直接预览模式；启动本地服务或访问线上网址即可永久写入数据库。"
            }
          </p>
          <button type="button" class="btn-upload" id="btn-empty-open-composer">上传第一条烂梗</button>
        </article>
      `;
      const emptyBtn = document.getElementById("btn-empty-open-composer");
      if (emptyBtn) emptyBtn.addEventListener("click", openComposer);
      return;
    }

    if (filtered.length === 0) {
      els.memeList.innerHTML = `
        <article class="empty-card">
          <h3 class="empty-card__title">没有找到符合条件的烂梗</h3>
          <p class="empty-card__desc">试试换个关键词，或者点上方「清空筛选」。</p>
        </article>
      `;
      return;
    }

    const start = (state.currentPage - 1) * API_CONFIG.pageSize;
    const pageItems = filtered.slice(start, start + API_CONFIG.pageSize);
    els.memeList.innerHTML = "";

    pageItems.forEach((item) => {
      const card = document.createElement("article");
      card.className = "meme-item";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");

      const tagBadges = item.tags
        .map((id) => `<span class="tag-pill-static">${escapeHtml(TAG_MAP[id] || id)}</span>`)
        .join("");

      card.innerHTML = `
        <div class="meme-item__row">
          <span class="meme-item__id">#${escapeHtml(String(item.id))}</span>
          <p class="meme-item__text">${escapeHtml(item.content)}</p>
          <button type="button" class="btn-copy-badge btn-copy-item">复制</button>
        </div>
        <div class="meme-item__meta">
          <div class="meme-item__tags">${tagBadges}</div>
          <span>上传时间：${escapeHtml(item.timeText)}</span>
        </div>
      `;

      const copyBtn = card.querySelector(".btn-copy-item");
      const doCopy = (e) => {
        if (e) e.stopPropagation();
        copyMeme(item, copyBtn);
      };

      card.addEventListener("click", doCopy);
      copyBtn.addEventListener("click", doCopy);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          doCopy();
        }
      });

      els.memeList.appendChild(card);
    });
  }

  async function copyMeme(item, triggerBtn) {
    try {
      await navigator.clipboard.writeText(item.content);
    } catch {
      // 非 HTTPS 环境下静默兼容
    }
    if (triggerBtn) {
      triggerBtn.textContent = "已复制 ✓";
      setTimeout(() => {
        triggerBtn.textContent = "复制";
      }, 900);
    }
    showToast("✓ 复制成功");
  }

  /* ==================== 弹窗控制 ==================== */
  function openComposer() {
    els.composerModal.hidden = false;
    els.composerTextarea.focus();
  }

  function closeComposer() {
    els.composerModal.hidden = true;
  }

  /* ==================== 直播状态指示与轮询 ==================== */
  function applyLiveStatus(statusCode, liveTitle = "") {
    if (!els.liveStatusPill || !els.liveStatusText) return;

    if (statusCode === 1) {
      els.liveStatusPill.dataset.liveStatus = "live";
      const shortTitle =
        liveTitle && liveTitle.length > 10 ? `${liveTitle.slice(0, 10)}…` : liveTitle;
      els.liveStatusText.textContent = shortTitle ? `直播中 · ${shortTitle}` : "直播中";
      els.liveStatusPill.title = liveTitle
        ? `正在直播：${liveTitle}（点击前往直播间）`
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
      // 静默保留上次状态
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
        "本地文件预览模式：提交后仅暂存在当前页面（访问线上网址即可永久写入数据库）";
    }

    // 搜索实时生效 + 表单提交
    els.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      state.currentPage = 1;
      renderFilterTags();
      renderMemeList();
    });

    els.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      state.search = els.searchInput.value;
      state.currentPage = 1;
      renderFilterTags();
      renderMemeList();
    });

    els.btnResetFilters.addEventListener("click", () => {
      state.search = "";
      state.includedTags.clear();
      state.excludedTags.clear();
      state.currentPage = 1;
      els.searchInput.value = "";
      renderFilterTags();
      renderMemeList();
    });

    // 随机卡片：整卡点击复制 + 换一换 + 复制按钮
    els.btnRandomReroll.addEventListener("click", (e) => {
      e.stopPropagation();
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

    const copyRandom = (e) => {
      if (e) e.stopPropagation();
      const current = state.memes.find((m) => m.id === state.randomMemeId);
      if (current) copyMeme(current, els.btnRandomCopy);
    };

    els.btnRandomCopy.addEventListener("click", copyRandom);
    els.randomCard.addEventListener("click", copyRandom);
    els.randomCard.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        copyRandom();
      }
    });

    // 分页按钮与页码跳转
    els.btnPrevPage.addEventListener("click", () => {
      if (state.currentPage > 1) {
        state.currentPage -= 1;
        renderMemeList();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    els.btnNextPage.addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(getFilteredMemes().length / API_CONFIG.pageSize));
      if (state.currentPage < totalPages) {
        state.currentPage += 1;
        renderMemeList();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    els.pageJumpForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const totalPages = Math.max(1, Math.ceil(getFilteredMemes().length / API_CONFIG.pageSize));
      const target = Math.max(1, Math.min(totalPages, Number(els.pageJumpInput.value) || 1));
      state.currentPage = target;
      renderMemeList();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.btnClearPreview.addEventListener("click", () => {
      state.memes = [];
      state.randomMemeId = null;
      state.currentPage = 1;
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
          id: state.memes.length + 1,
          content,
          tags: selectedTags,
          createdAt: now,
          timeText: `${formatTime(now)} 本地预览`,
        });
        showToast("已添加本地预览（访问线上网址即可永久入库）");
      }

      els.composerTextarea.value = "";
      els.composerCharCount.textContent = "0";
      state.composerSelectedTags.clear();
      state.currentPage = 1;
      renderComposerTags();
      closeComposer();
      renderRandomCard();
      renderMemeList();
    });
  }

  /* ==================== 顶栏头像右键切换彩蛋 ==================== */
  function initAvatarSwitch() {
    const avatar = els.brandAvatar;
    if (!avatar) return;

    const AVATARS = [
      {
        id: "default",
        src: "./avatar.jpg",
        alt: "霞间凪头像",
        toast: "已切回原版霞间凪头像",
      },
      {
        id: "nailong",
        src: "./avatar-nailong.jpg",
        alt: "奶龙霞间凪头像",
        toast: "已切换为奶龙霞间凪头像 🦖",
      },
    ];

    // 预加载两张头像，切换零闪烁
    AVATARS.forEach((item) => {
      const preload = new Image();
      preload.src = item.src;
    });

    let index = 0;
    try {
      const saved = localStorage.getItem("nagi_avatar_mode");
      const found = AVATARS.findIndex((item) => item.id === saved);
      if (found >= 0) index = found;
    } catch {
      // 忽略存储限制
    }

    function applyAvatar(nextIndex, announce = false) {
      index = nextIndex % AVATARS.length;
      const current = AVATARS[index];
      avatar.src = current.src;
      avatar.alt = current.alt;
      if (els.siteFavicon) {
        els.siteFavicon.href = current.src;
      }
      try {
        localStorage.setItem("nagi_avatar_mode", current.id);
      } catch {
        // 忽略
      }
      if (announce) {
        avatar.classList.remove("is-switching");
        void avatar.offsetWidth;
        avatar.classList.add("is-switching");
        showToast(current.toast);
      }
    }

    applyAvatar(index, false);

    avatar.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      applyAvatar(index + 1, true);
    });
  }

  function init() {
    renderFilterTags();
    renderComposerTags();
    renderRandomCard();
    renderMemeList();
    bindEvents();
    initAvatarSwitch();
    initLiveStatus();
    loadMemesFromDb();
  }

  init();
})();
