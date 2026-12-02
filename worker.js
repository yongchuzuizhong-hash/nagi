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
  const baseHeaders = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    Origin: "https://live.bilibili.com",
    Referer: `https://live.bilibili.com/${BILIBILI_ROOM_ID}`,
  };

  const debug = [];

  // 四路接口依次穿透，应对 Cloudflare 海外节点风控
  const strategies = [
    {
      name: "post_uids",
      run: async () => {
        const resp = await fetch(
          "https://api.live.bilibili.com/room/v1/Room/get_status_info_by_uids",
          {
            method: "POST",
            headers: { ...baseHeaders, "Content-Type": "application/json" },
            body: JSON.stringify({ uids: [Number(BILIBILI_UID)] }),
          }
        );
        if (!resp.ok) {
          debug.push(`post_uids:${resp.status}`);
          return null;
        }
        const json = await resp.json();
        const info = json?.code === 0 ? json?.data?.[BILIBILI_UID] : null;
        if (!info) {
          debug.push(`post_uids:code_${json?.code}`);
          return null;
        }
        return {
          room_id: Number(info.room_id || BILIBILI_ROOM_ID),
          live_status: Number(info.live_status) || 0,
          title: info.title || "",
          source: "post_uids",
        };
      },
    },
    {
      name: "room_init",
      run: async () => {
        const resp = await fetch(
          `https://api.live.bilibili.com/room/v1/Room/room_init?id=${BILIBILI_ROOM_ID}`,
          { headers: baseHeaders }
        );
        if (!resp.ok) {
          debug.push(`room_init:${resp.status}`);
          return null;
        }
        const json = await resp.json();
        const info = json?.code === 0 ? json?.data : null;
        if (!info) {
          debug.push(`room_init:code_${json?.code}`);
          return null;
        }
        return {
          room_id: Number(info.room_id || BILIBILI_ROOM_ID),
          live_status: Number(info.live_status) || 0,
          title: "",
          source: "room_init",
        };
      },
    },
    {
      name: "xlive",
      run: async () => {
        const resp = await fetch(
          `https://api.live.bilibili.com/xlive/web-room/v1/index/getInfoByRoom?room_id=${BILIBILI_ROOM_ID}`,
          { headers: baseHeaders }
        );
        if (!resp.ok) {
          debug.push(`xlive:${resp.status}`);
          return null;
        }
        const json = await resp.json();
        const info = json?.code === 0 ? json?.data?.room_info : null;
        if (!info) {
          debug.push(`xlive:code_${json?.code}`);
          return null;
        }
        return {
          room_id: Number(info.room_id || BILIBILI_ROOM_ID),
          live_status: Number(info.live_status) || 0,
          title: info.title || "",
          source: "xlive",
        };
      },
    },
    {
      name: "html_page",
      run: async () => {
        const resp = await fetch(`https://live.bilibili.com/${BILIBILI_ROOM_ID}`, {
          headers: {
            "User-Agent": baseHeaders["User-Agent"],
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9",
          },
        });
        if (!resp.ok) {
          debug.push(`html_page:${resp.status}`);
          return null;
        }
        const html = await resp.text();
        const statusMatch = html.match(/"live_status"\s*:\s*([012])/);
        if (!statusMatch) {
          debug.push("html_page:no_match");
          return null;
        }
        const titleMatch = html.match(/"title"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
        let title = "";
        if (titleMatch) {
          try {
            title = JSON.parse(`"${titleMatch[1]}"`);
          } catch {
            title = titleMatch[1];
          }
        }
        return {
          room_id: Number(BILIBILI_ROOM_ID),
          live_status: Number(statusMatch[1]) || 0,
          title,
          source: "html_page",
        };
      },
    },
  ];

  for (const s of strategies) {
    try {
      const result = await s.run();
      if (result) {
        return jsonResponse(result, 200, { "Cache-Control": "public, max-age=30" });
      }
    } catch (err) {
      debug.push(`${s.name}:err`);
    }
  }

  return jsonResponse({
    room_id: Number(BILIBILI_ROOM_ID),
    live_status: 0,
    title: "",
    source: "fallback",
    debug,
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
