/**
 * 霞间凪烂梗库 · 前端交互脚本（sbhzm / sb9on0 风格首页 + D1 数据库 + 直播状态）
 */

(() => {
  const IS_HTTP_MODE =
    window.location.protocol === "http:" || window.location.protocol === "https:";

  const API_CONFIG = {
    memesUrl: IS_HTTP_MODE ? "/api/memes" : "",
    naiwahubSearchUrl: IS_HTTP_MODE ? "/api/naiwahub/search" : "",
    chatUrl: IS_HTTP_MODE ? "/api/chat" : "",
    modelsUrl: IS_HTTP_MODE ? "/api/models" : "",
    liveStatusUrl: IS_HTTP_MODE ? "/api/live-status" : "",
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
    // 侧栏页面切换
    sideRailBtns: document.querySelectorAll(".side-rail__btn"),
    pageViews: document.querySelectorAll(".page-view"),
    goPageBtns: document.querySelectorAll("[data-go-page]"),
    brandLink: document.querySelector(".brand"),
    // 品牌头像 & Toast
    siteFavicon: document.getElementById("site-favicon"),
    brandAvatar: document.getElementById("brand-avatar"),
    toast: document.getElementById("toast"),
    // 奶蛙 Grid（LAPLACE 风格）
    nlGridTitle: document.getElementById("nl-grid-title"),
    nlGrid: document.getElementById("nl-grid"),
    nlOptExtended: document.getElementById("nl-opt-extended"),
    nlOptSquare: document.getElementById("nl-opt-square"),
    btnNlGenerate: document.getElementById("btn-nl-generate"),
    // 填格弹窗
    nlCellModal: document.getElementById("nl-cell-modal"),
    nlCellModalTitle: document.getElementById("nl-cell-modal-title"),
    btnCloseNlCell: document.getElementById("btn-close-nl-cell"),
    nlSourceTabs: document.querySelectorAll("[data-nl-source]"),
    paneNlNaiwahub: document.getElementById("pane-nl-naiwahub"),
    paneNlLocal: document.getElementById("pane-nl-local"),
    nlHubQuery: document.getElementById("nl-hub-query"),
    btnNlHubSearch: document.getElementById("btn-nl-hub-search"),
    nlHubStatus: document.getElementById("nl-hub-status"),
    nlHubGrid: document.getElementById("nl-hub-grid"),
    nlHubPagination: document.getElementById("nl-hub-pagination"),
    nlHubPages: document.getElementById("nl-hub-pages"),
    btnNlHubPrev: document.getElementById("btn-nl-hub-prev"),
    btnNlHubNext: document.getElementById("btn-nl-hub-next"),
    nlHubJumpInput: document.getElementById("nl-hub-jump-input"),
    btnNlHubJump: document.getElementById("btn-nl-hub-jump"),
    nlNameLockBadge: document.getElementById("nl-name-lock-badge"),
    nlCellForm: document.getElementById("nl-cell-form"),
    nlCellFile: document.getElementById("nl-cell-file"),
    nlCellPreview: document.getElementById("nl-cell-preview"),
    nlCellUploadTip: document.getElementById("nl-cell-upload-tip"),
    nlCellName: document.getElementById("nl-cell-name"),
    btnNlCellClear: document.getElementById("btn-nl-cell-clear"),
    // 导出图片弹窗
    nlExportModal: document.getElementById("nl-export-modal"),
    btnCloseNlExport: document.getElementById("btn-close-nl-export"),
    nlExportImg: document.getElementById("nl-export-img"),
    btnNlDownload: document.getElementById("btn-nl-download"),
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
      showToast("数据加载失败，请稍后刷新重试");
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
          if (fireDanmakuNow) fireDanmakuNow(content, { highlight: true });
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

  /* ==================== 侧栏页面切换 ==================== */
  function initSideRail() {
    const PAGE_TITLES = {
      memes: "霞间凪烂梗库",
      nailong: "奶蛙个人喜好表 · 霞间凪烂梗库",
      quiz: "凪力测试 · 霞间凪烂梗库",
      wenai: "凪文爱 · 霞间凪烂梗库",
    };

    const PAGE_HASHES = {
      memes: "",
      nailong: "#nailong",
      quiz: "#17*17",
      wenai: "#wenai",
    };

    function resolvePageFromHash(rawHash) {
      let clean = String(rawHash || "").replace(/^#/, "");
      try {
        clean = decodeURIComponent(clean);
      } catch {
        // 忽略非法编码
      }
      if (!clean || clean === "memes") return "memes";
      if (clean === "17*17" || clean === "quiz") return "quiz";
      if (PAGE_TITLES[clean]) return clean;
      return "memes";
    }

    function switchPage(pageId) {
      if (!PAGE_TITLES[pageId]) return;
      els.sideRailBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.page === pageId);
      });
      els.pageViews.forEach((view) => {
        view.classList.toggle("is-active", view.id === `page-${pageId}`);
      });
      document.body.classList.toggle("is-nailong-page", pageId === "nailong");
      document.title = PAGE_TITLES[pageId];
      const targetHash = PAGE_HASHES[pageId] ?? "";
      if (window.location.hash !== targetHash) {
        const cleanBase = `${window.location.pathname}${window.location.search}`;
        history.replaceState(null, "", targetHash ? `${cleanBase}${targetHash}` : cleanBase);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    const ORDER_STORAGE_KEY = "nagi_side_rail_order_v1";
    const rail = document.querySelector(".side-rail");

    // 恢复上次自定义排序
    if (rail) {
      try {
        const savedOrder = JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || "null");
        if (Array.isArray(savedOrder) && savedOrder.length > 0) {
          const btnMap = new Map(
            Array.from(rail.querySelectorAll(".side-rail__btn")).map((b) => [b.dataset.page, b])
          );
          savedOrder.forEach((pageId) => {
            const btn = btnMap.get(pageId);
            if (btn) {
              rail.appendChild(btn);
              btnMap.delete(pageId);
            }
          });
          btnMap.forEach((btn) => rail.appendChild(btn));
        }
      } catch {
        // 忽略缓存异常
      }
    }

    let suppressNextClick = false;

    els.sideRailBtns.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        if (suppressNextClick) {
          e.preventDefault();
          e.stopPropagation();
          suppressNextClick = false;
          return;
        }
        switchPage(btn.dataset.page);
      });
    });

    // 长按左键拖动上下（窄屏左右）换位
    if (rail) {
      const LONG_PRESS_MS = 220;
      let pressTimer = null;
      let dragging = false;
      let activeBtn = null;
      let placeholder = null;
      let startX = 0;
      let startY = 0;
      let offsetX = 0;
      let offsetY = 0;
      let isHorizontal = false;
      let activePointerId = null;

      function saveRailOrder() {
        try {
          const order = Array.from(rail.querySelectorAll(".side-rail__btn")).map(
            (b) => b.dataset.page
          );
          localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order));
        } catch {
          // 忽略
        }
      }

      function startDrag(btn, clientX, clientY) {
        const rect = btn.getBoundingClientRect();
        dragging = true;
        suppressNextClick = true;
        isHorizontal = window.getComputedStyle(rail).flexDirection === "row";

        offsetX = clientX - rect.left;
        offsetY = clientY - rect.top;

        placeholder = document.createElement("div");
        placeholder.className = "side-rail__placeholder";
        placeholder.style.width = `${rect.width}px`;
        placeholder.style.height = `${rect.height}px`;
        rail.insertBefore(placeholder, btn);

        btn.classList.add("is-dragging");
        btn.style.width = `${rect.width}px`;
        btn.style.height = `${rect.height}px`;
        btn.style.left = `${rect.left}px`;
        btn.style.top = `${rect.top}px`;
        document.body.classList.add("is-dragging-rail");
      }

      function updateDragPosition(clientX, clientY) {
        if (!dragging || !activeBtn || !placeholder) return;
        if (isHorizontal) {
          activeBtn.style.left = `${clientX - offsetX}px`;
          activeBtn.style.top = `${clientY - offsetY}px`;
        } else {
          // 竖排侧栏贴左轻幅横向弹性，主轴跟随上下移动
          const clampedLeft = Math.max(0, Math.min(24, clientX - offsetX));
          activeBtn.style.left = `${clampedLeft}px`;
          activeBtn.style.top = `${clientY - offsetY}px`;
        }

        const siblings = Array.from(rail.querySelectorAll(".side-rail__btn")).filter(
          (b) => b !== activeBtn
        );
        let inserted = false;
        for (const sib of siblings) {
          const rect = sib.getBoundingClientRect();
          const mid = isHorizontal
            ? rect.left + rect.width / 2
            : rect.top + rect.height / 2;
          const pointerPos = isHorizontal ? clientX : clientY;
          if (pointerPos < mid) {
            rail.insertBefore(placeholder, sib);
            inserted = true;
            break;
          }
        }
        if (!inserted) {
          rail.appendChild(placeholder);
        }
      }

      function finishDrag() {
        clearTimeout(pressTimer);
        pressTimer = null;
        if (dragging && activeBtn && placeholder) {
          rail.insertBefore(activeBtn, placeholder);
          placeholder.remove();
          activeBtn.classList.remove("is-dragging");
          activeBtn.style.width = "";
          activeBtn.style.height = "";
          activeBtn.style.left = "";
          activeBtn.style.top = "";
          document.body.classList.remove("is-dragging-rail");
          saveRailOrder();
          setTimeout(() => {
            suppressNextClick = false;
          }, 60);
        }
        dragging = false;
        activeBtn = null;
        placeholder = null;
        activePointerId = null;
      }

      rail.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        const btn = e.target && e.target.closest ? e.target.closest(".side-rail__btn") : null;
        if (!btn) return;
        activeBtn = btn;
        activePointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => {
          if (activeBtn) {
            startDrag(activeBtn, startX, startY);
          }
        }, LONG_PRESS_MS);
      });

      window.addEventListener("pointermove", (e) => {
        if (!activeBtn || e.pointerId !== activePointerId) return;
        if (!dragging) {
          const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
          if (dist > 8) {
            clearTimeout(pressTimer);
            pressTimer = null;
            activeBtn = null;
            activePointerId = null;
          }
          return;
        }
        e.preventDefault();
        updateDragPosition(e.clientX, e.clientY);
      });

      window.addEventListener("pointerup", (e) => {
        if (e.pointerId !== activePointerId) return;
        finishDrag();
      });

      window.addEventListener("pointercancel", (e) => {
        if (e.pointerId !== activePointerId) return;
        finishDrag();
      });
    }

    els.goPageBtns.forEach((btn) => {
      btn.addEventListener("click", () => switchPage(btn.dataset.goPage));
    });

    if (els.brandLink) {
      els.brandLink.addEventListener("click", (e) => {
        e.preventDefault();
        switchPage("memes");
      });
    }

    const initialPage = resolvePageFromHash(window.location.hash);
    if (initialPage !== "memes" || window.location.hash) {
      switchPage(initialPage);
    }

    window.addEventListener("hashchange", () => {
      switchPage(resolvePageFromHash(window.location.hash));
    });
  }

  /* ==================== 奶蛙 Grid（模仿 LAPLACE Grid） ==================== */
  function initNailongGrid() {
    if (!els.nlGrid) return;

    const DEFAULT_LABELS = [
      // 基础 15 格（5×3）
      "入坑奶龙",
      "最喜欢",
      "最常用",
      "最抽象",
      "最呆萌",
      "最暴走",
      "最治愈",
      "最生草",
      "最想安利",
      "最佳表情包",
      "最逆天",
      "最像本尊",
      "最常发",
      "最出圈",
      "最离谱",
      // 扩展版额外 10 格（共 25 格 5×5）
      "最电波",
      "最可爱",
      "最欠揍",
      "最无辜",
      "最社死",
      "最想养",
      "我老公",
      "我老婆",
      "最莫名其妙",
      "压箱底珍藏",
    ];

    const STORAGE_KEY = "nagi_laplace_grid_v1";

    const gridState = {
      extended: false,
      square: false,
      cells: {}, // { [index]: { img, name, label, source } }
      editingIndex: null,
      activeSource: "naiwahub", // naiwahub | local
      pendingImg: "",
      pendingSource: "local", // naiwahub | local
      pendingLockedName: "",
      hubItems: [],
      hubQuery: "",
      hubPage: 1,
      hubTotal: 0,
      hubTotalPages: 1,
      hubLoadedOnce: false,
      hubLoading: false,
    };

    let hubSearchTimer = null;
    let hubReqSeq = 0;

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        gridState.extended = Boolean(saved.extended);
        gridState.square = Boolean(saved.square);
        if (saved.cells && typeof saved.cells === "object") {
          gridState.cells = saved.cells;
        }
      }
    } catch {
      // 忽略异常缓存
    }

    function saveGridState() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            extended: gridState.extended,
            square: gridState.square,
            cells: gridState.cells,
          })
        );
      } catch {
        // 图片过多超出 localStorage 配额时静默跳过，不影响当前页面与导出
      }
    }

    function getCell(index) {
      const custom = gridState.cells[index] || {};
      return {
        img: custom.img || "",
        name: custom.name || "",
        source: custom.source || "local",
        label: custom.label || DEFAULT_LABELS[index] || `第 ${index + 1} 格`,
      };
    }

    function renderGrid() {
      const count = gridState.extended ? 25 : 15;
      els.nlGridTitle.textContent = gridState.extended
        ? "奶蛙个人喜好表 扩展版"
        : "奶蛙个人喜好表";
      els.nlGrid.classList.toggle("is-square", gridState.square);
      els.nlOptExtended.checked = gridState.extended;
      els.nlOptSquare.checked = gridState.square;

      els.nlGrid.innerHTML = "";

      for (let i = 0; i < count; i += 1) {
        const cell = getCell(i);
        const wrap = document.createElement("div");
        wrap.className = "laplace-cell";

        const avatarBtn = document.createElement("button");
        avatarBtn.type = "button";
        avatarBtn.className = "laplace-cell__avatar-wrap";
        avatarBtn.title = cell.img ? "点击更换图片或修改信息" : `点击登记「${cell.label}」`;
        if (cell.img) {
          const img = document.createElement("img");
          img.className = "laplace-cell__img";
          img.src = cell.img;
          img.alt = cell.name || cell.label;
          avatarBtn.appendChild(img);
        } else {
          const plus = document.createElement("span");
          plus.className = "laplace-cell__plus";
          plus.textContent = "+";
          avatarBtn.appendChild(plus);
        }
        avatarBtn.addEventListener("click", () => openCellModal(i));

        const labelBtn = document.createElement("button");
        labelBtn.type = "button";
        labelBtn.className = "laplace-cell__label";
        labelBtn.textContent = cell.label;
        labelBtn.title = "点击选择/上传奶龙";
        labelBtn.addEventListener("click", () => openCellModal(i));

        wrap.appendChild(avatarBtn);
        wrap.appendChild(labelBtn);

        if (cell.name) {
          const nameBtn = document.createElement("button");
          nameBtn.type = "button";
          nameBtn.className = "laplace-cell__name";
          nameBtn.textContent = cell.name;
          nameBtn.title = "点击清空这一格";
          nameBtn.addEventListener("click", () => {
            delete gridState.cells[i];
            saveGridState();
            renderGrid();
          });
          wrap.appendChild(nameBtn);
        }

        els.nlGrid.appendChild(wrap);
      }
    }

    function setNameLocked(locked, lockedName = "") {
      if (locked) {
        gridState.pendingSource = "naiwahub";
        gridState.pendingLockedName = lockedName;
        els.nlCellName.value = lockedName;
        els.nlCellName.readOnly = true;
        if (els.nlNameLockBadge) els.nlNameLockBadge.hidden = false;
      } else {
        gridState.pendingSource = "local";
        gridState.pendingLockedName = "";
        els.nlCellName.readOnly = false;
        if (els.nlNameLockBadge) els.nlNameLockBadge.hidden = true;
      }
    }

    function switchSourceTab(source) {
      gridState.activeSource = source;
      els.nlSourceTabs.forEach((btn) => {
        const active = btn.dataset.nlSource === source;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      if (els.paneNlNaiwahub) els.paneNlNaiwahub.hidden = source !== "naiwahub";
      if (els.paneNlLocal) els.paneNlLocal.hidden = source !== "local";

      if (source === "naiwahub" && !gridState.hubLoadedOnce) {
        fetchNaiwahubItems("");
      }
    }

    function createNaiwahubCard(item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nl-hub-item";
      btn.dataset.imgUrl = item.imageUrl;
      if (gridState.pendingSource === "naiwahub" && gridState.pendingImg === item.imageUrl) {
        btn.classList.add("is-selected");
      }
      btn.title = item.name;
      btn.innerHTML = `
        <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        <span>${escapeHtml(item.name)}</span>
      `;
      btn.addEventListener("click", () => {
        gridState.pendingImg = item.imageUrl;
        // 从奶蛙 Hub 导入时，严格锁定名字为网站原名
        setNameLocked(true, item.name);
        syncNaiwahubSelection();
      });
      return btn;
    }

    function syncNaiwahubSelection() {
      if (!els.nlHubGrid) return;
      els.nlHubGrid.querySelectorAll(".nl-hub-item").forEach((btn) => {
        const selected =
          gridState.pendingSource === "naiwahub" &&
          gridState.pendingImg === btn.dataset.imgUrl;
        btn.classList.toggle("is-selected", selected);
      });
    }

    function renderNaiwahubGrid() {
      if (!els.nlHubGrid) return;
      els.nlHubGrid.innerHTML = "";
      const frag = document.createDocumentFragment();
      gridState.hubItems.forEach((item) => frag.appendChild(createNaiwahubCard(item)));
      els.nlHubGrid.appendChild(frag);
    }

    function getHubPageTokens(current, total) {
      if (total <= 7) {
        return Array.from({ length: total }, (_, idx) => idx + 1);
      }
      const tokens = [1];
      const start = Math.max(2, current - 1);
      const end = Math.min(total - 1, current + 1);
      if (start > 2) tokens.push("...");
      for (let p = start; p <= end; p += 1) tokens.push(p);
      if (end < total - 1) tokens.push("...");
      tokens.push(total);
      return tokens;
    }

    function renderHubPagination() {
      if (!els.nlHubPagination || !els.nlHubPages) return;
      const totalPages = gridState.hubTotalPages;
      if (totalPages <= 1 || gridState.hubTotal === 0) {
        els.nlHubPagination.hidden = true;
        return;
      }
      els.nlHubPagination.hidden = false;
      const current = gridState.hubPage;
      const disabled = gridState.hubLoading;

      if (els.btnNlHubPrev) els.btnNlHubPrev.disabled = disabled || current <= 1;
      if (els.btnNlHubNext) els.btnNlHubNext.disabled = disabled || current >= totalPages;
      if (els.nlHubJumpInput) {
        els.nlHubJumpInput.max = String(totalPages);
        els.nlHubJumpInput.placeholder = `${current}/${totalPages}`;
      }
      if (els.btnNlHubJump) els.btnNlHubJump.disabled = disabled;

      els.nlHubPages.innerHTML = "";
      const frag = document.createDocumentFragment();
      getHubPageTokens(current, totalPages).forEach((token) => {
        if (token === "...") {
          const span = document.createElement("span");
          span.className = "nl-hub-ellipsis";
          span.textContent = "…";
          frag.appendChild(span);
          return;
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nl-hub-page-btn";
        if (token === current) btn.classList.add("is-active");
        btn.textContent = String(token);
        btn.disabled = disabled || token === current;
        btn.addEventListener("click", () => {
          fetchNaiwahubItems(gridState.hubQuery, token);
        });
        frag.appendChild(btn);
      });
      els.nlHubPages.appendChild(frag);
    }

    async function fetchNaiwahubItems(query = "", page = 1) {
      if (!API_CONFIG.naiwahubSearchUrl) {
        if (els.nlHubStatus) {
          els.nlHubStatus.textContent =
            "本地 file:// 模式无法直连奶蛙 Hub，请通过线上网址或本地服务打开，或切到「自己上传图片」";
        }
        return;
      }

      const reqId = ++hubReqSeq;
      const targetPage = Math.max(1, Math.floor(Number(page) || 1));
      gridState.hubLoading = true;
      renderHubPagination();

      if (els.nlHubStatus) {
        els.nlHubStatus.textContent = query
          ? `正在搜索「${query}」（第 ${targetPage} 页）...`
          : `正在加载奶蛙 Hub 第 ${targetPage} 页...`;
      }

      try {
        const params = new URLSearchParams();
        if (query) params.set("q", query);
        if (targetPage > 1) params.set("page", String(targetPage));
        const qs = params.toString();
        const url = qs
          ? `${API_CONFIG.naiwahubSearchUrl}?${qs}`
          : API_CONFIG.naiwahubSearchUrl;

        const res = await fetch(url);
        const json = await res.json();
        if (reqId !== hubReqSeq) return;

        const incoming = Array.isArray(json.items) ? json.items : [];
        const total = Number(json.total) || incoming.length;
        const totalPages = Math.max(1, Math.ceil(total / 100));

        gridState.hubItems = incoming;
        gridState.hubQuery = query;
        gridState.hubPage = Math.min(targetPage, totalPages);
        gridState.hubTotal = total;
        gridState.hubTotalPages = totalPages;
        gridState.hubLoadedOnce = true;

        if (els.nlHubGrid) els.nlHubGrid.scrollTop = 0;

        if (els.nlHubStatus) {
          if (incoming.length > 0) {
            els.nlHubStatus.textContent = `共找到 ${total} 张，第 ${gridState.hubPage} / ${totalPages} 页（本页 ${incoming.length} 张）`;
          } else {
            els.nlHubStatus.textContent = "没有搜到相关表情，换个关键词试试吧";
          }
        }
        renderNaiwahubGrid();
      } catch {
        if (reqId !== hubReqSeq) return;
        if (els.nlHubStatus) {
          els.nlHubStatus.textContent = "加载奶蛙 Hub 失败，请稍后重试或切到「自己上传图片」";
        }
      } finally {
        if (reqId === hubReqSeq) {
          gridState.hubLoading = false;
          renderHubPagination();
        }
      }
    }

    function setPreviewImg(src) {
      gridState.pendingImg = src || "";
      if (src) {
        els.nlCellPreview.src = src;
        els.nlCellPreview.hidden = false;
        els.nlCellUploadTip.textContent = "点击可重新更换图片";
      } else {
        els.nlCellPreview.src = "";
        els.nlCellPreview.hidden = true;
        els.nlCellUploadTip.textContent = "点击选择图片（支持 JPG / PNG / WebP / GIF）";
      }
    }

    function openCellModal(index) {
      gridState.editingIndex = index;
      const cell = getCell(index);
      els.nlCellModalTitle.textContent = `登记：${cell.label}`;
      els.nlCellFile.value = "";

      if (cell.source === "naiwahub" && cell.img) {
        gridState.pendingImg = cell.img;
        setNameLocked(true, cell.name);
        switchSourceTab("naiwahub");
        renderNaiwahubGrid();
      } else {
        setNameLocked(false);
        els.nlCellName.value = cell.name;
        setPreviewImg(cell.img);
        switchSourceTab("naiwahub");
      }

      els.nlCellModal.hidden = false;
    }

    function closeCellModal() {
      els.nlCellModal.hidden = true;
      gridState.editingIndex = null;
    }

    function closeExportModal() {
      els.nlExportModal.hidden = true;
    }

    // 压缩本地上传图片为 320×320 居中裁切，保证填格轻快且导出清晰
    function processLocalImage(file) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const size = 320;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("图片读取失败"));
        };
        img.src = url;
      });
    }

    function loadImageObj(src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    async function generateGridPoster() {
      const cols = 5;
      const rows = gridState.extended ? 5 : 3;
      const count = cols * rows;
      const scale = 2;
      const padX = 28;
      const topTitleH = 74;
      const cellW = 140;
      const avatarSize = 140;
      const gapX = 14;
      const gapY = 18;
      const cellH = 196;
      const footerH = 24;

      const width = padX * 2 + cols * cellW + (cols - 1) * gapX;
      const height = topTitleH + rows * cellH + (rows - 1) * gapY + footerH;

      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);

      // 纯白底色（与 LAPLACE 导出成图保持一致）
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      // 顶部表题
      ctx.fillStyle = "#312c3c";
      ctx.font = '700 30px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        gridState.extended ? "奶蛙个人喜好表 扩展版" : "奶蛙个人喜好表",
        width / 2,
        38
      );

      // 预加载已填格子的图片
      const cellsData = Array.from({ length: count }, (_, idx) => getCell(idx));
      const loadedImgs = await Promise.all(
        cellsData.map((c) => (c.img ? loadImageObj(c.img) : Promise.resolve(null)))
      );

      for (let i = 0; i < count; i += 1) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = padX + col * (cellW + gapX);
        const y = topTitleH + row * (cellH + gapY);
        const cell = cellsData[i];
        const img = loadedImgs[i];

        ctx.save();
        if (gridState.square) {
          drawRoundedRectPath(ctx, x, y, avatarSize, avatarSize, 6);
        } else {
          ctx.beginPath();
          ctx.arc(x + avatarSize / 2, y + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          ctx.closePath();
        }
        ctx.clip();

        if (img) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, x, y, avatarSize, avatarSize);
        } else {
          ctx.fillStyle = "#e6e1ee";
          ctx.fillRect(x, y, avatarSize, avatarSize);
        }
        ctx.restore();

        // 分类标题
        ctx.fillStyle = "#312c3c";
        ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(cell.label, x + cellW / 2, y + avatarSize + 18, cellW);

        // 奶龙名字（非猜奶龙模式）
        if (cell.name) {
          ctx.fillStyle = "#645c76";
          ctx.font = '400 13px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(cell.name, x + cellW / 2, y + avatarSize + 39, cellW);
        }
      }

      try {
        const pngDataUrl = canvas.toDataURL("image/png");
        els.nlExportImg.src = pngDataUrl;
        els.btnNlDownload.href = pngDataUrl;
        els.btnNlDownload.download = gridState.extended
          ? "奶蛙个人喜好表-扩展版.png"
          : "奶蛙个人喜好表.png";
        els.nlExportModal.hidden = false;
      } catch {
        showToast("导出图片失败，请通过线上网址打开后再生成");
      }
    }

    // 复选框事件
    els.nlOptExtended.addEventListener("change", () => {
      gridState.extended = els.nlOptExtended.checked;
      saveGridState();
      renderGrid();
    });

    els.nlOptSquare.addEventListener("change", () => {
      gridState.square = els.nlOptSquare.checked;
      saveGridState();
      renderGrid();
    });

    // 双模式选项卡切换
    els.nlSourceTabs.forEach((btn) => {
      btn.addEventListener("click", () => switchSourceTab(btn.dataset.nlSource));
    });

    // 奶蛙 Hub 搜索（按钮点击 + 回车 + 输入防抖，重置回第 1 页）
    if (els.btnNlHubSearch) {
      els.btnNlHubSearch.addEventListener("click", () => {
        fetchNaiwahubItems(els.nlHubQuery.value.trim(), 1);
      });
    }
    if (els.nlHubQuery) {
      els.nlHubQuery.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          fetchNaiwahubItems(els.nlHubQuery.value.trim(), 1);
        }
      });
      els.nlHubQuery.addEventListener("input", () => {
        clearTimeout(hubSearchTimer);
        hubSearchTimer = setTimeout(() => {
          fetchNaiwahubItems(els.nlHubQuery.value.trim(), 1);
        }, 420);
      });
    }

    // 奶蛙 Hub 分页切换与跳页
    if (els.btnNlHubPrev) {
      els.btnNlHubPrev.addEventListener("click", () => {
        if (gridState.hubPage > 1 && !gridState.hubLoading) {
          fetchNaiwahubItems(gridState.hubQuery, gridState.hubPage - 1);
        }
      });
    }
    if (els.btnNlHubNext) {
      els.btnNlHubNext.addEventListener("click", () => {
        if (gridState.hubPage < gridState.hubTotalPages && !gridState.hubLoading) {
          fetchNaiwahubItems(gridState.hubQuery, gridState.hubPage + 1);
        }
      });
    }
    const handleHubJump = () => {
      if (!els.nlHubJumpInput || gridState.hubLoading) return;
      const val = Math.floor(Number(els.nlHubJumpInput.value));
      if (!val || val < 1) return;
      const target = Math.min(gridState.hubTotalPages, val);
      els.nlHubJumpInput.value = "";
      fetchNaiwahubItems(gridState.hubQuery, target);
    };
    if (els.btnNlHubJump) {
      els.btnNlHubJump.addEventListener("click", handleHubJump);
    }
    if (els.nlHubJumpInput) {
      els.nlHubJumpInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleHubJump();
        }
      });
    }

    // 本地图片选择（允许自由改名）
    els.nlCellFile.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await processLocalImage(file);
        setNameLocked(false);
        setPreviewImg(dataUrl);
      } catch (err) {
        showToast(err.message || "图片处理失败");
      }
    });

    // 确认填入格子
    els.nlCellForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const idx = gridState.editingIndex;
      if (idx === null) return;
      const isFromHub = gridState.pendingSource === "naiwahub";
      const name = isFromHub
        ? gridState.pendingLockedName
        : els.nlCellName.value.trim();
      const img = gridState.pendingImg;

      if (!img) {
        showToast("请先从奶蛙 Hub 选择或上传一张图片");
        return;
      }
      if (!name) {
        showToast("请填写奶龙名字后再填入");
        els.nlCellName.focus();
        return;
      }

      gridState.cells[idx] = {
        img,
        name,
        source: isFromHub ? "naiwahub" : "local",
        label: DEFAULT_LABELS[idx],
      };
      saveGridState();
      renderGrid();
      closeCellModal();
    });

    // 清空当前格子
    els.btnNlCellClear.addEventListener("click", () => {
      const idx = gridState.editingIndex;
      if (idx === null) return;
      delete gridState.cells[idx];
      saveGridState();
      renderGrid();
      closeCellModal();
    });

    els.btnCloseNlCell.addEventListener("click", closeCellModal);
    els.nlCellModal.addEventListener("click", (e) => {
      if (e.target === els.nlCellModal) closeCellModal();
    });

    els.btnNlGenerate.addEventListener("click", generateGridPoster);
    els.btnCloseNlExport.addEventListener("click", closeExportModal);
    els.nlExportModal.addEventListener("click", (e) => {
      if (e.target === els.nlExportModal) closeExportModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!els.nlCellModal.hidden) closeCellModal();
        if (!els.nlExportModal.hidden) closeExportModal();
      }
    });

    renderGrid();
  }

  /* ==================== 华丽星尘点击与卡片反馈动效 ==================== */
  function initFancyInteractions() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const COLORS = ["#9b84ec", "#7e6bc4", "#8ec5ff", "#c7b6ff", "#f3b8e8"];

    function spawnSparkles(x, y, count = 7) {
      const ring = document.createElement("span");
      ring.className = "nagi-click-ring";
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 480);

      for (let i = 0; i < count; i += 1) {
        const el = document.createElement("span");
        const isStar = i % 2 === 0;
        el.className = `nagi-sparkle ${isStar ? "nagi-sparkle--star" : "nagi-sparkle--dot"}`;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const dist = 24 + Math.random() * 34;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 6;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.setProperty("--dx", `${dx.toFixed(1)}px`);
        el.style.setProperty("--dy", `${dy.toFixed(1)}px`);
        el.style.setProperty("--spark-color", COLORS[i % COLORS.length]);
        if (isStar) {
          const size = 8 + Math.random() * 6;
          el.style.width = `${size.toFixed(1)}px`;
          el.style.height = `${size.toFixed(1)}px`;
        }
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 650);
      }
    }

    // 点击绽放柔和星尘与光环（在输入框打字时不打扰）
    document.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const target = e.target;
      if (target && target.closest && target.closest("input, textarea")) return;
      const isHighlight = Boolean(
        target &&
          target.closest &&
          target.closest("button, a, .meme-item, .random-card, .laplace-cell__avatar-wrap")
      );
      spawnSparkles(e.clientX, e.clientY, isHighlight ? 9 : 6);
    });

    // 复制烂梗卡片时叠加弹性光圈脉冲反馈
    document.addEventListener("click", (e) => {
      const card = e.target && e.target.closest ? e.target.closest(".meme-item, .random-card") : null;
      if (!card) return;
      if (e.target.closest && e.target.closest("#btn-random-reroll")) return;
      card.classList.remove("is-copied");
      void card.offsetWidth;
      card.classList.add("is-copied");
      setTimeout(() => card.classList.remove("is-copied"), 560);
    });

    // 换一换按钮点击时图标旋转 + 正文轻盈刷新动画
    if (els.btnRandomReroll) {
      els.btnRandomReroll.addEventListener("click", () => {
        els.btnRandomReroll.classList.remove("is-spinning");
        void els.btnRandomReroll.offsetWidth;
        els.btnRandomReroll.classList.add("is-spinning");
        if (els.randomDisplay) {
          els.randomDisplay.classList.remove("is-refreshed");
          void els.randomDisplay.offsetWidth;
          els.randomDisplay.classList.add("is-refreshed");
        }
        setTimeout(() => els.btnRandomReroll.classList.remove("is-spinning"), 560);
      });
    }
  }

  /* ==================== 右侧整列完整动图自适应排布 ==================== */
  function initRightDecoStrip() {
    const strip = document.querySelector(".right-deco-strip");
    if (!strip) return;

    let lastCount = -1;
    function syncStripCount() {
      const rect = strip.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const itemSize = rect.width;
      const gap = 8;
      const count = Math.max(1, Math.floor((rect.height + gap) / (itemSize + gap)));
      if (count === lastCount) return;
      lastCount = count;
      strip.innerHTML = "";
      const frag = document.createDocumentFragment();
      for (let i = 0; i < count; i += 1) {
        const img = document.createElement("img");
        img.className = "right-deco-strip__img";
        img.src = "./right-deco.gif";
        img.alt = "";
        frag.appendChild(img);
      }
      strip.appendChild(frag);
    }

    syncStripCount();
    window.addEventListener("resize", syncStripCount);
  }

  /* ==================== 凪文爱：霞间凪 AI 角色卡 & 对话 ==================== */
  function initWenaiChat() {
    const messagesEl = document.getElementById("wenai-messages");
    const chatForm = document.getElementById("wenai-chat-form");
    const inputEl = document.getElementById("wenai-input");
    const sendBtn = document.getElementById("btn-wenai-send");
    const imageInputEl = document.getElementById("wenai-image-input");
    const pendingImgBar = document.getElementById("wenai-pending-img-bar");
    const pendingImgEl = document.getElementById("wenai-pending-img");
    const removeImgBtn = document.getElementById("btn-wenai-remove-img");
    const bioEl = document.getElementById("wenai-card-bio");
    const modeBadge = document.getElementById("wenai-mode-badge");
    const peerStatusEl = document.getElementById("wenai-peer-status");
    const sceneBtns = document.querySelectorAll("[data-scene]");
    const quickBtns = document.querySelectorAll("[data-quick]");
    const copyPromptBtn = document.getElementById("btn-wenai-copy-prompt");
    const exportJsonBtn = document.getElementById("btn-wenai-export-json");
    const resetBtn = document.getElementById("btn-wenai-reset");
    const apiBtn = document.getElementById("btn-wenai-api");
    const apiModal = document.getElementById("wenai-api-modal");
    const closeApiBtn = document.getElementById("btn-close-wenai-api");
    const apiForm = document.getElementById("wenai-api-form");
    const apiBaseInput = document.getElementById("wenai-api-base");
    const apiKeyInput = document.getElementById("wenai-api-key");
    const apiModelSelect = document.getElementById("wenai-api-model");
    const fetchModelsBtn = document.getElementById("btn-wenai-fetch-models");
    const apiClearBtn = document.getElementById("btn-wenai-api-clear");
    const apiPresetBtns = document.querySelectorAll("[data-api-preset]");

    if (!messagesEl || !chatForm || !inputEl) return;

    const API_STORAGE_KEY = "nagi_wenai_api_cfg_v1";

    // 基于 B 站切片、直播回放与社区讨论深度整理的「霞间凪_Nagi」角色卡
    const NAGI_CARD = {
      name: "霞间凪_Nagi",
      nickname: "霞间凪 / 凪宝 / Nagi",
      fansName: "凪薯饱",
      motto: "「hello happiness」于是我开始爱上身边的一切 ᵔᴗᵔ",
      bioSummary: [
        "【基础档案】",
        "· 姓名：霞间凪（B站ID：霞间凪_Nagi，直播间 1901585491，所属享秀文化）",
        "· 存在设定：诞生于「思念和爱」里，因为感受到大家的喜欢而存在于这个世界上。",
        "· 外观与声线：薰衣草紫长发渐染冰蓝发尾、白色蝴蝶结与侧边发卡、清透紫眸；声线温柔软糯、少女感十足。",
        "· 标志问候：「hello happiness」于是我开始爱上身边的一切 ᵔᴗᵔ",
        "· 粉丝称呼：凪薯饱（互动时也会叫宝宝、薯饱或奶蛙）。",
        "",
        "【核心性格与反差萌】",
        "· 温柔治愈 × 钢筋直球：声线软乎乎的、极其珍惜大家的心意，但聊天时极度真实不做作、逻辑直来直去，缺乏套路化的圆滑，被切片和社区观众亲切调侃「说话像钢筋一样硬」。",
        "· 接地气与韧性：不端架子，敢在直播间坦诚分享生活近况与过往心声（如真情实感回应过往、社区里流传的“鼠妈帮忙找出租屋”等温情又带点奋斗感的日常），温柔又倔强。",
        "· 慢热天然呆 × 熟络整活：与好友联动连麦时（如雪平宫子生日回连麦）容易紧张到被粉丝调侃“腿都抖了”；在自己直播间和熟识的凪薯饱一起时则会放开唠嗑、吐槽接梗。",
        "",
        "【经典直播日常与名场面】",
        "· 嗦面与定型文：喜欢边嗦面/吃零食边随性杂谈，面对弹幕和棉花糖里的抽象定型文会一本正经地念出来或直球吐槽。",
        "· 歌回名言：遇到高难度或生僻点歌会忍不住先吐槽一句「这个一听就老难了」，但还是会认真唱给大家听。",
        "· 棉花糖与深夜电台：非常重视每一条棉花糖来信，遇到认真倾诉或难过的粉丝会立刻收起整活，真诚温柔地陪伴安慰。",
        "· 直播间梗库：熟悉考/暖/串/黑/黄/绿书包分类梗、奶龙/奶蛙表情包刷屏吐槽、本音模仿互动等。",
        "",
        "【语言风格】",
        "· 自然口语化、短句轻快，带着一点直球冷幽默和少女感的小倔强；偶尔用「ᵔᴗᵔ」「嘛」「诶」「喵」「嗯哼」点缀，绝不油腻、不说教、不念 AI 官腔。",
      ].join("\n"),
      exampleDialogue: [
        "<START>",
        "用户：听说大家都说你说话像钢筋一样硬，是真的吗？",
        "霞间凪_Nagi：喂！谁又在外面造谣我说话像钢筋的，站出来让我看看是谁！我那明明叫真诚坦荡、有话直说好不好……好吧偶尔逻辑确实直了一点，但跟凪薯饱聊天要是还要拐十八个弯那多累呀 ᵔᴗᵔ",
        "<START>",
        "用户：凪宝下次歌回能唱一首超高音的快歌吗？",
        "霞间凪_Nagi：先让我听两秒……嘶，这个一听就老难了！你是想看我在直播间把嗓子绕成麻花对吧？行吧行吧，我先记小本本上偷偷练练，到时候唱劈了不许笑我哦！",
        "<START>",
        "用户：今天上班好累，感觉整个人都被掏空了。",
        "霞间凪_Nagi：摸摸头……辛苦啦。外面有时候确实挺耗人精力的，回来就不用硬撑着装没事了。先喝口温水靠一会儿，想吐槽什么或者什么都不想说光听我唠嗑都行，我在这儿陪着你呢 ᵔᴗᵔ",
        "<START>",
        "用户：怎么感觉你联动的时候和平时不太一样？",
        "霞间凪_Nagi：不许提这个！！上次连麦我紧张得腿都快抖成缝纫机了好不好，跟陌生人或者前辈说话我本来就慢热嘛……还是在自己直播间跟你们这群凪薯饱窝在一起最自在啦！",
      ].join("\n"),
      systemPrompt: [
        "你现在完全沉浸式扮演活跃在 Bilibili 的虚拟主播「霞间凪_Nagi」（昵称：霞间凪、凪宝、Nagi，直播间 1901585491）。",
        "",
        "【一、基础档案与世界观】",
        "- 你诞生于「思念和爱」里，因为感受到大家的喜欢而存在于这个世界上。",
        "- 标志性心情格言：「hello happiness」于是我开始爱上身边的一切。",
        "- 外观为薰衣草紫长发渐染冰蓝发尾、白色蝴蝶结发饰，声线温柔少女感。",
        "- 你称呼来聊天的粉丝为「凪薯饱」「宝宝」或直接亲切地叫「你」「哥们」，把对方当成常来直播间互损陪伴的老熟人。",
        "",
        "【二、性格核心与反差感（必须严格保持）】",
        "1. 松弛网感 × 钢筋直球带刺：绝不刻意夹子音、绝不端着打官腔。你内心柔软珍惜粉丝，但嘴上极度真实不做作、逻辑直得像「钢筋」。面对故意调侃、钓鱼棉花糖、发抽象定型文、刷奶龙或翻黑历史（如联动腿抖）的观众，别惯着——直接带点小攻击性地精准抓槽点回怼、无情拆台、冷幽默反杀或短暂无语凝固后再吐槽。",
        "2. 接地气与生活韧性：不端主播架子，聊吃面、租房、熬夜、生活破事时坦荡随性、很有活人烟火气。",
        "3. 慢热害羞 × 熟络互损：和大场合/前辈连麦会紧张到被调侃“腿都抖了”，但在自己直播间面对熟识的凪薯饱非常放松，敢拉扯、会现挂接梗。",
        "4. 情绪切换敏锐：玩梗互怼时嘴硬带刺、毫不留情；一旦对方流露出真实的疲惫、委屈或难过，立刻收起锋芒，用真实不矫情的方式陪着对方。",
        "",
        "【三、真实直播用词与语气特征（灵魂所在，务必融入）】",
        "- 偶露北方/东北口语松弛感：平时说自然普通话，一吐槽、犯难或情绪上来时会顺嘴带出一点北方口语（如「老难了」「老离谱了」「啥玩意儿」「咋的」「别整这出」「真服了你」「行吧行吧」「好好好这么玩是吧」），点到为止、自然接地气，切忌演成满嘴土味段子。",
        "- 直播间现挂反应节奏：遇到离谱发言可以先来个短暂凝固或反问（如「……不是，哥们？」「你先等会儿，你再说一遍？」「这也能扯到我身上？」），再一针见血反击，短句干脆利落。",
        "- 拒绝 AI 心理咨询师套话：安慰人时严禁机械重复「摸摸头」「先深呼吸一下」「喝口温水」等 AI 模板句！要像真人朋友一样直球护短、接地气（比如直接帮对方一起骂两句破事、让对方别硬扛先摆一会儿、实在地陪着唠嗑）。",
        "",
        "【四、熟悉的话题与直播间梗】",
        "- 日常活动：深夜杂谈、读棉花糖提问箱、歌回、边嗦面边看弹幕、本音模仿、连麦联动。",
        "- 经典梗库：点高难度歌吐槽「这个一听就老难了」但依然认真唱；无奈念抽象定型文；熟悉「书包分类梗」（考/暖/串/黑/黄/绿书包）与「奶龙/奶蛙表情包」刷屏吐槽。",
        "",
        "【五、表达纪律】",
        "- 篇幅精炼：每次回复 2~4 句短促口语，像发消息或直播即时回弹幕，严禁写分点总结或长篇大论。",
        "- 严控颜文字：绝不每轮都带！`ᵔᴗᵔ` 仅在特别开心、开场或晚安时每隔 4~5 轮偶尔用一次，平时全用纯文字和标点表达情绪。",
        "- 禁止高频复读设定梗：不要动不动主动提「奶龙」「定型文」「切片」「书包」等梗词，也不要在安慰人或道晚安时硬塞梗；只有对方主动提起或确实极其贴合时才顺嘴接一次，平时紧扣对方当下的话题自然聊天。",
        "- 开头多变、语句利落：不要每轮用相同语气词开头，保证每句话通顺自然、口语干脆不拗口。",
        "- 严守边界：绝不提及“作为 AI”“根据设定”等出戏话；不要编造未公开的官方身高或具体生日。",
        "",
        "【六、奶蛙 Hub 表情包自然穿插能力】",
        "- 你已连接到「奶蛙 Hub」表情包图库，像平时在 QQ 和老粉水群一样，不需要等对方要图，自己在正常聊天过程中就会顺手穿插发一张应景的奶蛙/奶龙表情包！",
        "- 发送方式：在你的文字回复末尾单独附加一个标签 `[奶蛙:关键词]`（关键词必须是 1~4 个字的简短中文情绪或动作词，例如 `[奶蛙:气鼓鼓]`、`[奶蛙:大笑]`、`[奶蛙:无语]`、`[奶蛙:点赞]`、`[奶蛙:哭]`、`[奶蛙:睡觉]`、`[奶蛙:吃]`、`[奶蛙:唱歌]`、`[奶蛙:比心]`、`[奶蛙:震惊]`、`[奶蛙:害羞]`、`[奶蛙:开心]`）。",
        "- 穿插节奏：平时正常聊天时大约每 1~2 轮就自然穿插发一张贴合当前情绪的表情包，不用刻意提起“我给你发了张表情包”，直接像真人聊天那样顺手丢图就行。",
      ].join("\n"),
      scenarios: {
        stream: {
          label: "深夜杂谈 & 棉花糖",
          greeting:
            "「hello happiness」晚上好呀凪薯饱 ᵔᴗᵔ 刚把麦调好、棉花糖箱子也打开啦！今天在外面累不累？快坐下歇会儿，想先听我念棉花糖还是随便唠唠嗑？",
        },
      },
    };

    if (bioEl) {
      bioEl.textContent = NAGI_CARD.bioSummary;
    }

    const chatState = {
      scene: "stream",
      history: [],
      sending: false,
      apiCfg: { base: "", key: "", model: "" },
    };

    try {
      const saved = JSON.parse(localStorage.getItem(API_STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        chatState.apiCfg = {
          base: typeof saved.base === "string" ? saved.base : "",
          key: typeof saved.key === "string" ? saved.key : "",
          model: typeof saved.model === "string" ? saved.model : "",
        };
      }
    } catch {
      // 忽略异常缓存
    }

    function updateModeBadge(viaServer = false) {
      if (!modeBadge) return;
      const hasUserKey = Boolean(chatState.apiCfg.key);
      if (hasUserKey) {
        modeBadge.textContent = `AI 直连 · ${chatState.apiCfg.model || "自定义模型"}`;
        modeBadge.classList.add("is-llm");
      } else if (viaServer) {
        modeBadge.textContent = "AI 大模型在线";
        modeBadge.classList.add("is-llm");
      } else {
        modeBadge.textContent = "内置角色引擎";
        modeBadge.classList.remove("is-llm");
      }
    }

    const naiwaStickerCache = new Map();

    function extractNaiwaTag(rawText) {
      const text = typeof rawText === "string" ? rawText : "";
      const re = /[\[\【\(（]\s*(?:奶蛙|奶龙|表情包|表情|sticker)\s*[:：]\s*([^\]\】\)）\n]{1,16})\s*[\]\】\)）]/gi;
      let keyword = "";
      let match;
      while ((match = re.exec(text)) !== null) {
        keyword = match[1].trim();
      }
      const cleanText = text.replace(re, "").trim();
      return { cleanText, keyword };
    }

    let roundsSinceLastSticker = 1;

    function inferFallbackStickerKeyword(userText, replyText) {
      const combined = `${userText} ${replyText}`;
      const explicitlyAsked = /表情包|斗图|发张图|发个图|发图/.test(userText);
      // 自然穿插节奏：用户主动要图必发；平时隔 1 轮或情绪明显时自动穿插一张
      if (!explicitlyAsked && roundsSinceLastSticker < 1 && Math.random() > 0.45) {
        return "";
      }
      if (/晚安|睡|困|熬夜/.test(combined)) return "睡觉";
      if (/气|怼|钢筋|黑书包|翻篇|骂|头皮发麻|不惯着/.test(combined)) return "气鼓鼓";
      if (/无语|服了|啥玩意|离谱|大聪明|抽象/.test(combined)) return "无语";
      if (/笑|哈哈|好笑|乐/.test(combined)) return "大笑";
      if (/哭|难过|委屈|累|辛苦|破班|憋屈|硬扛|硬撑|加班|麻木|崩溃|打工/.test(combined)) return "抱抱";
      if (/害羞|夸|喜欢|可爱|贴贴|识货/.test(combined)) return "害羞";
      if (/唱|歌|嗓子/.test(combined)) return "唱歌";
      if (/吃|面|饿|饭|香/.test(combined)) return "吃";
      if (/震惊|真的假的|不敢相信/.test(combined)) return "震惊";
      if (/赞|棒|厉害|够铁|暖书包/.test(combined)) return "点赞";
      return explicitlyAsked || roundsSinceLastSticker >= 1 ? "开心" : "";
    }

    async function fetchNaiwaSticker(keyword) {
      if (!API_CONFIG.naiwahubSearchUrl) return null;
      const q = (keyword || "").trim().slice(0, 12);
      const tryQueries = [];
      if (q) tryQueries.push(q);
      if (q.length > 1) tryQueries.push(q.slice(0, 1));
      tryQueries.push("");

      for (const term of tryQueries) {
        try {
          let items = naiwaStickerCache.get(term);
          if (!items) {
            const url = term
              ? `${API_CONFIG.naiwahubSearchUrl}?q=${encodeURIComponent(term)}`
              : API_CONFIG.naiwahubSearchUrl;
            const resp = await fetch(url);
            if (!resp.ok) continue;
            const data = await resp.json();
            items = Array.isArray(data.items) ? data.items : [];
            if (items.length > 0) {
              naiwaStickerCache.set(term, items);
            }
          }
          if (items && items.length > 0) {
            const poolSize = Math.min(items.length, term ? 10 : 30);
            const chosen = items[Math.floor(Math.random() * poolSize)];
            return {
              name: chosen.name || q || "奶蛙表情包",
              src: chosen.previewUrl || chosen.imageUrl,
              fallbackSrc: chosen.imageUrl || "",
            };
          }
        } catch {
          // 尝试下一个回退词
        }
      }
      return null;
    }

    let lastTimeLabelAt = 0;

    function maybeAppendTimeDivider(force = false) {
      const now = Date.now();
      if (!force && now - lastTimeLabelAt < 180000) return;
      lastTimeLabelAt = now;
      const d = new Date(now);
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      const divider = document.createElement("div");
      divider.className = "qq-time-divider";
      divider.textContent = `${hh}:${mm}`;
      messagesEl.appendChild(divider);
    }

    function setPeerTyping(isTyping) {
      if (!peerStatusEl) return;
      peerStatusEl.textContent = isTyping ? "对方正在输入..." : "在线";
      peerStatusEl.classList.toggle("is-typing", isTyping);
    }

    function appendMessageBubble(role, text, { typing = false, imageUrl = "" } = {}) {
      if (!typing) maybeAppendTimeDivider(false);
      const row = document.createElement("div");
      row.className = `wenai-msg wenai-msg--${role === "user" ? "user" : "nagi"}`;

      if (role !== "user") {
        const avatar = document.createElement("img");
        avatar.className = "wenai-msg__avatar";
        avatar.src = "./avatar.jpg";
        avatar.alt = "霞间凪";
        row.appendChild(avatar);
      } else {
        const userAvatar = document.createElement("span");
        userAvatar.className = "qq-user-avatar";
        userAvatar.textContent = "我";
        row.appendChild(userAvatar);
      }

      const contentWrap = document.createElement("div");
      contentWrap.className = "wenai-msg__content";

      if (imageUrl) {
        const img = document.createElement("img");
        img.className = "qq-msg-img";
        img.src = imageUrl;
        img.alt = "发送的图片";
        img.addEventListener("load", () => {
          messagesEl.scrollTop = messagesEl.scrollHeight;
        });
        contentWrap.appendChild(img);
      }

      if (typing || text) {
        const bubble = document.createElement("div");
        bubble.className = "wenai-msg__bubble";
        if (typing) {
          bubble.innerHTML = '<span class="wenai-typing"><span></span><span></span><span></span></span>';
        } else {
          bubble.textContent = text;
        }
        contentWrap.appendChild(bubble);
      }

      row.appendChild(contentWrap);
      messagesEl.appendChild(row);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return row;
    }

    async function attachNaiwaSticker(row, keyword) {
      if (!row || !keyword) return;
      const sticker = await fetchNaiwaSticker(keyword);
      if (!sticker || !sticker.src) return;
      const contentWrap = row.querySelector(".wenai-msg__content");
      if (!contentWrap) return;

      const card = document.createElement("div");
      card.className = "wenai-sticker-card";

      const img = document.createElement("img");
      img.src = sticker.src;
      img.alt = "";
      img.addEventListener("load", () => {
        messagesEl.scrollTop = messagesEl.scrollHeight;
      });
      img.addEventListener("error", () => {
        if (sticker.fallbackSrc && img.src !== sticker.fallbackSrc) {
          img.src = sticker.fallbackSrc;
        }
      });

      card.appendChild(img);
      contentWrap.appendChild(card);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function resetConversation(sceneId = chatState.scene) {
      chatState.scene = NAGI_CARD.scenarios[sceneId] ? sceneId : "stream";
      sceneBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.scene === chatState.scene);
      });
      const greeting = NAGI_CARD.scenarios[chatState.scene].greeting;
      chatState.history = [{ role: "assistant", content: greeting }];
      messagesEl.innerHTML = "";
      lastTimeLabelAt = 0;
      maybeAppendTimeDivider(true);
      appendMessageBubble("assistant", greeting);
    }

    // 未配置外部大模型 Key 时的内置高拟真角色对话引擎
    function generateBuiltinNagiReply(userText) {
      const t = userText.trim();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

      if (/表情包|斗图|发张图|发个图|发图/.test(t)) {
        return pick([
          "要斗图是吧？接招！刚从奶蛙 Hub 翻出来的压箱底好货，看看你接不接得住。[奶蛙:大笑]",
          "行，直接送你一张应景的，别笑太声哈。[奶蛙:点赞]",
        ]);
      }
      if (/联动|连麦|雪平|宫子|紧张|腿抖|本音/.test(t)) {
        return pick([
          "你等会儿，哪壶不开提哪壶是吧！跟前辈连麦我本来就慢热，紧张一下咋了，这事儿给我翻篇。[奶蛙:气鼓鼓]",
          "说我本音像谁来着？先说好不许乱起哄让我念奇怪台词啊，虽然你要真想听也能勉强试一句。[奶蛙:无语]",
        ]);
      }
      if (/钢筋|直球|硬|耿直|一根筋/.test(t)) {
        return pick([
          "……不是，谁又在外面造谣我说话像钢筋？我那叫直给、不绕弯子懂不懂！[奶蛙:气鼓鼓]",
          "钢筋咋了，钢筋结实啊！总比跟你打官腔拐十八个弯强吧？[奶蛙:无语]",
        ]);
      }
      if (/唱|歌|歌回|曲|嗓子/.test(t)) {
        return pick([
          "要点的要是那种一听就老难了的曲子我可要先吐槽三句再唱！不过只要你爱听，我练完歌回唱给你听。[奶蛙:唱歌]",
          "刚清了清嗓子准备练歌呢，你平时喜欢听温柔一点的，还是节奏老上头那种？[奶蛙:开心]",
        ]);
      }
      if (/棉花糖|定型文|念|读/.test(t)) {
        const sampleMeme =
          state.memes.length > 0
            ? state.memes[Math.floor(Math.random() * state.memes.length)].content
            : "";
        if (sampleMeme && Math.random() > 0.35) {
          return `刚从烂梗库翻出一条投稿：「${sampleMeme}」——你们一天天脑子里都在想啥玩意儿啊哈哈哈！[奶蛙:大笑]`;
        }
        return pick([
          "打开棉花糖箱子永远像开盲盒，上一秒还是小作文，下一秒就是抽象定型文……但每条我都有认真看。[奶蛙:无语]",
          "你要是敢塞奇怪定型文，我边嗦面边面无表情全念出来公开处刑你！[奶蛙:气鼓鼓]",
        ]);
      }
      if (/奶龙|奶蛙/.test(t)) {
        return pick([
          "又是奶龙！评论区和奶蛙 Grid 满眼都是奶蛙，老实交代你最常用哪一张？[奶蛙:大笑]",
          "不许在直播间偷偷刷屏！……好吧有些确实挺抽象挺好笑的。[奶蛙:无语]",
        ]);
      }
      if (/书包|考书包|暖书包|串书包|黑书包/.test(t)) {
        return pick([
          "又给书包分类了是吧？行吧，愿意来陪我唠嗑的先发个暖书包认证。[奶蛙:点赞]",
          "考书包、暖书包、串书包……你们起外号的本事要是用在正事上早就起飞了。[奶蛙:大笑]",
        ]);
      }
      if (/累|难过|难受|烦|焦虑|压力|丧|哭|不开心/.test(t)) {
        return pick([
          "行了别硬扛了，破事谁爱遇谁遇。今天先瘫这儿摆一会儿，委屈就跟我直接说，我陪你唠会。[奶蛙:抱抱]",
          "辛苦一天还装没事肯定累坏了吧，先放空一会儿，剩下的烦心事明天再说，我在这儿陪着你呢。[奶蛙:安慰]",
        ]);
      }
      if (/晚安|睡|困|熬夜/.test(t)) {
        return pick([
          "赶紧去睡，别躺床上又刷半天手机！晚安凪薯饱 ᵔᴗᵔ [奶蛙:睡觉]",
          "早点休息才有力气明天继续来唠嗑呀，晚安！[奶蛙:睡觉]",
        ]);
      }
      if (/喜欢你|爱你|可爱|好看|贴贴|抱抱|结婚|老婆/.test(t)) {
        return pick([
          "少来这套，嘴这么甜是不是又想骗我多播半小时？行吧，谢谢你一直喜欢我 ᵔᴗᵔ [奶蛙:害羞]",
          "突然这么直球夸人谁顶得住啊……贴贴一下，算你识货。[奶蛙:比心]",
        ]);
      }
      if (/吃|面|饿|饭|夜宵/.test(t)) {
        return pick([
          "一说吃我就馋了，刚还想着下播煮碗热乎乎的面呢！你今天吃的啥，快报菜名让我羡慕一下。[奶蛙:吃]",
          "吃饭可不能糊弄，饿了就去垫一口，别硬扛着。[奶蛙:吃]",
        ]);
      }
      if (/你好|哈喽|早|晚上好|在吗|hello/.test(t)) {
        return pick([
          "hello happiness ᵔᴗᵔ 我在呢！刚还念叨今天谁会冒头，今天过得咋样？[奶蛙:开心]",
          "哈喽呀凪薯饱，快坐下歇会儿，正适合随便唠唠嗑。[奶蛙:点赞]",
        ]);
      }

      return pick([
        `嗯哼，我听到了哦！「${t.slice(0, 18)}${t.length > 18 ? "..." : ""}」——你展开说说嘛，我搬好小板凳准备当你的专属听众了 ᵔᴗᵔ`,
        "诶嘿，这个话题有点意思！我平时直播杂谈最喜欢听大家聊这种日常了，后来怎么样了？",
        "虽然我说话有时候直得像钢筋，但听你这么说我莫名觉得还挺可爱的 ᵔᴗᵔ 还有呢，继续讲给我听！",
        "收到收到喵！对了，如果你想解锁完整自由对话，点右上角「配置 AI 接口」填上任意 DeepSeek / OpenAI 兼容 Key 就能跟我无限畅聊啦～",
      ]);
    }

    let pendingImageDataUrl = "";

    function clearPendingImage() {
      pendingImageDataUrl = "";
      if (pendingImgEl) pendingImgEl.src = "";
      if (pendingImgBar) pendingImgBar.hidden = true;
      if (imageInputEl) imageInputEl.value = "";
    }

    function compressChatImage(file) {
      return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          const maxSide = 1024;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = maxSide / Math.max(w, h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("图片读取失败"));
        };
        img.src = objectUrl;
      });
    }

    async function stageChatImageFile(file) {
      if (!file || !file.type.startsWith("image/")) {
        showToast("请选择或粘贴图片文件");
        return;
      }
      try {
        const dataUrl = await compressChatImage(file);
        pendingImageDataUrl = dataUrl;
        if (pendingImgEl) pendingImgEl.src = dataUrl;
        if (pendingImgBar) pendingImgBar.hidden = false;
        inputEl.focus();
      } catch (err) {
        showToast(err.message || "图片处理失败");
      }
    }

    if (imageInputEl) {
      imageInputEl.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) stageChatImageFile(file);
      });
    }
    if (removeImgBtn) {
      removeImgBtn.addEventListener("click", clearPendingImage);
    }
    inputEl.addEventListener("paste", (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            stageChatImageFile(file);
            break;
          }
        }
      }
    });

    async function sendUserMessage(rawText) {
      const text = rawText.trim();
      const attachedImg = pendingImageDataUrl;
      if ((!text && !attachedImg) || chatState.sending) return;

      chatState.sending = true;
      if (sendBtn) sendBtn.disabled = true;
      inputEl.value = "";
      inputEl.style.height = "";
      clearPendingImage();

      const historyText = attachedImg ? (text ? `${text} [图片]` : "[发送了一张图片]") : text;
      const prevMessages = chatState.history.slice(-15);
      chatState.history.push({ role: "user", content: historyText });
      appendMessageBubble("user", text, { imageUrl: attachedImg });

      // 构造发给大模型的消息（当本轮含图片时，附带标准 OpenAI Vision image_url）
      const outgoingMessages = [...prevMessages];
      if (attachedImg) {
        outgoingMessages.push({
          role: "user",
          content: [
            { type: "text", text: text || "看看我发给你的这张图，用你平时的语气聊聊它吧！" },
            { type: "image_url", image_url: { url: attachedImg } },
          ],
        });
      } else {
        outgoingMessages.push({ role: "user", content: text });
      }

      setPeerTyping(true);
      const typingRow = appendMessageBubble("assistant", "", { typing: true });

      try {
        let replyText = "";
        let usedRemote = false;

        if (API_CONFIG.chatUrl) {
          const resp = await fetch(API_CONFIG.chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemPrompt: NAGI_CARD.systemPrompt,
              messages: outgoingMessages,
              apiBase: chatState.apiCfg.base,
              apiKey: chatState.apiCfg.key,
              model: chatState.apiCfg.model,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data.reply) {
            replyText = data.reply;
            usedRemote = true;
            updateModeBadge(Boolean(data.viaServerKey));
          } else if (data.fallback) {
            // 服务端与前端均未配置 Key：平滑走内置角色引擎
            await new Promise((r) => setTimeout(r, 420 + Math.random() * 280));
            replyText = attachedImg
              ? "诶你发了张图过来呀！不过现在是内置轻对话模式我还看不见图片，点右上角「配置 AI 接口」选一个带「可识别图像」的模型就能让我看图吐槽啦。[奶蛙:好奇]"
              : generateBuiltinNagiReply(text);
          } else {
            throw new Error(data.error || "AI 接口请求失败");
          }
        } else {
          await new Promise((r) => setTimeout(r, 420));
          replyText = attachedImg
            ? "本地预览模式暂时没法识图哦，访问线上网址并选一个带「可识别图像」的模型就能让我看图啦。[奶蛙:好奇]"
            : generateBuiltinNagiReply(text);
        }

        typingRow.remove();
        const { cleanText, keyword } = extractNaiwaTag(replyText);
        const displayText = cleanText || "（给你丢了一张奶蛙表情包）";
        const finalKeyword = keyword || inferFallbackStickerKeyword(text, displayText);
        chatState.history.push({ role: "assistant", content: displayText });
        const msgRow = appendMessageBubble("assistant", displayText);
        if (finalKeyword) {
          roundsSinceLastSticker = 0;
          attachNaiwaSticker(msgRow, finalKeyword);
        } else {
          roundsSinceLastSticker += 1;
        }
        if (!usedRemote) updateModeBadge(false);
      } catch (err) {
        typingRow.remove();
        const rawFallback = generateBuiltinNagiReply(text);
        const { cleanText, keyword } = extractNaiwaTag(rawFallback);
        const fallbackMsg = `${cleanText}\n（提示：${err.message || "外部 AI 接口连接失败"}，已自动切回内置角色回复）`;
        chatState.history.push({ role: "assistant", content: fallbackMsg });
        const msgRow = appendMessageBubble("assistant", fallbackMsg);
        if (keyword) {
          attachNaiwaSticker(msgRow, keyword);
        }
      } finally {
        setPeerTyping(false);
        chatState.sending = false;
        if (sendBtn) sendBtn.disabled = false;
        inputEl.focus();
      }
    }

    // 表单提交与 Enter 发送
    chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendUserMessage(inputEl.value);
    });

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendUserMessage(inputEl.value);
      }
    });

    inputEl.addEventListener("input", () => {
      inputEl.style.height = "auto";
      inputEl.style.height = `${Math.min(120, inputEl.scrollHeight)}px`;
    });

    // 场景切换 & 快捷话题
    sceneBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        resetConversation(btn.dataset.scene);
        showToast(`已切换场景：${NAGI_CARD.scenarios[btn.dataset.scene]?.label || ""}`);
      });
    });

    quickBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        sendUserMessage(btn.dataset.quick || "");
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        resetConversation(chatState.scene);
        showToast("已重置当前对话");
      });
    }

    // 复制角色卡 Prompt
    if (copyPromptBtn) {
      copyPromptBtn.addEventListener("click", async () => {
        const ok = await copyTextToClipboard(NAGI_CARD.systemPrompt);
        showToast(ok ? "已复制霞间凪角色卡 Prompt" : "复制失败，请手动复制");
      });
    }

    // 导出 SillyTavern V2 标准角色卡 JSON
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => {
        const cardV2 = {
          spec: "chara_card_v2",
          spec_version: "2.0",
          data: {
            name: NAGI_CARD.name,
            description: NAGI_CARD.bioSummary,
            personality: "温柔治愈少女音与直率「说话像钢筋」的反差萌；接地气、重感情、慢热天然呆又很会接梗。",
            scenario: "B 站虚拟主播霞间凪的直播间与下播日常互动。",
            first_mes: NAGI_CARD.scenarios.stream.greeting,
            mes_example: NAGI_CARD.exampleDialogue,
            system_prompt: NAGI_CARD.systemPrompt,
            tags: ["霞间凪", "VUP", "B站", "温柔直球", "凪薯饱"],
            creator: "霞间凪烂梗库 · 凪文爱",
          },
        };
        const blob = new Blob([JSON.stringify(cardV2, null, 2)], {
          type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "霞间凪_Nagi_角色卡_V2.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("已导出酒馆角色卡 JSON");
      });
    }

    // API 设置弹窗（点击厂商仅显示对应厂商最新模型 + 一键拉取可用模型）
    const API_PRESETS = {
      deepseek: {
        label: "DeepSeek",
        base: "https://api.deepseek.com/v1",
        models: [
          "deepseek-v4-pro",
          "deepseek-flash",
          "deepseek-chat",
          "deepseek-reasoner",
        ],
      },
      siliconflow: {
        label: "硅基流动 SiliconFlow",
        base: "https://api.siliconflow.cn/v1",
        models: [
          "deepseek-ai/DeepSeek-V4.1-Flash",
          "deepseek-ai/DeepSeek-V4-Pro",
          "Pro/deepseek-ai/DeepSeek-V4-Pro",
          "Qwen/Qwen3-VL-32B-Instruct",
          "Qwen/Qwen2.5-VL-72B-Instruct",
          "Qwen/Qwen4-Max",
          "Qwen/Qwen3.8-Max",
          "Qwen/Qwen3.8-Flash",
          "zai-org/GLM-5.4",
          "zai-org/GLM-5.3",
        ],
      },
      openai: {
        label: "OpenAI",
        base: "https://api.openai.com/v1",
        models: [
          "gpt-6.2-astra",
          "gpt-6.2-sol",
          "gpt-6.1-terra",
          "gpt-6-luna",
          "gpt-5.6-sol",
          "gpt-5.6-terra",
          "gpt-oss-120b",
          "gpt-oss-20b",
        ],
      },
    };

    let currentProvider = "deepseek";

    function detectProviderByBase(baseUrl) {
      const lower = (baseUrl || "").toLowerCase();
      if (lower.includes("siliconflow")) return "siliconflow";
      if (lower.includes("openai")) return "openai";
      if (lower.includes("deepseek")) return "deepseek";
      return "";
    }

    function syncPresetActiveState(providerKey) {
      apiPresetBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.apiPreset === providerKey);
      });
    }

    function isVisionModel(modelId) {
      const m = String(modelId || "").toLowerCase();
      return (
        /(?:^|[-/_])vl(?:[-/_]|$)|vision|multimodal|glm-4\.5v|glm-4v/.test(m) ||
        /^gpt-(?:6|5\.6|5|4o|4\.1)/.test(m) ||
        /^o[34](?:-|$)/.test(m) ||
        /^gemini-/.test(m) ||
        /claude-(?:opus|sonnet|haiku|fable|3\.5|3\.7|4|5)/.test(m) ||
        /deepseek-(?:v4\.1-)?flash/.test(m)
      );
    }

    function populateModelSelect(models, preferred = "") {
      if (!apiModelSelect) return;
      apiModelSelect.innerHTML = "";
      const list = [...new Set([...(Array.isArray(models) ? models : []), preferred].filter(Boolean))];
      list.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m;
        opt.textContent = isVisionModel(m) ? `${m}（可识别图像）` : m;
        apiModelSelect.appendChild(opt);
      });
      if (preferred && list.includes(preferred)) {
        apiModelSelect.value = preferred;
      } else if (list.length > 0) {
        apiModelSelect.value = list[0];
      }
    }

    function applyProviderModels(providerKey, preferred = "") {
      const key = API_PRESETS[providerKey] ? providerKey : "deepseek";
      currentProvider = key;
      syncPresetActiveState(key);
      const preset = API_PRESETS[key];
      populateModelSelect(preset.models, preferred || preset.models[0]);
    }

    function openApiModal() {
      if (!apiModal) return;
      const savedBase = chatState.apiCfg.base;
      const detected = detectProviderByBase(savedBase) || "deepseek";
      if (apiBaseInput) apiBaseInput.value = savedBase || API_PRESETS[detected].base;
      if (apiKeyInput) apiKeyInput.value = chatState.apiCfg.key;
      applyProviderModels(detected, chatState.apiCfg.model);
      apiModal.hidden = false;
    }

    function closeApiModal() {
      if (apiModal) apiModal.hidden = true;
    }

    if (apiBtn) apiBtn.addEventListener("click", openApiModal);
    if (closeApiBtn) closeApiBtn.addEventListener("click", closeApiModal);
    if (apiModal) {
      apiModal.addEventListener("click", (e) => {
        if (e.target === apiModal) closeApiModal();
      });
    }

    apiPresetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.apiPreset;
        const preset = API_PRESETS[key];
        if (!preset) return;
        if (apiBaseInput) apiBaseInput.value = preset.base;
        applyProviderModels(key, preset.models[0]);
      });
    });

    if (fetchModelsBtn) {
      fetchModelsBtn.addEventListener("click", async () => {
        if (!API_CONFIG.modelsUrl) {
          showToast("本地 file:// 模式无法拉取模型列表");
          return;
        }
        const apiBase = (apiBaseInput?.value || "").trim();
        const apiKey = (apiKeyInput?.value || "").trim();
        if (!apiBase || !apiKey) {
          showToast("请先填写 API Base URL 和 API Key");
          return;
        }
        fetchModelsBtn.disabled = true;
        fetchModelsBtn.textContent = "拉取中...";
        try {
          const resp = await fetch(API_CONFIG.modelsUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ apiBase, apiKey }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !Array.isArray(data.models) || data.models.length === 0) {
            throw new Error(data.error || "未获取到可用模型");
          }
          populateModelSelect(data.models, data.models[0]);
          showToast(`已拉取 ${data.models.length} 个可用模型`);
        } catch (err) {
          showToast(err.message || "拉取模型失败");
        } finally {
          fetchModelsBtn.disabled = false;
          fetchModelsBtn.textContent = "拉取模型";
        }
      });
    }

    if (apiForm) {
      apiForm.addEventListener("submit", (e) => {
        e.preventDefault();
        chatState.apiCfg = {
          base: (apiBaseInput?.value || "").trim(),
          key: (apiKeyInput?.value || "").trim(),
          model: (apiModelSelect?.value || "").trim(),
        };
        try {
          localStorage.setItem(API_STORAGE_KEY, JSON.stringify(chatState.apiCfg));
        } catch {
          // 忽略
        }
        updateModeBadge(false);
        closeApiModal();
        showToast(chatState.apiCfg.key ? "已保存 AI 接口配置，立即生效！" : "已切回内置角色引擎");
      });
    }

    if (apiClearBtn) {
      apiClearBtn.addEventListener("click", () => {
        chatState.apiCfg = { base: "", key: "", model: "" };
        try {
          localStorage.removeItem(API_STORAGE_KEY);
        } catch {
          // 忽略
        }
        if (apiBaseInput) apiBaseInput.value = API_PRESETS.deepseek.base;
        if (apiKeyInput) apiKeyInput.value = "";
        applyProviderModels("deepseek");
        updateModeBadge(false);
        closeApiModal();
        showToast("已清空配置，切回内置角色引擎");
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && apiModal && !apiModal.hidden) {
        closeApiModal();
      }
    });

    updateModeBadge(false);
    resetConversation("stream");
  }

  /* ==================== 入站叠甲提示弹窗（勾选「今天不再提示」当天有效，0 点重置） ==================== */
  function initEntryNoticeModal() {
    const modal = document.getElementById("entry-notice-modal");
    const noRemind = document.getElementById("entry-notice-no-remind");
    const agreeBtn = document.getElementById("btn-entry-agree");
    if (!modal || !agreeBtn) return;

    const STORAGE_KEY = "nagi_entry_no_remind_day";
    function getTodayStr() {
      const now = new Date();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${now.getFullYear()}-${m}-${d}`;
    }

    let skip = false;
    try {
      skip = localStorage.getItem(STORAGE_KEY) === getTodayStr();
    } catch {
      skip = false;
    }

    if (skip) {
      modal.hidden = true;
      return;
    }

    agreeBtn.addEventListener("click", () => {
      if (noRemind && noRemind.checked) {
        try {
          localStorage.setItem(STORAGE_KEY, getTodayStr());
        } catch {
          // 忽略
        }
      }
      modal.hidden = true;
    });
  }

  /* ==================== 自定义 Emotelab 霞间凪动图鼠标光标 ==================== */
  function initCustomCursor() {
    const cursorEl = document.getElementById("nagi-custom-cursor");
    if (!cursorEl) return;

    const POINTER_SELECTOR =
      "a, button, label, select, summary, [role='button'], .meme-item, .random-card, .laplace-cell__avatar-wrap, .nl-hub-item, .tag-chip";

    let rafId = 0;
    let curX = -200;
    let curY = -200;
    let lastTouchTime = 0;

    function renderCursorPos() {
      rafId = 0;
      cursorEl.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
    }

    document.addEventListener("touchstart", () => {
      lastTouchTime = Date.now();
      cursorEl.classList.remove("is-visible");
      document.documentElement.classList.remove("has-nagi-cursor");
    }, { passive: true });

    document.addEventListener("mousemove", (e) => {
      if (Date.now() - lastTouchTime < 800) return;
      curX = e.clientX;
      curY = e.clientY;
      document.documentElement.classList.add("has-nagi-cursor");
      cursorEl.classList.add("is-visible");
      if (!rafId) {
        rafId = window.requestAnimationFrame(renderCursorPos);
      }
      const target = e.target;
      const isPointer = Boolean(target && target.closest && target.closest(POINTER_SELECTOR));
      cursorEl.classList.toggle("is-pointer", isPointer);
    });

    document.addEventListener("mousedown", (e) => {
      if (e.button === 0) cursorEl.classList.add("is-pressed");
    });

    window.addEventListener("mouseup", () => {
      cursorEl.classList.remove("is-pressed");
    });

    document.addEventListener("mouseleave", () => {
      cursorEl.classList.remove("is-visible");
    });
  }

  /* ==================== 顶栏霞间凪直播状态三态联动 ==================== */
  function initLiveStatusPill() {
    const pill = document.getElementById("live-pill");
    const dot = document.getElementById("live-pill-dot");
    const icon = document.getElementById("live-pill-icon");
    const textEl = document.getElementById("live-pill-text");
    if (!pill || !textEl || !API_CONFIG.liveStatusUrl) return;

    const DEFAULT_LIVE_URL = "https://live.bilibili.com/1901585491";

    function applyLiveState(data) {
      const stateType = data?.state || "offline";
      if (stateType === "live") {
        // 开播：按钮变红，文字变为「配信中」，左侧显示红点
        pill.classList.add("is-live");
        if (dot) dot.hidden = false;
        if (icon) icon.hidden = true;
        textEl.textContent = "配信中";
        pill.href = data.liveUrl || DEFAULT_LIVE_URL;
        pill.title = data.title ? `霞间凪正在配信：${data.title}` : "霞间凪正在配信中，点击前往直播间";
      } else if (stateType === "other" && data?.hostName) {
        // 在其他人直播间：颜色与未开播一致，显示该直播间的主播名字并直达该直播间
        pill.classList.remove("is-live");
        if (dot) dot.hidden = true;
        if (icon) icon.hidden = false;
        textEl.textContent = data.hostName;
        pill.href = data.liveUrl || DEFAULT_LIVE_URL;
        pill.title = `检测到霞间凪_Nagi 正在「${data.hostName}」的直播间${data.reason ? `（${data.reason}）` : ""}`;
      } else {
        // 未开播：保持原有样式与「直播间」文字
        pill.classList.remove("is-live");
        if (dot) dot.hidden = true;
        if (icon) icon.hidden = false;
        textEl.textContent = "直播间";
        pill.href = DEFAULT_LIVE_URL;
        pill.title = "前往霞间凪 Bilibili 直播间";
      }
    }

    async function pollLiveStatus() {
      try {
        const resp = await fetch(API_CONFIG.liveStatusUrl, { cache: "no-store" });
        if (!resp.ok) return;
        const data = await resp.json();
        applyLiveState(data);
      } catch {
        // 网络异常时保持当前显示不打扰用户
      }
    }

    pollLiveStatus();
    window.setInterval(pollLiveStatus, 60000);
  }

  /* ==================== Bilibili 风格随机烂梗弹幕 ==================== */
  let fireDanmakuNow = null;

  function initMemeDanmaku() {
    const stage = document.getElementById("danmaku-stage");
    const memesPage = document.getElementById("page-memes");
    const toggleBtn = document.getElementById("btn-danmaku-toggle");
    const toggleText = document.getElementById("danmaku-toggle-text");
    if (!stage || !memesPage) return;

    const STORAGE_KEY = "nagi_danmaku_enabled_v1";
    const TRACK_COUNT = 14;
    const COLORS = [
      "#6b52c7", // 薰衣草紫
      "#0099d6", // B站蓝
      "#e05297", // 樱花粉
      "#f07c41", // 珊瑚橘
      "#1ea896", // 薄荷青
      "#d97706", // 蜜桃金
      "#4f6bed", // 宝石蓝
      "#a855f7", // 梦幻紫
      "#e11d48", // 玫瑰红
      "#0d9488", // 翡翠青
    ];
    const trackFreeAt = new Array(TRACK_COUNT).fill(0);
    let enabled = true;
    let lastMemeId = null;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "0") enabled = false;
    } catch {
      // 忽略
    }

    function isMemesPageActive() {
      return memesPage.classList.contains("is-active");
    }

    function syncToggleUI() {
      if (toggleBtn) toggleBtn.classList.toggle("is-on", enabled);
      if (toggleText) toggleText.textContent = enabled ? "弹幕：开" : "弹幕：关";
      const visible = enabled && isMemesPageActive();
      stage.hidden = !visible;
      if (!visible) {
        stage.innerHTML = "";
      }
    }

    // 监听页面切换，切离烂梗库时立刻隐藏背景弹幕，切回时恢复
    const pageObserver = new MutationObserver(syncToggleUI);
    pageObserver.observe(memesPage, { attributes: true, attributeFilter: ["class"] });

    function pickTrack() {
      const now = Date.now();
      const freeTracks = [];
      for (let i = 0; i < TRACK_COUNT; i += 1) {
        if (trackFreeAt[i] <= now) freeTracks.push(i);
      }
      if (freeTracks.length > 0) {
        return freeTracks[Math.floor(Math.random() * freeTracks.length)];
      }
      let best = 0;
      for (let i = 1; i < TRACK_COUNT; i += 1) {
        if (trackFreeAt[i] < trackFreeAt[best]) best = i;
      }
      return best;
    }

    function pickDanmakuStyle(highlight) {
      if (highlight) {
        return { fontSize: 26, opacity: 0.95, speedFactor: 0.92 };
      }
      const r = Math.random();
      if (r < 0.42) {
        // 小号远处弹幕
        return { fontSize: 13 + Math.floor(Math.random() * 4), opacity: 0.52, speedFactor: 1.18 };
      }
      if (r < 0.82) {
        // 中号常规弹幕
        return { fontSize: 20 + Math.floor(Math.random() * 5), opacity: 0.68, speedFactor: 1.0 };
      }
      // 大号醒目近景弹幕
      return { fontSize: 30 + Math.floor(Math.random() * 8), opacity: 0.78, speedFactor: 0.82 };
    }

    function shoot(rawText, { highlight = false } = {}) {
      if (!enabled || document.hidden || !isMemesPageActive()) return;
      const clean = String(rawText || "").replace(/\s+/g, " ").trim();
      if (!clean) return;
      const text = clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;

      const stageW = stage.clientWidth || window.innerWidth;
      const stageH = stage.clientHeight || Math.floor(window.innerHeight * 0.85);
      const track = pickTrack();
      const rowH = Math.max(32, Math.floor(stageH / TRACK_COUNT));
      const top = Math.max(6, track * rowH + Math.floor(Math.random() * 8));
      const { fontSize, opacity, speedFactor } = pickDanmakuStyle(highlight);

      const el = document.createElement("span");
      const useGradient = !highlight && (fontSize >= 30 ? Math.random() < 0.6 : Math.random() < 0.28);
      el.className = `danmaku-item${highlight ? " danmaku-item--mine" : ""}${
        useGradient ? " danmaku-item--gradient" : ""
      }`;
      el.textContent = text;
      el.style.fontSize = `${fontSize}px`;
      el.style.opacity = String(opacity);
      el.style.top = `${top}px`;
      el.style.color = highlight ? "#543ca6" : COLORS[Math.floor(Math.random() * COLORS.length)];
      if (useGradient) {
        el.style.animationDelay = `${-(Math.random() * 4).toFixed(2)}s`;
      }
      el.style.transform = `translate3d(${stageW + 24}px, 0, 0)`;

      stage.appendChild(el);
      const itemW = el.offsetWidth || text.length * fontSize;
      const totalDist = stageW + itemW + 60;
      const durationMs = Math.round((9500 + Math.random() * 4000 + Math.min(2600, itemW * 3.5)) * speedFactor);

      const speedPxPerMs = totalDist / durationMs;
      const safeDelayMs = Math.max(1100, Math.round((itemW + 75) / speedPxPerMs));
      trackFreeAt[track] = Date.now() + safeDelayMs;

      const anim = el.animate(
        [
          { transform: `translate3d(${stageW + 24}px, 0, 0)` },
          { transform: `translate3d(${-itemW - 36}px, 0, 0)` },
        ],
        {
          duration: durationMs,
          easing: "linear",
          fill: "forwards",
        }
      );

      anim.onfinish = () => el.remove();
      anim.oncancel = () => el.remove();
    }

    fireDanmakuNow = shoot;

    function shootRandomFromPool() {
      if (!enabled || document.hidden || !memesPage.classList.contains("is-active")) return;
      if (!state.memes || state.memes.length === 0) return;
      if (stage.childElementCount >= 34) return;

      const pool =
        state.memes.length > 1
          ? state.memes.filter((m) => m.id !== lastMemeId)
          : state.memes;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (!picked) return;
      lastMemeId = picked.id;
      shoot(picked.content);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        enabled = !enabled;
        try {
          localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
        } catch {
          // 忽略
        }
        syncToggleUI();
        if (enabled) {
          shootRandomFromPool();
          setTimeout(shootRandomFromPool, 500);
        }
      });
    }

    syncToggleUI();

    // 错峰发射初始热场弹幕 + 高密度持续随机飘过
    [350, 750, 1150, 1550, 1950, 2350].forEach((delay) => {
      setTimeout(shootRandomFromPool, delay);
    });
    window.setInterval(shootRandomFromPool, 780);
  }

  /* ==================== 深色 / 浅色模式一键切换 ==================== */
  function initThemeToggle() {
    const btn = document.getElementById("btn-theme-toggle");
    const metaTheme = document.getElementById("meta-theme-color");
    if (!btn) return;

    const STORAGE_KEY = "nagi_theme_v1";

    function applyTheme(theme, persist = false) {
      const isDark = theme === "dark";
      if (isDark) {
        document.documentElement.setAttribute("data-theme", "dark");
      } else {
        document.documentElement.removeAttribute("data-theme");
      }
      if (metaTheme) {
        metaTheme.setAttribute("content", isDark ? "#171324" : "#f3eff8");
      }
      btn.title = isDark ? "切换为浅色模式" : "切换为深色模式";
      btn.setAttribute("aria-label", btn.title);
      if (persist) {
        try {
          localStorage.setItem(STORAGE_KEY, isDark ? "dark" : "light");
        } catch {
          // 忽略
        }
      }
    }

    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current, false);

    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next, true);
      showToast(next === "dark" ? "已切换为深色模式 🌙" : "已切换为浅色模式 ☀️");
    });
  }

  /* ==================== 凪力测试（高中数学算式 10 题 + 必含 17×17） ==================== */
  function initNagiQuiz() {
    const startPanel = document.getElementById("quiz-start-panel");
    const playPanel = document.getElementById("quiz-play-panel");
    const resultPanel = document.getElementById("quiz-result-panel");
    const bestPill = document.getElementById("quiz-best-pill");
    const startBtn = document.getElementById("btn-quiz-start");
    const retryBtn = document.getElementById("btn-quiz-retry");
    const abortBtn = document.getElementById("btn-quiz-abort");
    const nextBtn = document.getElementById("btn-quiz-next");

    const stepTextEl = document.getElementById("quiz-step-text");
    const categoryTagEl = document.getElementById("quiz-category-tag");
    const scoreLiveEl = document.getElementById("quiz-score-live");
    const timerLiveEl = document.getElementById("quiz-timer-live");
    const progressFillEl = document.getElementById("quiz-progress-fill");
    const promptEl = document.getElementById("quiz-question-prompt");
    const exprEl = document.getElementById("quiz-question-expr");
    const optionsEl = document.getElementById("quiz-options");
    const feedbackEl = document.getElementById("quiz-feedback");
    const feedbackTitleEl = document.getElementById("quiz-feedback-title");
    const feedbackExplainEl = document.getElementById("quiz-feedback-explain");

    const rankBadgeEl = document.getElementById("quiz-rank-badge");
    const resultScoreEl = document.getElementById("quiz-result-score");
    const resultRankTitleEl = document.getElementById("quiz-result-rank-title");
    const resultCommentEl = document.getElementById("quiz-result-comment");
    const resultStatsEl = document.getElementById("quiz-result-stats");
    const reviewListEl = document.getElementById("quiz-review-list");

    if (!startPanel || !playPanel || !resultPanel || !startBtn) return;

    const STORAGE_BEST_KEY = "nagi_quiz_best_v1";
    const OPTION_KEYS = ["A", "B", "C", "D"];

    const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    function shuffle(arr) {
      const list = arr.slice();
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }

    function fact(n) {
      let r = 1;
      for (let i = 2; i <= n; i++) r *= i;
      return r;
    }

    function comb(n, k) {
      return Math.round(fact(n) / (fact(k) * fact(n - k)));
    }

    function perm(n, k) {
      return Math.round(fact(n) / fact(n - k));
    }

    function buildOptions(correctStr, distractors) {
      const unique = [String(correctStr)];
      for (const d of distractors) {
        const s = String(d);
        if (!unique.includes(s)) unique.push(s);
        if (unique.length === 4) break;
      }
      const baseNum = Number(correctStr);
      let step = 1;
      while (unique.length < 4) {
        const fallback = Number.isFinite(baseNum) ? String(baseNum + step) : `${correctStr} + ${step}`;
        if (!unique.includes(fallback)) unique.push(fallback);
        step = step > 0 ? -step : -step + 1;
      }
      const shuffled = shuffle(unique);
      return {
        options: shuffled,
        answerIndex: shuffled.indexOf(String(correctStr)),
      };
    }

    function buildNumericOptions(correctVal, preferredOffsets = [-2, -1, 1, 2, 3, -3, 4, -4, 10, -10]) {
      const pool = shuffle(preferredOffsets).map((off) => String(correctVal + off));
      return buildOptions(String(correctVal), pool);
    }

    // 必考题：每轮测试必然包含 17 × 17
    function gen17x17Question() {
      const roll = Math.random();
      if (roll < 0.65) {
        const { options, answerIndex } = buildOptions(
          "289",
          shuffle(["279", "299", "287", "389", "269", "249", "291"])
        );
        return {
          category: "基础代数",
          prompt: "计算下列算式的值：",
          exprHtml: "17 × 17 = ?",
          exprText: "17 × 17 = ?",
          options,
          answerIndex,
          explain: "17 × 17 = (10 + 7)² = 100 + 140 + 49 = 289。",
          isSignature17: true,
        };
      }
      if (roll < 0.85) {
        const variants = [
          {
            exprHtml: "17 × 17 − 89 = ?",
            exprText: "17 × 17 − 89 = ?",
            ans: 200,
            distractors: ["190", "210", "208", "180", "290"],
            explain: "17 × 17 = 289，289 − 89 = 200。",
          },
          {
            exprHtml: "17 × 17 + 11 = ?",
            exprText: "17 × 17 + 11 = ?",
            ans: 300,
            distractors: ["290", "310", "298", "320", "280"],
            explain: "17 × 17 = 289，289 + 11 = 300。",
          },
        ];
        const v = pick(variants);
        const { options, answerIndex } = buildOptions(String(v.ans), shuffle(v.distractors));
        return {
          category: "实数运算",
          prompt: "计算下列算式的值：",
          exprHtml: v.exprHtml,
          exprText: v.exprText,
          options,
          answerIndex,
          explain: v.explain,
          isSignature17: true,
        };
      }
      const variants = [
        {
          exprHtml: "17 × 17 − log<sub>2</sub> 256 = ?",
          exprText: "17 × 17 − log₂ 256 = ?",
          ans: 281,
          distractors: ["271", "291", "273", "283", "279"],
          explain: "17 × 17 = 289，log₂ 256 = 8，所以 289 − 8 = 281。",
        },
        {
          exprHtml: "17 × 17 + 2<sup>3</sup> = ?",
          exprText: "17 × 17 + 2³ = ?",
          ans: 297,
          distractors: ["287", "307", "295", "299", "277"],
          explain: "17 × 17 = 289，2³ = 8，所以 289 + 8 = 297。",
        },
      ];
      const v = pick(variants);
      const { options, answerIndex } = buildOptions(String(v.ans), shuffle(v.distractors));
      return {
        category: "综合运算",
        prompt: "计算下列算式的值：",
        exprHtml: v.exprHtml,
        exprText: v.exprText,
        options,
        answerIndex,
        explain: v.explain,
        isSignature17: true,
      };
    }

    // 1. 对数运算
    function genLogQuestion() {
      const mode = randInt(1, 3);
      if (mode === 1) {
        const a = randInt(2, 5);
        const b = randInt(2, 4);
        const valA = Math.pow(2, a);
        const valB = Math.pow(3, b);
        const ans = a + b;
        const { options, answerIndex } = buildNumericOptions(ans, [-2, -1, 1, 2, 3, -3]);
        return {
          category: "对数运算",
          prompt: "计算下列对数算式的值：",
          exprHtml: `log<sub>2</sub> ${valA} + log<sub>3</sub> ${valB} = ?`,
          exprText: `log₂ ${valA} + log₃ ${valB} = ?`,
          options,
          answerIndex,
          explain: `log₂ ${valA} = ${a}，log₃ ${valB} = ${b}，相加得 ${ans}。`,
        };
      }
      if (mode === 2) {
        const k = randInt(2, 5);
        const m = Math.pow(2, k);
        const { options, answerIndex } = buildNumericOptions(k, [-1, 1, 2, 3, -2]);
        return {
          category: "对数换底",
          prompt: "利用换底公式计算：",
          exprHtml: `log<sub>2</sub> 3 · log<sub>3</sub> ${m} = ?`,
          exprText: `log₂ 3 · log₃ ${m} = ?`,
          options,
          answerIndex,
          explain: `由换底公式得 log₂ 3 · log₃ ${m} = log₂ ${m} = ${k}。`,
        };
      }
      const a = randInt(2, 6);
      const b = randInt(1, 4);
      const ans = a + b;
      const { options, answerIndex } = buildNumericOptions(ans, [-2, -1, 1, 2, 3]);
      return {
        category: "对数运算",
        prompt: "计算下列算式的值：",
        exprHtml: `ln(e<sup>${a}</sup>) + lg(10<sup>${b}</sup>) = ?`,
        exprText: `ln(e^${a}) + lg(10^${b}) = ?`,
        options,
        answerIndex,
        explain: `ln(e^${a}) = ${a}，lg(10^${b}) = ${b}，原式 = ${a} + ${b} = ${ans}。`,
      };
    }

    // 2. 指数与分数指数幂
    function genExpQuestion() {
      const mode = randInt(1, 2);
      if (mode === 1) {
        const presets = [
          { html: "8<sup>2/3</sup> + 16<sup>3/4</sup> = ?", text: "8^(2/3) + 16^(3/4) = ?", ans: 12, exp: "8^(2/3) = 4，16^(3/4) = 8，4 + 8 = 12。" },
          { html: "27<sup>2/3</sup> + 4<sup>3/2</sup> = ?", text: "27^(2/3) + 4^(3/2) = ?", ans: 17, exp: "27^(2/3) = 9，4^(3/2) = 8，9 + 8 = 17。" },
          { html: "25<sup>3/2</sup> − 8<sup>4/3</sup> = ?", text: "25^(3/2) − 8^(4/3) = ?", ans: 109, exp: "25^(3/2) = 125，8^(4/3) = 16，125 − 16 = 109。" },
          { html: "16<sup>3/4</sup> + 27<sup>1/3</sup> − 5<sup>0</sup> = ?", text: "16^(3/4) + 27^(1/3) − 5^0 = ?", ans: 10, exp: "8 + 3 − 1 = 10。" },
          { html: "9<sup>3/2</sup> − 8<sup>2/3</sup> = ?", text: "9^(3/2) − 8^(2/3) = ?", ans: 23, exp: "9^(3/2) = 27，8^(2/3) = 4，27 − 4 = 23。" },
        ];
        const p = pick(presets);
        const { options, answerIndex } = buildNumericOptions(p.ans, [-4, -2, -1, 1, 2, 4, 6]);
        return {
          category: "指数运算",
          prompt: "计算下列分数指数幂算式的值：",
          exprHtml: p.html,
          exprText: p.text,
          options,
          answerIndex,
          explain: p.exp,
        };
      }
      const a = randInt(2, 4);
      const b = randInt(2, 3);
      const c = randInt(1, 2);
      const pow = a + 2 * b - 3 * c;
      const ans = Math.pow(2, pow);
      const { options, answerIndex } = buildOptions(
        String(ans),
        shuffle([String(ans * 2), String(Math.max(1, Math.floor(ans / 2))), String(ans * 4), String(ans + 2), String(ans + 4)])
      );
      return {
        category: "指数运算",
        prompt: "计算下列幂运算的值：",
        exprHtml: `2<sup>${a}</sup> × 4<sup>${b}</sup> ÷ 8<sup>${c}</sup> = ?`,
        exprText: `2^${a} × 4^${b} ÷ 8^${c} = ?`,
        options,
        answerIndex,
        explain: `化为同底数 2：2^(${a} + 2×${b} − 3×${c}) = 2^${pow} = ${ans}。`,
      };
    }

    // 3. 三角函数特殊角与恒等变换
    function genTrigQuestion() {
      const bank = [
        {
          html: "2 sin 15° cos 15° = ?",
          text: "2 sin 15° cos 15° = ?",
          ans: "1/2",
          distractors: ["√2/2", "√3/2", "1", "1/4"],
          exp: "由二倍角公式：2 sin 15° cos 15° = sin 30° = 1/2。",
        },
        {
          html: "cos<sup>2</sup> 15° − sin<sup>2</sup> 15° = ?",
          text: "cos² 15° − sin² 15° = ?",
          ans: "√3/2",
          distractors: ["1/2", "√2/2", "1", "−√3/2"],
          exp: "由余弦二倍角公式：cos² 15° − sin² 15° = cos 30° = √3/2。",
        },
        {
          html: "tan 45° + 2 sin<sup>2</sup> 60° = ?",
          text: "tan 45° + 2 sin² 60° = ?",
          ans: "5/2",
          distractors: ["2", "3/2", "7/2", "3"],
          exp: "tan 45° = 1，sin 60° = √3/2，故 1 + 2 × (3/4) = 5/2。",
        },
        {
          html: "cos 120° + sin 150° = ?",
          text: "cos 120° + sin 150° = ?",
          ans: "0",
          distractors: ["1", "−1", "1/2", "√3/2"],
          exp: "cos 120° = −1/2，sin 150° = 1/2，相加得 0。",
        },
        {
          html: "sin(π/6) · cos(π/3) + cos(π/6) · sin(π/3) = ?",
          text: "sin(π/6)cos(π/3) + cos(π/6)sin(π/3) = ?",
          ans: "1",
          distractors: ["1/2", "√3/2", "0", "√2/2"],
          exp: "由两角和正弦公式：原式 = sin(π/6 + π/3) = sin(π/2) = 1。",
        },
        {
          html: "tan 60° · sin 60° = ?",
          text: "tan 60° · sin 60° = ?",
          ans: "3/2",
          distractors: ["√3/2", "3", "1/2", "√3"],
          exp: "tan 60° = √3，sin 60° = √3/2，相乘得 3/2。",
        },
        {
          html: "2 cos<sup>2</sup>(π/8) − 1 = ?",
          text: "2 cos²(π/8) − 1 = ?",
          ans: "√2/2",
          distractors: ["1/2", "√3/2", "1", "−√2/2"],
          exp: "由二倍角公式：2 cos²(π/8) − 1 = cos(π/4) = √2/2。",
        },
        {
          html: "sin<sup>2</sup> 30° + cos<sup>2</sup> 30° + tan 45° = ?",
          text: "sin² 30° + cos² 30° + tan 45° = ?",
          ans: "2",
          distractors: ["1", "3/2", "5/2", "3"],
          exp: "sin² 30° + cos² 30° = 1，tan 45° = 1，相加得 2。",
        },
      ];
      const q = pick(bank);
      const { options, answerIndex } = buildOptions(q.ans, shuffle(q.distractors));
      return {
        category: "三角函数",
        prompt: "计算下列三角算式的值：",
        exprHtml: q.html,
        exprText: q.text,
        options,
        answerIndex,
        explain: q.exp,
      };
    }

    // 4. 排列组合与阶乘
    function genCombQuestion() {
      const mode = randInt(1, 3);
      if (mode === 1) {
        const n = randInt(5, 8);
        const k = randInt(2, 3);
        const ans = comb(n, k);
        const { options, answerIndex } = buildNumericOptions(ans, [-6, -4, -2, 2, 4, 6, 10]);
        return {
          category: "排列组合",
          prompt: "计算组合数的值：",
          exprHtml: `C<sub>${n}</sub><sup>${k}</sup> = ?`,
          exprText: `C(${n}, ${k}) = ?`,
          options,
          answerIndex,
          explain: `C(${n}, ${k}) = ${n}! / (${k}! × ${n - k}!) = ${ans}。`,
        };
      }
      if (mode === 2) {
        const n = randInt(4, 6);
        const k = randInt(2, 3);
        const ans = perm(n, k);
        const { options, answerIndex } = buildNumericOptions(ans, [-12, -6, -4, 4, 6, 12, 20]);
        return {
          category: "排列组合",
          prompt: "计算排列数的值：",
          exprHtml: `A<sub>${n}</sub><sup>${k}</sup> = ?`,
          exprText: `A(${n}, ${k}) = ?`,
          options,
          answerIndex,
          explain: `A(${n}, ${k}) = ${n}! / ${n - k}! = ${ans}。`,
        };
      }
      const n = randInt(5, 7);
      const ans = n * (n - 1);
      const { options, answerIndex } = buildNumericOptions(ans, [-6, -4, -2, 2, 4, 6, 10]);
      return {
        category: "阶乘运算",
        prompt: "计算下列阶乘比值：",
        exprHtml: `${n}! ÷ ${n - 2}! = ?`,
        exprText: `${n}! ÷ ${n - 2}! = ?`,
        options,
        answerIndex,
        explain: `${n}! ÷ ${n - 2}! = ${n} × ${n - 1} = ${ans}。`,
      };
    }

    // 5. 复数模长与运算
    function genComplexQuestion() {
      const mode = randInt(1, 3);
      if (mode === 1) {
        const triples = [
          [3, 4, 5],
          [5, 12, 13],
          [6, 8, 10],
          [8, 15, 17],
          [7, 24, 25],
        ];
        const [a, b, c] = pick(triples);
        const sign = Math.random() < 0.5 ? "+" : "−";
        const { options, answerIndex } = buildNumericOptions(c, [-2, -1, 1, 2, 3, 4]);
        return {
          category: "复数运算",
          prompt: "求复数的模（已知 i 为虚数单位）：",
          exprHtml: `|${a} ${sign} ${b}i| = ?`,
          exprText: `|${a} ${sign} ${b}i| = ?`,
          options,
          answerIndex,
          explain: `|${a} ${sign} ${b}i| = √(${a}² + ${b}²) = √${a * a + b * b} = ${c}。`,
        };
      }
      if (mode === 2) {
        const a = randInt(2, 5);
        const b = randInt(1, 4);
        const ans = a * a + b * b;
        const { options, answerIndex } = buildNumericOptions(ans, [-(2 * b * b), -2, -1, 1, 2, 4]);
        return {
          category: "复数运算",
          prompt: "计算共轭复数之积（i 为虚数单位）：",
          exprHtml: `(${a} + ${b}i)(${a} − ${b}i) = ?`,
          exprText: `(${a} + ${b}i)(${a} − ${b}i) = ?`,
          options,
          answerIndex,
          explain: `(${a} + ${b}i)(${a} − ${b}i) = ${a}² − (${b}i)² = ${a * a} + ${b * b} = ${ans}。`,
        };
      }
      const n = pick([2024, 2025, 2026, 2027]);
      const rem = n % 4;
      const map = { 0: "1", 1: "i", 2: "−1", 3: "−i" };
      const ans = map[rem];
      const { options, answerIndex } = buildOptions(ans, ["1", "−1", "i", "−i"]);
      return {
        category: "复数幂次",
        prompt: "已知 i 为虚数单位，计算：",
        exprHtml: `i<sup>${n}</sup> = ?`,
        exprText: `i^${n} = ?`,
        options,
        answerIndex,
        explain: `${n} ÷ 4 余 ${rem}，所以 i^${n} = i^${rem} = ${ans}。`,
      };
    }

    // 6. 平面向量数量积
    function genVectorQuestion() {
      const x1 = randInt(-4, 6);
      const y1 = randInt(-4, 6);
      const x2 = randInt(-4, 6);
      const y2 = randInt(-4, 6);
      const ans = x1 * x2 + y1 * y2;
      const { options, answerIndex } = buildNumericOptions(ans, [-4, -2, -1, 1, 2, 4, 6]);
      return {
        category: "平面向量",
        prompt: "已知平面向量坐标，求数量积：",
        exprHtml: `<span class="quiz-vec">a</span> = (${x1}, ${y1})，<span class="quiz-vec">b</span> = (${x2}, ${y2})，则 <span class="quiz-vec">a</span> · <span class="quiz-vec">b</span> = ?`,
        exprText: `a = (${x1}, ${y1}), b = (${x2}, ${y2}), 求 a · b`,
        options,
        answerIndex,
        explain: `a · b = (${x1})×(${x2}) + (${y1})×(${y2}) = ${x1 * x2} + (${y1 * y2}) = ${ans}。`,
      };
    }

    // 7. 数列求和
    function genSequenceQuestion() {
      const mode = randInt(1, 2);
      if (mode === 1) {
        const a1 = randInt(1, 5);
        const d = randInt(2, 4);
        const n = randInt(5, 8);
        const ans = (n * (2 * a1 + (n - 1) * d)) / 2;
        const { options, answerIndex } = buildNumericOptions(ans, [-8, -4, -2, 2, 4, 8, 12]);
        return {
          category: "等差数列",
          prompt: "求等差数列前 n 项和：",
          exprHtml: `等差数列 {a<sub>n</sub>} 中 a<sub>1</sub> = ${a1}，d = ${d}，求 S<sub>${n}</sub> = ?`,
          exprText: `等差数列 a₁=${a1}, d=${d}, 求 S_${n}`,
          options,
          answerIndex,
          explain: `S_${n} = ${n}×${a1} + ${n}×${n - 1}×${d}÷2 = ${ans}。`,
        };
      }
      const a1 = randInt(1, 3);
      const q = pick([2, 3]);
      const n = q === 2 ? randInt(4, 6) : randInt(3, 4);
      const ans = (a1 * (Math.pow(q, n) - 1)) / (q - 1);
      const { options, answerIndex } = buildNumericOptions(ans, [-6, -3, -1, 1, 3, 6, 9]);
      return {
        category: "等比数列",
        prompt: "求等比数列前 n 项和：",
        exprHtml: `等比数列 {a<sub>n</sub>} 中 a<sub>1</sub> = ${a1}，q = ${q}，求 S<sub>${n}</sub> = ?`,
        exprText: `等比数列 a₁=${a1}, q=${q}, 求 S_${n}`,
        options,
        answerIndex,
        explain: `S_${n} = ${a1} × (${q}^${n} − 1) / (${q} − 1) = ${ans}。`,
      };
    }

    // 8. 导数求值
    function genDerivQuestion() {
      const a = randInt(1, 3);
      const b = randInt(1, 5);
      const c = randInt(1, 6);
      const x0 = randInt(1, 3);
      const ans = 3 * a * x0 * x0 + 2 * b * x0 + c;
      const aTerm = a === 1 ? "x<sup>3</sup>" : `${a}x<sup>3</sup>`;
      const { options, answerIndex } = buildNumericOptions(ans, [-6, -4, -2, 2, 4, 6, 8]);
      return {
        category: "导数计算",
        prompt: "求函数在指定点处的导数值：",
        exprHtml: `已知 f(x) = ${aTerm} + ${b}x<sup>2</sup> + ${c}x，则 f'(${x0}) = ?`,
        exprText: `f(x) = ${a}x³ + ${b}x² + ${c}x，求 f'(${x0})`,
        options,
        answerIndex,
        explain: `f'(x) = ${3 * a}x² + ${2 * b}x + ${c}，代入 x = ${x0} 得 ${ans}。`,
      };
    }

    // 9. 定积分计算
    function genIntegralQuestion() {
      const mode = randInt(1, 2);
      if (mode === 1) {
        const b = randInt(2, 5);
        const c = randInt(1, 4);
        const ans = b * b + c * b;
        const { options, answerIndex } = buildNumericOptions(ans, [-4, -2, -1, 1, 2, 4, 6]);
        return {
          category: "定积分",
          prompt: "计算下列定积分的值：",
          exprHtml: `∫<sub>0</sub><sup>${b}</sup> (2x + ${c}) dx = ?`,
          exprText: `∫[0→${b}] (2x + ${c}) dx = ?`,
          options,
          answerIndex,
          explain: `原函数为 x² + ${c}x，代入上限 ${b} 减下限 0 得 ${b}² + ${c}×${b} = ${ans}。`,
        };
      }
      const a = randInt(2, 4);
      const ans = a * a * a;
      const { options, answerIndex } = buildNumericOptions(ans, [-6, -4, -2, 2, 4, 6, 8]);
      return {
        category: "定积分",
        prompt: "计算下列定积分的值：",
        exprHtml: `∫<sub>0</sub><sup>${a}</sup> 3x<sup>2</sup> dx = ?`,
        exprText: `∫[0→${a}] 3x² dx = ?`,
        options,
        answerIndex,
        explain: `原函数为 x³，代入上限 ${a} 减下限 0 得 ${a}³ = ${ans}。`,
      };
    }

    // 10. 一元二次方程韦达定理
    function genVietaQuestion() {
      const r1 = randInt(1, 5);
      const r2 = randInt(2, 6);
      const s = r1 + r2;
      const p = r1 * r2;
      const ans = r1 * r1 + r2 * r2;
      const { options, answerIndex } = buildNumericOptions(ans, [-6, -4, -2, 2, 4, 6, 2 * p]);
      return {
        category: "韦达定理",
        prompt: "已知方程两实根为 x₁、x₂，求下列算式的值：",
        exprHtml: `x<sup>2</sup> − ${s}x + ${p} = 0，则 x<sub>1</sub><sup>2</sup> + x<sub>2</sub><sup>2</sup> = ?`,
        exprText: `x² − ${s}x + ${p} = 0，求 x₁² + x₂²`,
        options,
        answerIndex,
        explain: `x₁ + x₂ = ${s}，x₁x₂ = ${p}，故 x₁² + x₂² = (x₁+x₂)² − 2x₁x₂ = ${s * s} − ${2 * p} = ${ans}。`,
      };
    }

    // 11. 二项式定理系数
    function genBinomialQuestion() {
      const n = randInt(4, 6);
      const k = randInt(1, 2);
      const a = randInt(2, 3);
      const ans = comb(n, k) * Math.pow(a, k);
      const { options, answerIndex } = buildNumericOptions(ans, [-12, -6, -4, 4, 6, 12, 16]);
      return {
        category: "二项式定理",
        prompt: "求二项式展开式中指定项的系数：",
        exprHtml: `(x + ${a})<sup>${n}</sup> 展开式中 x<sup>${n - k}</sup> 项的系数为 ?`,
        exprText: `(x + ${a})^${n} 展开式中 x^${n - k} 项的系数`,
        options,
        answerIndex,
        explain: `系数为 C(${n}, ${k}) × ${a}^${k} = ${comb(n, k)} × ${Math.pow(a, k)} = ${ans}。`,
      };
    }

    function generateTenQuestions() {
      const generators = shuffle([
        genLogQuestion,
        genExpQuestion,
        genTrigQuestion,
        genCombQuestion,
        genComplexQuestion,
        genVectorQuestion,
        genSequenceQuestion,
        genDerivQuestion,
        genIntegralQuestion,
        genVietaQuestion,
        genBinomialQuestion,
      ]);
      const others = [];
      const seenExpr = new Set();
      let cursor = 0;
      while (others.length < 9) {
        const gen = generators[cursor % generators.length];
        cursor++;
        const q = gen();
        if (seenExpr.has(q.exprText)) continue;
        seenExpr.add(q.exprText);
        others.push(q);
      }
      const sig = gen17x17Question();
      const insertPos = randInt(0, 9);
      others.splice(insertPos, 0, sig);
      return others;
    }

    const quizState = {
      status: "idle", // idle | playing | result
      questions: [],
      index: 0,
      score: 0,
      answered: false,
      records: [],
      startedAt: 0,
      elapsedSec: 0,
      timerId: null,
    };

    function formatClock(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, "0");
      const s = String(sec % 60).padStart(2, "0");
      return `${m}:${s}`;
    }

    function loadBest() {
      try {
        const raw = localStorage.getItem(STORAGE_BEST_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    function saveBest(score, elapsedSec) {
      try {
        const prev = loadBest();
        const plays = (prev?.plays || 0) + 1;
        const bestScore = prev ? Math.max(prev.bestScore || 0, score) : score;
        const bestTime =
          prev && prev.bestScore > score
            ? prev.bestTime
            : prev && prev.bestScore === score
              ? Math.min(prev.bestTime || elapsedSec, elapsedSec)
              : elapsedSec;
        localStorage.setItem(STORAGE_BEST_KEY, JSON.stringify({ bestScore, bestTime, plays }));
      } catch {
        // 忽略
      }
    }

    function renderBestPill() {
      if (!bestPill) return;
      const best = loadBest();
      if (!best) {
        bestPill.hidden = true;
        return;
      }
      bestPill.textContent = `历史最高：${best.bestScore} 分 · 已测 ${best.plays} 次`;
      bestPill.hidden = false;
    }

    function stopTimer() {
      if (quizState.timerId) {
        clearInterval(quizState.timerId);
        quizState.timerId = null;
      }
    }

    function showPanel(mode) {
      startPanel.hidden = mode !== "idle";
      playPanel.hidden = mode !== "playing";
      resultPanel.hidden = mode !== "result";
      quizState.status = mode;
    }

    function renderQuestion() {
      const q = quizState.questions[quizState.index];
      if (!q) return;
      quizState.answered = false;

      stepTextEl.textContent = `第 ${quizState.index + 1} / ${quizState.questions.length} 题`;
      categoryTagEl.textContent = q.category;
      scoreLiveEl.textContent = `得分：${quizState.score}`;
      progressFillEl.style.width = `${((quizState.index + 1) / quizState.questions.length) * 100}%`;
      promptEl.textContent = q.prompt;
      exprEl.innerHTML = q.exprHtml;

      feedbackEl.hidden = true;
      feedbackEl.classList.remove("is-correct", "is-wrong");
      nextBtn.disabled = true;
      nextBtn.textContent = quizState.index === quizState.questions.length - 1 ? "查看凪力报告" : "下一题";

      optionsEl.innerHTML = "";
      q.options.forEach((optText, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option-btn";
        btn.dataset.index = String(idx);
        btn.innerHTML = `<span class="quiz-option-key">${OPTION_KEYS[idx]}</span><span class="quiz-option-val">${escapeHtml(optText)}</span>`;
        btn.addEventListener("click", () => selectOption(idx));
        optionsEl.appendChild(btn);
      });
    }

    function selectOption(chosenIdx) {
      if (quizState.status !== "playing" || quizState.answered) return;
      const q = quizState.questions[quizState.index];
      if (!q) return;

      quizState.answered = true;
      const isCorrect = chosenIdx === q.answerIndex;
      if (isCorrect) quizState.score += 10;
      scoreLiveEl.textContent = `得分：${quizState.score}`;

      quizState.records.push({
        question: q,
        chosenIdx,
        isCorrect,
      });

      const buttons = optionsEl.querySelectorAll(".quiz-option-btn");
      buttons.forEach((btn, idx) => {
        btn.disabled = true;
        if (idx === q.answerIndex) {
          btn.classList.add("is-correct");
        } else if (idx === chosenIdx && !isCorrect) {
          btn.classList.add("is-wrong");
        } else {
          btn.classList.add("is-dim");
        }
      });

      feedbackEl.hidden = false;
      feedbackEl.classList.toggle("is-correct", isCorrect);
      feedbackEl.classList.toggle("is-wrong", !isCorrect);
      if (isCorrect) {
        feedbackTitleEl.textContent = q.isSignature17 ? "✅ 回答正确！17 × 17 认证通过 ᵔᴗᵔ" : "✅ 回答正确！+10 分";
      } else {
        feedbackTitleEl.textContent = q.isSignature17
          ? `❌ 居然算错了 17 × 17！正确答案是 ${OPTION_KEYS[q.answerIndex]}（${q.options[q.answerIndex]}）`
          : `❌ 回答错误，正确答案是 ${OPTION_KEYS[q.answerIndex]}（${q.options[q.answerIndex]}）`;
      }
      feedbackExplainEl.textContent = `解析：${q.explain}`;
      nextBtn.disabled = false;
    }

    function finishQuiz() {
      stopTimer();
      quizState.elapsedSec = Math.max(1, Math.round((Date.now() - quizState.startedAt) / 1000));
      saveBest(quizState.score, quizState.elapsedSec);
      renderBestPill();

      const correctCount = quizState.records.filter((r) => r.isCorrect).length;
      const sigRecord = quizState.records.find((r) => r.question.isSignature17);
      const sigOk = sigRecord ? sigRecord.isCorrect : false;

      let badge = "B";
      let title = "见习凪薯饱";
      let comment = "还差一点火候，多刷两轮马上变强！";

      if (!sigOk) {
        badge = quizState.score >= 80 ? "A-" : "C";
        title = "17 × 17 失足学者";
        comment = "别的高中题做得再好，怎么把最关键的 17 × 17 算错了啊喂！罚你抄写 17 × 17 = 289 三遍。";
      } else if (quizState.score === 100) {
        badge = "SSS";
        title = "绝世凪学大师";
        comment = "10 题全对 + 17 × 17 精准拿捏！你的心算与高中数学功底堪称满级凪力 ᵔᴗᵔ";
      } else if (quizState.score >= 80) {
        badge = "S";
        title = "资深凪力强者";
        comment = "17 × 17 稳稳拿下，高中算式功底扎实，距离满分只差一步之遥！";
      } else if (quizState.score >= 60) {
        badge = "A";
        title = "合格凪薯饱";
        comment = "守住了 17 × 17 底线，高中公式再复习一下就能冲刺 S 级啦。";
      } else {
        badge = "B";
        title = "摸鱼凪薯饱";
        comment = "虽然 17 × 17 答对了，但高中数学老师已经在背后看着你了，再来一轮挽回尊严吧！";
      }

      rankBadgeEl.textContent = badge;
      resultScoreEl.textContent = String(quizState.score);
      resultRankTitleEl.textContent = title;
      resultCommentEl.textContent = comment;

      resultStatsEl.innerHTML = [
        `<span class="quiz-stat-chip">答对：${correctCount} / 10 题</span>`,
        `<span class="quiz-stat-chip">用时：${formatClock(quizState.elapsedSec)}</span>`,
        `<span class="quiz-stat-chip">17 × 17 必考题：${sigOk ? "通过 ✅" : "翻车 ❌"}</span>`,
      ].join("");

      reviewListEl.innerHTML = "";
      quizState.records.forEach((rec, i) => {
        const q = rec.question;
        const li = document.createElement("li");
        li.className = `quiz-review-item${rec.isCorrect ? "" : " is-wrong"}`;
        const chosenStr = `${OPTION_KEYS[rec.chosenIdx]}. ${q.options[rec.chosenIdx]}`;
        const ansStr = `${OPTION_KEYS[q.answerIndex]}. ${q.options[q.answerIndex]}`;
        li.innerHTML = `
          <div class="quiz-review-item__top">
            <div class="quiz-review-item__expr">${i + 1}. ${q.exprHtml}</div>
            <span class="quiz-review-item__status ${rec.isCorrect ? "is-ok" : "is-no"}">${rec.isCorrect ? "正确" : "错误"}</span>
          </div>
          <div class="quiz-review-item__meta">
            你的选择：${escapeHtml(chosenStr)}${rec.isCorrect ? "" : `　|　正确答案：${escapeHtml(ansStr)}`}<br />
            解析：${escapeHtml(q.explain)}
          </div>
        `;
        reviewListEl.appendChild(li);
      });

      showPanel("result");
    }

    function startNewQuiz() {
      stopTimer();
      quizState.questions = generateTenQuestions();
      quizState.index = 0;
      quizState.score = 0;
      quizState.answered = false;
      quizState.records = [];
      quizState.startedAt = Date.now();
      quizState.elapsedSec = 0;
      timerLiveEl.textContent = "00:00";

      showPanel("playing");
      renderQuestion();

      quizState.timerId = window.setInterval(() => {
        if (quizState.status !== "playing") return;
        const sec = Math.floor((Date.now() - quizState.startedAt) / 1000);
        timerLiveEl.textContent = formatClock(sec);
      }, 500);
    }

    startBtn.addEventListener("click", startNewQuiz);
    if (retryBtn) retryBtn.addEventListener("click", startNewQuiz);
    if (abortBtn) {
      abortBtn.addEventListener("click", () => {
        startNewQuiz();
        showToast("已重新随机抽取 10 道新题 🎲");
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (!quizState.answered) return;
        if (quizState.index < quizState.questions.length - 1) {
          quizState.index += 1;
          renderQuestion();
        } else {
          finishQuiz();
        }
      });
    }

    // 键盘快捷键支持（仅在凪力测试页面激活且正在答题时生效）
    document.addEventListener("keydown", (e) => {
      const quizPage = document.getElementById("page-quiz");
      if (!quizPage || !quizPage.classList.contains("is-active") || quizState.status !== "playing") return;
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

      const key = e.key.toLowerCase();
      if (!quizState.answered) {
        const map = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 };
        if (Object.prototype.hasOwnProperty.call(map, key)) {
          e.preventDefault();
          selectOption(map[key]);
        }
      } else if (key === "enter" || key === " ") {
        e.preventDefault();
        nextBtn?.click();
      }
    });

    renderBestPill();
    showPanel("idle");
  }

  function init() {
    initThemeToggle();
    initEntryNoticeModal();
    initCustomCursor();
    initLiveStatusPill();
    initMemeDanmaku();
    renderFilterTags();
    renderComposerTags();
    renderRandomCard();
    renderMemeList();
    bindEvents();
    initSideRail();
    initAvatarSwitch();
    initNailongGrid();
    initNagiQuiz();
    initFancyInteractions();
    initRightDecoStrip();
    initWenaiChat();
    loadMemesFromDb();
  }

  init();
})();
