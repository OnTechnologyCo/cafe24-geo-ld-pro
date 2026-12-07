# 개인정보처리방침 (GEO-LD Pro for Cafe24)

**시행일:** 2026년 12월 7일  
**운영자:** OnTechnology (GEO-LD Pro 개발팀)

## 1. 수집 및 처리하는 정보
GEO-LD Pro는 카페24 쇼핑몰의 AI 검색 최적화(Schema.org JSON-LD 및 `llms.txt` 생성)에 필요한 최소한의 **상점·상품 공개 메타데이터**와 **OAuth 인증 토큰**만을 처리합니다.
- **수집 항목:** 카페24 쇼핑몰 ID(`mall_id`), OAuth 2.0 Access/Refresh Token, 상점명·대표 도메인·배송/반품 정책, 공개 진열 상품의 상품명·가격·재고 여부·대표 이미지 URL·요약설명.
- **비수집 항목:** 쇼핑몰 구매자(최종 소비자)의 성명, 연락처, 주소, 이메일, 주문 내역, 결제 정보 등 개인정보는 일절 수집·조회·저장하지 않습니다.

## 2. 정보의 이용 목적
- 카페24 Admin API v2를 통한 상품 카탈로그 동기화
- `Product` / `Offer` / `FAQPage` / `Organization` JSON-LD 및 `llms.txt` 생성·서빙
- 쇼핑몰 프론트엔드 `ScriptTag` 자동 등록 및 업데이트

## 3. 보관 기간 및 즉시 파기
- OAuth 토큰 및 생성된 캐시(`embed`, `llms.txt`)는 앱이 설치되어 있는 기간 동안 Cloudflare KV에 안전하게 보관됩니다.
- **앱 삭제 시 즉시 파기:** 카페24 관리자에서 앱을 삭제하면 `app-uninstalled` 웹훅 수신 즉시 해당 `mall_id`의 모든 OAuth 토큰과 생성 캐시를 영구 삭제합니다.

## 4. 제3자 제공 및 외부 AI 학습 미사용
- 수집된 상점·상품 데이터는 제3자에게 판매하거나 외부 AI 모델의 학습 데이터로 제공하지 않습니다.
- GEO-LD Pro는 100% 결정론적 규칙 엔진으로 동작하며 외부 유료 LLM API로 상품 데이터를 전송하지 않습니다.

## 5. 문의처
- 이메일: support@ontechdev.com
