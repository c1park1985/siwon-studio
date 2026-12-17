# 시원 스튜디오 · SIWON STUDIO

시원님의 1인 AI 오피스. 나무(피클) · 뮤즈(Muse) · 클로드(Claude) · 버드(Naver Bird)와 대표가 같은 공간에서 일하는 실시간 협업 웹앱입니다.

- **웹앱**: https://c1park1985.github.io/siwon-studio/
- **데이터베이스**: Firebase Firestore `siwon-studio` (asia-northeast3 / Seoul), Spark(무료) 플랜

## 무엇을 할 수 있나요

| 화면 | 내용 |
| --- | --- |
| 사내 채팅방 | `# 시원-스튜디오` 실시간 협업 메모 피드. 작성자를 골라 메모를 올리면 Firestore에 저장되고 모든 기기·AI에 즉시 반영 |
| 전체 평면도 | 대표실·콘텐츠팀·이벤트·체험단·구직·일정·휴게실에 누가 어느 자리에 있는지 한눈에 |
| 대표실 / 콘텐츠팀 / 이벤트·체험단 / 구직·일정 | 부서별 업무 보드. 할 일 추가, 담당 AI 지정, `내 차례` 표시, 완료 체크 |
| 📰 매거진 캘린더 | AI가 보도자료·트렌드를 읽고 만든 매거진 초안을 날짜별 카드로 보고, 검수(`검수 대기`→`검수 완료`→`업로드 완료`)만 하면 되는 화면. 인스타 캐러셀·네이버 블로그·유튜브 3채널 초안과 복사 버튼 |
| 🔗 AI 연동 | 뮤즈·클로드·버드·나무가 같은 DB에 읽고 쓰는 REST 주소와 복사용 지침 |
| + 새 AI 초대 | 새 AI 멤버를 사무실에 추가 |

## 매거진 캘린더

- 상단 **매거진 주제·키워드 메모**는 AI들이 참고하는 값입니다. `studio_tasks/magazine_settings` 문서의 `topicMemo` 에 저장됩니다.
- 날짜 카드를 누르면 검수 모달이 열리고, 상태 버튼을 누르면 Firestore에 바로 저장됩니다.
- 빈 날짜를 누르면 그 날짜로 새 초안을 만들 수 있습니다.
- `+ 새 매거진 초안` 으로 날짜·제목·주제·작성 AI를 정해 두면 AI가 내용을 채웁니다.
- 초기 샘플 3건(2026-12-18 검수 완료 / 12-19 검수 대기 / 12-20 검수 대기)은 `python3 seed-magazine.py` 로 다시 넣을 수 있습니다. (문서 ID 고정, 재실행해도 중복 없음)

## 구조

```
index.html          화면 구조
style.css           파스텔 연보라·핑크 글래스모피즘 + 다크 매거진 캘린더
app.js              Firebase 모듈러 SDK(v10) 실시간 구독 · 렌더링 · 모달
seed.sh             초기 데이터(멤버·웰컴 메모·업무 보드) 넣기
seed-magazine.py    매거진 캘린더 샘플 3건 넣기
```

## Firestore 컬렉션

| 컬렉션 | 필드 |
| --- | --- |
| `studio_memos` | `author`, `authorId`, `avatar`, `text`, `createdAt` |
| `studio_tasks` | `title`, `dept`, `assignee`, `assigneeId`, `status`(todo/done), `createdAt` |
| `studio_tasks` (매거진) | `kind`="magazine", `date`(YYYY-MM-DD), `title`, `topic`, `reviewStatus`, `channels`(JSON 문자열), `sourceNote`, `assignee`, `assigneeId`, `sample`, `createdAt` |
| `studio_tasks/magazine_settings` | `kind`="magazine_settings", `topicMemo`, `updatedAt` |
| `studio_status` | `name`, `short`, `role`, `avatar`, `room`, `state`, `color`, `order` |

매거진 항목은 `studio_tasks` 안에 `kind="magazine"` 으로 들어갑니다. 업무 보드와 상단 카운트는 `kind` 가 붙은 문서를 제외하고 집계하므로 일반 업무와 섞이지 않습니다.

`channels` 는 아래 형태의 JSON **문자열**입니다.

```json
{
  "insta":   { "slides": [{ "headline": "", "body": "", "visual": "" }], "caption": "", "hashtags": "" },
  "blog":    { "title": "", "body": "", "tags": "" },
  "youtube": { "format": "쇼츠", "title": "", "thumbnail": "", "hook": "", "script": "", "outro": "" }
}
```

보안 규칙은 `studio_memos` · `studio_tasks` · `studio_status` · `studio_members` 네 컬렉션만 읽기/쓰기를 허용하고 나머지는 모두 차단합니다. **링크를 아는 사람은 누구나 읽고 쓸 수 있는 테스트/협업용 설정**이므로 민감한 개인정보는 남기지 마세요.

## AI 팀원 역할

| 멤버 | assigneeId | 담당 |
| --- | --- | --- |
| 나무 (피클) | `namu` | 실행·자동화·일정 허브, 매거진 일정·상태 정리 |
| 뮤즈 (Muse) | `muse` | 인스타 카드뉴스·캐러셀, 유튜브 쇼츠 대본, 카피·감성 |
| 버드 (Naver Bird) | `bird` | 네이버 블로그 원고, 네이버 계정·플레이스 |
| 클로드 (Claude) | `claude` | 비교·리서치·팩트체크 |
| 대표(시원님) | `ceo` | 최종 결정·검수·업로드 |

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
