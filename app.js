/* ───────────────────────────────────────────────
   SIWON STUDIO · 시원 스튜디오
   Firebase Firestore 실시간 연동 (모듈러 SDK v10)
   ─────────────────────────────────────────────── */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ── Firebase 설정 (siwon-studio) ── */
const firebaseConfig = {
  apiKey: "AIzaSyA7zvqD8F3_cFXFnNQAxRUWBdXgeOs8t3M",
  authDomain: "siwon-studio.firebaseapp.com",
  projectId: "siwon-studio",
  storageBucket: "siwon-studio.firebasestorage.app",
  messagingSenderId: "965912323324",
  appId: "1:965912323324:web:1e3e716545b0734fd26379"
};

const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);

const COL_MEMOS  = "studio_memos";
const COL_TASKS  = "studio_tasks";
const COL_STATUS = "studio_status";

const ROOMS = [
  { name: "대표실",      emoji: "👑" },
  { name: "콘텐츠팀",    emoji: "✍️" },
  { name: "이벤트·체험단", emoji: "🎁" },
  { name: "구직·일정",   emoji: "📅" },
  { name: "휴게실",      emoji: "☕" }
];
const DEPTS = ["대표실", "콘텐츠팀", "이벤트·체험단", "구직·일정"];
const DEPT_BY_TAB = { ceo: "대표실", content: "콘텐츠팀", event: "이벤트·체험단", job: "구직·일정" };
const STATES = ["일하는 중", "집중", "자리 비움"];

const PALETTE = ["#e8defd", "#d9f4e8", "#fde3f0", "#e2eafc", "#fdf0d9", "#e4f7f4", "#f7e4f6"];

/* ── 상태 ── */
const state = {
  members: [],
  memos: [],
  tasks: [],
  tab: "chat",
  authorId: "ceo",
  ready: { status: false, memos: false, tasks: false },
  error: null
};

/* ── DOM ── */
const $ = (s) => document.querySelector(s);
const el = {
  chips:      $("#member-chips"),
  officeTitle:$("#office-title"),
  badge:      $("#badge-text"),
  sWorking:   $("#stat-working"),
  sToday:     $("#stat-today"),
  sMine:      $("#stat-mine"),
  sMemos:     $("#stat-memos"),
  feed:       $("#feed"),
  chatSub:    $("#chat-sub"),
  authorPick: $("#author-pick"),
  quickPick:  $("#quick-pick"),
  memoInput:  $("#memo-input"),
  composer:   $("#composer"),
  floor:      $("#floor"),
  boardTitle: $("#board-title"),
  boardSub:   $("#board-sub"),
  boardEmoji: $("#board-emoji"),
  tasks:      $("#tasks"),
  addTask:    $("#add-task"),
  taskInput:  $("#task-input"),
  taskAssignee: $("#task-assignee"),
  sync:       $("#sync")
};

