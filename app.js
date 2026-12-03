/**
 * 霞间凪烂梗库 · 前端交互脚本（sbhzm / sb9on0 风格首页 + D1 数据库 + 直播状态）
 */

(() => {
  const IS_HTTP_MODE =
    window.location.protocol === "http:" || window.location.protocol === "https:";

  const API_CONFIG = {
    memesUrl: IS_HTTP_MODE ? "/api/memes" : "",
    naiwahubSearchUrl: IS_HTTP_MODE ? "/api/naiwahub/search" : "",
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
    // 奶家人 Grid（LAPLACE 风格）
    nlGridTitle: document.getElementById("nl-grid-title"),
    nlGrid: document.getElementById("nl-grid"),
    nlOptExtended: document.getElementById("nl-opt-extended"),
    nlOptHideName: document.getElementById("nl-opt-hide-name"),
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

  /* ==================== 侧栏页面切换 ==================== */
  function initSideRail() {
    const PAGE_TITLES = {
      memes: "霞间凪烂梗库",
      nailong: "奶家人个人喜好表 · 霞间凪烂梗库",
      quiz: "凪力测试 · 霞间凪烂梗库",
      wenai: "凪文爱 · 霞间凪烂梗库",
    };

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
      if (window.location.hash !== `#${pageId}`) {
        history.replaceState(null, "", `#${pageId}`);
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

    const initialHash = window.location.hash.replace("#", "");
    if (PAGE_TITLES[initialHash]) {
      switchPage(initialHash);
    }

    window.addEventListener("hashchange", () => {
      const nextHash = window.location.hash.replace("#", "");
      if (PAGE_TITLES[nextHash]) {
        switchPage(nextHash);
      }
    });
  }

  /* ==================== 奶家人 Grid（模仿 LAPLACE Grid） ==================== */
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
      hideName: false,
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
        gridState.hideName = Boolean(saved.hideName);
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
            hideName: gridState.hideName,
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
        ? "奶家人个人喜好表 扩展版"
        : "奶家人个人喜好表";
      els.nlGrid.classList.toggle("is-square", gridState.square);
      els.nlOptExtended.checked = gridState.extended;
      els.nlOptHideName.checked = gridState.hideName;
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

        if (cell.name && !gridState.hideName) {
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
      const cellH = gridState.hideName ? 174 : 196;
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
        gridState.extended ? "奶家人个人喜好表 扩展版" : "奶家人个人喜好表",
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
        if (cell.name && !gridState.hideName) {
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
          ? "奶家人个人喜好表-扩展版.png"
          : "奶家人个人喜好表.png";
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

    els.nlOptHideName.addEventListener("change", () => {
      gridState.hideName = els.nlOptHideName.checked;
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

  function init() {
    renderFilterTags();
    renderComposerTags();
    renderRandomCard();
    renderMemeList();
    bindEvents();
    initSideRail();
    initAvatarSwitch();
    initNailongGrid();
    initFancyInteractions();
    initRightDecoStrip();
    loadMemesFromDb();
  }

  init();
})();
