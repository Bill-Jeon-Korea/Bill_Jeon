# GSMA 3D 스윙 뷰어 (실사형)

- `index.html` 을 더블클릭하면 서버 없이 열립니다. 같은 폴더의 js 파일이 모두 필요합니다.
- `viewer.js`: 뷰어(three.js 포함 번들, 원본은 `src/main.js`) · `motion.js`: 선수별 120Hz 뼈대 동작 · `assets_people.js`: 인물 모델과 텍스처 · `assets_course.js`: 필드 배경
- 만드는 순서: `src/fbx2glb.py`(인물 변환) → `src/tex.py`(의상 색) → `src/retarget.py`(분석 결과를 뼈대 동작으로) → `src/build.py`(묶기). 경로는 작업 환경 기준입니다.

## 측정과 추정
- 영상 측정: 손 위치(정면), 상체 좌우 기울기, 골반 좌우 이동, 샤프트 각도(정면), 단계 시점, 템포
- 추정: 어깨·골반 회전, 상체 숙임, 손·클럽 깊이, 발 동작, 시선 (네 선수 공통값). 클럽헤드는 어드레스·임팩트에서 공에 맞춤

## 출처
- 인물: Microsoft Rocketbox Avatar Library, MIT License (`LICENSE-Rocketbox.md`), 텍스처 색 수정
- 배경·조명: Poly Haven "Lythwood Field", CC0
- three.js, MIT License, Copyright 2010-2026 Three.js Authors (`LICENSE-three.txt`)
