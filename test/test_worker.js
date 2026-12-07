const assert = require("assert");
const { createWorkerHandler } = require("../worker/index.js");

function createMockKV() {
  const store = new Map();
  return {
    _store: store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, val) {
      store.set(key, String(val));
    },
    async delete(key) {
      store.delete(key);
    }
  };
}

function createMockFetch() {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url: String(url), method: (opts && opts.method) || "GET", body: opts && opts.body });

    if (String(url).includes("/api/v2/oauth/token")) {
      return new Response(
        JSON.stringify({
          access_token: "mock_access_token_xyz",
          refresh_token: "mock_refresh_token_abc",
          expires_at: "2026-12-08T00:00:00.000Z"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (String(url).includes("/api/v2/admin/store")) {
      return new Response(
        JSON.stringify({
          store: {
            shop_name: "아우라랩 공식몰",
            primary_domain: "auralab.kr",
            currency: "KRW",
            company_intro: "민감성 피부를 위한 비건 스킨케어 브랜드",
            phone: "02-1234-5678",
            shipping_policy: "평일 14시 이전 당일 출고, 4만원 이상 무료배송",
            return_policy: "수령 후 7일 이내 미개봉 반품 가능"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (String(url).includes("/api/v2/admin/products")) {
      const products = Array.from({ length: 15 }, (_, i) => ({
        product_no: 1001 + i,
        product_code: `P000${1001 + i}`,
        product_name: `비건 진정 에센스 ${i + 1}호`,
        brand_name: "AURALAB",
        category_name: "스킨케어 > 에센스",
        price: 29000 + i * 1000,
        sale_price: 24900 + i * 1000,
        summary_description: "병풀 추출물과 세라마이드 복합 처방으로 민감한 피부를 빠르게 진정시켜 주는 저자극 데일리 에센스입니다.",
        detail_image: `https://auralab.kr/img/${1001 + i}.jpg`,
        image_alt: `비건 진정 에센스 ${i + 1}호 대표 이미지`,
        sold_out: "F",
        rating_value: 4.9,
        review_count: 50 + i
      }));
      return new Response(JSON.stringify({ products }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (String(url).includes("/api/v2/admin/scripttags") && (!opts || opts.method === "GET")) {
      return new Response(
        JSON.stringify({
          scripttags: [{ script_no: "999", src: "https://geold-pro.example.workers.dev/embed/auralab.js" }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (String(url).includes("/api/v2/admin/scripttags/999") && opts && opts.method === "DELETE") {
      return new Response(JSON.stringify({ deleted: true }), { status: 200 });
    }

    if (String(url).includes("/api/v2/admin/scripttags") && opts && opts.method === "POST") {
      const parsed = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          scripttag: {
            script_no: "1000",
            src: parsed.request.src,
            display_location: parsed.request.display_location
          }
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "unhandled mock url: " + url }), { status: 404 });
  };

  return { impl, calls };
}

(async () => {
  const kv = createMockKV();
  const mockFetch = createMockFetch();
  const worker = createWorkerHandler({ fetchImpl: mockFetch.impl });
  const env = {
    GEOLD_KV: kv,
    APP_BASE_URL: "https://geold-pro.example.workers.dev",
    CAFE24_CLIENT_ID: "test_client_id",
    CAFE24_CLIENT_SECRET: "test_client_secret",
    STATE_SIGNING_SECRET: "test_hmac_secret_2026",
    FREE_PLAN_PRODUCT_LIMIT: "10"
  };

  // 1. Health check
  const healthRes = await worker.fetch(new Request("https://geold-pro.example.workers.dev/health"), env);
  assert.strictEqual(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.strictEqual(healthJson.ok, true);
  assert.strictEqual(healthJson.version, "1.0.0");

  // 2. OAuth install redirect + extract state
  const installRes = await worker.fetch(
    new Request("https://geold-pro.example.workers.dev/oauth/install?mall_id=auralab"),
    env
  );
  assert.strictEqual(installRes.status, 302);
  const loc = installRes.headers.get("Location");
  assert.ok(loc.startsWith("https://auralab.cafe24api.com/api/v2/oauth/authorize?"));
  const state = new URL(loc).searchParams.get("state");
  assert.ok(state && state.startsWith("auralab."));

  // 3. OAuth callback rejects tampered state (CSRF protection)
  const badCb = await worker.fetch(
    new Request("https://geold-pro.example.workers.dev/oauth/callback?code=abc&state=auralab.fake.deadbeef"),
    env
  );
  assert.strictEqual(badCb.status, 400);

  // 4. OAuth callback succeeds with valid HMAC state
  const goodCb = await worker.fetch(
    new Request(`https://geold-pro.example.workers.dev/oauth/callback?code=authcode123&state=${encodeURIComponent(state)}`),
    env
  );
  assert.strictEqual(goodCb.status, 200);
  const cbJson = await goodCb.json();
  assert.strictEqual(cbJson.ok, true);
  assert.strictEqual(cbJson.mallId, "auralab");
  assert.ok(await kv.get("auth:auralab"));

  // 5. Sync products (Free plan enforces 10-product cap)
  const syncRes = await worker.fetch(
    new Request("https://geold-pro.example.workers.dev/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mall_id: "auralab" })
    }),
    env
  );
  assert.strictEqual(syncRes.status, 200);
  const syncJson = await syncRes.json();
  assert.strictEqual(syncJson.ok, true);
  assert.strictEqual(syncJson.syncedProducts, 10);
  assert.strictEqual(syncJson.truncatedByFreePlan, true);
  assert.strictEqual(syncJson.audit.score, 100);

  // 6. Public embed ScriptTag JS endpoint
  const embedRes = await worker.fetch(new Request("https://geold-pro.example.workers.dev/embed/auralab.js"), env);
  assert.strictEqual(embedRes.status, 200);
  const embedJs = await embedRes.text();
  assert.ok(embedJs.includes("geold-pro-schema"));
  new Function(embedJs);

  // 7. Public llms.txt endpoint
  const llmsRes = await worker.fetch(new Request("https://geold-pro.example.workers.dev/llms/auralab/llms.txt"), env);
  assert.strictEqual(llmsRes.status, 200);
  const llmsMd = await llmsRes.text();
  assert.ok(llmsMd.includes("# 아우라랩 공식몰"));
  assert.ok(llmsMd.includes("24,900 KRW"));

  // 8. ScriptTag auto-install replaces old scripttag cleanly
  const stRes = await worker.fetch(
    new Request("https://geold-pro.example.workers.dev/api/scripttag/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mall_id: "auralab" })
    }),
    env
  );
  assert.strictEqual(stRes.status, 200);
  const stJson = await stRes.json();
  assert.strictEqual(stJson.scripttag.script_no, "1000");
  assert.ok(mockFetch.calls.some((c) => c.method === "DELETE" && c.url.includes("/scripttags/999")));

  // 9. App-uninstalled webhook purges all KV records
  const uninstRes = await worker.fetch(
    new Request("https://geold-pro.example.workers.dev/webhooks/cafe24/app-uninstalled", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource: { mall_id: "auralab" } })
    }),
    env
  );
  assert.strictEqual(uninstRes.status, 200);
  assert.strictEqual(await kv.get("auth:auralab"), null);
  assert.strictEqual(await kv.get("embed:auralab"), null);
  const afterEmbed = await worker.fetch(new Request("https://geold-pro.example.workers.dev/embed/auralab.js"), env);
  assert.strictEqual(afterEmbed.status, 404);

  console.log("ALL CAFE24 WORKER INTEGRATION TESTS PASSED:", {
    endpointsVerified: 9,
    mockCafe24ApiCalls: mockFetch.calls.length,
    embedBytes: Buffer.byteLength(embedJs, "utf8"),
    llmsBytes: Buffer.byteLength(llmsMd, "utf8")
  });
})().catch((err) => {
  console.error("WORKER TEST FAILED:", err);
  process.exit(1);
});
