/**
 * 漫蛙（mwpi.cc）Venera 漫画源
 *
 * 由 Legado 书源 bookSource.json（bookSourceName=漫蛙, bookSourceType=2）转换而来。
 * 2026-12-31 实测接口：
 * - 搜索 GET  /api/search?type=mh&page=1&pageSize=20&keyword=...
 * - 分类 POST /api/cate   （JSON body，tag 用中文名，如 "热血" / ""）
 * - 详情 GET  /comic/{id}
 * - 图片 GET  /api/comic/image/{epId}?page=1&page_size=60&image_source=...
 * - 图片与封面均为 AES-256-CBC 加密：前 16 字节为 IV，其余为密文，PKCS#7 填充。
 */
class Manwa extends ComicSource {
  name = "漫蛙";
  key = "manwa";
  version = "2.0.0";
  minAppVersion = "1.6.0";
  url = "https://cdn.jsdelivr.net/gh/udontknowho/watchdl-sources@main/manwa.js";

  mirrors = [
    "https://mwpi.cc",
    "https://www.mwpi.cc",
    "https://www.manwadx.cc",
    "https://www.manwacx.cc",
    "https://manwayy.cc",
    "https://www.manwawz.cc",
    "https://manwahh.cc",
  ];
  ua = "Mozilla/5.0 (Linux; Android 8.1.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/66.0 Mobile Safari/537.36";
  imageHost = "https://52.128.238.250:5367";
  aesKey = "0B6666A0-BB59-1381-B746-a0E4C9AC";
  _base = null;

  tagList = [
    ["全部", ""],
    ["热血", "热血"],
    ["玄幻", "玄幻"],
    ["恋爱", "恋爱"],
    ["冒险", "冒险"],
    ["古风", "古风"],
    ["都市", "都市"],
    ["穿越", "穿越"],
    ["奇幻", "奇幻"],
    ["搞笑", "搞笑"],
    ["少男", "少男"],
    ["战斗", "战斗"],
    ["重生", "重生"],
    ["逆袭", "逆袭"],
    ["爆笑", "爆笑"],
    ["少年", "少年"],
    ["后宫", "后宫"],
    ["系统", "系统"],
    ["BL", "BL"],
    ["韩漫", "韩漫"],
    ["完整版", "完整版"],
    ["19r", "19r"],
    ["台版", "台版"],
  ];

  headers(extra = {}) {
    return {
      "User-Agent": this.ua,
      "Accept": "application/json,text/html,application/xhtml+xml,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
      "Referer": (this._base || this.mirrors[0]) + "/",
      ...extra,
    };
  }

