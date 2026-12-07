/**
 * GEO-LD Pro — Core Engine for Cafe24 AI Shopping Search Optimization
 * - Generates Schema.org JSON-LD (Organization, Product, Offer, AggregateRating, FAQPage)
 * - Generates standard llms.txt and llms-full.txt for ChatGPT / Perplexity / Gemini / Claude
 * - Runs 0-100 AI Visibility (GEO) Audit on Cafe24 Admin API v2 product payloads
 * - Generates lightweight Cafe24 ScriptTag runtime snippet
 *
 * Works in both Node.js (CommonJS) and Browser (window.GeoLdEngine).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GeoLdEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const AI_BOTS = [
    { name: "GPTBot", vendor: "OpenAI (ChatGPT)" },
    { name: "OAI-SearchBot", vendor: "OpenAI Search" },
    { name: "ChatGPT-User", vendor: "ChatGPT Browsing" },
    { name: "PerplexityBot", vendor: "Perplexity AI" },
    { name: "ClaudeBot", vendor: "Anthropic Claude" },
    { name: "Google-Extended", vendor: "Google Gemini" }
  ];

  function stripHtml(html) {
    if (!html) return "";
    return String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, " ")
      .trim();
  }

  function safeNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : (fallback || 0);
  }

  function safeUrl(baseUrl, pathOrUrl) {
    const base = String(baseUrl || "https://example.com").replace(/\/+$/, "");
    if (!pathOrUrl) return base;
    const raw = String(pathOrUrl).trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    return base + "/" + raw.replace(/^\/+/, "");
  }

  function escapeJsonLdForHtml(jsonString) {
    return String(jsonString)
      .replace(/<\//g, "<\\/")
      .replace(/<!--/g, "<\\!--")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  }

  function normalizeProduct(p, mall) {
    const mallUrl = (mall && mall.url) || "https://example.cafe24.com";
    const productNo = p.product_no || p.id || 0;
    const price = safeNum(p.price, 0);
    const retailPrice = safeNum(p.retail_price, price);
    const salePrice = safeNum(p.sale_price, price);
    const effectivePrice = salePrice > 0 && salePrice < price ? salePrice : price;
    const plainDesc = stripHtml(p.summary_description || p.simple_description || p.description || "");
    const productUrl = p.product_url
      ? safeUrl(mallUrl, p.product_url)
      : safeUrl(mallUrl, `/product/detail.html?product_no=${encodeURIComponent(productNo)}`);

    const soldOut = p.sold_out === "T" || p.sold_out === true;
    const display = p.display !== "F" && p.display !== false;

    return {
      product_no: productNo,
      product_code: p.product_code || `P${productNo}`,
      name: stripHtml(p.product_name || ""),
      brand: stripHtml(p.brand_name || (mall && mall.brandName) || (mall && mall.name) || ""),
      category: stripHtml(p.category_name || "일반 상품"),
      price: effectivePrice,
      retail_price: retailPrice,
      currency: (mall && mall.currency) || "KRW",
      sku: p.custom_product_code || p.product_code || `C24-${productNo}`,
      gtin: p.barcode || p.gtin || "",
      image: p.detail_image || p.list_image || "",
      image_alt: stripHtml(p.image_alt || ""),
      description: plainDesc,
      url: productUrl,
      in_stock: !soldOut && display,
      rating_value: safeNum(p.rating_value, 0),
      review_count: safeNum(p.review_count, 0),
      shipping_fee: safeNum(p.shipping_fee, mall && mall.defaultShippingFee ? mall.defaultShippingFee : 3000),
      free_shipping_threshold: safeNum(mall && mall.freeShippingThreshold, 50000),
      faq: Array.isArray(p.faq) ? p.faq : []
    };
  }

  /**
   * 0~100 AI Shopping Visibility (GEO) Audit
   */
  function auditStore(mall, rawProducts, options) {
    const opts = options || {};
    const products = (rawProducts || []).map((p) => normalizeProduct(p, mall));
    const issues = [];
    let score = 100;

    if (!mall || !mall.name || !mall.url) {
      score -= 15;
      issues.push({
        severity: "high",
        code: "MALL_META_MISSING",
        title: "쇼핑몰 기본 정보(상호/도메인) 누락",
        impact: -15,
        fix: "Organization JSON-LD와 llms.txt 헤더에 쇼핑몰명과 대표 도메인을 등록하세요."
      });
    }

    if (!mall || !mall.returnPolicy || !mall.shippingPolicy) {
      score -= 10;
      issues.push({
        severity: "medium",
        code: "POLICY_MISSING",
        title: "배송·교환·반품 정책 구조화 누락",
        impact: -10,
        fix: "AI 검색엔진은 반품/배송 조건이 명확한 몰을 우선 추천합니다. 정책 문구를 llms.txt 및 FAQPage에 포함하세요."
      });
    }

    if (opts.hasLlmsTxt === false) {
      score -= 15;
      issues.push({
        severity: "high",
        code: "NO_LLMS_TXT",
        title: "llms.txt 파일 미설치",
        impact: -15,
        fix: "루트 경로(/llms.txt)에 AI 전용 카탈로그 요약을 게시하세요."
      });
    }

    if (opts.hasJsonLd === false) {
      score -= 20;
      issues.push({
        severity: "high",
        code: "NO_PRODUCT_JSONLD",
        title: "상품 Schema.org JSON-LD 미적용",
        impact: -20,
        fix: "카페24 ScriptTag로 모든 상품 상세 페이지에 Product/Offer JSON-LD를 자동 삽입하세요."
      });
    }

    if (opts.robotsTxt) {
      const lower = String(opts.robotsTxt).toLowerCase();
      const blocked = AI_BOTS.filter((b) => {
        const re = new RegExp(`user-agent:\\s*${b.name.toLowerCase()}[\\s\\S]{0,80}disallow:\\s*/\\s*$`, "m");
        return re.test(lower);
      });
      if (blocked.length > 0) {
        score -= 15;
        issues.push({
          severity: "high",
          code: "AI_BOT_BLOCKED",
          title: `robots.txt에서 AI 크롤러 ${blocked.length}종 차단됨 (${blocked.map((b) => b.name).join(", ")})`,
          impact: -15,
          fix: "GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot 접근을 Allow: / 로 허용하세요."
        });
      }
    }

    const total = products.length || 1;
    let missingDesc = 0;
    let missingBrand = 0;
    let missingImage = 0;
    let missingAlt = 0;
    let missingPrice = 0;

    products.forEach((p) => {
      if (!p.description || p.description.length < 30) missingDesc++;
      if (!p.brand) missingBrand++;
      if (!p.image) missingImage++;
      if (!p.image_alt) missingAlt++;
      if (p.price <= 0) missingPrice++;
    });

    if (missingDesc > 0) {
      const pen = Math.min(12, Math.ceil((missingDesc / total) * 12));
      score -= pen;
      issues.push({
        severity: "medium",
        code: "WEAK_DESCRIPTION",
        title: `상품 요약 설명 부족 (${missingDesc}/${products.length}개 상품 30자 미만)`,
        impact: -pen,
        fix: "AI가 추천 근거로 인용할 수 있도록 소재·용도·핵심 장점을 50자 이상 텍스트로 작성하세요."
      });
    }

    if (missingBrand > 0) {
      const pen = Math.min(8, Math.ceil((missingBrand / total) * 8));
      score -= pen;
      issues.push({
        severity: "medium",
        code: "MISSING_BRAND",
        title: `브랜드명 누락 (${missingBrand}/${products.length}개)`,
        impact: -pen,
        fix: "상품별 brand_name 또는 자사몰 기본 브랜드를 JSON-LD Brand 필드에 매핑하세요."
      });
    }

    if (missingImage > 0 || missingAlt > 0) {
      const pen = Math.min(10, Math.ceil(((missingImage + missingAlt * 0.5) / total) * 10));
      score -= pen;
      issues.push({
        severity: "low",
        code: "IMAGE_ALT_MISSING",
        title: `대표 이미지(${missingImage}건) 또는 이미지 대체텍스트(${missingAlt}건) 누락`,
        impact: -pen,
        fix: "멀티모달 AI 쇼핑 검색을 위해 대표 이미지 URL과 상품 특징이 담긴 alt 텍스트를 채우세요."
      });
    }

    if (missingPrice > 0) {
      score -= 10;
      issues.push({
        severity: "high",
        code: "INVALID_PRICE",
        title: `판매가 0원 또는 누락 상품 (${missingPrice}개)`,
        impact: -10,
        fix: "Offer.price는 정확한 숫자(KRW)로 제공해야 AI 가격 비교 결과에 노출됩니다."
      });
    }

    const finalScore = Math.max(0, Math.min(100, Math.round(score)));
    const grade = finalScore >= 85 ? "A (AI 추천 최적화)" : finalScore >= 65 ? "B (개선 권장)" : finalScore >= 45 ? "C (노출 취약)" : "D (AI 검색 미노출)";

    return {
      score: finalScore,
      grade,
      productCount: products.length,
      inStockCount: products.filter((p) => p.in_stock).length,
      issues,
      checkedBots: AI_BOTS
    };
  }

  /**
   * Build Schema.org JSON-LD graph for a single product page
   */
  function generateProductJsonLd(mall, rawProduct) {
    const p = normalizeProduct(rawProduct, mall);
    const org = {
      "@type": "Organization",
      "@id": safeUrl(mall.url, "#organization"),
      name: stripHtml(mall.name || ""),
      url: safeUrl(mall.url, ""),
      ...(mall.logo ? { logo: safeUrl(mall.url, mall.logo) } : {}),
      ...(mall.contactPhone ? { telephone: stripHtml(mall.contactPhone) } : {})
    };

    const offer = {
      "@type": "Offer",
      url: p.url,
      priceCurrency: p.currency,
      price: String(p.price),
      availability: p.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": org["@id"] },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: p.price >= p.free_shipping_threshold ? "0" : String(p.shipping_fee),
          currency: p.currency
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "KR"
        }
      }
    };

    const productSchema = {
      "@type": "Product",
      "@id": p.url + "#product",
      name: p.name,
      sku: p.sku,
      category: p.category,
      description: p.description || `${p.name} - ${org.name} 공식 판매 상품`,
      ...(p.image ? { image: [safeUrl(mall.url, p.image)] } : {}),
      ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
      ...(p.gtin ? { gtin13: p.gtin } : {}),
      offers: offer
    };

    if (p.review_count > 0 && p.rating_value > 0) {
      productSchema.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: Number(p.rating_value.toFixed(1)),
        reviewCount: p.review_count,
        bestRating: 5,
        worstRating: 1
      };
    }

    const graph = [org, productSchema];

    const faqs = [...p.faq];
    if (mall.shippingPolicy) {
      faqs.push({ q: "배송 기간과 배송비는 어떻게 되나요?", a: stripHtml(mall.shippingPolicy) });
    }
    if (mall.returnPolicy) {
      faqs.push({ q: "교환 및 반품 규정이 어떻게 되나요?", a: stripHtml(mall.returnPolicy) });
    }

    if (faqs.length > 0) {
      graph.push({
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: stripHtml(item.q),
          acceptedAnswer: {
            "@type": "Answer",
            text: stripHtml(item.a)
          }
        }))
      });
    }

    const payload = {
      "@context": "https://schema.org",
      "@graph": graph
    };

    const jsonString = JSON.stringify(payload, null, 2);
    const scriptTagHtml = `<script type="application/ld+json">\n${escapeJsonLdForHtml(jsonString)}\n</script>`;

    return { payload, jsonString, scriptTagHtml };
  }

  /**
   * Generate llms.txt & llms-full.txt (llmstxt.org spec)
   */
  function generateLlmsTxt(mall, rawProducts) {
    const products = (rawProducts || []).map((p) => normalizeProduct(p, mall));
    const categories = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    const mallUrl = safeUrl(mall.url, "");
    const mallName = stripHtml(mall.name || "Cafe24 Store");
    const tagline = stripHtml(mall.description || "공식 자사몰 상품 카탈로그 및 구매 안내");

    const lines = [
      `# ${mallName}`,
      "",
      `> ${tagline}`,
      "",
      `- Official Store: ${mallUrl}`,
      `- Currency: ${mall.currency || "KRW"}`,
      `- Categories: ${categories.join(", ") || "General"}`,
      mall.shippingPolicy ? `- Shipping: ${stripHtml(mall.shippingPolicy)}` : null,
      mall.returnPolicy ? `- Returns: ${stripHtml(mall.returnPolicy)}` : null,
      "",
      "## Featured Products",
      ""
    ].filter((l) => l !== null);

    products.forEach((p) => {
      const priceText = `${p.price.toLocaleString("ko-KR")} ${p.currency}`;
      const stockText = p.in_stock ? "In Stock" : "Out of Stock";
      const ratingText = p.review_count > 0 ? ` | Rating ${p.rating_value}/5 (${p.review_count} reviews)` : "";
      const summary = p.description ? p.description.slice(0, 120) : `${p.brand} ${p.category}`;
      lines.push(`- [${p.name}](${p.url}): ${priceText} (${stockText}${ratingText}) — ${summary}`);
    });

    lines.push(
      "",
      "## Policies & Support",
      "",
      `- [Shipping & Delivery](${safeUrl(mallUrl, "/shopinfo/guide.html")}): ${stripHtml(mall.shippingPolicy || "평일 오후 2시 이전 주문 당일 출고")}`,
      `- [Returns & Exchanges](${safeUrl(mallUrl, "/shopinfo/guide.html")}): ${stripHtml(mall.returnPolicy || "수령 후 7일 이내 교환/반품 가능")}`,
      `- [Full AI Catalog](${safeUrl(mallUrl, "/llms-full.txt")}): 전체 상품 상세 스펙 및 FAQ`
    );

    const fullLines = [
      `# ${mallName} — Full AI Product Catalog`,
      "",
      `Generated by GEO-LD Pro for Cafe24 | Store: ${mallUrl}`,
      ""
    ];

    products.forEach((p, idx) => {
      fullLines.push(`## ${idx + 1}. ${p.name}`);
      fullLines.push(`- URL: ${p.url}`);
      fullLines.push(`- SKU: ${p.sku}`);
      fullLines.push(`- Brand: ${p.brand || mallName}`);
      fullLines.push(`- Category: ${p.category}`);
      fullLines.push(`- Price: ${p.price.toLocaleString("ko-KR")} ${p.currency}`);
      fullLines.push(`- Availability: ${p.in_stock ? "InStock" : "OutOfStock"}`);
      if (p.review_count > 0) {
        fullLines.push(`- Reviews: ${p.rating_value}/5 (${p.review_count}건)`);
      }
      fullLines.push(`- Summary: ${p.description || "상세 정보 준비 중"}`);
      fullLines.push("");
    });

    return {
      llmsTxt: lines.join("\n"),
      llmsFullTxt: fullLines.join("\n")
    };
  }

  /**
   * Generate robots.txt AI crawler allowlist snippet
   */
  function generateRobotsSnippet(mallUrl) {
    const base = safeUrl(mallUrl, "");
    return [
      "# === GEO-LD Pro: AI Shopping Search Crawlers Allowlist ===",
      ...AI_BOTS.map((b) => `User-agent: ${b.name}\nAllow: /`),
      "",
      `Sitemap: ${base}/sitemap.xml`,
      `# AI Catalog: ${base}/llms.txt`
    ].join("\n");
  }

  /**
   * Generate Cafe24 ScriptTag lightweight client injector
   */
  function generateCafe24ScriptTag(mall, rawProducts) {
    const map = {};
    (rawProducts || []).forEach((rp) => {
      const p = normalizeProduct(rp, mall);
      const { payload } = generateProductJsonLd(mall, rp);
      map[String(p.product_no)] = payload;
    });
    const serialized = escapeJsonLdForHtml(JSON.stringify(map));
    return `(function(){try{var d=${serialized};var m=(location.search.match(/product_no=(\\d+)/)||location.pathname.match(/\\/product\\/[^/]+\\/(\\d+)/));if(!m||!d[m[1]])return;if(document.getElementById('geold-pro-schema'))return;var s=document.createElement('script');s.id='geold-pro-schema';s.type='application/ld+json';s.text=JSON.stringify(d[m[1]]);document.head.appendChild(s);}catch(e){}})();`;
  }

  return {
    AI_BOTS,
    stripHtml,
    normalizeProduct,
    auditStore,
    generateProductJsonLd,
    generateLlmsTxt,
    generateRobotsSnippet,
    generateCafe24ScriptTag
  };
});
