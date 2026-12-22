# jewelry-ar

- 제품 추가: `jewelry.js`의 `RINGS`/`BRACES`에 `[브랜드, 이름, 'gem'|'inlay'|'', 모델 함수]` 한 줄. 새 브랜드는 `BRANDS`에도 추가
- 모형 좌표: Z = 손가락/팔 방향, +Y = 손등 쪽, 안쪽 반지름 1. 팔찌 단면은 타원(세로 0.74)
- 화면 좌표: 원본 영상 픽셀, 직교 투영. 손 크기는 `solve()`의 `mm`(1mm당 픽셀)로 환산
- `vendor/hand_landmarker.bin`은 MediaPipe `hand_landmarker.task`의 이름만 바꾼 것
- 모듈을 고치면 데스크톱과 모바일(390px, 360px) 화면을 모두 확인할 것
- 브랜드 로고를 넣지 말고, 비공식 모형이라는 안내를 지우지 말 것
