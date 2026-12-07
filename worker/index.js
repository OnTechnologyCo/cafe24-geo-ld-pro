/**
 * GEO-LD Pro — Cloudflare Workers Backend for Cafe24 Store App
 * - Zero fixed cost on Cloudflare Workers Free Tier (100k req/day)
 * - Handles Cafe24 OAuth 2.0, Admin API sync, ScriptTag auto-install,
 *   public /embed/{mall_id}.js, /llms/{mall_id}/llms.txt, and app-uninstalled webhook.
 */
"use strict";

const engine = require("../src/geo-engine.js");
const cafe24 = require("./cafe24-client.js");

function jsonResponse(payload, status, extraHeaders) {
  return new Response(JSON.stringify(payload, null, 2), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      ...(extraHeaders || {})
    }
  });
}

function textResponse(body, contentType, status, cacheControl) {
  return new Response(body, {
    status: status || 200,
    headers: {
      "Content-Type": contentType || "text/plain; charset=utf-8",
      "Cache-Control": cacheControl || "public, max-age=300",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

async function signState(mallId, secret) {
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const raw = `${mallId}.${nonce}`;
  const sig = await hmacHex(raw, secret || "geold-dev-secret");
  return `${raw}.${sig.slice(0, 24)}`;
}

async function verifyState(state, secret) {
  const parts = String(state || "").split(".");
  if (parts.length !== 3) return null;
  const [mallId, nonce, sig] = parts;
  const expected = await hmacHex(`${mallId}.${nonce}`, secret || "geold-dev-secret");
  if (expected.slice(0, 24) !== sig) return null;
  return cafe24.validateMallId(mallId);
}

async function hmacHex(message, secret) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const buf = await crypto.subtle.sign("HMAC", key, enc.encode(message));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  const nodeCrypto = require("crypto");
  return nodeCrypto.createHmac("sha256", secret).update(message).digest("hex");
}

function createWorkerHandler(deps) {
  const fetchImpl = (deps && deps.fetchImpl) || undefined;

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method.toUpperCase();

      if (method === "OPTIONS") {
        return jsonResponse({ ok: true }, 204);
      }

      try {
        // 1. Health check
        if (path === "/health" && method === "GET") {
          return jsonResponse({
            ok: true,
            app: "GEO-LD Pro for Cafe24",
            version: "1.0.0",
            apiVersion: (env && env.CAFE24_API_VERSION) || cafe24.DEFAULT_API_VERSION
          });
        }

        // 2. OAuth Install start: GET /oauth/install?mall_id=myshop
        if (path === "/oauth/install" && method === "GET") {
          const mallId = cafe24.validateMallId(url.searchParams.get("mall_id"));
          const baseUrl = (env && env.APP_BASE_URL) || `${url.protocol}//${url.host}`;
          const state = await signState(mallId, env && env.STATE_SIGNING_SECRET);
          const authorizeUrl = cafe24.buildAuthorizeUrl({
            mallId,
            clientId: env.CAFE24_CLIENT_ID,
            redirectUri: `${baseUrl}/oauth/callback`,
            state
          });
          return new Response(null, {
            status: 302,
            headers: { Location: authorizeUrl }
          });
        }

        // 3. OAuth Callback: GET /oauth/callback?code=...&state=...
        if (path === "/oauth/callback" && method === "GET") {
          const code = url.searchParams.get("code");
          const state = url.searchParams.get("state");
          const mallId = await verifyState(state, env && env.STATE_SIGNING_SECRET);
          if (!mallId || !code) {
            return jsonResponse({ ok: false, error: "Invalid OAuth state or missing code" }, 400);
          }

          const baseUrl = (env && env.APP_BASE_URL) || `${url.protocol}//${url.host}`;
          const token = await cafe24.exchangeCodeForToken({
            mallId,
            code,
            redirectUri: `${baseUrl}/oauth/callback`,
            clientId: env.CAFE24_CLIENT_ID,
            clientSecret: env.CAFE24_CLIENT_SECRET,
            fetchImpl
          });

          const record = {
            mallId,
            plan: "free",
            accessToken: token.access_token,
            refreshToken: token.refresh_token,
            expiresAt: token.expires_at || null,
            installedAt: new Date().toISOString()
          };
          await env.GEOLD_KV.put(`auth:${mallId}`, JSON.stringify(record));

          return jsonResponse({
            ok: true,
            mallId,
            plan: record.plan,
            nextStep: "POST /api/sync with mall_id to generate JSON-LD and llms.txt"
          });
        }

        // 4. Sync products & generate GEO artifacts: POST /api/sync
        if (path === "/api/sync" && method === "POST") {
          const body = await request.json();
          const mallId = cafe24.validateMallId(body.mall_id);
          const authRaw = await env.GEOLD_KV.get(`auth:${mallId}`);
          if (!authRaw) {
            return jsonResponse({ ok: false, error: "앱 인증 정보가 없습니다. 먼저 카페24 OAuth 설치를 완료하세요." }, 401);
          }
          const auth = JSON.parse(authRaw);
          const freeLimit = Number((env && env.FREE_PLAN_PRODUCT_LIMIT) || 10);
          const isPaid = auth.plan === "pro" || auth.plan === "agency";

          const mall = await cafe24.fetchStoreInfo({
            mallId,
            accessToken: auth.accessToken,
            apiVersion: env && env.CAFE24_API_VERSION,
            fetchImpl
          });
          const allProducts = await cafe24.fetchProducts({
            mallId,
            accessToken: auth.accessToken,
            limit: isPaid ? 100 : freeLimit,
            apiVersion: env && env.CAFE24_API_VERSION,
            fetchImpl
          });

          const processedProducts = isPaid ? allProducts : allProducts.slice(0, freeLimit);
          const audit = engine.auditStore(mall, processedProducts, {
            hasLlmsTxt: true,
            hasJsonLd: true
          });
          const llms = engine.generateLlmsTxt(mall, processedProducts);
          const scriptTagJs = engine.generateCafe24ScriptTag(mall, processedProducts);
          const robotsTxt = engine.generateRobotsSnippet(mall.url);

          await env.GEOLD_KV.put(`embed:${mallId}`, scriptTagJs);
          await env.GEOLD_KV.put(`llms:${mallId}`, llms.llmsTxt);
          await env.GEOLD_KV.put(`llms_full:${mallId}`, llms.llmsFullTxt);
          await env.GEOLD_KV.put(
            `meta:${mallId}`,
            JSON.stringify({
              mall,
              plan: auth.plan,
              syncedAt: new Date().toISOString(),
              productCount: processedProducts.length,
              truncatedByFreePlan: !isPaid && allProducts.length > freeLimit,
              auditScore: audit.score,
              auditGrade: audit.grade
            })
          );

          return jsonResponse({
            ok: true,
            mallId,
            plan: auth.plan,
            syncedProducts: processedProducts.length,
            truncatedByFreePlan: !isPaid && allProducts.length > freeLimit,
            audit,
            endpoints: {
              scriptTag: `/embed/${mallId}.js`,
              llmsTxt: `/llms/${mallId}/llms.txt`,
              llmsFullTxt: `/llms/${mallId}/llms-full.txt`
            },
            robotsTxt
          });
        }

        // 5. Install ScriptTag into Cafe24 storefront: POST /api/scripttag/install
        if (path === "/api/scripttag/install" && method === "POST") {
          const body = await request.json();
          const mallId = cafe24.validateMallId(body.mall_id);
          const authRaw = await env.GEOLD_KV.get(`auth:${mallId}`);
          if (!authRaw) {
            return jsonResponse({ ok: false, error: "앱 인증 정보가 없습니다." }, 401);
          }
          const auth = JSON.parse(authRaw);
          const baseUrl = (env && env.APP_BASE_URL) || `${url.protocol}//${url.host}`;
          const srcUrl = `${baseUrl}/embed/${mallId}.js`;

          const scripttag = await cafe24.installOrUpdateScriptTag({
            mallId,
            accessToken: auth.accessToken,
            srcUrl,
            apiVersion: env && env.CAFE24_API_VERSION,
            fetchImpl
          });

          return jsonResponse({ ok: true, mallId, srcUrl, scripttag });
        }

        // 6. Stateless audit API for demo / landing page: POST /api/audit
        if (path === "/api/audit" && method === "POST") {
          const body = await request.json();
          const audit = engine.auditStore(body.mall || {}, body.products || [], body.options || {});
          return jsonResponse({ ok: true, audit });
        }

        // 7. Public storefront ScriptTag JS: GET /embed/{mall_id}.js
        const embedMatch = path.match(/^\/embed\/([a-z0-9-]+)\.js$/i);
        if (embedMatch && method === "GET") {
          const mallId = cafe24.validateMallId(embedMatch[1]);
          const js = await env.GEOLD_KV.get(`embed:${mallId}`);
          if (!js) {
            return textResponse("/* GEO-LD Pro: sync required */", "application/javascript; charset=utf-8", 404, "no-store");
          }
          return textResponse(js, "application/javascript; charset=utf-8", 200, "public, max-age=300");
        }

        // 8. Public llms.txt & llms-full.txt: GET /llms/{mall_id}/llms.txt
        const llmsMatch = path.match(/^\/llms\/([a-z0-9-]+)\/(llms(?:-full)?\.txt)$/i);
        if (llmsMatch && method === "GET") {
          const mallId = cafe24.validateMallId(llmsMatch[1]);
          const key = llmsMatch[2].toLowerCase() === "llms-full.txt" ? `llms_full:${mallId}` : `llms:${mallId}`;
          const md = await env.GEOLD_KV.get(key);
          if (!md) {
            return textResponse("Not Found", "text/plain; charset=utf-8", 404, "no-store");
          }
          return textResponse(md, "text/markdown; charset=utf-8", 200, "public, max-age=300");
        }

        // 9. Cafe24 App Uninstalled Webhook (required for store review & privacy compliance)
        if (path === "/webhooks/cafe24/app-uninstalled" && method === "POST") {
          const body = await request.json();
          const rawId = (body && body.resource && body.resource.mall_id) || (body && body.mall_id);
          const mallId = cafe24.validateMallId(rawId);
          await Promise.all([
            env.GEOLD_KV.delete(`auth:${mallId}`),
            env.GEOLD_KV.delete(`embed:${mallId}`),
            env.GEOLD_KV.delete(`llms:${mallId}`),
            env.GEOLD_KV.delete(`llms_full:${mallId}`),
            env.GEOLD_KV.delete(`meta:${mallId}`)
          ]);
          return jsonResponse({ ok: true, purgedMallId: mallId });
        }

        return jsonResponse({ ok: false, error: "Not Found" }, 404);
      } catch (err) {
        return jsonResponse({ ok: false, error: err && err.message ? err.message : "Internal Server Error" }, 500);
      }
    }
  };
}

const defaultHandler = createWorkerHandler();
module.exports = defaultHandler;
module.exports.createWorkerHandler = createWorkerHandler;
module.exports.signState = signState;
module.exports.verifyState = verifyState;
