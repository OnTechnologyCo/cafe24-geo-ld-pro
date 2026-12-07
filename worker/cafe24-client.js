/**
 * Cafe24 Admin API v2 & OAuth 2.0 Client (Cloudflare Workers / Node 18+ compatible)
 * Official docs: https://developers.cafe24.com/docs/api/admin/
 */
"use strict";

const DEFAULT_API_VERSION = "2024-12-01";
const REQUIRED_SCOPES = [
  "mall.read_store",
  "mall.read_product",
  "mall.read_category",
  "mall.read_design",
  "mall.write_design"
];

function validateMallId(mallId) {
  const clean = String(mallId || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(clean)) {
    throw new Error("유효하지 않은 카페24 쇼핑몰 ID(mall_id) 형식입니다.");
  }
  return clean;
}

function buildAuthorizeUrl({ mallId, clientId, redirectUri, state, scopes }) {
  const id = validateMallId(mallId);
  const scopeStr = (scopes && scopes.length ? scopes : REQUIRED_SCOPES).join(",");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    state: state,
    redirect_uri: redirectUri,
    scope: scopeStr
  });
  return `https://${id}.cafe24api.com/api/v2/oauth/authorize?${params.toString()}`;
}

function encodeBasicAuth(clientId, clientSecret) {
  const raw = `${clientId}:${clientSecret}`;
  if (typeof btoa === "function") {
    return btoa(raw);
  }
  return Buffer.from(raw, "utf8").toString("base64");
}

async function exchangeCodeForToken({ mallId, code, redirectUri, clientId, clientSecret, fetchImpl }) {
  const id = validateMallId(mallId);
  const doFetch = fetchImpl || fetch;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: String(code || ""),
    redirect_uri: redirectUri
  });

  const res = await doFetch(`https://${id}.cafe24api.com/api/v2/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${encodeBasicAuth(clientId, clientSecret)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString()
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Cafe24 OAuth 토큰 교환 실패 (${res.status}): ${data.error_description || data.error || "unknown"}`);
  }
  return data;
}

async function refreshAccessToken({ mallId, refreshToken, clientId, clientSecret, fetchImpl }) {
  const id = validateMallId(mallId);
  const doFetch = fetchImpl || fetch;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: String(refreshToken || "")
  });

  const res = await doFetch(`https://${id}.cafe24api.com/api/v2/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${encodeBasicAuth(clientId, clientSecret)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString()
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Cafe24 토큰 갱신 실패 (${res.status}): ${data.error_description || data.error || "unknown"}`);
  }
  return data;
}

async function cafe24Request({ mallId, accessToken, path, method, body, apiVersion, fetchImpl }) {
  const id = validateMallId(mallId);
  const doFetch = fetchImpl || fetch;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "X-Cafe24-Api-Version": apiVersion || DEFAULT_API_VERSION
  };
  const opts = { method: method || "GET", headers };
  if (body !== undefined) {
    opts.body = JSON.stringify(body);
  }
  const res = await doFetch(`https://${id}.cafe24api.com${path}`, opts);
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch (_) {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg = (json && json.error && json.error.message) || res.statusText || "API error";
    throw new Error(`Cafe24 API 오류 (${res.status} ${path}): ${msg}`);
  }
  return json;
}

async function fetchStoreInfo({ mallId, accessToken, apiVersion, fetchImpl }) {
  const data = await cafe24Request({
    mallId,
    accessToken,
    path: "/api/v2/admin/store",
    apiVersion,
    fetchImpl
  });
  const s = data.store || {};
  return {
    mall_id: mallId,
    name: s.shop_name || s.company_name || `${mallId} 공식몰`,
    brandName: s.shop_name || mallId,
    url: s.primary_domain ? (s.primary_domain.startsWith("http") ? s.primary_domain : `https://${s.primary_domain}`) : `https://${mallId}.cafe24.com`,
    currency: s.currency || "KRW",
    description: s.company_intro || `${s.shop_name || mallId} 공식 온라인 쇼핑몰`,
    contactPhone: s.phone || "",
    shippingPolicy: s.shipping_policy || "",
    returnPolicy: s.return_policy || ""
  };
}

async function fetchProducts({ mallId, accessToken, limit, offset, apiVersion, fetchImpl }) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const data = await cafe24Request({
    mallId,
    accessToken,
    path: `/api/v2/admin/products?limit=${safeLimit}&offset=${safeOffset}&display=T`,
    apiVersion,
    fetchImpl
  });
  return Array.isArray(data.products) ? data.products : [];
}

async function listScriptTags({ mallId, accessToken, apiVersion, fetchImpl }) {
  const data = await cafe24Request({
    mallId,
    accessToken,
    path: "/api/v2/admin/scripttags",
    apiVersion,
    fetchImpl
  });
  return Array.isArray(data.scripttags) ? data.scripttags : [];
}

async function installOrUpdateScriptTag({ mallId, accessToken, srcUrl, apiVersion, fetchImpl }) {
  const existing = await listScriptTags({ mallId, accessToken, apiVersion, fetchImpl });
  const found = existing.find((t) => String(t.src || "").includes(`/embed/${mallId}.js`));
  if (found && found.script_no) {
    await cafe24Request({
      mallId,
      accessToken,
      method: "DELETE",
      path: `/api/v2/admin/scripttags/${found.script_no}`,
      apiVersion,
      fetchImpl
    });
  }
  const created = await cafe24Request({
    mallId,
    accessToken,
    method: "POST",
    path: "/api/v2/admin/scripttags",
    body: {
      shop_no: 1,
      request: {
        src: srcUrl,
        display_location: ["PRODUCT_DETAIL", "MAIN"]
      }
    },
    apiVersion,
    fetchImpl
  });
  return created.scripttag || created;
}

module.exports = {
  DEFAULT_API_VERSION,
  REQUIRED_SCOPES,
  validateMallId,
  buildAuthorizeUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  cafe24Request,
  fetchStoreInfo,
  fetchProducts,
  listScriptTags,
  installOrUpdateScriptTag
};
