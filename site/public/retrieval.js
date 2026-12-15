/* 轻量检索：中文二元组 + 英文词，对文章分块打分。
   不依赖任何库；索引由 /search-index.json 在构建时生成。 */
(function (global) {
  "use strict";

  // 高频虚词，命中它们没有区分度
  var STOP = {
    "的": 1, "了": 1, "是": 1, "在": 1, "和": 1, "与": 1, "就": 1, "也": 1,
    "都": 1, "而": 1, "及": 1, "或": 1, "把": 1, "被": 1, "对": 1, "从": 1,
    "这": 1, "那": 1, "你": 1, "我": 1, "他": 1, "她": 1, "它": 1, "们": 1,
    "有": 1, "没": 1, "不": 1, "很": 1, "会": 1, "能": 1, "要": 1, "想": 1,
    "什么": 1, "怎么": 1, "哪些": 1, "一下": 1, "可以": 1, "是否": 1,
    "吗": 1, "呢": 1, "啊": 1, "吧": 1, "个": 1, "些": 1
  };

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\s，。、；：！？""''（）()【】\[\]{}<>《》\-_/\\|~`!@#$%^&*+=.,:;?"']+/g, "");
  }

  function countOf(hay, needle) {
    if (!needle) return 0;
    var n = 0, i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
    return n;
  }

  // 从索引里提取"关键词表"：标签、标题片段、小节名。
  // 用户提到的词若能对上这些，给高权重——它们是真正的主题词。
  function buildVocab(index) {
    if (index.__vocab) return index.__vocab;
    var v = {};
    (index.posts || []).forEach(function (p) {
      (p.tags || []).forEach(function (t) { if (t.length >= 2) v[t] = 1; });
      (String(p.title || "").match(/[\u4e00-\u9fa5A-Za-z0-9]{2,8}/g) || []).forEach(function (seg) {
        v[seg] = 1;
      });
    });
    (index.chunks || []).forEach(function (c) {
      var sec = String(c.section || "");
      // 小节名整体 + 其中的名词片段（如「阶段4：技术验证（POC/产品演示）」里的 POC）
      if (sec.length >= 2 && sec.length <= 12) v[sec] = 1;
      (sec.match(/[\u4e00-\u9fa5A-Za-z0-9]{2,8}/g) || []).forEach(function (seg) { v[seg] = 1; });
    });
    index.__vocab = v;
    return v;
  }

  var KEYWORD_WEIGHT = 5;

  // 把查询拆成带权重的词项
  function termsOf(query) {
    var out = {};
    var q = String(query || "");

    // 英文 / 数字单词
    (q.toLowerCase().match(/[a-z0-9][a-z0-9+#.\-]{1,}/g) || []).forEach(function (w) {
      out[w] = (out[w] || 0) + 2;
    });

    // 中文二元组
    var han = q.replace(/[^\u4e00-\u9fa5]/g, "");
    for (var i = 0; i < han.length - 1; i++) {
      var g = han.slice(i, i + 2);
      if (STOP[g]) continue;
      out[g] = (out[g] || 0) + 1;
    }
    // 单字补充（仅当查询很短）
    if (han.length === 1) out[han] = 1;

    return out;
  }

  // 关键词命中：查询里直接出现索引里的主题词时，显著加权
  function boostKeywords(query, terms, index) {
    var vocab = buildVocab(index);
    var q = String(query || "").toLowerCase();
    for (var k in vocab) {
      if (k.length >= 2 && q.indexOf(k.toLowerCase()) !== -1) {
        terms[k] = Math.max(terms[k] || 0, KEYWORD_WEIGHT);
      }
    }
    return terms;
  }

  function scoreChunk(chunk, terms, nq) {
    var text = normalize(chunk.text || "");
    var head = normalize((chunk.title || "") + " " + (chunk.section || ""));
    var tags = normalize((chunk.tags || []).join(" "));
    var score = 0;
    var totalW = 0;
    var hitW = 0;

    for (var k in terms) {
      var w = terms[k];
      totalW += w;
      var st = countOf(text, k);
      var sh = countOf(head, k);
      var sg = countOf(tags, k);
      // 标题命中权重高，正文按出现次数计，封顶避免长文压制短文
      score += w * (Math.min(st, 6) * 1 + sh * 4 + sg * 3);
      if (st || sh || sg) hitW += w; // 覆盖率：命中了多少个查询词
    }

    // 小节级加成：查询直接点到某个小节名时，该小节优先
    if (nq) {
      var nsec = normalize(chunk.section || "");
      for (var kk in terms) {
        if (kk.length >= 3 && nsec.indexOf(kk) !== -1) score += 12;
      }
    }

    return { score: score, coverage: totalW ? hitW / totalW : 0 };
  }

  /**
   * @param {string} query 用户问题
   * @param {object} index /search-index.json 的内容
   * @param {object} [opts] { limit: 取几个片段, perPost: 每篇最多几个 }
   * @returns {Array} 命中的片段（按相关度降序）
   */
  function retrieve(query, index, opts) {
    opts = opts || {};
    var limit = opts.limit || 3;
    var perPost = opts.perPost || 2;
    var preferSlug = opts.preferSlug || "";
    var PREFER_BONUS = 25; // 当前文章给足加成，保证它一定进候选

    if (!index || !Array.isArray(index.chunks)) return [];
    var terms = termsOf(query);
    if (!Object.keys(terms).length) return [];
    boostKeywords(query, terms, index);
    var nq = normalize(query);

    // 分级过滤：
    // 1) 绝对分太低 → 说明只是碰巧撞上某个常见词，直接扔掉
    // 2) 相对最高分差距太大 → 说明是弱相关，避免污染上下文
    var MIN_SCORE = 6;
    var MIN_RATIO = 0.5;

    var scored = [];
    for (var i = 0; i < index.chunks.length; i++) {
      var c0 = index.chunks[i];
      var r = scoreChunk(c0, terms, nq);
      var sc = r.score;
      if (preferSlug && c0.slug === preferSlug && sc > 0) sc += PREFER_BONUS;
      if (sc >= MIN_SCORE) scored.push({ chunk: c0, score: sc });
    }
    // 没有命中时，若在文章页内（preferSlug）仍要给出当前文章的片段
    if (!scored.length && !preferSlug) return [];

    if (scored.length) {
      scored.sort(function (a, b) { return b.score - a.score; });
      var floor = scored[0].score * MIN_RATIO;
      scored = scored.filter(function (x) { return x.score >= floor; });
    }

    // 同一篇文章最多取 perPost 个片段，保证出处多样
    var picked = [];
    var used = {};

    function push(chunk) {
      if (picked.length >= limit) return false;
      used[chunk.slug] = used[chunk.slug] || 0;
      if (used[chunk.slug] >= perPost) return false;
      used[chunk.slug]++;
      picked.push(chunk);
      return true;
    }

    // 1) 文章页内提问：当前文章必须有一席之地
    //    有命中就用命中的；泛问（「这篇讲什么」）就用概述 + 第一个小节兜底
    if (preferSlug) {
      var own = scored.filter(function (x) { return x.chunk.slug === preferSlug; });
      if (own.length) {
        own.forEach(function (x) { push(x.chunk); });
      } else {
        var all = index.chunks.filter(function (c) { return c.slug === preferSlug; });
        all.slice(0, 2).forEach(push);
      }
    }

    // 2) 其余槽位按相关度补
    for (var k = 0; k < scored.length; k++) push(scored[k].chunk);

    return picked;
  }

  global.dgRetrieve = retrieve;
  global.dgTermsOf = termsOf;
})(typeof window !== "undefined" ? window : globalThis);
