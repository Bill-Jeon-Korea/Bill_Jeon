# GSMA 3D 스윙 뷰어 (1단계 프로토타입)

- `index.html` + `viewer.js` + `viewer.css`: Three.js r159(`three.min.js`, 로컬 포함)로 그린 3D 뷰어. 서버 없이 파일을 바로 열어도 동작합니다.
- `swings.js`: 선수 4명(Aaron Rai, Tiger Woods = Male golfer / 류해란, Nelly Korda = Female golfer)의 프레임별 3D 좌표.
- `export3d.py`: GSMA 엔진(v0.2.3) 분석 결과(MediaPipe world landmarks + 샤프트 추적 각)에서 `swings.js` 를 만드는 스크립트.
  뼈 길이 고정, 깊이 평활, 골반 이동 환산, 스윙 평면(수직 35°) 가정으로 클럽 깊이 추정.