  async request(path, opts = {}) {
    const tries = [];
    if (this._base) tries.push(this._base);
    for (const m of this.mirrors) if (!tries.includes(m)) tries.push(m);

    let lastError = "网络错误";
    for (const base of tries) {
      try {
        const url = /^https?:\/\//i.test(path) ? path : base + path;
        const headers = this.headers(opts.headers);
        let res;
        if (opts.method === "POST") {
          const data = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body || {});
          res = await Network.post(url, { ...headers, "Content-Type": "application/json" }, data);
        } else {
          res = await Network.get(url, headers);
        }
        if (res && res.status >= 200 && res.status < 300) {
          this._base = base;
          return res;
        }
        lastError = `HTTP ${res ? res.status : "?"}`;
      } catch (e) {
        lastError = String(e);
      }
    }
    throw `漫蛙请求失败: ${lastError}`;
  }

  async requestJson(path, opts = {}) {
    const res = await this.request(path, opts);
    const body = typeof res.body === "string" ? res.body : Convert.decodeUtf8(res.body);
    const data = JSON.parse(body);
    if (!data || data.code !== 200) throw `接口返回异常: ${data ? data.msg : "空响应"}`;
    return data;
  }

  imageUrl(url) {
    if (!url) return "";
    let u = String(url).trim();
    if (u.startsWith("//")) u = "https:" + u;
    if (u.startsWith("/")) u = (this._base || this.mirrors[0]) + u;
    return u.replace(/^https?:\/\/[^/]+/i, this.imageHost);
  }

  toComic(item) {
    if (!item) return null;
    let id = item.id;
    if (!id && item.url) {
      const m = String(item.url).match(/\/comic\/(\d+)/);
      if (m) id = m[1];
    }
    if (!id) return null;
    const title = String(item.title || item.name || "").trim();
    if (!title) return null;
    const cover = this.imageUrl(item.cover || item.pic || "");
    const author = String(item.author || "").trim();
    return new Comic({ id: String(id), title, cover, subTitle: author });
  }

  parseList(items) {
    const comics = [];
    if (!Array.isArray(items)) return comics;
    for (const item of items) {
      const comic = this.toComic(item);
      if (comic) comics.push(comic);
    }
    return comics;
  }

  async loadCate(tag, page) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const data = await this.requestJson("/api/cate", {
      method: "POST",
      headers: { "Accept": "application/json" },
      body: {
        page: { page: safePage, pageSize: 36 },
        category: "comic",
        sort: 0,
        comic: { status: -1, day: 0, tag: tag || "" },
        video: { year: 0, typeId: 0, typeId1: 0, area: "", lang: "", status: -1, day: 0 },
        novel: { status: -1, day: 0, sortId: 0 },
      },
    });
    const payload = data.data || {};
    const comics = this.parseList(payload.list);
    const total = Number(payload.total) || 0;
    const maxPage = Math.max(safePage, Math.ceil(total / 36) || safePage);
    return { comics, maxPage };
  }

  decryptImage(buffer) {
    if (!buffer) return buffer;
    try {
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 32) return buffer;
      const b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];
      const plain =
        (b0 === 0xff && b1 === 0xd8) ||
        (b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47) ||
        (b0 === 0x47 && b1 === 0x49 && b2 === 0x46 && b3 === 0x38) ||
        (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46);
      if (plain) return buffer;

      const iv = buffer.slice(0, 16);
      const cipher = buffer.slice(16);
      const key = Convert.encodeUtf8(this.aesKey);
      let out = Convert.decryptAesCbc(cipher, key, iv);
      const view = new Uint8Array(out);
      if (view.length > 0) {
        const pad = view[view.length - 1];
        if (pad >= 1 && pad <= 16 && pad <= view.length) {
          let valid = true;
          for (let i = view.length - pad; i < view.length; i++) {
            if (view[i] !== pad) {
              valid = false;
              break;
            }
          }
          if (valid) out = out.slice(0, view.length - pad);
        }
      }
      return out;
    } catch (e) {
      console.warn("manwa image decrypt failed", e);
      return buffer;
    }
  }

  explore = [
    {
      title: "漫蛙",
      type: "singlePageWithMultiPart",
      load: async () => {
        try {
          const data = await this.requestJson("/api/cate", {
            method: "POST",
            headers: { "Accept": "application/json" },
            body: {
              page: { page: 1, pageSize: 12 },
              category: "comic",
              sort: 0,
              comic: { status: -1, day: 0, tag: "" },
              video: { year: 0, typeId: 0, typeId1: 0, area: "", lang: "", status: -1, day: 0 },
              novel: { status: -1, day: 0, sortId: 0 },
            },
          });
          const comics = this.parseList((data.data || {}).list);
          return comics.length > 0 ? { "推荐漫画": comics } : {};
        } catch (e) {
          return {};
        }
      },
    },
  ];

  category = {
    title: "漫蛙",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: this.tagList.map((t) => t[0]),
        categoryParams: this.tagList.map((t) => t[1]),
        itemType: "category",
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const tag = param || "";
      try {
        return await this.loadCate(tag, page);
      } catch (e) {
        console.warn("manwa category load failed", e);
        return { comics: [], maxPage: page };
      }
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const safePage = Math.max(1, parseInt(page, 10) || 1);
      try {
        const data = await this.requestJson(
          `/api/search?type=mh&page=${safePage}&pageSize=20&keyword=${encodeURIComponent(keyword || "")}`
        );
        const payload = data.data || {};
        const comics = this.parseList(payload.list);
        const total = Number(payload.total) || 0;
        const maxPage = Math.max(safePage, Math.ceil(total / 20) || safePage);
        return { comics, maxPage };
      } catch (e) {
        console.warn("manwa search failed", e);
        return { comics: [], maxPage: safePage };
      }
    },
    optionList: [],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = String(id || "").trim().match(/\d+/)?.[0];
      if (!comicId) throw "无效的漫画 ID";
      const res = await this.request(`/comic/${comicId}`, {
        headers: { "Accept": "text/html,application/xhtml+xml" },
      });
      const body = typeof res.body === "string" ? res.body : Convert.decodeUtf8(res.body);
      const doc = new HtmlDocument(body);
      try {
        const titleEl = doc.querySelector("#page-title") || doc.querySelector("h1") || doc.querySelector("h2");
        const title = titleEl ? titleEl.text.trim() : "";
        const coverEl = doc.querySelector("img.comic-cover");
        let cover = "";
        if (coverEl) {
          cover =
            coverEl.attributes["data-src"] ||
            coverEl.attributes["data-original-cover"] ||
            coverEl.attributes.src ||
            "";
        }
        cover = this.imageUrl(cover);
        const descEl = doc.querySelector("p.comic-desc");
        const description = descEl ? descEl.text.trim() : "";

        const tags = {};
        const tagEls = doc.querySelectorAll('a[href^="/cate/"]');
        const tagNames = [];
        for (const el of tagEls) {
          const href = String(el.attributes.href || "").trim();
          // 跳过导航用的“分类”入口 /cate/
          if (/^\/cate\/?$/.test(href)) continue;
          const t = el.text.trim();
          if (t && t !== "分类" && !tagNames.includes(t)) tagNames.push(t);
        }
        if (tagNames.length > 0) tags["标签"] = tagNames;

        let author = "";
        const authorEl = doc.querySelector(".author-container");
        if (authorEl) {
          author = authorEl.text.replace(/作者[：:]/g, "").replace(/\s+/g, " ").trim();
        }

        const chapters = new Map();
        const chapterEls = doc.querySelectorAll("#chapter-grid-container a");
        const chapterList = chapterEls.length > 0 ? chapterEls : doc.querySelectorAll("a.chapter-item");
        for (const el of chapterList) {
          const href = String(el.attributes.href || "");
          const m = href.match(/\/comic\/\d+\/(\d+)/);
          const epId = el.attributes["data-id"] || (m ? m[1] : "");
          if (!epId) continue;
          const chapterTitle =
            String(el.attributes["data-title"] || "").trim() ||
            (el.querySelector(".chapter-name")?.text.trim() || el.text.trim());
          if (chapterTitle) chapters.set(String(epId), chapterTitle);
        }
        if (chapters.size === 0) throw "未找到章节列表";

        return new ComicDetails({
          title: title || comicId,
          subtitle: author,
          cover,
          description,
          tags,
          chapters,
          url: `${this._base || this.mirrors[0]}/comic/${comicId}`,
          subId: comicId,
          thumbnails: cover ? [cover] : [],
        });
      } finally {
        if (doc.dispose) doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      let chapterId = String(epId ?? "").trim();
      const m = chapterId.match(/(\d+)\s*$/);
      if (m) chapterId = m[1];
      if (!/^\d+$/.test(chapterId)) return { images: [] };

      const images = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages && page <= 30; page++) {
        const data = await this.requestJson(
          `/api/comic/image/${chapterId}?page=${page}&page_size=60&image_source=${encodeURIComponent(this.imageHost)}`,
          { headers: { "Accept": "application/json" } }
        );
        const payload = data.data || {};
        const list = Array.isArray(payload.images) ? payload.images : [];
        for (const img of list) {
          const url = this.imageUrl(img && img.url);
          if (url) images.push(url);
        }
        const pag = payload.pagination;
        if (pag && Number(pag.total_pages) > 0) totalPages = Number(pag.total_pages);
        if (page >= totalPages || list.length === 0) break;
      }
      return { images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        url,
        headers: this.headers({ "Accept": "image/avif,image/webp,image/jpeg,image/png,*/*;q=0.8" }),
        onResponse: (buffer) => this.decryptImage(buffer),
      };
    },

    onThumbnailLoad: (url) => {
      return {
        url,
        headers: this.headers({ "Accept": "image/avif,image/webp,image/jpeg,image/png,*/*;q=0.8" }),
        onResponse: (buffer) => this.decryptImage(buffer),
      };
    },

    idMatch: "^\\d+$",
    link: {
      domains: ["mwpi.cc", "www.mwpi.cc", "manwadx.cc", "www.manwadx.cc", "manwacx.cc", "manwayy.cc", "manwawz.cc", "manwahh.cc"],
      linkToId: (url) => {
        const m = String(url || "").match(/\/comic\/(\d+)/);
        return m ? m[1] : null;
      },
    },
    enableTagsTranslate: false,
  };
}
