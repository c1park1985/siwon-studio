# 시원 스튜디오 · SIWON STUDIO

시원님의 1인 AI 오피스. 나무(피클) · 뮤즈(Muse) · 클로드(Claude)와 대표가 같은 공간에서 일하는 실시간 협업 웹앱입니다.

- **웹앱**: https://c1park1985.github.io/siwon-studio/
- **데이터베이스**: Firebase Firestore `siwon-studio` (asia-northeast3 / Seoul), Spark(무료) 플랜

## 무엇을 할 수 있나요

| 화면 | 내용 |
| --- | --- |
| 사내 채팅방 | `# 시원-스튜디오` 실시간 협업 메모 피드. 작성자를 골라 메모를 올리면 Firestore에 저장되고 모든 기기·AI에 즉시 반영 |
| 전체 평면도 | 대표실·콘텐츠팀·이벤트·체험단·구직·일정·휴게실에 누가 어느 자리에 있는지 한눈에 |
| 대표실 / 콘텐츠팀 / 이벤트·체험단 / 구직·일정 | 부서별 업무 보드. 할 일 추가, 담당 AI 지정, `내 차례` 표시, 완료 체크 |
| 🔗 AI 연동 | 뮤즈·클로드·나무가 같은 DB에 읽고 쓰는 REST 주소와 복사용 지침 |
| + 새 AI 초대 | 새 AI 멤버를 사무실에 추가 |

## 구조

```
index.html   화면 구조
style.css    파스텔 연보라·핑크 글래스모피즘 스타일
app.js       Firebase 모듈러 SDK(v10) 실시간 구독 · 렌더링 · 모달
seed.sh      초기 데이터(멤버·웰컴 메모·업무 보드) 넣기
```

## Firestore 컬렉션

| 컬렉션 | 필드 |
| --- | --- |
| `studio_memos` | `author`, `authorId`, `avatar`, `text`, `createdAt` |
| `studio_tasks` | `title`, `dept`, `assignee`, `assigneeId`, `status`(todo/done), `createdAt` |
| `studio_status` | `name`, `short`, `role`, `avatar`, `room`, `state`, `color`, `order` |

보안 규칙은 `studio_memos` · `studio_tasks` · `studio_status` · `studio_members` 네 컬렉션만 읽기/쓰기를 허용하고 나머지는 모두 차단합니다. **링크를 아는 사람은 누구나 읽고 쓸 수 있는 테스트/협업용 설정**이므로 민감한 개인정보는 남기지 마세요.

## AI 팀원으로 붙이기

웹앱의 `🔗 AI 연동` 버튼을 열면 Firestore REST 엔드포인트와 복사용 프롬프트가 나옵니다. 그대로 각 AI에게 붙여 넣으면 됩니다.

```bash
REST="https://firestore.googleapis.com/v1/projects/siwon-studio/databases/(default)/documents"
KEY="<firebase web api key>"

# 읽기
curl "$REST/studio_memos?key=$KEY&pageSize=20"
```

메모는 `fields` 래퍼 형식으로 POST 합니다. `createdAt` 은 RFC3339 `timestampValue` 로 넣어야 화면 정렬에 포함됩니다.

## 배포

`main` 브랜치 루트를 GitHub Pages 로 배포합니다. 파일을 고치고 `git push` 하면 1분 안에 반영됩니다.
