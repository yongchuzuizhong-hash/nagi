/**
 * 霞间凪烂梗库 · Cloudflare Worker 入口
 * - /api/memes：烂梗库 D1 读写
 * - /api/naiwahub/search：从 naiwahub.com/zh 拉取与搜索奶蛙/奶龙表情包列表与原名
 * - /api/naiwahub/media：同源代理奶蛙 Hub 图片，保障「生成图片」Canvas 导出无 CORS 报错
 */

const VALID_TAGS = new Set([
  "kao-shubao",
  "nuan-shubao",
  "chuan-shubao",
  "hei-shubao",
  "huang-shubao",
  "lv-shubao",
  "other",
]);

const NAIWAHUB_ORIGIN = "https://naiwahub.com";
const NAGI_UID = "3706998208072555";
const NAGI_ROOM_ID = "1901585491";
const BILI_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Referer: "https://live.bilibili.com/",
  Origin: "https://live.bilibili.com",
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function parseMemeRow(row) {
  let tags = [];
  try {
    const parsed = JSON.parse(row.tags);
    if (Array.isArray(parsed)) tags = parsed;
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    content: row.content,
    tags,
    createdAt: row.created_at,
  };
}

function mapNaiwahubApiItems(rawItems) {
  const items = [];
  const seen = new Set();
  for (const it of Array.isArray(rawItems) ? rawItems : []) {
    const id = typeof it?.id === "string" ? it.id : "";
    const mediaPath =
      (typeof it?.poster === "string" && it.poster) ||
      (typeof it?.preview === "string" && it.preview) ||
      "";
    const name =
      (typeof it?.title === "string" && it.title.trim()) ||
      (typeof it?.slug === "string" && it.slug.trim()) ||
      id;
    if (!id || !mediaPath || !name || seen.has(id)) continue;
    seen.add(id);
    const previewPath =
      (typeof it?.preview === "string" && it.preview) || mediaPath;
    items.push({
      id,
      name,
      mediaPath,
      imageUrl: `/api/naiwahub/media?path=${encodeURIComponent(mediaPath)}`,
      previewUrl: `/api/naiwahub/media?path=${encodeURIComponent(previewPath)}`,
    });
  }
  return items;
}

/* ==================== 烂梗库 API ==================== */
async function handleGetMemes(env) {
  if (!env.DB) return jsonResponse({ error: "尚未绑定名为 DB 的 D1 数据库" }, 500);
  const { results } = await env.DB.prepare(
    "SELECT id, content, tags, created_at FROM memes ORDER BY created_at DESC, id DESC"
  ).all();
  return jsonResponse({ items: (results || []).map(parseMemeRow) });
}

async function handlePostMeme(request, env) {
  if (!env.DB) return jsonResponse({ error: "尚未绑定名为 DB 的 D1 数据库" }, 500);
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "请求数据格式错误" }, 400);
  }

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 280) {
    return jsonResponse({ error: "烂梗正文不能为空且不能超过 280 字" }, 400);
  }

  const rawTags = Array.isArray(body.tags) ? body.tags : [];
  const tags = [...new Set(rawTags.filter((t) => VALID_TAGS.has(t)))];
  const createdAt = Date.now();

  const res = await env.DB.prepare(
    "INSERT INTO memes (content, tags, created_at) VALUES (?, ?, ?)"
  )
    .bind(content, JSON.stringify(tags), createdAt)
    .run();

  return jsonResponse(
    {
      item: {
        id: res.meta?.last_row_id || createdAt,
        content,
        tags,
        createdAt,
      },
    },
    201
  );
}

/* ==================== 奶蛙 Hub 导入代理 API ==================== */
async function handleNaiwahubSearch(url) {
  const q = (url.searchParams.get("q") || "").trim().slice(0, 60);
  const page = Math.max(1, Math.min(200, Number(url.searchParams.get("page")) || 1));
  const limit = 100;
  const offset = (page - 1) * limit;

  const params = new URLSearchParams({
    lang: "zh",
    offset: String(offset),
    limit: String(limit),
  });
  if (q) params.set("q", q);
  const targetUrl = `${NAIWAHUB_ORIGIN}/api/library?${params.toString()}`;

  try {
    const resp = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json",
        "Accept-Language": "zh-CN,zh;q=0.9",
        Referer: `${NAIWAHUB_ORIGIN}/zh/memes`,
      },
      cf: { cacheTtl: 600, cacheEverything: true },
    });
    if (!resp.ok) {
      return jsonResponse({ error: `奶蛙 Hub 响应异常 (${resp.status})`, items: [], total: 0, page, hasMore: false }, 502);
    }
    const data = await resp.json();
    const items = mapNaiwahubApiItems(data?.items);
    const total = Number(data?.total) || items.length;
    const hasMore = items.length > 0 && offset + items.length < total;
    return jsonResponse(
      { items, total, page, hasMore, query: q },
      200,
      { "Cache-Control": "public, max-age=300" }
    );
  } catch {
    return jsonResponse({ error: "连接奶蛙 Hub 失败，请稍后重试", items: [], total: 0, page, hasMore: false }, 502);
  }
}

