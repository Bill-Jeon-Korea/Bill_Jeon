# GSMA 3D 스윙 뷰어 (실사형)

- `index.html` 을 더블클릭하면 서버 없이 열립니다. 같은 폴더의 js 파일이 모두 필요합니다.
- `viewer.js`: 뷰어(three.js 포함 번들, 원본은 `src/main.js`) · `motion.js`: 선수별 120Hz 뼈대 동작 · `assets_people.js`: 인물 모델과 텍스처 · `assets_course.js`: 필드 배경
- `lang.js`: 화면 문구(한국어·영어·중국어). 주소 뒤에 `?lang=ko|en|zh`, `?player=aaron|tiger|ryu|korda` 로 바로 열 수 있습니다.
- 만드는 순서: `src/fbx2glb.py`(인물 변환) → `src/tex.py`(의상 색) → `src/pose3d.py`(영상에서 관절 추출) → `src/make.py`(`body.py` 관절 모형 + `fit.py` 최적화로 동작 생성) → `src/build.py`(묶기) → `src/check.py`(가동 범위 검사). 경로는 작업 환경 기준입니다.

## 동작 계산 방법
- RTMW3D로 추출한 어깨·팔꿈치·손목·골반의 2D 위치와 GSMA 엔진의 샤프트 각도를 목표로, 전 구간을 한 번에 최적화합니다.
- 지키는 조건: 쇄골·어깨 회전·팔꿈치·전완·손목의 가동 범위, 가슴과 골반의 회전 차이, 두 손의 그립 위치, 팔과 몸통·머리의 충돌, 움직임의 매끄러움
- 팔 축회전은 보조 뼈로 팔 길이 방향에 나눠, 어깨와 팔뚝 피부가 꼬이지 않게 했습니다.

## 측정과 추정
- 영상 측정: 어깨·팔꿈치·손목·골반의 정면 위치, 샤프트 각도(정면), 단계 시점, 템포. Tiger Woods는 영상의 후방 화면으로 앞뒤 깊이도 측정
- 추정: 나머지 세 선수의 앞뒤 깊이와 몸통 회전(정면에서 보이는 모습 + Tiger 동작 참고), 발 동작, 시선. 클럽헤드는 어드레스·임팩트에서 공에 맞춤
- 30fps 영상(Aaron Rai, 류해란)은 다운스윙이 7프레임 안팎이라 프레임 사이를 보간

## 출처
- 인물: Microsoft Rocketbox Avatar Library, MIT License (`LICENSE-Rocketbox.md`), 텍스처 색 수정
- 배경·조명: Poly Haven "Lythwood Field", CC0
- 관절 추출: RTMW3D-x (OpenMMLab MMPose), Apache License 2.0. 모델 파일은 포함하지 않음
- three.js, MIT License, Copyright 2010-2026 Three.js Authors (`LICENSE-three.txt`)
