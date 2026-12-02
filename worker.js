/**
 * 霞间凪烂梗库 · Cloudflare Worker 入口（兼容 Workers + Static Assets + D1）
 */

const BILIBILI_UID = "3706998208072555";
const BILIBILI_ROOM_ID = "1901585491";

const VALID_TAGS = new Set([
  "kao-shubao",
  "nuan-shubao",
  "chuan-shubao",
  "hei-shubao",
  "huang-shubao",
  "lv-shubao",
  "other",
]);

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

function parseRow(row) {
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

async function handleGetMemes(env) {
  if (!env.DB) {
    return jsonResponse({ error: "尚未绑定名为 DB 的 D1 数据库" }, 500);
  }
  const { results } = await env.DB.prepare(
    "SELECT id, content, tags, created_at FROM memes ORDER BY created_at DESC, id DESC"
  ).all();
  return jsonResponse({ items: (results || []).map(parseRow) });
}

async function handlePostMeme(request, env) {
  if (!env.DB) {
    return jsonResponse({ error: "尚未绑定名为 DB 的 D1 数据库" }, 500);
  }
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

async function handleLiveStatus() {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    Origin: "https://live.bilibili.com",
    Referer: `https://live.bilibili.com/${BILIBILI_ROOM_ID}`,
  };

  // 三路接口依次兜底，避免 Cloudflare 海外节点被单一接口 412 风控
  const strategies = [
    async () => {
      const resp = await fetch(
        `https://api.live.bilibili.com/room/v1/Room/get_status_info_by_uids?uids[]=${BILIBILI_UID}`,
        { headers }
      );
      if (!resp.ok) return null;
      const json = await resp.json();
      const info = json?.code === 0 ? json?.data?.[BILIBILI_UID] : null;
      if (!info) return null;
      return {
        room_id: Number(info.room_id || BILIBILI_ROOM_ID),
        live_status: Number(info.live_status) || 0,
        title: info.title || "",
        source: "uids",
      };
    },
    async () => {
      const resp = await fetch(
        `https://api.live.bilibili.com/xlive/web-room/v1/index/getInfoByRoom?room_id=${BILIBILI_ROOM_ID}`,
        { headers }
      );
      if (!resp.ok) return null;
      const json = await resp.json();
      const info = json?.code === 0 ? json?.data?.room_info : null;
      if (!info) return null;
      return {
        room_id: Number(info.room_id || BILIBILI_ROOM_ID),
        live_status: Number(info.live_status) || 0,
        title: info.title || "",
        source: "xlive",
      };
    },
    async () => {
      const resp = await fetch(
        `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${BILIBILI_ROOM_ID}`,
        { headers }
      );
      if (!resp.ok) return null;
      const json = await resp.json();
      const info = json?.code === 0 ? json?.data : null;
      if (!info) return null;
      return {
        room_id: Number(info.room_id || BILIBILI_ROOM_ID),
        live_status: Number(info.live_status) || 0,
        title: info.title || "",
        source: "room_info",
      };
    },
  ];

  for (const run of strategies) {
    try {
      const result = await run();
      if (result) {
        return jsonResponse(result, 200, { "Cache-Control": "public, max-age=45" });
      }
    } catch {
      // 当前接口失败，自动尝试下一路
    }
  }

  return jsonResponse({
    room_id: Number(BILIBILI_ROOM_ID),
    live_status: 0,
    title: "",
    source: "fallback",
  });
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
      return handleLiveStatus();
    }

    // 其余路径交给静态资源层返回网页
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