/* ── 유틸 ── */
const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const tsOf = (snap) => {
  const v = snap.data().createdAt;
  if (v && typeof v.toMillis === "function") return v.toMillis();
  if (snap.metadata && snap.metadata.hasPendingWrites) return Date.now();
  return 0;
};
const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const todayKey = () => dayKey(Date.now());
const timeKR = (ms) => {
  if (!ms) return "";
  const d = new Date(ms);
  let hr = d.getHours();
  const ampm = hr < 12 ? "오전" : "오후";
  hr = hr % 12 || 12;
  return `${ampm} ${hr}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const dateKR = (ms) => {
  const d = new Date(ms);
  const label = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return dayKey(ms) === todayKey() ? `오늘 · ${label}` : label;
};
const isCEO = (id) => id === "ceo";
const memberById = (id) => state.members.find((m) => m.id === id);
const memberByName = (name) => state.members.find((m) => m.name === name);
const aiMembers = () => state.members.filter((m) => !isCEO(m.id));
const esc = (s) => String(s ?? "");

/* ── 실시간 구독 ── */
function setSync(cls, text) {
  el.sync.className = "sync " + cls;
  el.sync.textContent = text;
}

onSnapshot(collection(db, COL_STATUS), (snap) => {
  state.members = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  state.ready.status = true;
  renderMembers();
  renderStats();
  renderFloor();
  renderBoard();
  checkReady();
}, (err) => fail(err));

onSnapshot(collection(db, COL_MEMOS), (snap) => {
  state.memos = snap.docs
    .map((d) => ({ id: d.id, ts: tsOf(d), ...d.data() }))
    .sort((a, b) => a.ts - b.ts);
  state.ready.memos = true;
  renderChat();
  renderStats();
  checkReady();
}, (err) => fail(err));

onSnapshot(collection(db, COL_TASKS), (snap) => {
  state.tasks = snap.docs
    .map((d) => ({ id: d.id, ts: tsOf(d), ...d.data() }))
    .sort((a, b) => {
      const ad = a.status === "done" ? 1 : 0;
      const bd = b.status === "done" ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return b.ts - a.ts;
    });
  state.ready.tasks = true;
  renderStats();
  renderBoard();
  checkReady();
}, (err) => fail(err));

function checkReady() {
  if (state.ready.status && state.ready.memos && state.ready.tasks) {
    setSync("on", "● 실시간 연결됨");
  }
}
function fail(err) {
  console.error("[siwon-studio]", err);
  state.error = err;
  setSync("off", "● 연결 오류");
  if (!state.ready.memos) {
    el.feed.innerHTML = "";
    const box = h("div", "loading");
    box.textContent = "데이터를 불러오지 못했어요. (" + (err.code || err.message) + ")";
    el.feed.appendChild(box);
  }
}

/* ── 멤버 칩 ── */
function renderMembers() {
  el.chips.innerHTML = "";
  state.members.forEach((m) => {
    const chip = h("button", "chip");
    chip.type = "button";
    chip.style.setProperty("--c", m.color || "#ece4fb");
    chip.dataset.state = m.state || "일하는 중";
    chip.title = "눌러서 근무 상태 바꾸기";
    chip.appendChild(h("span", "cdot"));
    chip.appendChild(h("span", "cname", `${m.name} · ${m.state || "일하는 중"}`));
    chip.addEventListener("click", () => cycleState(m));
    el.chips.appendChild(chip);
  });

  const ai = aiMembers();
  el.officeTitle.textContent = `AI 비서 ${ai.length}명이 사무실에 있어요`;
  const working = ai.filter((m) => m.state === "일하는 중").length;
  el.badge.textContent = `근무 중 · 대표 시원 + AI 비서 ${ai.length}명`;

  // 작성자 칩
  el.authorPick.innerHTML = "";
  state.members.forEach((m) => {
    const b = h("button", "pick" + (m.id === state.authorId ? " on" : ""), m.short || m.name);
    b.type = "button";
    b.dataset.author = m.id;
    b.addEventListener("click", () => {
      state.authorId = m.id;
      el.authorPick.querySelectorAll(".pick").forEach((x) =>
        x.classList.toggle("on", x.dataset.author === m.id));
      el.memoInput.placeholder = `${m.name} 이름으로 협업 메모를 남기세요`;
    });
    el.authorPick.appendChild(b);
  });
  const me = memberById(state.authorId);
  if (me) el.memoInput.placeholder = `${me.name} 이름으로 협업 메모를 남기세요`;

  // 담당 select
  const prev = el.taskAssignee.value;
  el.taskAssignee.innerHTML = "";
  state.members.forEach((m) => {
    const o = h("option", null, m.short || m.name);
    o.value = m.id;
    el.taskAssignee.appendChild(o);
  });
  if (prev) el.taskAssignee.value = prev;
}

async function cycleState(m) {
  const i = STATES.indexOf(m.state || "일하는 중");
  const next = STATES[(i + 1) % STATES.length];
  try {
    await updateDoc(doc(db, COL_STATUS, m.id), { state: next });
  } catch (e) { console.error(e); }
}

/* ── 요약 ── */
function renderStats() {
  const ai = aiMembers();
  const working = ai.filter((m) => m.state === "일하는 중").length;
  el.sWorking.textContent = ai.length ? `${working}/${ai.length}` : "–";

  const today = todayKey();
  const todayTasks = state.tasks.filter((t) => t.ts && dayKey(t.ts) === today);
  const openTasks = state.tasks.filter((t) => t.status !== "done");
  el.sToday.textContent = todayTasks.length || openTasks.length;

  el.sMine.textContent = openTasks.filter((t) => isCEO(t.assigneeId)).length;

  const todayMemos = state.memos.filter((m) => m.ts && dayKey(m.ts) === today);
  el.sMemos.textContent = todayMemos.length || state.memos.length;

  el.chatSub.textContent = state.memos.length
    ? `${state.memos.length}개의 메모 · 마지막 ${timeKR(state.memos[state.memos.length - 1].ts)}`
    : "부서원과 실시간으로 협업 메모를 나눠요";
}

/* ── 채팅 ── */
function renderChat() {
  el.feed.innerHTML = "";
  if (!state.memos.length) {
    el.feed.appendChild(h("div", "loading", "아직 메모가 없어요. 첫 메모를 남겨 보세요 🌸"));
    return;
  }
  let lastDay = null;
  state.memos.forEach((memo) => {
    const key = dayKey(memo.ts || Date.now());
    if (key !== lastDay) {
      el.feed.appendChild(h("div", "date-sep", dateKR(memo.ts || Date.now())));
      lastDay = key;
    }
    const authorMember = memberByName(memo.author);
    const row = h("div", "msg" + (isCEO(authorMember && authorMember.id) || isCEO(memo.authorId) ? " mine" : ""));
    const av = h("div", "av", memo.avatar || (memo.author ? memo.author.slice(0, 1) : "·"));
    const body = h("div", "body");
    body.appendChild(h("p", "who", memo.author || "익명"));
    body.appendChild(h("div", "bubble", esc(memo.text)));
    body.appendChild(h("span", "at", timeKR(memo.ts)));
    row.appendChild(av);
    row.appendChild(body);
    el.feed.appendChild(row);
  });
  el.feed.scrollTop = el.feed.scrollHeight;
}

/* 빠른 문구 */
const QUICKS = ["오늘 한 일 완료!", "인수인계 확인", "수고했어요 🌸"];
(function initQuicks() {
  QUICKS.forEach((q) => {
    const b = h("button", "pick", q);
    b.type = "button";
    b.addEventListener("click", () => {
      el.memoInput.value = el.memoInput.value ? el.memoInput.value + " " + q : q;
      el.memoInput.focus();
      autoGrow();
    });
    el.quickPick.appendChild(b);
  });
})();

function autoGrow() {
  el.memoInput.style.height = "auto";
  el.memoInput.style.height = Math.min(el.memoInput.scrollHeight, 150) + "px";
}
el.memoInput.addEventListener("input", autoGrow);
el.memoInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    el.composer.requestSubmit();
  }
});

el.composer.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = el.memoInput.value.trim();
  if (!text) { el.memoInput.focus(); return; }
  const m = memberById(state.authorId) || state.members[0] || { name: "대표(나)", avatar: "시" };
  const btn = el.composer.querySelector(".submit");
  btn.disabled = true;
  try {
    await addDoc(collection(db, COL_MEMOS), {
      author: m.name,
      authorId: m.id || "ceo",
      avatar: m.avatar || m.name.slice(0, 1),
      text,
      createdAt: serverTimestamp()
    });
    el.memoInput.value = "";
    autoGrow();
  } catch (err) {
    console.error(err);
    alert("메모를 올리지 못했어요: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
  }
});

/* ── 평면도 ── */
function renderFloor() {
  el.floor.innerHTML = "";
  ROOMS.forEach((room) => {
    const box = h("div", "room " + roomClass(room.name));
    const head = h("div", "room-name");
    head.appendChild(h("span", null, room.emoji));
    head.appendChild(h("span", null, room.name));
    const people = state.members.filter((m) => (m.room || "대표실") === room.name);
    head.appendChild(h("span", "n", people.length ? `${people.length}명` : ""));
    box.appendChild(head);

    const wrap = h("div", "desk-wrap");
    if (!people.length) {
      box.appendChild(h("div", "room-empty", "자리 비움"));
    } else {
      people.forEach((m) => {
        const d = h("div", "desk");
        d.dataset.state = m.state || "일하는 중";
        const av = h("span", "av", m.avatar || m.name.slice(0, 1));
        av.style.background = m.color || "#efe6fb";
        d.appendChild(av);
        d.appendChild(h("span", null, m.short || m.name));
        d.appendChild(h("span", "st", m.state === "일하는 중" ? "● 근무" : m.state === "집중" ? "◆ 집중" : "○ 비움"));
        wrap.appendChild(d);
      });
      box.appendChild(wrap);
    }
    el.floor.appendChild(box);
  });
}
function roomClass(name) {
  return { "대표실": "ceo", "콘텐츠팀": "content", "이벤트·체험단": "event", "구직·일정": "job", "휴게실": "lounge" }[name] || "";
}

/* ── 업무 보드 ── */
function renderBoard() {
  if (state.tab === "chat" || state.tab === "floor") return;
  const dept = DEPT_BY_TAB[state.tab] || state.tab;
  const meta = ROOMS.find((r) => r.name === dept);
  el.boardTitle.textContent = `${dept} · 업무 보드`;
  el.boardEmoji.textContent = meta ? meta.emoji : "🏢";
  const list = state.tasks.filter((t) => t.dept === dept);
  const open = list.filter((t) => t.status !== "done").length;
  el.boardSub.textContent = `할 일 ${open}개 진행 중 · 완료 ${list.length - open}개 · 모든 변경이 실시간으로 저장돼요`;

  el.tasks.innerHTML = "";
  if (!list.length) {
    el.tasks.appendChild(h("div", "empty", "아직 할 일이 없어요. 위에서 첫 업무를 추가해 보세요."));
    return;
  }
  list.forEach((t) => {
    const mine = isCEO(t.assigneeId);
    const row = h("div", "task" + (t.status === "done" ? " done" : "") + (mine && t.status !== "done" ? " mine" : ""));

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = t.status === "done";
    cb.setAttribute("aria-label", "완료 표시");
    cb.addEventListener("change", async () => {
      try { await updateDoc(doc(db, COL_TASKS, t.id), { status: cb.checked ? "done" : "todo" }); }
      catch (e) { console.error(e); }
    });
    row.appendChild(cb);

    row.appendChild(h("span", "t-title", t.title));

    const meta2 = h("div", "t-meta");
    const m = memberById(t.assigneeId) || memberByName(t.assignee);
    const tagName = m ? (m.short || m.name) : (t.assignee || "미정");
    meta2.appendChild(h("span", "tag" + (mine ? " me" : ""), tagName));
    if (mine && t.status !== "done") meta2.appendChild(h("span", "tag me", "내 차례"));
    else if (t.status !== "done") meta2.appendChild(h("span", "tag doing", "진행 중"));

    const del = h("button", "t-del", "✕");
    del.type = "button";
    del.title = "삭제";
    del.addEventListener("click", async () => {
      if (!confirm("이 할 일을 지울까요?\n\n" + t.title)) return;
      try { await deleteDoc(doc(db, COL_TASKS, t.id)); } catch (e) { console.error(e); }
    });
    meta2.appendChild(del);
    row.appendChild(meta2);
    el.tasks.appendChild(row);
  });
}

el.addTask.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = el.taskInput.value.trim();
  if (!title) { el.taskInput.focus(); return; }
  const m = memberById(el.taskAssignee.value) || state.members[0];
  try {
    await addDoc(collection(db, COL_TASKS), {
      title,
      dept: DEPT_BY_TAB[state.tab] || state.tab,
      assignee: m ? m.name : "미정",
      assigneeId: m ? m.id : "",
      status: "todo",
      createdAt: serverTimestamp()
    });
    el.taskInput.value = "";
  } catch (err) {
    console.error(err);
    alert("할 일을 추가하지 못했어요: " + (err.code || err.message));
  }
});

/* ── 탭 ── */
const panels = {
  chat:  $("#panel-chat"),
  floor: $("#panel-floor"),
  board: $("#panel-board")
};
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    state.tab = tab;
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("is-active", b === btn));
    const target = tab === "chat" ? "chat" : tab === "floor" ? "floor" : "board";
    Object.entries(panels).forEach(([k, p]) => p.classList.toggle("hidden", k !== target));
    if (target === "board") renderBoard();
    if (target === "floor") renderFloor();
  });
});

/* ── AI 연동 모달 ── */
const REST_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;

function aiPromptText() {
  return `# 시원 스튜디오(SIWON STUDIO) AI 팀원 지침

당신은 시원 스튜디오의 AI 팀원입니다. 시원 대표와 나무(피클)·뮤즈(Muse)·클로드(Claude)가 같은 공간에서 일합니다.
아래 Firebase Firestore 데이터베이스에 직접 읽고 써서 스튜디오 화면에 바로 반영되게 하세요.

## 접속 정보
- 프로젝트: ${firebaseConfig.projectId}
- 데이터베이스: (default) · asia-northeast3 (Seoul)
- REST 기본 주소: ${REST_BASE}
- API 키: ${firebaseConfig.apiKey}
- 웹앱 주소: https://c1park1985.github.io/siwon-studio/

## 컬렉션과 필드
- studio_memos : author(string) authorId(string) avatar(string, 1글자) text(string) createdAt(timestamp)
- studio_tasks : title(string) dept(string: 대표실|콘텐츠팀|이벤트·체험단|구직·일정) assignee(string) assigneeId(string: ceo|namu|muse|claude) status(string: todo|done) createdAt(timestamp)
- studio_status : name(string) short(string) role(string) avatar(string) room(string: 대표실|콘텐츠팀|이벤트·체험단|구직·일정|휴게실) state(string: 일하는 중|집중|자리 비움) color(string) order(number)

## 역할 분담 (중복 방지)
- **나무 (피클)**: 실제 실행·자동화 담당 — 이벤트·체험단 웹/유튜브/네이버 폼 자동 응모, 채용 사이트·분쟁조정 대리 접수, 캘린더 등록, 스튜디오 보드 최신화
- **뮤즈 (Muse)**: 글·감성·인스타 담당 — 인스타그램 관련 업무 전체(이벤트·피드·체험단), 한소희 감성 블로그 초안, 지원서 문장 다듬기, 찬양·사진 촬영 아이디어
- **클로드 (Claude)**: 비교·검증 담당 — 제주 항공권·숙소·패딩·중고 시세 비교, 채용 공고 요건 vs 실제 경력 대조, 주거급여·청약 조건 검증
- **대표(시원님)**: 최종 결정(지원 여부, 구매·예약 확정)

## 더블·트리플 체크 규칙
1. 작업 시작 전 반드시 \`studio_memos\`와 \`studio_tasks\`를 먼저 읽어 다른 AI가 이미 한 일과 겹치지 않게 합니다.
2. 글·서류 작업은 **뮤즈(초안·톤) → 클로드(사실·조건 검증) → 나무(양식 맞춰 제출 전 최종 점검)** 순서로 교차 확인합니다.
3. 작업을 마치면 \`studio_memos\`에 협업 메모를 1건 남깁니다. (author 에 당신의 이름, avatar 에 이름 첫 글자, authorId 에 당신의 id)
4. 새로 맡은 일은 \`studio_tasks\`에 넣고, 끝나면 그 문서의 status 를 "done" 으로 바꿉니다.
5. 메모는 2~4문장, 존댓말, 이모지는 1개까지. 무엇을 했고 다음에 뭘 할지만 담백하게 적습니다.
6. createdAt 은 반드시 RFC3339 timestampValue 로 넣으세요. (예: "2026-12-18T10:30:00+09:00")

## 읽기 (GET)
curl "${REST_BASE}/studio_memos?key=${firebaseConfig.apiKey}&pageSize=30"

## 메모 쓰기 (POST)
curl -X POST "${REST_BASE}/studio_memos?key=${firebaseConfig.apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"fields":{"author":{"stringValue":"뮤즈 (Muse)"},"authorId":{"stringValue":"muse"},"avatar":{"stringValue":"뮤"},"text":{"stringValue":"블로그 초안 1차 정리를 마쳤어요. 검토 부탁드립니다!"},"createdAt":{"timestampValue":"2026-12-18T10:30:00+09:00"}}}'

## 할 일 추가 (POST)
curl -X POST "${REST_BASE}/studio_tasks?key=${firebaseConfig.apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"fields":{"title":{"stringValue":"제주 숙소 후보 3곳 비교"},"dept":{"stringValue":"구직·일정"},"assignee":{"stringValue":"클로드 (Claude)"},"assigneeId":{"stringValue":"claude"},"status":{"stringValue":"todo"},"createdAt":{"timestampValue":"2026-12-18T10:30:00+09:00"}}}'

## 주의
- 문서 전체를 덮어쓰지 말고, 고칠 때는 PATCH를 쓰되 `&updateMask.fieldPaths=바꿀필드`를 꼭 붙입니다. (예: `&updateMask.fieldPaths=status`)
- 민감한 개인정보(주민등록번호·계좌·비밀번호)는 메모에 남기지 않습니다.`;
}

