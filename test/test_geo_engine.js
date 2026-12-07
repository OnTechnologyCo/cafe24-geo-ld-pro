const assert = require("assert");
const engine = require("../src/geo-engine.js");

const mall = {
  name: "아우라랩 공식몰",
  brandName: "AURALAB",
  url: "https://auralab.kr",
  currency: "KRW",
  description: "민감성 피부를 위한 저자극 비건 스킨케어",
  shippingPolicy: "평일 14시 이전 당일 출고, 4만원 이상 무료배송",
  returnPolicy: "수령 후 7일 이내 미개봉 반품 가능",
  defaultShippingFee: 3000,
  freeShippingThreshold: 40000
};

const products = [
  {
    product_no: 101,
    product_code: "P0000101",
    product_name: "시카 베리어 진정 세럼 50ml </script><script>alert(1)</script>",
    brand_name: "AURALAB",
    category_name: "스킨케어 > 세럼",
    price: 32000,
    sale_price: 25600,
    summary_description: "병풀 추출물 78% 고함량으로 예민한 피부를 빠르게 진정시키는 비건 인증 저자극 진정 세럼입니다.",
    detail_image: "https://auralab.kr/web/product/big/101.jpg",
    image_alt: "시카 베리어 진정 세럼 50ml 대표 이미지",
    sold_out: "F",
    rating_value: 4.9,
    review_count: 142
  },
  {
    product_no: 102,
    product_code: "P0000102",
    product_name: "히알루론 수분 크림",
    category_name: "스킨케어 > 크림",
    price: 28000,
    summary_description: "짧음",
    detail_image: "https://auralab.kr/web/product/big/102.jpg",
    sold_out: "T",
    rating_value: 4.7,
    review_count: 55
  }
];

// 1. Audit test (before optimization)
const auditBefore = engine.auditStore(mall, products, {
  hasLlmsTxt: false,
  hasJsonLd: false,
  robotsTxt: "User-agent: GPTBot\nDisallow: /"
});
assert.ok(auditBefore.score < 50, `Expected low score before optimization, got ${auditBefore.score}`);
assert.ok(auditBefore.issues.some((i) => i.code === "NO_LLMS_TXT"));
assert.ok(auditBefore.issues.some((i) => i.code === "NO_PRODUCT_JSONLD"));
assert.ok(auditBefore.issues.some((i) => i.code === "AI_BOT_BLOCKED"));

// 2. Audit test (after optimization)
const auditAfter = engine.auditStore(mall, [products[0]], {
  hasLlmsTxt: true,
  hasJsonLd: true,
  robotsTxt: engine.generateRobotsSnippet(mall.url)
});
assert.strictEqual(auditAfter.score, 100, `Expected 100 after full optimization, got ${auditAfter.score}`);

// 3. JSON-LD & XSS safety test
const ld = engine.generateProductJsonLd(mall, products[0]);
assert.strictEqual(ld.payload["@context"], "https://schema.org");
assert.strictEqual(ld.payload["@graph"][1]["@type"], "Product");
assert.strictEqual(ld.payload["@graph"][1].offers.price, "25600");
assert.strictEqual(ld.payload["@graph"][1].offers.priceCurrency, "KRW");
assert.ok(!ld.scriptTagHtml.includes("<script>alert(1)"), "XSS payload must be stripped");
assert.ok(!ld.scriptTagHtml.slice(35, -9).includes("</script>"), "Closing script tag must be escaped");

// 4. llms.txt generation test
const llms = engine.generateLlmsTxt(mall, products);
assert.ok(llms.llmsTxt.includes("# 아우라랩 공식몰"));
assert.ok(llms.llmsTxt.includes("25,600 KRW (In Stock"));
assert.ok(llms.llmsTxt.includes("Out of Stock"));
assert.ok(llms.llmsFullTxt.includes("## 1. 시카 베리어 진정 세럼 50ml"));

// 5. ScriptTag generator syntax test
const scriptTag = engine.generateCafe24ScriptTag(mall, products);
assert.ok(scriptTag.includes("geold-pro-schema"));
assert.ok(scriptTag.includes("101"));
new Function(scriptTag); // Must parse cleanly as valid JS

console.log("ALL GEO-LD PRO UNIT TESTS PASSED:", {
  scoreBefore: auditBefore.score,
  scoreAfter: auditAfter.score,
  issuesBefore: auditBefore.issues.length,
  llmsBytes: Buffer.byteLength(llms.llmsTxt, "utf8"),
  scriptTagBytes: Buffer.byteLength(scriptTag, "utf8")
});
