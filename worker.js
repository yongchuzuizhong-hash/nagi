/**
 * 霞间凪烂梗库 · Cloudflare Worker 入口（兼容 Workers + Static Assets + D1）
 */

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
  try {
    const resp = await fetch(
      `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${BILIBILI_ROOM_ID}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
          Referer: `https://live.bilibili.com/${BILIBILI_ROOM_ID}`,
        },
        cf: { cacheTtl: 60, cacheEverything: true },
      }
    );
    const json = await resp.json();
    const info = json && json.data ? json.data : {};

    return jsonResponse(
      {
        room_id: Number(BILIBILI_ROOM_ID),
        live_status: Number(info.live_status) || 0,
        title: info.title || "",
      },
      200,
      { "Cache-Control": "public, max-age=60" }
    );
  } catch {
    return jsonResponse({
      room_id: Number(BILIBILI_ROOM_ID),
      live_status: 0,
      title: "",
    });
  }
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
