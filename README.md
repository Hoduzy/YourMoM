# 흐물흐물 배틀 시뮬레이터 (Wobbly Battle Simulator)

Three.js + Rapier(@dimforge/rapier3d-compat) + Vite로 만든 물리 랙돌 전투 시뮬레이터.

```bash
npm install
npm run dev        # 개발 서버 (같은 Wi-Fi의 아이패드에서 http://<PC IP>:5173 접속 가능)
npm run build      # dist/ 생성
npm run test:sim   # 브라우저 없이 랙돌 물리 테스트 (서기/밀기/걷기/회전)
```

## 구조
```
src/core/physics.js            Rapier 초기화, 월드, 충돌 그룹
src/ragdoll/bodyPlan.js        몸 구조 데이터 (파츠, 관절, 각도 제한)
src/ragdoll/Ragdoll.js         리지드바디/조인트 생성 + 컴포넌트 컨테이너
src/ragdoll/tuning.js          실시간 조절 가능한 힘 파라미터
src/ragdoll/components/        Standing / Balance / Walk (조합형 컴포넌트)
src/render/                    Three.js 무대, 랙돌 메시, 흔들리는 눈
src/input/PointerInput.js      마우스/터치: 잡기, 탭 이동
src/debug/DebugUI.js           lil-gui 패널 + 디버그 선
```

## 진행 단계
- [x] 1단계: 스스로 서고, 걷고, 밀면 휘청이다 균형을 되찾는 액티브 랙돌 + 디버그 UI
- [ ] 2단계: 무기, 전투, 체력, 쓰러짐/일어남, 사망
- [ ] 3단계: 유닛 5종, AI, 팀
- [ ] 4단계: 배치 UI, 전투 시작, 승패, 샌드박스
- [ ] 5단계: 캠페인, 슬로모션, 효과음, 파티클
- [ ] 6단계: 최적화, GitHub Pages 배포 (`.github/workflows/deploy.yml`은 이미 포함, main 브랜치 push 시 동작)
