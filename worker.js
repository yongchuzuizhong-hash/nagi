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

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function parseNaiwahubHtml(html) {
  const re =
    /<article[^>]*data-meme-id="([^"]+)"[\s\S]*?<img[^>]*src="(\/media\/[^"]+)"[\s\S]*?<div class="library-card-caption">[\s\S]*?<h3>([^<]+)<\/h3>/g;
  const items = [];
  const seen = new Set();
  let match;
  while ((match = re.exec(html)) !== null) {
    const id = match[1];
    const mediaPath = match[2];
    const name = decodeHtmlEntities(match[3].trim());
    if (!id || !mediaPath || !name || seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      name,
      mediaPath,
      imageUrl: `/api/naiwahub/media?path=${encodeURIComponent(mediaPath)}`,
    });
  }
  const totalMatch = html.match(/找到\s*(\d+)\s*张表情/);
  const total = totalMatch ? Number(totalMatch[1]) : items.length;
  return { items, total };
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
  const page = Math.max(1, Math.min(100, Number(url.searchParams.get("page")) || 1));
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  const targetUrl = qs
    ? `${NAIWAHUB_ORIGIN}/zh/memes?${qs}`
    : `${NAIWAHUB_ORIGIN}/zh/memes`;

  try {
    const resp = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9",
      },
      cf: { cacheTtl: 600, cacheEverything: true },
    });
    if (!resp.ok) {
      return jsonResponse({ error: `奶蛙 Hub 响应异常 (${resp.status})`, items: [], total: 0, page, hasMore: false }, 502);
    }
    const html = await resp.text();
    const { items, total } = parseNaiwahubHtml(html);
    const hasMore = items.length > 0 && page * 100 < total;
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/memes") {
      if (request.method === "GET") return handleGetMemes(env);
      if (request.method === "POST") return handlePostMeme(request, env);
      return jsonResponse({ error: "Method Not Allowed" }, 405);
    }

    if (url.pathname === "/api/naiwahub/search" && request.method === "GET") {
      return handleNaiwahubSearch(url);
    }

    if (url.pathname === "/api/naiwahub/media" && request.method === "GET") {
      return handleNaiwahubMedia(url);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
