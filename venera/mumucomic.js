/** @type {import('./_venera_.js')} */
// 沐沐漫画 Venera 漫画源 v1.0.0
// 接口: https://api168ly.mumumanhua.com
// 请求: 公共参数 + MD5 签名; 响应: Base64 + AES-128-CBC
class MumuComic extends ComicSource {
    name = "沐沐漫画"
    key = "mumucomic"
    version = "1.0.3"
    minAppVersion = "1.6.0"
    url = ""

    static API = "https://api168ly.mumumanhua.com"
    static AES_KEY = "e3fd2214a5be6ae4"
    static AES_IV = "53547ad52abf2b01"
    static SIGN_PRE = "8df0348a03769c0d"
    static SIGN_POST = "a9b8d9aec0106c0f6d0c23ad3217a79a"
    static UA = "okhttp/3.12.0"

    get postHeaders() {
        return {
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": MumuComic.UA
        }
    }

    // ---------- MD5 (纯 JS，QuickJS 无内置 md5) ----------
    _md5Bytes(bytes) {
        const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
                   5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
                   4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
                   6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
        const K = new Uint32Array(64);
        for (let i = 0; i < 64; i++) K[i] = (Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296)) >>> 0;
        const msg = new Uint8Array(bytes);
        const origLen = msg.length;
        const bitLen = origLen * 8;
        const totalLen = (((origLen + 8) >> 6) + 1) << 6;
        const m = new Uint8Array(totalLen);
        m.set(msg);
        m[origLen] = 0x80;
        const lo = bitLen >>> 0;
        const hi = Math.floor(bitLen / 4294967296) >>> 0;
        m[totalLen - 8] = lo & 255;
        m[totalLen - 7] = (lo >>> 8) & 255;
        m[totalLen - 6] = (lo >>> 16) & 255;
        m[totalLen - 5] = (lo >>> 24) & 255;
        m[totalLen - 4] = hi & 255;
        m[totalLen - 3] = (hi >>> 8) & 255;
        m[totalLen - 2] = (hi >>> 16) & 255;
        m[totalLen - 1] = (hi >>> 24) & 255;
        let a0 = 0x67452301, b0 = 0xEFCDAB89, c0 = 0x98BADCFE, d0 = 0x10325476;
        const rol = (x, c) => ((x << c) | (x >>> (32 - c))) >>> 0;
        for (let off = 0; off < totalLen; off += 64) {
            const M = new Uint32Array(16);
            for (let j = 0; j < 16; j++) {
                const o = off + j * 4;
                M[j] = (m[o] | (m[o + 1] << 8) | (m[o + 2] << 16) | (m[o + 3] << 24)) >>> 0;
            }
            let A = a0, B = b0, C = c0, D = d0;
            for (let i = 0; i < 64; i++) {
                let F, g;
                if (i < 16) { F = (B & C) | (~B & D); g = i; }
                else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
                else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
                else { F = C ^ (B | ~D); g = (7 * i) % 16; }
                F = (((F >>> 0) + A + K[i] + M[g]) >>> 0);
                A = D; D = C; C = B;
                B = (B + rol(F, S[i])) >>> 0;
            }
            a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
        }
        const out = new Uint8Array(16);
        const vals = [a0, b0, c0, d0];
        for (let i = 0; i < 4; i++) {
            const v = vals[i];
            out[i * 4] = v & 255;
            out[i * 4 + 1] = (v >>> 8) & 255;
            out[i * 4 + 2] = (v >>> 16) & 255;
            out[i * 4 + 3] = (v >>> 24) & 255;
        }
        let hex = "";
        for (let i = 0; i < 16; i++) hex += (out[i] < 16 ? "0" : "") + out[i].toString(16);
        return hex;
    }

    _md5(str) {
        return this._md5Bytes(new Uint8Array(Convert.encodeUtf8(String(str))));
    }

    // ---------- 请求签名 ----------
    _sign(p) {
        const keys = Object.keys(p).sort();
        let s = "";
        for (let i = 0; i < keys.length; i++) {
            if (i > 0) s += "&";
            s += keys[i] + "=" + p[keys[i]];
        }
        return this._md5(MumuComic.SIGN_PRE + s + MumuComic.SIGN_POST).toUpperCase();
    }

    _params(extra) {
        const p = {
            appId: "1", osType: "2", product: "1", sysVer: "12",
            time: String(Math.floor(Date.now() / 1000)),
            token: "", udid: "00000000-0000-0000-0000-000000000000",
            comic_ad_device_id: "", ver: "1.0.7", isTeen: "0",
            packageName: "com.zizhu.oms.app.mm.mh", marketChannel: "official"
        };
        if (extra) {
            for (const k in extra) p[k] = String(extra[k]);
        }
        p.sign = this._sign(p);
        return p;
    }

    // Base64 + AES-128-CBC → JSON
    _decrypt(text) {
        let s = String(text || "").replace(/^\s+|\s+$/g, "");
        if (s.charAt(0) === "{") return JSON.parse(s);
        s = s.replace(/\s+/g, "");
        const raw = Convert.decodeBase64(s);
        if (!raw) throw "响应 base64 解码失败";
        const dec = Convert.decryptAesCbc(
            raw,
            Convert.encodeUtf8(MumuComic.AES_KEY),
            Convert.encodeUtf8(MumuComic.AES_IV)
        );
        if (!dec) throw "AES 解密失败";
        let out = new Uint8Array(dec);
        // Venera 的 decryptAesCbc 不去 PKCS#7 padding，手动去除
        if (out.length > 0) {
            const pad = out[out.length - 1];
            if (pad > 0 && pad <= 16 && pad <= out.length) {
                let ok = true;
                for (let i = out.length - pad; i < out.length; i++) {
                    if (out[i] !== pad) { ok = false; break; }
                }
                if (ok) out = out.slice(0, out.length - pad);
            }
        }
        let plain = Convert.decodeUtf8(new Uint8Array(out).buffer);
        const a = plain.indexOf("{");
        const b = plain.lastIndexOf("}");
        if (a >= 0 && b > a) plain = plain.substring(a, b + 1);
        return JSON.parse(plain);
    }

    async _call(path, extra) {
        const body = JSON.stringify(this._params(extra));
        const res = await Network.post(MumuComic.API + path, this.postHeaders, body);
        if (!res) throw "网络请求失败";
        if (res.error) throw String(res.error);
        if (res.status !== 200) throw "HTTP " + res.status;
        return this._decrypt(res.body);
    }

    _parseComic(x) {
        return {
            id: String(x.comic_id),
            title: String(x.name || ""),
            subTitle: String(x.author || ""),
            cover: String(x.vertical_cover || x.cover || ""),
            tags: [],
            description: String(x.description || "")
        }
    }

    _box(data) {
        const d = data || {};
        return (d.list && d.list.list) ? d.list : d;
    }

    _comicsOf(data) {
        const box = this._box(data);
        const arr = box.list || [];
        return arr.map((x) => this._parseComic(x));
    }

    // 每页合并多个 API 页（API 每页固定 10 条，Venera 一页给 30 条）
    async _multiList(path, mkExtra, page, per) {
        per = per || 3;
        const p = Math.max(1, parseInt(page, 10) || 1);
        const start = (p - 1) * per + 1;
        const first = await this._call(path, mkExtra(start));
        const box = this._box(first.data);
        const total = parseInt(box.total_page, 10) || 1;
        let comics = this._comicsOf(first.data);
        const rest = [];
        for (let k = 1; k < per && start + k <= total; k++) {
            rest.push(this._call(path, mkExtra(start + k)));
        }
        if (rest.length > 0) {
            const rs = await Promise.all(rest);
            for (let i = 0; i < rs.length; i++) comics = comics.concat(this._comicsOf(rs[i].data));
        }
        return { comics: comics, maxPage: Math.max(1, Math.ceil(total / per)) };
    }

    // ---------- 分类 ----------
    category = {
        title: "沐沐漫画",
        enableRankingPage: false,
        parts: [
            {
                name: "频道", type: "fixed",
                categories: ["全部", "男频", "女频"],
                categoryParams: ["0|0", "1|0", "2|0"],
                itemType: "category"
            },
            {
                name: "分类", type: "fixed",
                categories: ["全部", "纯爱", "短篇", "都市", "黑白漫", "言情", "现代", "校园", "西方", "男生", "多女主", "非人类", "古风", "架空", "合集", "大女主", "单女主", "百合", "热门分类", "搞笑", "ABO", "总裁", "奇幻", "玄幻", "恐怖", "热血", "悬疑", "虚拟游戏", "异能", "穿越", "复仇", "家庭", "橘里橘气", "灵异", "青春", "其他", "游戏竞技", "恋爱", "彩虹"],
                categoryParams: ["0|0", "0|1", "0|2", "0|3", "0|4", "0|5", "0|6", "0|7", "0|8", "0|9", "0|10", "0|11", "0|12", "0|13", "0|14", "0|15", "0|16", "0|17", "0|18", "0|19", "0|20", "0|21", "0|22", "0|23", "0|24", "0|25", "0|26", "0|27", "0|28", "0|29", "0|30", "0|31", "0|32", "0|33", "0|34", "0|36", "0|38", "0|40", "0|42"],
                itemType: "category"
            }
        ]
    }

    categoryComics = {
        optionList: [
            {
                options: ["-默认排序", "hot-热门", "new-更新"],
                notShowWhen: null,
                showWhen: null
            }
        ],
        load: async (category, param, options, page) => {
            let channel = 0, cat = 0;
            const parts = String(param || "0|0").split("|");
            channel = parseInt(parts[0], 10) || 0;
            cat = parseInt(parts[1], 10) || 0;
            const sort = (options && options[0] && options[0] !== "-") ? options[0] : "";
            return await this._multiList("/comic/list", (pn) => ({
                page_num: pn,
                channel_id: channel,
                cat: cat,
                finished: 0,
                flag: "",
                sort: sort
            }), page, 3);
        }
    }

    // ---------- 探索页 ----------
    explore = [
        {
            title: "全部·最新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this._multiList("/comic/list", (pn) => ({
                    page_num: pn, channel_id: 0, cat: 0, finished: 0, flag: "", sort: ""
                }), page, 3);
            }
        },
        {
            title: "全部·热门",
            type: "multiPageComicList",
            load: async (page) => {
                return await this._multiList("/comic/list", (pn) => ({
                    page_num: pn, channel_id: 0, cat: 0, finished: 0, flag: "", sort: "hot"
                }), page, 3);
            }
        },
        {
            title: "全部·更新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this._multiList("/comic/list", (pn) => ({
                    page_num: pn, channel_id: 0, cat: 0, finished: 0, flag: "", sort: "new"
                }), page, 3);
            }
        },
        {
            title: "男频",
            type: "multiPageComicList",
            load: async (page) => {
                return await this._multiList("/comic/list", (pn) => ({
                    page_num: pn, channel_id: 1, cat: 0, finished: 0, flag: "", sort: ""
                }), page, 3);
            }
        },
        {
            title: "女频",
            type: "multiPageComicList",
            load: async (page) => {
                return await this._multiList("/comic/list", (pn) => ({
                    page_num: pn, channel_id: 2, cat: 0, finished: 0, flag: "", sort: ""
                }), page, 3);
            }
        }
    ]

    // ---------- 搜索 ----------
    search = {
        load: async (keyword, options, page) => {
            const json = await this._call("/comic/search", {
                keyword: String(keyword || ""),
                page_num: page,
                page_size: 30
            });
            const box = this._box(json.data);
            return {
                comics: this._comicsOf(json.data),
                maxPage: parseInt(box.total_page, 10) || 1
            };
        }
    }

    // ---------- 详情 / 章节 -- 注意使用 page_num
    comic = {
        loadInfo: async (id) => {
            const [infoJson, catJson] = await Promise.all([
                this._call("/comic/info", { comic_id: id }),
                this._call("/comic/catalog", { comic_id: id })
            ]);
            const c = (infoJson.data || {}).comic || {};
            const list = (catJson.data || {}).chapter_list || [];
            const chapters = new Map();
            for (let i = 0; i < list.length; i++) {
                const ch = list[i];
                chapters.set(String(ch.chapter_id), String(ch.chapter_title || ("第" + (ch.display_no || i + 1) + "话")));
            }
            const tagMap = {};
            if (c.author) tagMap["作者"] = [String(c.author)];
            if (c.finished) tagMap["状态"] = [String(c.finished)];
            const tags = [];
            if (Array.isArray(c.tag)) {
                for (let i = 0; i < c.tag.length; i++) {
                    if (c.tag[i] && c.tag[i].tab) tags.push(String(c.tag[i].tab));
                }
            }
            if (tags.length > 0) tagMap["标签"] = tags;
            if (c.flag) tagMap["更新"] = [String(c.flag)];
            return {
                title: String(c.name || ("漫画 " + id)),
                cover: String(c.vertical_cover || c.cover || ""),
                description: String(c.description || "").replace(/\r\n/g, "\n"),
                tags: tagMap,
                chapters: chapters
            };
        },

        loadEp: async (comicId, epId) => {
            // 旧接口返回整章 image_list（v2 只有 3 张广告预览）
            const json = await this._call("/comic/chapter", {
                comic_id: comicId,
                chapter_id: epId
            });
            const list = (json.data || {}).image_list || [];
            const images = [];
            for (let i = 0; i < list.length; i++) {
                const u = list[i] && list[i].image;
                if (u) images.push(String(u));
            }
            if (images.length === 0) throw "本章暂无图片";
            return { images: images };
        },

        onImageLoad: (url, comicId, epId) => {
            // 图床校验 Referer：只接受自身域名或不带 Referer，带其它来源会 403
            let origin = "https://img.huaya.run/";
            const m = String(url || "").match(/^https?:\/\/[^\/]+/);
            if (m) origin = m[0] + "/";
            return {
                headers: {
                    "Referer": origin,
                    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
                }
            };
        }
    }
}