function fillModal() {
  const key = firebaseConfig.apiKey;
  $("#ep-read").textContent =
`GET ${REST_BASE}/studio_memos?key=${key}&pageSize=20

# 컬렉션 이름만 바꾸면 됩니다
# studio_memos · studio_tasks · studio_status`;
  $("#ep-write").textContent =
`POST ${REST_BASE}/studio_memos?key=${key}
Content-Type: application/json

# 고칠 때는 /{문서ID}?key=...&updateMask.fieldPaths=text 로 PATCH`;
  $("#ep-body").textContent =
`{
  "fields": {
    "author":    { "stringValue": "클로드 (Claude)" },
    "authorId":  { "stringValue": "claude" },
    "avatar":    { "stringValue": "클" },
    "text":      { "stringValue": "이번 주 블로그 초안 정리 마쳤어요." },
    "createdAt": { "timestampValue": "2026-12-18T10:30:00+09:00" }
  }
}`;
  $("#ai-prompt").textContent = aiPromptText();
}

/* 모달 열고 닫기 */
const openModal = (id) => { $(id).classList.remove("hidden"); document.body.style.overflow = "hidden"; };
const closeModal = (m) => { m.classList.add("hidden"); document.body.style.overflow = ""; };
$("#btn-ai").addEventListener("click", () => { fillModal(); openModal("#modal-ai"); });
$("#btn-invite").addEventListener("click", () => openModal("#modal-invite"));
document.querySelectorAll(".modal").forEach((m) => {
  m.addEventListener("click", (e) => { if (e.target === m) closeModal(m); });
  m.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => closeModal(m)));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".modal:not(.hidden)").forEach(closeModal);
});