async function handleNaiwahubMedia(url) {
  const mediaPath = url.searchParams.get("path") || "";
  // 严格校验仅允许代理 naiwahub.com 下的 /media/ 或 /brand/ 图片资源
  if (
    !/^\/(?:media|brand)\/[a-zA-Z0-9/_.-]+\.(?:webp|png|jpg|jpeg|gif)$/i.test(mediaPath) ||
    mediaPath.includes("..")
  ) {
    return new Response("Invalid media path", { status: 400 });
  }

  try {
    const resp = await fetch(`${NAIWAHUB_ORIGIN}${mediaPath}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: `${NAIWAHUB_ORIGIN}/zh`,
      },
      cf: { cacheTtl: 604800, cacheEverything: true },
    });
    if (!resp.ok) {
      return new Response("Image Not Found", { status: 404 });
    }
    const headers = new Headers();
    headers.set("Content-Type", resp.headers.get("Content-Type") || "image/webp");
    headers.set("Cache-Control", "public, max-age=604800, immutable");
    return new Response(resp.body, { status: 200, headers });
  } catch {
    return new Response("Upstream Error", { status: 502 });
  }
}

function sanitizeChatMessageContent(rawContent) {
  if (typeof rawContent === "string") {
    return rawContent.trim().slice(0, 2000);
  }
  if (Array.isArray(rawContent)) {
    const parts = [];
    for (const part of rawContent.slice(0, 4)) {
      if (part?.type === "text" && typeof part.text === "string" && part.text.trim()) {
        parts.push({ type: "text", text: part.text.trim().slice(0, 2000) });
      } else if (
        part?.type === "image_url" &&
        typeof part?.image_url?.url === "string" &&
        /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(part.image_url.url) &&
        part.image_url.url.length <= 1_800_000
      ) {
        parts.push({ type: "image_url", image_url: { url: part.image_url.url } });
      }
    }
    return parts.length > 0 ? parts : "";
  }
  return "";
}

/* ==================== 凪文爱 AI 角色对话代理 API ==================== */
async function handleChatProxy(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "请求数据格式错误" }, 400);
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.slice(0, 8000) : "";

  // 优先使用用户自带 Key，其次回退到 Cloudflare Worker 环境变量（如已配置）
  const userKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const apiKey = userKey || (env.AI_API_KEY || "").trim();
  if (!apiKey) {
    return jsonResponse({ fallback: true, error: "未配置 AI 接口 Key" }, 200);
  }

  const rawBase =
    (userKey && typeof body.apiBase === "string" && body.apiBase.trim()) ||
    (env.AI_BASE_URL || "https://api.deepseek.com/v1").trim();
  if (!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/.test(rawBase)) {
    return jsonResponse({ error: "API Base URL 必须为合法的 https:// 地址" }, 400);
  }
  const model =
    (userKey && typeof body.model === "string" && body.model.trim()) ||
    (env.AI_MODEL || "deepseek-v4-pro").trim();

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  for (const m of rawMessages.slice(-20)) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const content = sanitizeChatMessageContent(m.content);
    if (content) messages.push({ role: m.role, content });
  }
  if (messages.length === 0) {
    return jsonResponse({ error: "对话消息不能为空" }, 400);
  }

  const endpoint = `${rawBase.replace(/\/+$/, "")}/chat/completions`;
  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.85,
        max_tokens: 512,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      return jsonResponse(
        { error: `AI 接口返回异常 (${resp.status})`, detail: errText.slice(0, 240) },
        502
      );
    }
    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || "";
    if (!reply) {
      return jsonResponse({ error: "AI 接口未返回有效内容" }, 502);
    }
    return jsonResponse({ reply, model, viaServerKey: !userKey });
  } catch {
    return jsonResponse({ error: "连接 AI 接口失败，请检查 Base URL 或稍后重试" }, 502);
  }
}

/* ==================== 拉取 OpenAI 兼容模型列表代理 ==================== */
async function handleFetchModels(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "请求格式错误" }, 400);
  }
  const rawBase = typeof body.apiBase === "string" ? body.apiBase.trim() : "";
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/.test(rawBase)) {
    return jsonResponse({ error: "请先填写合法的 https:// API Base URL" }, 400);
  }
  if (!apiKey) {
    return jsonResponse({ error: "请先填写 API Key 再拉取模型" }, 400);
  }
  const endpoint = `${rawBase.replace(/\/+$/, "")}/models`;
  try {
    const resp = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!resp.ok) {
      return jsonResponse({ error: `拉取模型列表失败 (${resp.status})` }, 502);
    }
    const data = await resp.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    const models = [...new Set(list.map((m) => (typeof m?.id === "string" ? m.id.trim() : "")).filter(Boolean))].sort();
    return jsonResponse({ models });
  } catch {
    return jsonResponse({ error: "连接模型列表接口失败，请检查 Base URL" }, 502);
  }
}

/* ==================== 霞间凪直播状态 & 串门行踪检测 API ==================== */
async function biliFetchJson(url, options = {}) {
  const resp = await fetch(url, {
    ...options,
    headers: { ...BILI_HEADERS, ...(options.headers || {}) },
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

async function resolveBiliHostName(hostUid, fallbackRoomId) {
  if (!hostUid) return `房间 ${fallbackRoomId}`;
  try {
    const json = await biliFetchJson(
      "https://api.live.bilibili.com/room/v1/Room/get_status_info_by_uids",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uids: [Number(hostUid)] }),
      }
    );
    const uname = json?.data?.[String(hostUid)]?.uname;
    if (typeof uname === "string" && uname.trim()) return uname.trim();
  } catch {
    // 忽略
  }
  return `房间 ${fallbackRoomId}`;
}

const LIVE_STATE_TTL_MS = 180 * 1000; // 推送状态 3 分钟内有效，超时自动回落防假开播

async function ensureLiveStateTable(env) {
  if (!env.DB) return false;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS live_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at INTEGER NOT NULL)"
  ).run();
  return true;
}

async function handlePushLiveStatus(request, env) {
  if (!env.DB) return jsonResponse({ error: "尚未绑定名为 DB 的 D1 数据库" }, 500);
  const expectedSecret = (env.LIVE_PUSH_SECRET || "").trim();
  if (!expectedSecret) {
    return jsonResponse({ error: "尚未在 Worker 环境变量中配置 LIVE_PUSH_SECRET" }, 500);
  }
  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token || token !== expectedSecret) {
    return jsonResponse({ error: "密钥校验失败" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "请求数据格式错误" }, 400);
  }

  const validStates = new Set(["offline", "live", "other"]);
  const state = validStates.has(body.state) ? body.state : "offline";
  const payload = {
    state,
    roomId: String(body.roomId || NAGI_ROOM_ID).slice(0, 32),
    liveUrl:
      typeof body.liveUrl === "string" && body.liveUrl.startsWith("https://live.bilibili.com/")
        ? body.liveUrl.slice(0, 120)
        : `https://live.bilibili.com/${NAGI_ROOM_ID}`,
    title: typeof body.title === "string" ? body.title.slice(0, 120) : "",
    hostName: typeof body.hostName === "string" ? body.hostName.slice(0, 60) : "",
    reason: typeof body.reason === "string" ? body.reason.slice(0, 120) : "",
  };

  await ensureLiveStateTable(env);
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO live_state (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at"
  )
    .bind(JSON.stringify(payload), now)
    .run();

  return jsonResponse({ ok: true, updatedAt: now, payload });
}

async function handleLiveStatus(env) {
  const defaultRes = {
    state: "offline",
    roomId: NAGI_ROOM_ID,
    liveUrl: `https://live.bilibili.com/${NAGI_ROOM_ID}`,
    title: "",
    hostName: "",
  };

  // 0. 优先读取 D1 中本地/国内节点推送的最新状态（零 412 风控、毫秒级响应）
  if (env.DB) {
    try {
      await ensureLiveStateTable(env);
      const row = await env.DB.prepare(
        "SELECT payload, updated_at FROM live_state WHERE id = 1"
      ).first();
      if (row && row.payload && Date.now() - Number(row.updated_at || 0) <= LIVE_STATE_TTL_MS) {
        const parsed = JSON.parse(row.payload);
        return jsonResponse(
          { ...defaultRes, ...parsed, source: "push", updatedAt: Number(row.updated_at) },
          200,
          { "Cache-Control": "public, max-age=15" }
        );
      }
    } catch {
      // 读取异常时静默继续回退直连
    }
  }

  // 1. 检测霞间凪本人是否开播（多路容灾）
  let isLive = false;
  let liveTitle = "";

  try {
    const json = await biliFetchJson(
      "https://api.live.bilibili.com/room/v1/Room/get_status_info_by_uids",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uids: [Number(NAGI_UID)] }),
      }
    );
    const info = json?.data?.[NAGI_UID];
    if (json?.code === 0 && info) {
      isLive = Number(info.live_status) === 1;
      liveTitle = info.title || "";
    }
  } catch {
    try {
      const json = await biliFetchJson(
        `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${NAGI_ROOM_ID}`
      );
      if (json?.code === 0 && json.data) {
        isLive = Number(json.data.live_status) === 1;
        liveTitle = json.data.title || "";
      }
    } catch {
      try {
        const json = await biliFetchJson(
          `https://api.live.bilibili.com/room/v1/Room/room_init?id=${NAGI_ROOM_ID}`
        );
        if (json?.code === 0 && json.data) {
          isLive = Number(json.data.live_status) === 1;
        }
      } catch {
        // 偶遇节点风控时静默回退为未开播态
      }
    }
  }

  if (isLive) {
    return jsonResponse(
      {
        state: "live",
        roomId: NAGI_ROOM_ID,
        liveUrl: `https://live.bilibili.com/${NAGI_ROOM_ID}`,
        title: liveTitle,
        hostName: "霞间凪_Nagi",
      },
      200,
      { "Cache-Control": "public, max-age=25" }
    );
  }

  // 2. 未开播时，扫描环境变量 WATCH_ROOMS 中配置的其他主播直播间
  const watchRooms = String(env.WATCH_ROOMS || "")
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s) && s !== NAGI_ROOM_ID)
    .slice(0, 12);

  for (const rid of watchRooms) {
    try {
      const infoJson = await biliFetchJson(
        `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${rid}`
      );
      if (infoJson?.code !== 0 || !infoJson.data) continue;
      const roomTitle = infoJson.data.title || "";
      const hostUid = String(infoJson.data.uid || "");
      const isRoomLive = Number(infoJson.data.live_status) === 1;

      let matchedReason = "";
      if (isRoomLive && /霞间凪|霞間凪|\bnagi\b/i.test(roomTitle)) {
        matchedReason = `联动标题：${roomTitle}`;
      }

      if (!matchedReason) {
        const dmJson = await biliFetchJson(
          `https://api.live.bilibili.com/xlive/web-room/v1/dM/gethistory?roomid=${rid}`,
          { headers: { Referer: `https://live.bilibili.com/${rid}` } }
        );
        const list = [...(dmJson?.data?.room || []), ...(dmJson?.data?.admin || [])];
        const foundDm = list.find(
          (m) =>
            String(m?.uid || "") === NAGI_UID ||
            (typeof m?.nickname === "string" && m.nickname.includes("霞间凪"))
        );
        if (foundDm) {
          matchedReason = `发弹幕：${foundDm.text || ""}`;
        }
      }

      if (!matchedReason && isRoomLive && hostUid) {
        const rankJson = await biliFetchJson(
          `https://api.live.bilibili.com/xlive/general-interface/v1/rank/getOnlineGoldRank?ruid=${hostUid}&roomId=${rid}&page=1&pageSize=50`
        );
        const foundRank = (rankJson?.data?.OnlineRankItem || []).find(
          (u) =>
            String(u?.uid || "") === NAGI_UID ||
            (typeof u?.name === "string" && u.name.includes("霞间凪"))
        );
        if (foundRank) {
          matchedReason = "出现在高能在线榜";
        }
      }

      if (matchedReason) {
        const hostName = await resolveBiliHostName(hostUid, rid);
        return jsonResponse(
          {
            state: "other",
            roomId: rid,
            liveUrl: `https://live.bilibili.com/${rid}`,
            title: roomTitle,
            hostName,
            reason: matchedReason,
          },
          200,
          { "Cache-Control": "public, max-age=25" }
        );
      }
    } catch {
      // 忽略单个房间异常，继续扫描下一个
    }
  }

  return jsonResponse(defaultRes, 200, { "Cache-Control": "public, max-age=25" });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/memes") {
      if (request.method === "GET") return handleGetMemes(env);
      if (request.method === "POST") return handlePostMeme(request, env);
      return jsonResponse({ error: "Method Not Allowed" }, 405);
    }

    if (url.pathname === "/api/live-status" && request.method === "GET") {
      return handleLiveStatus(env);
    }

    if (url.pathname === "/api/live-status/push" && request.method === "POST") {
      return handlePushLiveStatus(request, env);
    }

    if (url.pathname === "/api/naiwahub/search" && request.method === "GET") {
      return handleNaiwahubSearch(url);
    }

    if (url.pathname === "/api/naiwahub/media" && request.method === "GET") {
      return handleNaiwahubMedia(url);
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      return handleChatProxy(request, env);
    }

    if (url.pathname === "/api/models" && request.method === "POST") {
      return handleFetchModels(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
