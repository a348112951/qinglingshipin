// ========== 清凌影视 · TV 大屏版 ==========
// 数据：苹果 CMS 采集站 JSON API（走原生 /proxy 绕跨域）
// 导航：遥控器方向键几何最近聚焦（data-focus 元素参与）

// ========== 本地兜底数据（采集站不可达 / 浏览器预览无网时降级，保证 UI 不空） ==========
const movies = [
  { title: "欢迎来龙餐馆", rating: "8.7", tag: "豆瓣高分", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2935109312.webp", category: "推荐" },
  { title: "给阿嬷的情书", rating: "9.3", tag: "豆瓣高分", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2931851430.webp", category: "推荐" },
  { title: "八仙！",       rating: "8.2", tag: "豆瓣高分", cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2934074566.webp", category: "推荐" },
  { title: "峡湾",         rating: "8.0", tag: "热门",     cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2935830446.webp", category: "电影" },
  { title: "可能的爱",     rating: "8.6", tag: "热门",     cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2935488630.webp", category: "电影" },
  { title: "克拉拉与太阳", rating: "6.4", tag: "热门",     cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2933765016.webp", category: "电影" },
  { title: "两京十五日",   rating: "6.6", tag: "热门",     cover: "https://img2.doubanio.com/view/photo/s_ratio_poster/public/p2937593221.webp", category: "电视剧" },
  { title: "我的有罪之人", rating: "8.4", tag: "热门",     cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2935797899.webp", category: "电视剧" },
  { title: "满院亲戚全是上古大妖", rating: "7.9", tag: "热门", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2935284272.webp", category: "电视剧" },
  { title: "现在就出发 第二季", rating: "8.8", tag: "热门综艺", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2914647358.webp", category: "综艺" },
  { title: "花儿与少年·丝路季", rating: "9.3", tag: "热门综艺", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2900797398.webp", category: "综艺" },
  { title: "粉雄救兵 第九季",   rating: "8.1", tag: "热门综艺", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2937610199.webp", category: "综艺" },
  { title: "千与千寻",     rating: "9.4", tag: "热门动漫", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2557573348.webp", category: "动漫" },
  { title: "哪吒之魔童降世", rating: "8.4", tag: "热门动漫", cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2563780504.webp", category: "动漫" },
  { title: "超级无敌掌门狗：企鹅的复仇", rating: "7.8", tag: "热门动漫", cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2914283404.webp", category: "动漫" },
  { title: "金的音像店",   rating: "8.5", tag: "精选纪录", cover: "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2905882313.webp", category: "纪录片" },
  { title: "坂本龙一：杰作", rating: "9.4", tag: "精选纪录", cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2907966076.webp", category: "纪录片" },
  { title: "Burning Sun：揭露韩流明星聊天室里的秘密", rating: "8.6", tag: "精选纪录", cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2928364065.webp", category: "纪录片" },
];
const fallbackClasses = ["推荐", "电影", "电视剧", "综艺", "动漫", "纪录片"];

function ratingClass(r) {
  const n = parseFloat(r);
  if (isNaN(n)) return "mid";
  if (n >= 8) return "high";
  if (n >= 6) return "mid";
  return "low";
}

// 全局捕获图片 load（含动态插入 / 缓存命中），统一加 loaded 实现淡入
document.addEventListener("load", (e) => {
  const t = e.target;
  if (t && t.tagName === "IMG") t.classList.add("loaded");
}, true);

// ========== DOM 引用 ==========
const content = document.getElementById("content");
const navbar = document.getElementById("navbar");
const toast = document.getElementById("toast");

// ========== 与安卓原生桥接 ==========
const hasApp = typeof App !== "undefined" && App;
const bridge = {
  getPushAddress() {
    return hasApp ? App.getPushAddress() : "http://预览模式:9999（安卓上显示真实局域网IP）";
  },
  getConfig() {
    return hasApp ? App.getConfig() : (localStorage.getItem("ysc_cfg") || "");
  },
  saveConfig(url) {
    if (hasApp) return App.saveConfig(url);
    localStorage.setItem("ysc_cfg", url);
    return true;
  },
  getPushLog() {
    return hasApp ? App.getPushLog() : (localStorage.getItem("ysc_log") || "[]");
  },
  getLiveSources() {
    return hasApp ? App.getLiveSources() : (localStorage.getItem("ysc_live") || "[]");
  },
  getPort() {
    return hasApp && typeof App.getPort === "function" ? App.getPort() : "0";
  },
  getSource() {
    if (hasApp && typeof App.getSource === "function") {
      try { return App.getSource(); } catch (e) {}
    }
    const cfg = this.getConfig();
    return (cfg && cfg.trim()) ? cfg.trim() : "https://cj.ffzyapi.com";
  },
  getDefaultSource() {
    if (hasApp && typeof App.getDefaultSource === "function") {
      try { return App.getDefaultSource(); } catch (e) {}
    }
    return "https://cj.ffzyapi.com";
  },
};

// ========== 本地服务代理改写（图片 / 通用请求） ==========
let _proxyPort = "";
function getProxyPort() {
  if (_proxyPort === "") {
    try { _proxyPort = bridge.getPort(); } catch (e) { _proxyPort = "0"; }
  }
  return _proxyPort;
}
function proxiedImg(url) {
  if (!url) return url;
  const port = getProxyPort();
  if (port && (url.indexOf("doubanio.com") > -1 || url.indexOf("douban.com") > -1)) {
    return "http://127.0.0.1:" + port + "/img?url=" + encodeURIComponent(url);
  }
  // 采集站图片也走 /img 代理（防盗链）
  if (port && /^https?:\/\//.test(url) && url.indexOf("127.0.0.1") === -1) {
    return "http://127.0.0.1:" + port + "/img?url=" + encodeURIComponent(url);
  }
  return url;
}
function originalImgUrl(src) {
  if (!src) return src;
  if (src.indexOf("/img?url=") > -1 || src.indexOf("&url=") > -1) {
    const m = src.match(/[?&]url=([^&]+)/);
    if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
  }
  return src;
}

// ========== 本地 SVG 占位图（离线可用，永不空白） ==========
function escapeXml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  }[c]));
}
function localImage(title, w, h, withIcon) {
  const t = String(title || "影视");
  let hue = 0;
  for (let i = 0; i < t.length; i++) hue = (hue * 31 + t.charCodeAt(i)) % 360;
  const hue2 = (hue + 42) % 360;
  const label = escapeXml(t.length > 12 ? t.slice(0, 12) + "…" : t);
  const cx = w / 2;
  const icon = withIcon
    ? `<circle cx="${cx}" cy="${h * 0.42}" r="${Math.min(w, h) * 0.11}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3"/>
       <path d="M${cx - 10} ${h * 0.42 - 14} L${cx + 16} ${h * 0.42} L${cx - 10} ${h * 0.42 + 14} Z" fill="rgba(255,255,255,0.8)"/>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue},48%,30%)"/>
      <stop offset="1" stop-color="hsl(${hue2},55%,13%)"/>
    </linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>
    ${icon}
    <text x="${cx}" y="${h * 0.62}" fill="rgba(255,255,255,0.92)" font-size="${Math.round(h * 0.045)}"
          font-family="sans-serif" text-anchor="middle">${label}</text>
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function posterUrl(title) { return localImage(title, 300, 450, true); }
function bannerBg(cover) {
  const grad = "linear-gradient(135deg,#0e2a3a 0%,#0b3d4f 55%,#10aeff 160%)";
  return cover ? `background-image:url('${proxiedImg(cover)}'),${grad}` : `background-image:${grad}`;
}
function imgSrc(m) { return m.cover ? proxiedImg(m.cover) : posterUrl(m.title); }

// 图片加载失败兜底：①原生桥 base64 ②本地 SVG 渐变海报（永不空白）
function imgError(img) {
  if (!img) return;
  if (img.dataset.localFallback === "1") { img.classList.add("loaded"); return; }
  const src = img.src || "";
  const orig = originalImgUrl(src);
  if (src.indexOf("data:") !== 0 &&
      typeof App !== "undefined" &&
      typeof App.getDoubanImageBase64 === "function") {
    try {
      const b64 = App.getDoubanImageBase64(orig);
      if (b64 && b64.indexOf("data:") === 0) {
        img.src = b64; img.classList.add("loaded"); return;
      }
    } catch (e) {}
  }
  img.dataset.localFallback = "1";
  img.style.display = "";
  img.src = posterUrl(img.alt || "影视");
  img.classList.add("loaded");
}

// ========== Toast ==========
let toastTimer = null;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

// ========== 采集站数据层（苹果 CMS v10 JSON API） ==========
const cj = {
  source() { return bridge.getSource().replace(/\/+$/, ""); },
  proxyUrl(url) {
    const port = getProxyPort();
    return port ? "http://127.0.0.1:" + port + "/proxy?url=" + encodeURIComponent(url) : url;
  },
  async getJSON(url) {
    const res = await fetch(this.proxyUrl(url));
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  },
  async home(page) {
    return this.getJSON(`${this.source()}/api.php/provide/vod/?ac=detail&pg=${page || 1}`);
  },
  async category(tid, page) {
    return this.getJSON(`${this.source()}/api.php/provide/vod/?ac=detail&pg=${page || 1}${tid ? "&t=" + tid : ""}`);
  },
  search(kw, page) {
    return this.getJSON(`${this.source()}/api.php/provide/vod/?wd=${encodeURIComponent(kw)}&pg=${page || 1}`);
  },
  detail(id) {
    return this.getJSON(`${this.source()}/api.php/provide/vod/?ac=detail&ids=${encodeURIComponent(id)}`);
  },
};

// 苹果 CMS 字段 → 统一卡片（容错）
function mapVod(it) {
  if (!it) return null;
  return {
    id: String(it.vod_id != null ? it.vod_id : (it.id || "")),
    title: it.vod_name || it.title || "未知",
    cover: it.vod_pic || it.pic || "",
    remarks: it.vod_remarks || it.remarks || "",
    rating: it.vod_score || "",
    year: it.vod_year || "",
    area: it.vod_area || "",
  };
}
// 解析播放地址：vod_play_from="线路1$$线路2"  vod_play_url="第1集$url#第2集$url$$..."
function parsePlay(from, url) {
  const lines = String(from || "默认线路").split("$$").map((s) => s || "默认线路");
  const groups = String(url || "").split("$$");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const eps = String(groups[i] || "").split("#").filter(Boolean).map((ep) => {
      const idx = ep.indexOf("$");
      const name = idx === -1 ? ep : ep.slice(0, idx);
      const u = idx === -1 ? "" : ep.slice(idx + 1);
      return { name: name || "未命名", url: u };
    });
    if (eps.length) out.push({ line: lines[i], episodes: eps });
  }
  return out;
}
function mapDetail(d) {
  if (!d) return null;
  const base = mapVod(d);
  const meta = [d.vod_year, d.vod_area, d.vod_director, d.vod_actor].filter(Boolean).join(" / ");
  return Object.assign(base, {
    desc: meta,
    content: d.vod_content || d.vod_blurb || "",
    play: parsePlay(d.vod_play_from, d.vod_play_url),
  });
}

// ========== 页面状态 ==========
const state = { page: "home", tid: null, tidName: "", detailId: null, kw: "", pageNum: 1 };

// ========== TV 遥控器焦点导航（几何最近） ==========
function focusable() {
  return Array.from(content.querySelectorAll("[data-focus]"));
}
function focusFirst() {
  const f = focusable()[0];
  if (f) { f.focus(); f.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
}
function moveFocus(dx, dy) {
  const list = focusable();
  if (!list.length) return;
  const cur = document.activeElement;
  if (!cur || list.indexOf(cur) === -1) { focusFirst(); return; }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestDist = Infinity;
  for (const el of list) {
    if (el === cur || el.disabled) continue;
    const b = el.getBoundingClientRect();
    const ex = b.left + b.width / 2, ey = b.top + b.height / 2;
    const ddx = ex - cx, ddy = ey - cy;
    if (dx > 0 && ddx <= 0) continue;
    if (dx < 0 && ddx >= 0) continue;
    if (dy > 0 && ddy <= 0) continue;
    if (dy < 0 && ddy >= 0) continue;
    const dist = ddx * ddx + ddy * ddy;
    if (dist < bestDist) { bestDist = dist; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
}
document.addEventListener("keydown", (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  const isInput = tag === "INPUT" || tag === "TEXTAREA";
  if (e.key === "ArrowLeft") { if (!isInput) { moveFocus(-1, 0); e.preventDefault(); } }
  else if (e.key === "ArrowRight") { if (!isInput) { moveFocus(1, 0); e.preventDefault(); } }
  else if (e.key === "ArrowUp") { if (!isInput) { moveFocus(0, -1); e.preventDefault(); } }
  else if (e.key === "ArrowDown") { if (!isInput) { moveFocus(0, 1); e.preventDefault(); } }
  else if (e.key === "Enter" || e.key === " ") {
    const a = document.activeElement;
    if (a && a.hasAttribute && a.hasAttribute("data-focus") && !isInput) { a.click(); e.preventDefault(); }
  }
});

// 渲染后给图片统一绑定兜底 + 首个元素聚焦
function afterRender() {
  content.querySelectorAll("img").forEach((img) => {
    if (img.classList.contains("loaded")) return;
    if (img.complete && img.naturalWidth > 0) { img.classList.add("loaded"); return; }
    const timer = setTimeout(() => { if (!img.classList.contains("loaded")) img.classList.add("loaded"); }, 4000);
    img.addEventListener("load", () => clearTimeout(timer), { once: true });
    img.addEventListener("error", () => clearTimeout(timer), { once: true });
  });
  setTimeout(focusFirst, 30);
}

// ========== 卡片 / 通用片段 ==========
function cardHtml(m) {
  const rating = m.rating ? `<span class="rating ${ratingClass(m.rating)}">${m.rating}</span>` : "";
  const remarks = m.remarks ? `<span class="tag">${m.remarks}</span>` : (m.tag ? `<span class="tag">${m.tag}</span>` : "");
  return `
    <div class="card" data-focus data-action="detail" data-id="${m.id}" data-title="${escapeXml(m.title)}" tabindex="0">
      <div class="poster">
        <img src="${imgSrc(m)}" alt="${escapeXml(m.title)}" loading="lazy" onerror="imgError(this);">
        ${remarks}${rating}
      </div>
      <div class="card-title">${escapeXml(m.title)}</div>
    </div>`;
}
function gridHtml(list) {
  if (!list || !list.length) return `<div class="empty">暂无内容</div>`;
  return `<div class="grid">${list.map(cardHtml).join("")}</div>`;
}
function skeleton(name, icon, desc) {
  return `<div class="placeholder"><div class="icon">${icon}</div><h2>${name}</h2><p>${desc}</p></div>`;
}

// ========== 首页：Banner + 分类入口 + 推荐网格 ==========
function homeShell(list, classes) {
  const top = (list || []).slice(0, 3);
  const slides = top.length ? top.map((b, i) => `
    <div class="banner-slide ${i === 0 ? "active" : ""}" style="${bannerBg(b.cover)}">
      <div class="banner-info">
        <span class="banner-tag">${b.rating ? b.rating + " 分" : (b.tag || "推荐")}</span>
        <h2>${escapeXml(b.title)}</h2>
        <p>${escapeXml(b.desc || (b.remarks || "精彩推荐"))}</p>
        <button class="banner-btn" data-focus data-action="detail" data-id="${b.id}" data-title="${escapeXml(b.title)}" tabindex="0">立即播放</button>
      </div>
    </div>`).join("") : "";
  const dots = top.map((_, i) => `<button class="banner-dot ${i === 0 ? "active" : ""}" data-i="${i}" tabindex="0"></button>`).join("");
  const cats = (classes || []).map((c) => {
    const id = c.id != null ? c.id : c;
    const name = c.name != null ? c.name : c;
    return `<button class="cat-chip" data-focus data-action="category" data-tid="${id}" data-name="${escapeXml(name)}" tabindex="0">${escapeXml(name)}</button>`;
  }).join("");
  return `
    <div class="banner">
      <div class="banner-track">${slides}</div>
      ${dots ? `<div class="banner-dots">${dots}</div>` : ""}
    </div>
    <div class="section-title">全部分类</div>
    <div class="cat-chips">${cats}</div>
    <div class="section-title">热门推荐</div>
    ${gridHtml(list)}`;
}
let bannerTimer = null;
function stopBanner() { if (bannerTimer) { clearInterval(bannerTimer); bannerTimer = null; } }
function startBanner() {
  stopBanner();
  bannerTimer = setInterval(() => {
    const slides = content.querySelectorAll(".banner-slide");
    const dots = content.querySelectorAll(".banner-dot");
    if (slides.length < 2) return;
    let cur = 0;
    slides.forEach((s, i) => { if (s.classList.contains("active")) cur = i; });
    const next = (cur + 1) % slides.length;
    slides.forEach((s) => s.classList.remove("active"));
    dots.forEach((d) => d.classList.remove("active"));
    if (slides[next]) slides[next].classList.add("active");
    if (dots[next]) dots[next].classList.add("active");
  }, 5000);
}
async function renderHome() {
  stopBanner();
  content.innerHTML = homeShell(movies, fallbackClasses);
  afterRender();
  startBanner();
  try {
    const data = await cj.home(1);
    const classes = (data.class || []).map((c) => ({ id: c.type_id, name: c.type_name }));
    const list = (data.list || []).map(mapVod).filter(Boolean);
    if (list.length || classes.length) {
      stopBanner();
      content.innerHTML = homeShell(list, classes.length ? classes : fallbackClasses);
      afterRender();
      startBanner();
    }
  } catch (e) { /* 网络不可达，保留兜底 */ }
}

// ========== 分类列表页 ==========
async function renderCategory() {
  stopBanner();
  const { tid, tidName, pageNum } = state;
  content.innerHTML = `<div class="section-title">${escapeXml(tidName || "分类")} · 加载中…</div><div class="grid"></div>`;
  afterRender();
  try {
    const data = await cj.category(tid, pageNum);
    const list = (data.list || []).map(mapVod).filter(Boolean);
    const pageCount = parseInt(data.pagecount || data.page_count || 1, 10) || 1;
    const cur = parseInt(data.page || pageNum, 10) || pageNum;
    const pager = pageCount > 1 ? `
      <div class="pager">
        <button class="page-btn" data-focus data-action="page" data-page="${cur - 1}" ${cur <= 1 ? "disabled" : ""} tabindex="0">上一页</button>
        <span class="page-info">${cur} / ${pageCount}</span>
        <button class="page-btn" data-focus data-action="page" data-page="${cur + 1}" ${cur >= pageCount ? "disabled" : ""} tabindex="0">下一页</button>
      </div>` : "";
    content.innerHTML = `<div class="section-title">${escapeXml(tidName || "分类")}</div>${gridHtml(list)}${pager}`;
    afterRender();
  } catch (e) {
    content.innerHTML = `<div class="section-title">${escapeXml(tidName || "分类")}</div>
      <div class="empty">采集站不可达，请在「设置」里检查接口地址或稍后再试</div>`;
    afterRender();
  }
}

// ========== 详情页 ==========
let currentDetail = null;
async function renderDetail() {
  stopBanner();
  content.innerHTML = `<div class="empty">加载详情…</div>`;
  afterRender();
  try {
    const data = await cj.detail(state.detailId);
    const d = mapDetail((data.list && data.list[0]) || null);
    if (!d) { content.innerHTML = `<div class="empty">未找到该影片</div>`; afterRender(); return; }
    currentDetail = d;
    const playHtml = d.play.length
      ? d.play.map((g, gi) => `
          <div class="play-line">
            <div class="play-line-title">${escapeXml(g.line)}</div>
            <div class="ep-grid">
              ${g.episodes.map((ep, ei) => `<button class="ep-btn" data-focus data-action="play" data-gi="${gi}" data-ei="${ei}" tabindex="0">${escapeXml(ep.name)}</button>`).join("")}
            </div>
          </div>`).join("")
      : `<div class="empty">暂无播放地址</div>`;
    content.innerHTML = `
      <button class="back-btn" data-focus data-action="back" tabindex="0">‹ 返回</button>
      <div class="detail">
        <div class="detail-poster"><img src="${imgSrc(d)}" alt="${escapeXml(d.title)}" onerror="imgError(this);"></div>
        <div class="detail-info">
          <h1 class="detail-title">${escapeXml(d.title)}</h1>
          <div class="detail-meta">${escapeXml(d.desc || "暂无信息")}</div>
          <div class="detail-remarks">${d.remarks ? escapeXml(d.remarks) : ""}${d.rating ? ` · ${d.rating} 分` : ""}</div>
          <p class="detail-content">${escapeXml(d.content || "暂无简介")}</p>
        </div>
      </div>
      <div class="section-title">选集</div>
      ${playHtml}`;
    afterRender();
  } catch (e) {
    content.innerHTML = `<div class="empty">详情加载失败，请检查网络</div>`;
    afterRender();
  }
}

// ========== 搜索页 ==========
let searchTimer = null;
function renderSearch() {
  stopBanner();
  content.innerHTML = `
    <div class="search-bar">
      <input type="text" id="searchInput" class="search-input" placeholder="输入影片名称搜索采集站…" value="${escapeXml(state.kw)}" />
      <button class="search-btn" data-focus data-action="doSearch" tabindex="0">搜索</button>
    </div>
    <div id="searchResult"><div class="empty">输入关键词后点搜索（或按确认键）</div></div>`;
  afterRender();
  const input = document.getElementById("searchInput");
  if (input) {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); doSearch(); }
    });
  }
  if (state.kw) doSearch();
}
async function doSearch() {
  const input = document.getElementById("searchInput");
  const kw = input ? input.value.trim() : state.kw;
  if (!kw) { showToast("请输入关键词"); return; }
  state.kw = kw;
  const box = document.getElementById("searchResult");
  if (box) box.innerHTML = `<div class="empty">搜索中…</div>`;
  try {
    const data = await cj.search(kw, 1);
    const list = (data.list || []).map(mapVod).filter(Boolean);
    if (box) box.innerHTML = list.length ? gridHtml(list) : `<div class="empty">没有找到「${escapeXml(kw)}」相关内容</div>`;
    afterRender();
  } catch (e) {
    if (box) box.innerHTML = `<div class="empty">搜索失败，请检查采集站接口与网络</div>`;
    afterRender();
  }
}

// ========== 骨架页（后续轮次接入） ==========
function renderLive() {
  stopBanner();
  content.innerHTML = `
    <div class="section-title">直播源</div>
    <div class="placeholder"><div class="icon">📺</div><h2>电视直播</h2><p>频道列表与 EPG 节目单 · 第 3 轮接入</p>
    <p class="muted">在「推送」页可扫码添加直播源</p></div>`;
  afterRender();
}
function renderFavorite() {
  stopBanner();
  content.innerHTML = skeleton("收藏", "❤️", "收藏功能 · 第 4 轮接入");
  afterRender();
}
function renderHistory() {
  stopBanner();
  content.innerHTML = skeleton("历史", "🕒", "观看历史 · 第 4 轮接入");
  afterRender();
}

// ========== 设置页：采集站接口地址 ==========
function renderSetting() {
  stopBanner();
  const cur = bridge.getSource();
  const def = bridge.getDefaultSource();
  const saved = bridge.getConfig();
  content.innerHTML = `
    <div class="section-title">设置</div>
    <div class="config-card">
      <label class="cfg-label">采集站接口地址</label>
      <input type="text" class="config-input" id="cfgInput" value="${escapeXml(cur)}" placeholder="例如：https://cj.ffzyapi.com" />
      <div class="cfg-row"><span class="cfg-k">当前生效</span><span class="cfg-v">${escapeXml(cur)}</span></div>
      <div class="cfg-row"><span class="cfg-k">内置默认</span><span class="cfg-v">${escapeXml(def)}</span></div>
      <div class="cfg-row"><span class="cfg-k">状态</span><span class="cfg-v">${saved ? "已使用自定义地址" : "使用内置默认地址"}</span></div>
      <div class="btn-row">
        <button class="btn-save" data-focus id="saveCfg" tabindex="0">保存</button>
        <button class="btn-save ghost" data-focus id="resetCfg" tabindex="0">恢复默认</button>
      </div>
      <p class="config-tip">填入清凌影视/TVBox 常用的苹果 CMS 采集站地址后保存，首页与搜索将从该站获取数据。</p>
    </div>`;
  afterRender();
  const save = document.getElementById("saveCfg");
  if (save) save.addEventListener("click", () => {
    const v = document.getElementById("cfgInput").value.trim();
    const ok = bridge.saveConfig(v);
    showToast(ok ? "已保存，返回首页刷新数据" : "保存失败");
    if (ok) setTimeout(() => go("home"), 600);
  });
  const reset = document.getElementById("resetCfg");
  if (reset) reset.addEventListener("click", () => {
    bridge.saveConfig("");
    document.getElementById("cfgInput").value = def;
    showToast("已恢复默认地址");
  });
}

// ========== 推送页（保留） ==========
function makeQrSvg(text) {
  try {
    if (typeof qrcode !== "function") return "";
    if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs["UTF-8"]) {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    }
    const q = qrcode(0, "M");
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  } catch (e) { return ""; }
}
function renderPush() {
  stopBanner();
  const addr = bridge.getPushAddress();
  const qrSvg = makeQrSvg(addr);
  let logHtml;
  try {
    const log = JSON.parse(bridge.getPushLog() || "[]");
    logHtml = log.length
      ? log.map((u) => `<div class="log-item" data-focus data-url="${u.replace(/"/g, "&quot;")}" tabindex="0">${escapeXml(u)}</div>`).join("")
      : '<div class="empty">暂无推送记录，手机扫码推送后会显示在这里</div>';
  } catch (e) { logHtml = '<div class="empty">暂无推送记录</div>'; }
  const cfg = bridge.getConfig();
  let liveHtml;
  try {
    const lives = JSON.parse(bridge.getLiveSources() || "[]");
    liveHtml = lives.length
      ? lives.map((l) => `<div class="log-item live-item" data-focus data-url="${(l.url || "").replace(/"/g, "&quot;")}" tabindex="0"><b>${escapeXml(l.name || "未命名")}</b> · ${escapeXml(l.url || "")}</div>`).join("")
      : '<div class="empty">暂无直播源，手机扫码可推送直播源到电视</div>';
  } catch (e) { liveHtml = '<div class="empty">暂无直播源</div>'; }
  content.innerHTML = `
    <div class="section-title">手机扫码推送</div>
    <div class="push-card">
      <div class="qr-box">${qrSvg || '<div class="empty">二维码生成失败，请手动访问下方地址</div>'}</div>
      <div class="push-info">
        <div class="push-addr" id="pushAddr">${escapeXml(addr)}</div>
        <button class="btn-save" data-focus id="copyAddr" tabindex="0">复制地址</button>
        <p class="push-tip">手机与电视连同一 WiFi，扫码或访问上方地址，即可推送链接 / 接口 / 直播源到电视</p>
      </div>
    </div>
    <div class="section-title">当前接口</div>
    <div class="push-card cfg-card">
      <div class="cfg-row"><span class="cfg-k">采集站</span><span class="cfg-v">${escapeXml(cfg ? cfg : "未配置（使用内置默认）")}</span></div>
    </div>
    <div class="section-title">直播源</div>
    <div class="log-list">${liveHtml}</div>
    <div class="section-title">最近推送</div>
    <div class="log-list">${logHtml}</div>`;
  afterRender();
  const copyBtn = document.getElementById("copyAddr");
  if (copyBtn) copyBtn.addEventListener("click", () => {
    const t = document.getElementById("pushAddr").textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => showToast("地址已复制")).catch(() => showToast(t));
    else showToast(t);
  });
}

// ========== 页面路由 ==========
const pages = {
  home: renderHome,
  category: renderCategory,
  detail: renderDetail,
  search: renderSearch,
  live: renderLive,
  favorite: renderFavorite,
  history: renderHistory,
  push: renderPush,
  setting: renderSetting,
  config: renderSetting,
  line: () => { content.innerHTML = skeleton("线路", "🔀", "播放线路切换 · 随播放器第 2 轮接入"); afterRender(); },
  disk: () => { content.innerHTML = skeleton("网盘", "☁️", "网盘直链解析 · 第 4 轮接入"); afterRender(); },
};
let pageStack = [];
function go(page, params) {
  if (state.page !== page) pageStack.push(state.page);
  state.page = page;
  if (params) Object.assign(state, params);
  navbar.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.page === page));
  window.scrollTo(0, 0);
  (pages[page] || renderHome)();
}
function goBack() {
  const prev = pageStack.pop();
  if (prev) { state.page = prev; go(prev); }
  else go("home");
}

// ========== 事件委托（动态元素统一响应） ==========
content.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const act = el.dataset.action;
  if (act === "detail") go("detail", { detailId: el.dataset.id });
  else if (act === "category") go("category", { tid: el.dataset.tid, tidName: el.dataset.name, pageNum: 1 });
  else if (act === "page") { const p = parseInt(el.dataset.page, 10); if (p >= 1) go("category", { pageNum: p }); }
  else if (act === "doSearch") doSearch();
  else if (act === "back") goBack();
  else if (act === "play") {
    if (!currentDetail) return;
    const g = currentDetail.play[parseInt(el.dataset.gi, 10)];
    const ep = g && g.episodes[parseInt(el.dataset.ei, 10)];
    showToast(ep ? `《${currentDetail.title}》${ep.name} · 播放器第 2 轮接入` : "无播放地址");
  }
});
// 顶栏导航
navbar.addEventListener("click", (e) => {
  const item = e.target.closest(".nav-item");
  if (!item) return;
  pageStack = [];
  go(item.dataset.page);
});
// Banner 指示点
content.addEventListener("click", (e) => {
  const dot = e.target.closest(".banner-dot");
  if (!dot) return;
  const i = parseInt(dot.dataset.i, 10);
  const slides = content.querySelectorAll(".banner-slide");
  const dots = content.querySelectorAll(".banner-dot");
  slides.forEach((s) => s.classList.remove("active"));
  dots.forEach((x) => x.classList.remove("active"));
  if (slides[i]) slides[i].classList.add("active");
  if (dots[i]) dots[i].classList.add("active");
  startBanner();
});

// ========== 实时时钟 ==========
function tick() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const el = document.getElementById("clock");
  if (el) el.textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
tick();
setInterval(tick, 1000);

// 初始渲染
go("home");
