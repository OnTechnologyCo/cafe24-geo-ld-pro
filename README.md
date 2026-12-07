# GEO-LD Pro for Cafe24 (v1.0.0)

카페24 자사몰을 **ChatGPT · Perplexity · Gemini · Claude** AI 쇼핑 검색에 최적화하는 **Schema.org JSON-LD + `llms.txt` + `ScriptTag` 자동화 앱**입니다.

- **라이브 무료 진단·생성 웹앱:** https://ontechnologyco.github.io/cafe24-geo-ld-pro/
- **개인정보처리방침 (HTTPS):** https://ontechnologyco.github.io/cafe24-geo-ld-pro/privacy.html
- **AI 검색용 `llms.txt`:** https://ontechnologyco.github.io/cafe24-geo-ld-pro/llms.txt
- **v1.0.0 출시 번들 다운로드:** https://github.com/OnTechnologyCo/cafe24-geo-ld-pro/releases/tag/v1.0.0

## 프로젝트 구조
- `src/geo-engine.js`: 0~100점 AI 쇼핑 가시성(GEO) 감사 + `Product`/`Offer`/`AggregateRating`/`FAQPage`/`Organization` JSON-LD + `llms.txt`/`llms-full.txt` + `robots.txt` + 경량 `ScriptTag` 생성 핵심 엔진 (Node & 브라우저 공용, 외부 유료 API 0원)
- `src/dashboard.html`: 카페24 연동 + 무료 체험 + 1-Click 최적화 + 파일 다운로드 프로덕션 대시보드 (`innerHTML` 0건, XSS 완전 차단)
- `worker/cafe24-client.js`: 카페24 OAuth 2.0 및 Admin API v2 (`store`, `products`, `scripttags`) 공식 클라이언트
- `worker/index.js`: Cloudflare Workers 무료 티어(일 10만 요청 0원) 백엔드 (OAuth HMAC CSRF 보호, Free 10상품/Pro 무제한 게이팅, `/embed/{mall_id}.js`, `/llms/{mall_id}/llms.txt`, `app-uninstalled` 웹훅 자동 파기)
- `worker/wrangler.toml`: Cloudflare Workers 배포 설정
- `test/test_geo_engine.js` & `test/test_worker.js`: 엔진 단위 테스트 + Worker 9개 엔드포인트 통합 테스트
- `STORE_LISTING_KO.md`, `PRIVACY_POLICY.md`, `store-assets/`: 카페24 스토어 공식 심사 제출 패키지

## 로컬 테스트 실행
```bash
npm test
```

## 0원 배포 가이드 (Cloudflare Workers Free + 카페24 개발자센터)
1. **Cloudflare KV 생성 및 배포 (0원)**
   ```bash
   cd worker
   npx wrangler kv namespace create GEOLD_KV
   # wrangler.toml의 id 교체 후 시크릿 등록:
   npx wrangler secret put CAFE24_CLIENT_ID
   npx wrangler secret put CAFE24_CLIENT_SECRET
   npx wrangler secret put STATE_SIGNING_SECRET
   npx wrangler deploy
   ```
2. **카페24 개발자센터 앱 등록 (등록비 0원, 수익 배분 개발자 80%)**
   - `https://developers.cafe24.com/` 로그인 → 앱 생성
   - **App URL:** 배포된 대시보드 URL
   - **Redirect URL:** `https://<worker-host>/oauth/callback`
   - **App Uninstall Webhook:** `https://<worker-host>/webhooks/cafe24/app-uninstalled`
   - **권한(Scope):** `mall.read_store`, `mall.read_product`, `mall.read_category`, `mall.read_design`, `mall.write_design`
   - `STORE_LISTING_KO.md`, `PRIVACY_POLICY.md`, `store-assets/` 이미지 첨부 후 심사 제출!