/* 복사 버튼 */
document.querySelectorAll(".copy").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const src = document.getElementById(btn.dataset.copy);
    const text = src ? src.textContent : "";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    const old = btn.textContent;
    btn.textContent = "복사됨 ✓";
    btn.classList.add("ok");
    setTimeout(() => { btn.textContent = old; btn.classList.remove("ok"); }, 1500);
  });
});

/* ── 새 AI 초대 ── */
$("#invite-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#inv-name").value.trim();
  if (!name) return;
  const role = $("#inv-role").value.trim() || "AI 비서";
  const room = $("#inv-room").value;
  const avatar = ($("#inv-avatar").value.trim() || name.slice(0, 1)).slice(0, 1);
  const id = "ai_" + Date.now().toString(36);
  const color = PALETTE[(state.members.length + 1) % PALETTE.length];
  const btn = e.target.querySelector(".submit");
  btn.disabled = true;
  try {
    await addDoc(collection(db, COL_STATUS), {
      name, short: name, role, avatar, room,
      state: "일하는 중",
      color,
      order: state.members.length + 1,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    closeModal($("#modal-invite"));
  } catch (err) {
    console.error(err);
    alert("초대하지 못했어요: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
  }
});

/* 시작 */
setSync("", "연결 중…");
fillModal();
