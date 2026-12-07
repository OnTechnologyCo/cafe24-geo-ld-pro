# GEO-LD Pro — 카페24 스토어 등록 문안 & 심사 가이드 (`STORE_LISTING_KO.md`)

## 1. 기본 정보
- **앱 이름 (국문):** GEO-LD Pro — AI 쇼핑 검색 최적화 (JSON-LD · llms.txt)
- **앱 이름 (영문):** GEO-LD Pro — AI Shopping SEO (JSON-LD & llms.txt)
- **한 줄 소개 (45자 이내):** ChatGPT·Perplexity·Gemini가 내 자사몰 상품을 추천하게 만드는 원클릭 JSON-LD & llms.txt
- **카테고리:** 마케팅 / 검색엔진 최적화(SEO) / AI 자동화
- **검색 키워드:** `GEO`, `JSON-LD`, `llms.txt`, `AI검색`, `ChatGPT쇼핑`, `Perplexity`, `구조화데이터`, `SEO`, `Schema`

---

## 2. 상세 설명 (스토어 소개 본문)

### 왜 지금 GEO-LD Pro가 필요한가요?
고객들이 더 이상 네이버·구글 검색창만 쓰지 않습니다.
**"민감성 피부 저자극 세럼 추천해 줘"**, **"30대 출근용 울 롱코트 20만 원대 추천"** — 이제 고객은 ChatGPT, Perplexity, Gemini에게 직접 물어보고 구매합니다.

하지만 일반 카페24 자사몰은 이미지 위주 상세페이지와 구조화 데이터(Schema.org JSON-LD) 누락, `llms.txt` 미설치로 인해 AI 쇼핑 검색 결과에서 아예 추천되지 못하는 경우가 많습니다.

**GEO-LD Pro**는 복잡한 코딩이나 스킨 수정 없이, 카페24 관리자에서 1분 만에 자사몰을 AI 친화 구조로 전환합니다.

### 핵심 기능 4가지
1. **AI 쇼핑 가시성(GEO) 100점 자동 진단**
   - 상품 요약설명, 브랜드명, 판매가/할인가, 재고, 이미지 대체텍스트(Alt), 배송·반품 정책, `robots.txt` AI 크롤러 차단 여부를 분석해 0~100점 점수와 즉시 해결 가이드를 제공합니다.
2. **Schema.org JSON-LD 원클릭 자동 삽입 (`ScriptTag`)**
   - `Product`, `Offer`(KRW·할인가·무료배송 조건·재고 상태), `AggregateRating`(평점·리뷰수), `FAQPage`(배송·교환·반품 Q&A), `Organization` 표준 스키마를 자동 생성하고 카페24 `ScriptTag` API로 스킨 수정 없이 자동 반영합니다.
3. **`llms.txt` & `llms-full.txt` 자동 생성**
   - AI 에이전트가 쇼핑몰 전체 상품 카탈로그와 정책을 즉시 이해할 수 있는 표준 `llms.txt` / `llms-full.txt` 파일을 자동 생성하고 전용 엔드포인트 및 다운로드로 제공합니다.
4. **AI 크롤러 허용 `robots.txt` 스니펫**
   - `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Google-Extended` 6대 AI 크롤러 허용 상태를 한눈에 점검하고 안전한 설정 스니펫을 제공합니다.

---

## 3. 요금제 (경쟁사 대비 합리적 가격 + 무료 시작)
| 플랜 | 월 구독료 | 제공 범위 |
| :--- | :---: | :--- |
| **Free** | **₩0 / 월** | GEO 100점 진단 + 상위 10개 상품 JSON-LD & `llms.txt` 생성 |
| **Pro (추천)** | **₩14,900 / 월** | 전체 상품 무제한 JSON-LD 자동 동기화 + ScriptTag 원클릭 삽입 + `FAQPage`/별점 스키마 |
| **Agency** | **₩39,000 / 월** | 최대 5개 자사몰 통합 관리 + 주간 AI 가시성 리포트 |

---

## 4. 카페24 API 권한(Scope) 요청 사유서 (심사 제출용)
| 권한(Scope) | 사용 목적 |
| :--- | :--- |
| `mall.read_store` | 쇼핑몰명, 대표 도메인, 통화, 고객센터 연락처 등 `Organization` JSON-LD 및 `llms.txt` 헤더 생성 |
| `mall.read_product` | 상품명, 판매가, 할인가, 품절 여부, 요약설명, 대표 이미지 URL 등 `Product`/`Offer` JSON-LD 생성 |
| `mall.read_category` | 상품 카테고리명 매핑 (`Product.category` 및 `llms.txt` 카테고리 분류) |
| `mall.read_design` | 기존 설치된 GEO-LD Pro `ScriptTag` 중복 여부 확인 |
| `mall.write_design` | 상품 상세 페이지에 경량 JSON-LD 삽입용 `ScriptTag` 1개 등록/갱신 (스킨 원본 HTML 미수정) |

> **개인정보 비수집 원칙:** 고객(구매자)의 이름·연락처·주문내역·결제정보 권한(`mall.read_customer`, `mall.read_order` 등)은 일절 요청하지 않습니다.

---

## 5. 카페24 심사 담당자 테스트 가이드
1. 테스트 쇼핑몰에서 앱 설치 → OAuth 권한 승인(`/oauth/install?mall_id={테스트몰ID}`).
2. 대시보드에서 **상품 동기화** 버튼 클릭 → GEO 진단 점수 및 생성된 JSON-LD / `llms.txt` 확인.
3. **ScriptTag 원클릭 설치** 클릭 → 쇼핑몰 상품 상세 페이지 접속 후 개발자 도구(F12) `<head>` 내 `<script id="geold-pro-schema" type="application/ld+json">` 정상 삽입 확인.
4. 앱 삭제 시 `/webhooks/cafe24/app-uninstalled` 웹훅으로 모든 OAuth 토큰 및 캐시가 즉시 파기됨을 확인.
