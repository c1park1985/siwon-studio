/* ───────────────────────────────────────────────
   SIWON STUDIO · 시원 스튜디오
   Firebase Firestore 실시간 연동 (모듈러 SDK v10)
   ─────────────────────────────────────────────── */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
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
const COL_MEMBERS = "studio_members";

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

/* ── 매거진 캘린더 상수 ── */
const KIND_MAG = "magazine";
const KIND_MAG_SETTINGS = "magazine_settings";
const MAG_STATUS = ["검수 대기", "검수 완료", "업로드 완료"];
const MAG_CLASS = { "검수 대기": "wait", "검수 완료": "done", "업로드 완료": "up" };
const MAG_GRADS = [
  "linear-gradient(150deg,#f6b7cd,#a4688f)",
  "linear-gradient(150deg,#b9c6f2,#5f6fa8)",
  "linear-gradient(150deg,#f7d9a8,#b5824a)",
  "linear-gradient(150deg,#a9dfcc,#4c8f7b)",
  "linear-gradient(150deg,#d6bdf0,#7a5aa8)",
  "linear-gradient(150deg,#f2c1a8,#a76451)",
  "linear-gradient(150deg,#c7d9e8,#587e97)",
  "linear-gradient(150deg,#e9dfb8,#8f7f45)"
];

/* ── 상태 ── */
const now = new Date();
const state = {
  members: [],
  memos: [],
  tasks: [],
  magazines: [],
  magTopicMemo: "",
  mag: { y: now.getFullYear(), m: now.getMonth(), filter: "전체", openDate: null, openId: null, tab: "insta" },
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
  sync:       $("#sync"),
  magFilters: $("#mag-filters"),
  magGrid:    $("#cal-grid"),
  magMonth:   $("#mag-month-label"),
  magSum:     $("#mag-sum"),
  magTopicIn: $("#mag-topic-input"),
  magTopicState: $("#mag-topic-state")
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
  const all = snap.docs
    .map((d) => ({ id: d.id, ts: tsOf(d), ...d.data() }));
  // 매거진·설정 문서는 업무 보드와 일반 카운트에서 제외
  state.tasks = all
    .filter((t) => t.kind !== KIND_MAG && t.kind !== KIND_MAG_SETTINGS)
    .sort((a, b) => {
      const ad = a.status === "done" ? 1 : 0;
      const bd = b.status === "done" ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return b.ts - a.ts;
    });
  state.magazines = all
    .filter((t) => t.kind === KIND_MAG)
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || a.ts - b.ts);
  const setting = all.find((t) => t.kind === KIND_MAG_SETTINGS);
  state.magTopicMemo = setting ? (setting.topicMemo || "") : "";
  state.ready.tasks = true;
  renderStats();
  renderBoard();
  syncMagTopicInput();
  renderMagazine();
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
  if (state.tab === "chat" || state.tab === "floor" || state.tab === "magazine") return;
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
  chat:     $("#panel-chat"),
  floor:    $("#panel-floor"),
  board:    $("#panel-board"),
  magazine: $("#panel-magazine")
};
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    state.tab = tab;
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("is-active", b === btn));
    const target = tab === "chat" ? "chat"
      : tab === "floor" ? "floor"
      : tab === "magazine" ? "magazine"
      : "board";
    Object.entries(panels).forEach(([k, p]) => p.classList.toggle("hidden", k !== target));
    if (target === "board") renderBoard();
    if (target === "floor") renderFloor();
    if (target === "magazine") renderMagazine();
  });
});

/* ═══════════════════════════════════════════
   매거진 캘린더 · studio_tasks(kind="magazine")
   ═══════════════════════════════════════════ */

function parseChannels(item) {
  const c = item && item.channels;
  if (!c) return {};
  if (typeof c === "string") {
    try { return JSON.parse(c) || {}; }
    catch (e) { console.warn("[magazine] channels JSON 파싱 실패:", item.id); return {}; }
  }
  return c;
}
const magDateKR = (key) => {
  const [y, m, d] = String(key || "").split("-").map(Number);
  if (!y || !m || !d) return String(key || "");
  return `${y}년 ${m}월 ${d}일 (${["일", "월", "화", "수", "목", "금", "토"][new Date(y, m - 1, d).getDay()]})`;
};
const magMonthLabel = () => `${state.mag.y}년 ${state.mag.m + 1}월`;
const magStatusOf = (item) => item.reviewStatus || MAG_STATUS[0];
const magDotColor = (s) => ({ "검수 대기": "#7cb8f7", "검수 완료": "#f472b6", "업로드 완료": "#34d399" })[s] || "#8b8b9c";
const magKeyOfMonth = () => `${state.mag.y}-${String(state.mag.m + 1).padStart(2, "0")}-`;
const magItemsOn = (key) => state.magazines.filter((m) => m.date === key);
const magMonthItems = () => state.magazines.filter((m) => String(m.date || "").startsWith(magKeyOfMonth()));
const currentMagItem = () =>
  state.magazines.find((m) => m.id === state.mag.openId) || state.magazines.find((m) => m.date === state.mag.openDate);

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) { console.warn(e); }
    ta.remove();
  }
}

function renderMagFilters() {
  if (!el.magFilters) return;
  el.magFilters.innerHTML = "";
  ["전체", ...MAG_STATUS].forEach((f) => {
    const b = h("button", "mag-filter" + (state.mag.filter === f ? " on" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", state.mag.filter === f ? "true" : "false");
    if (f === "전체") {
      b.textContent = "전체";
    } else {
      b.appendChild(h("i", MAG_CLASS[f]));
      b.appendChild(document.createTextNode(f));
    }
    b.addEventListener("click", () => {
      state.mag.filter = f;
      renderMagFilters();
      renderMagazine();
    });
    el.magFilters.appendChild(b);
  });
}

function slideMosaic(item) {
  const wrap = h("div", "slides");
  const ch = parseChannels(item);
  const slides = ch && ch.insta && Array.isArray(ch.insta.slides) ? ch.insta.slides : [];
  let seed = 0;
  for (const c of String(item.id || item.title || "m")) seed += c.charCodeAt(0);
  for (let i = 0; i < 6; i++) {
    const s = slides[i];
    const tile = h("div", "slide" + (s ? "" : " blank"));
    if (s) tile.style.background = MAG_GRADS[(seed + i * 3) % MAG_GRADS.length];
    if (s) tile.appendChild(h("b", null, s.headline || ""));
    wrap.appendChild(tile);
  }
  return wrap;
}

function renderMagazine() {
  if (!el.magGrid) return;
  el.magMonth.textContent = magMonthLabel();
  const { y, m } = state.mag;
  const startDow = new Date(y, m, 1).getDay();
  const daysIn = new Date(y, m + 1, 0).getDate();
  const total = Math.max(35, Math.ceil((startDow + daysIn) / 7) * 7);
  const today = todayKey();
  el.magGrid.innerHTML = "";

  for (let i = 0; i < total; i++) {
    const d = new Date(y, m, 1 - startDow + i);
    const key = dayKey(d.getTime());
    const out = d.getMonth() !== m;
    const all = magItemsOn(key);
    const items = all.filter((x) => state.mag.filter === "전체" || magStatusOf(x) === state.mag.filter);
    const cell = h("div", "cal-cell" + (out ? " out" : "") + (key === today ? " today" : "") + (items.length ? " has" : ""));
    cell.tabIndex = 0;
    cell.setAttribute("role", "button");
    cell.setAttribute("aria-label", `${magDateKR(key)} · 매거진 ${items.length}건`);
    cell.dataset.date = key;
    cell.appendChild(h("span", "dnum", String(d.getDate())));

    if (!items.length) {
      cell.appendChild(h("span", "empty-plus", out ? "" : "+"));
    } else {
      cell.appendChild(h("span", "count", `+${items.length}`));
      const first = items[0];
      cell.appendChild(slideMosaic(first));
      cell.appendChild(h("p", "cell-title", first.title || "제목 없음"));
      const st = h("span", "cell-st " + (MAG_CLASS[magStatusOf(first)] || "wait"));
      st.appendChild(h("i"));
      st.appendChild(document.createTextNode(magStatusOf(first)));
      cell.appendChild(st);
      items.slice(1, 3).forEach((it) => {
        const ex = h("span", "cell-extra");
        const dot = h("i");
        dot.style.background = magDotColor(magStatusOf(it));
        ex.appendChild(dot);
        ex.appendChild(document.createTextNode(it.title || "제목 없음"));
        cell.appendChild(ex);
      });
    }

    const activate = () => {
      if (all.length) openMagModal(key, (items[0] || all[0]).id);
      else openMagNew(key);
    };
    cell.addEventListener("click", activate);
    cell.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
    });
    el.magGrid.appendChild(cell);
  }

  const month = magMonthItems();
  const cnt = (s) => month.filter((x) => magStatusOf(x) === s).length;
  el.magSum.textContent = month.length
    ? `${magMonthLabel()} 초안 ${month.length}건 · 검수 대기 ${cnt("검수 대기")} · 검수 완료 ${cnt("검수 완료")} · 업로드 ${cnt("업로드 완료")}`
    : `${magMonthLabel()}에는 아직 초안이 없어요`;
}

function syncMagTopicInput() {
  if (!el.magTopicIn) return;
  if (document.activeElement !== el.magTopicIn) el.magTopicIn.value = state.magTopicMemo || "";
  el.magTopicState.textContent = state.magTopicMemo
    ? "AI가 이 메모를 읽고 주제를 잡아요 · 저장됨"
    : "AI가 이 메모를 읽고 주제를 잡아요";
  el.magTopicState.classList.toggle("on", !!state.magTopicMemo);
}

async function saveMagTopic() {
  const btn = $("#mag-topic-save");
  const text = el.magTopicIn.value.trim();
  btn.disabled = true;
  try {
    await setDoc(doc(db, COL_TASKS, "magazine_settings"), {
      kind: KIND_MAG_SETTINGS,
      topicMemo: text,
      updatedAt: serverTimestamp()
    }, { merge: true });
    state.magTopicMemo = text;
    el.magTopicState.textContent = text
      ? "AI가 이 메모를 읽고 주제를 잡아요 · 저장됨"
      : "비워 두면 AI가 알아서 제안해요 · 저장됨";
    el.magTopicState.classList.add("on");
    btn.textContent = "저장됨 ✓";
    setTimeout(() => { btn.textContent = "저장"; }, 1400);
  } catch (err) {
    console.error(err);
    alert("주제 메모를 저장하지 못했어요: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
  }
}

/* ── 검수 모달 ── */
const MAG_CHANS = [["insta", "인스타 캐러셀"], ["blog", "네이버 블로그"], ["youtube", "유튜브"]];

function openMagModal(dateKey, itemId) {
  state.mag.openDate = dateKey;
  const list = magItemsOn(dateKey);
  state.mag.openId = itemId || (list[0] && list[0].id) || null;
  state.mag.tab = "insta";
  renderMagModal();
  openModal("#modal-mag");
}

function copyBtn(chan) {
  const b = h("button", "mag-copy", "복사");
  b.type = "button";
  b.dataset.chan = chan;
  return b;
}

function magCard(title, bodyText, opts = {}) {
  const card = h("div", "mag-card" + (opts.hl ? " hl" : ""));
  if (title || opts.copy) {
    const head = h("div", "mag-card-head");
    const b = h("b");
    if (opts.no) b.appendChild(h("span", "mag-slideno", String(opts.no)));
    b.appendChild(document.createTextNode(title || ""));
    head.appendChild(b);
    if (opts.copy) head.appendChild(copyBtn(opts.copy));
    card.appendChild(head);
  }
  if (bodyText) card.appendChild(h("p", "mag-card-body" + (opts.small ? " small" : ""), bodyText));
  return card;
}

function magChanBody(item, chan) {
  const ch = parseChannels(item);
  const box = document.createDocumentFragment();

  if (chan === "insta") {
    const insta = ch.insta || {};
    const slides = Array.isArray(insta.slides) ? insta.slides : [];
    if (slides.length) {
      slides.forEach((s, i) => {
        const card = h("div", "mag-card");
        const head = h("div", "mag-card-head");
        const b = h("b");
        b.appendChild(h("span", "mag-slideno", String(i + 1)));
        b.appendChild(document.createTextNode(`${i + 1}장`));
        head.appendChild(b);
        card.appendChild(head);
        card.appendChild(h("p", "mag-card-title", s.headline || ""));
        if (s.body) card.appendChild(h("p", "mag-card-body", s.body));
        if (s.visual) {
          const v = h("p", "mag-vis");
          v.appendChild(h("b", null, "비주얼 · "));
          v.appendChild(document.createTextNode(s.visual));
          card.appendChild(v);
        }
        box.appendChild(card);
      });
    } else {
      box.appendChild(h("p", "mag-empty", "아직 카드뉴스 초안이 없어요. AI에게 '이 날짜 인스타 캐러셀 뽑아 줘'라고 맡기면 여기에 채워집니다."));
    }
    if (insta.caption || insta.hashtags) {
      const card = h("div", "mag-card hl");
      const head = h("div", "mag-card-head");
      head.appendChild(h("b", null, "캐러셀 캡션"));
      head.appendChild(copyBtn("insta"));
      card.appendChild(head);
      if (insta.caption) card.appendChild(h("p", "mag-card-body", insta.caption));
      if (insta.hashtags) {
        const tags = h("div", "mag-tags");
        String(insta.hashtags).split(/\s+/).filter(Boolean).forEach((t) => tags.appendChild(h("span", null, t)));
        card.appendChild(tags);
      }
      box.appendChild(card);
    }
  }

  if (chan === "blog") {
    const blog = ch.blog || {};
    if (!blog.title && !blog.body) {
      box.appendChild(h("p", "mag-empty", "아직 블로그 초안이 없어요. AI에게 원고를 맡기면 제목·본문·태그가 여기에 채워집니다."));
    } else {
      const head = h("div", "mag-card hl");
      const hh = h("div", "mag-card-head");
      hh.appendChild(h("b", null, "제목"));
      hh.appendChild(copyBtn("blog"));
      head.appendChild(hh);
      head.appendChild(h("p", "mag-card-title", blog.title || ""));
      box.appendChild(head);
      if (blog.body) box.appendChild(magCard("본문 초안", blog.body));
      if (blog.tags) {
        const card = h("div", "mag-card");
        card.appendChild(h("div", "mag-card-head")).appendChild(h("b", null, "태그"));
        const tags = h("div", "mag-tags");
        String(blog.tags).split(/[,·\n]+/).map((t) => t.trim()).filter(Boolean).forEach((t) => tags.appendChild(h("span", null, t)));
        card.appendChild(tags);
        box.appendChild(card);
      }
    }
  }

  if (chan === "youtube") {
    const yt = ch.youtube || {};
    if (!yt.title && !yt.hook && !yt.script) {
      box.appendChild(h("p", "mag-empty", "아직 영상 대본이 없어요. AI에게 쇼츠 대본을 맡기면 후킹·본론·마무리가 여기에 채워집니다."));
    } else {
      const head = h("div", "mag-card hl");
      const hh = h("div", "mag-card-head");
      hh.appendChild(h("b", null, yt.format || "쇼츠"));
      hh.appendChild(copyBtn("youtube"));
      head.appendChild(hh);
      head.appendChild(h("p", "mag-card-title", yt.title || ""));
      if (yt.thumbnail) {
        const v = h("p", "mag-vis");
        v.appendChild(h("b", null, "썸네일 문구 · "));
        v.appendChild(document.createTextNode(yt.thumbnail));
        head.appendChild(v);
      }
      box.appendChild(head);
      if (yt.hook) box.appendChild(magCard("후킹 (0–3초)", yt.hook));
      if (yt.script) box.appendChild(magCard("본론", yt.script));
      if (yt.outro) box.appendChild(magCard("마무리", yt.outro));
    }
  }

  return box;
}

function magCopyText(chan) {
  const item = currentMagItem();
  if (!item) return "";
  const ch = parseChannels(item);
  if (chan === "insta") {
    const i = ch.insta || {};
    const slides = Array.isArray(i.slides) ? i.slides : [];
    return [
      item.title || "",
      slides.map((s, n) => `${n + 1}장 · ${s.headline || ""}\n${s.body || ""}${s.visual ? `\n(비주얼: ${s.visual})` : ""}`).join("\n\n"),
      i.caption || "",
      i.hashtags || ""
    ].filter(Boolean).join("\n\n");
  }
  if (chan === "blog") {
    const b = ch.blog || {};
    return [b.title || item.title || "", b.body || "", b.tags ? "태그: " + b.tags : ""].filter(Boolean).join("\n\n");
  }
  if (chan === "youtube") {
    const y = ch.youtube || {};
    return [
      `[${y.format || "쇼츠"}] ${y.title || item.title || ""}`,
      y.thumbnail ? `썸네일: ${y.thumbnail}` : "",
      y.hook ? `후킹: ${y.hook}` : "",
      y.script ? `본론: ${y.script}` : "",
      y.outro ? `마무리: ${y.outro}` : ""
    ].filter(Boolean).join("\n\n");
  }
  return "";
}

function renderMagModal() {
  const body = $("#mag-modal-body");
  const item = currentMagItem();
  $("#mag-modal-date").textContent = magDateKR(state.mag.openDate);
  body.innerHTML = "";
  if (!item) {
    body.appendChild(h("p", "mag-empty", "이 날짜에는 아직 초안이 없어요."));
    return;
  }

  const list = magItemsOn(state.mag.openDate);
  if (list.length > 1) {
    const sw = h("div", "mag-switch");
    list.forEach((it, i) => {
      const b = h("button", it.id === item.id ? "on" : "", `${i + 1}. ${it.title || "제목 없음"}`);
      b.type = "button";
      b.addEventListener("click", () => { state.mag.openId = it.id; renderMagModal(); });
      sw.appendChild(b);
    });
    body.appendChild(sw);
  }

  const pills = h("div", "mag-top");
  pills.appendChild(h("span", "mag-pill", item.topic || "주제 미정"));
  if (item.sample) pills.appendChild(h("span", "mag-pill sample", "예시 데이터"));
  body.appendChild(pills);

  body.appendChild(h("h4", "mag-title", item.title || "제목 없음"));
  const metaBits = [`작성 ${item.assignee || "미정"}`];
  if (item.ts) metaBits.push(`등록 ${timeKR(item.ts)}`);
  metaBits.push(`상태 ${magStatusOf(item)}`);
  body.appendChild(h("p", "mag-meta", metaBits.join("  ·  ")));

  if (item.sourceNote) {
    const src = h("div", "mag-src");
    src.appendChild(h("b", null, "출처 · 분석 메모"));
    src.appendChild(document.createTextNode(item.sourceNote));
    body.appendChild(src);
  }

  const stWrap = h("div", "mag-status");
  MAG_STATUS.forEach((s) => {
    const b = h("button", "mag-st-btn " + MAG_CLASS[s] + (magStatusOf(item) === s ? " on" : ""));
    b.type = "button";
    b.appendChild(h("i"));
    b.appendChild(document.createTextNode(s));
    b.addEventListener("click", () => setMagStatus(item, s));
    stWrap.appendChild(b);
  });
  body.appendChild(stWrap);

  const tabs = h("div", "mag-chan");
  MAG_CHANS.forEach(([key, label]) => {
    const b = h("button", state.mag.tab === key ? "on" : "", label);
    b.type = "button";
    b.addEventListener("click", () => { state.mag.tab = key; renderMagModal(); });
    tabs.appendChild(b);
  });
  body.appendChild(tabs);

  const chanBody = h("div", "mag-body");
  chanBody.appendChild(magChanBody(item, state.mag.tab));
  body.appendChild(chanBody);

  const foot = h("div", "mag-foot");
  foot.appendChild(h("span", "mag-stamp", "상태 버튼을 누르면 바로 저장돼요"));
  const del = h("button", "mag-del", "이 초안 삭제");
  del.type = "button";
  del.addEventListener("click", () => deleteMag(item));
  foot.appendChild(del);
  body.appendChild(foot);
}

async function setMagStatus(item, status) {
  if (magStatusOf(item) === status) return;
  try {
    await updateDoc(doc(db, COL_TASKS, item.id), { reviewStatus: status });
    item.reviewStatus = status;
    renderMagModal();
    renderMagazine();
  } catch (err) {
    console.error(err);
    alert("상태를 저장하지 못했어요: " + (err.code || err.message));
  }
}

async function deleteMag(item) {
  if (!confirm("이 매거진 초안을 지울까요?\n\n" + (item.title || ""))) return;
  try {
    await deleteDoc(doc(db, COL_TASKS, item.id));
    closeModal($("#modal-mag"));
    renderMagazine();
  } catch (err) {
    console.error(err);
    alert("삭제하지 못했어요: " + (err.code || err.message));
  }
}

/* ── 새 초안 ── */
function openMagNew(dateKey) {
  const form = $("#mag-new-form");
  form.reset();
  $("#mag-new-date").value = dateKey || todayKey();
  const sel = $("#mag-new-assignee");
  sel.innerHTML = "";
  const ais = aiMembers();
  (ais.length ? ais : state.members).forEach((m) => {
    const o = h("option", null, m.name);
    o.value = m.id;
    sel.appendChild(o);
  });
  openModal("#modal-mag-new");
  setTimeout(() => $("#mag-new-name").focus(), 60);
}

/* ── 이벤트 연결 ── */
renderMagFilters();
syncMagTopicInput();
renderMagazine();

$("#mag-prev").addEventListener("click", () => {
  const d = new Date(state.mag.y, state.mag.m - 1, 1);
  state.mag.y = d.getFullYear(); state.mag.m = d.getMonth();
  renderMagazine();
});
$("#mag-next").addEventListener("click", () => {
  const d = new Date(state.mag.y, state.mag.m + 1, 1);
  state.mag.y = d.getFullYear(); state.mag.m = d.getMonth();
  renderMagazine();
});
$("#mag-today").addEventListener("click", () => {
  const d = new Date();
  state.mag.y = d.getFullYear(); state.mag.m = d.getMonth();
  renderMagazine();
});
$("#mag-new").addEventListener("click", () => openMagNew(todayKey()));
$("#mag-topic-save").addEventListener("click", saveMagTopic);
el.magTopicIn.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); saveMagTopic(); }
});
el.magTopicIn.addEventListener("blur", () => syncMagTopicInput());

document.addEventListener("click", async (e) => {
  const btn = e.target.closest && e.target.closest(".mag-copy");
  if (!btn) return;
  const text = magCopyText(btn.dataset.chan);
  if (!text) return;
  await writeClipboard(text);
  const old = btn.textContent;
  btn.textContent = "복사됨 ✓";
  btn.classList.add("ok");
  setTimeout(() => { btn.textContent = old; btn.classList.remove("ok"); }, 1400);
});

$("#mag-new-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const date = $("#mag-new-date").value;
  const title = $("#mag-new-name").value.trim();
  if (!date || !title) return;
  const topic = $("#mag-new-topic").value.trim() || "미정";
  const m = memberById($("#mag-new-assignee").value) || state.members[0];
  const sourceNote = $("#mag-new-source").value.trim();
  const btn = e.target.querySelector(".submit");
  btn.disabled = true;
  try {
    const ref = await addDoc(collection(db, COL_TASKS), {
      kind: KIND_MAG,
      date,
      title,
      topic,
      reviewStatus: "검수 대기",
      channels: JSON.stringify({
        insta: { slides: [], caption: "", hashtags: "" },
        blog: { title: "", body: "", tags: "" },
        youtube: { format: "쇼츠", title: "", thumbnail: "", hook: "", script: "", outro: "" }
      }),
      sourceNote,
      assignee: m ? m.name : "미정",
      assigneeId: m ? m.id : "",
      sample: false,
      createdAt: serverTimestamp()
    });
    const [yy, mm] = date.split("-").map(Number);
    if (yy && mm) { state.mag.y = yy; state.mag.m = mm - 1; }
    closeModal($("#modal-mag-new"));
    renderMagazine();
    openMagModal(date, ref.id);
  } catch (err) {
    console.error(err);
    alert("초안을 올리지 못했어요: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
  }
});

/* ── AI 연동 모달 ── */
const REST_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;

function aiPromptText() {
  return `# 시원 스튜디오(SIWON STUDIO) AI 팀원 지침

당신은 시원 스튜디오의 AI 팀원입니다. 시원 대표와 나무(피클)·뮤즈(Muse)·버드(Naver Bird)·클로드(Claude)가 같은 공간에서 일합니다.
아래 Firebase Firestore 데이터베이스에 직접 읽고 써서 스튜디오 화면에 바로 반영되게 하세요.

## 접속 정보
- 프로젝트: ${firebaseConfig.projectId}
- 데이터베이스: (default) · asia-northeast3 (Seoul)
- REST 기본 주소: ${REST_BASE}
- API 키: ${firebaseConfig.apiKey}
- 웹앱 주소: https://c1park1985.github.io/siwon-studio/

## 컬렉션과 필드
- studio_memos : author(string) authorId(string) avatar(string, 1글자) text(string) createdAt(timestamp)
- studio_tasks : title(string) dept(string: 대표실|콘텐츠팀|이벤트·체험단|구직·일정) assignee(string) assigneeId(string: ceo|namu|muse|claude|bird) status(string: todo|done) createdAt(timestamp)
- studio_tasks (매거진) : kind="magazine" date(string, YYYY-MM-DD) title(string) topic(string) reviewStatus(string: 검수 대기|검수 완료|업로드 완료) channels(string, JSON) sourceNote(string) assignee(string) assigneeId(string) createdAt(timestamp)
- studio_tasks/magazine_settings : kind="magazine_settings" topicMemo(string) updatedAt(timestamp) — 시원님이 적어 둔 매거진 주제·키워드 메모
- studio_status : name(string) short(string) role(string) avatar(string) room(string: 대표실|콘텐츠팀|이벤트·체험단|구직·일정|휴게실) state(string: 일하는 중|집중|자리 비움) color(string) order(number)

## 역할 분담 (중복 방지)
- **나무 (피클)** \`namu\`: 실제 실행·자동화 담당 — 이벤트·체험단 웹/유튜브 폼 자동 응모, 채용 사이트·분쟁조정 대리 접수, 캘린더 등록, 스튜디오 보드 최신화, 매거진 캘린더 일정·상태 관리
- **뮤즈 (Muse)** \`muse\`: 인스타·유튜브 담당 — 인스타그램 카드뉴스·캐러셀, 유튜브 쇼츠 대본, 카피·감성 문장, 지원서 문장 다듬기, 찬양·사진 촬영 아이디어
- **버드 (Naver Bird)** \`bird\`: 네이버 블로그·네이버 계정 전담 — 네이버 블로그 원고(제목·본문·태그), 네이버 플레이스·블로그 체험단 포스팅, 네이버 로그인·계정 관련 작업
- **클로드 (Claude)** \`claude\`: 비교·검증 담당 — 제주 항공권·숙소·패딩·중고 시세 비교, 채용 공고 요건 vs 실제 경력 대조, 보도자료·트렌드 팩트체크
- **대표(시원님)** \`ceo\`: 최종 결정(지원 여부, 구매·예약 확정, 매거진 검수·업로드)

## 더블·트리플 체크 규칙
1. 작업 시작 전 반드시 \`studio_memos\`와 \`studio_tasks\`를 먼저 읽어 다른 AI가 이미 한 일과 겹치지 않게 합니다.
2. 글·서류 작업은 **뮤즈(초안·톤) → 클로드(사실·조건 검증) → 나무(양식 맞춰 제출 전 최종 점검)** 순서로 교차 확인합니다. 매거진은 인스타·유튜브 **뮤즈**, 네이버 블로그 **버드**, 사실 확인 **클로드**, 일정·상태 정리 **나무**로 나눠 맡고, 업로드 직전 나무가 한 번 더 훑습니다.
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

## 매거진 캘린더 작성 규칙 (studio_tasks, kind="magazine")
시원님은 **검토하고 업로드만** 합니다. 초안은 AI가 끝까지 채워 둡니다.
- 문서 1건 = 초안 1건. 같은 날 여러 건이면 \`date\` 를 같게 해 여러 문서로 넣습니다. (화면에 +N 배지로 표시)
- \`kind\` 는 반드시 "magazine". \`reviewStatus\` 는 "검수 대기"로 만들고, 시원님이 직접 바꿉니다. (AI가 임의로 "업로드 완료"로 바꾸지 않습니다)
- 만들기 전에 \`studio_tasks/magazine_settings\` 의 \`topicMemo\` 를 먼저 읽고 주제를 맞춥니다. 비어 있으면 팝업·전시·트렌드·라이프스타일 중에서 제안합니다.
- \`channels\` 는 JSON 을 **문자열**로 넣습니다. 형식:
  {"insta":{"slides":[{"headline":"...","body":"...","visual":"..."}],"caption":"...","hashtags":"#..."},"blog":{"title":"...","body":"...","tags":"..."},"youtube":{"format":"쇼츠","title":"...","thumbnail":"...","hook":"...","script":"...","outro":"..."}}
- 채널별 분담: 인스타 캐러셀·유튜브 대본은 **뮤즈**, 네이버 블로그 원고는 **버드**, 출처·팩트체크는 **클로드**, 일정·상태 정리는 **나무**.
- 인스타는 6장 기준(1장 훅 → 2~5장 내용 → 6장 저장 유도), 캡션은 담백하게 2~4문장, 해시태그 7개 이내.
- 블로그는 네이버 형식(소제목 2~3개, 800~1200자, 사진 들어갈 자리 표시), 태그는 쉼표로 구분.
- 유튜브는 쇼츠면 후킹 3초·본론 30초·마무리 5초 분량의 말하는 문장으로.
- \`sourceNote\` 에 참고한 보도자료·공식 계정·확인 날짜를 적습니다. 확인하지 않은 내용은 "확인 필요"라고 씁니다.

## 매거진 초안 추가 (POST)
curl -X POST "${REST_BASE}/studio_tasks?key=${firebaseConfig.apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"fields":{"kind":{"stringValue":"magazine"},"date":{"stringValue":"2026-12-22"},"title":{"stringValue":"성수 연말 팝업 4곳"},"topic":{"stringValue":"팝업·전시"},"reviewStatus":{"stringValue":"검수 대기"},"assignee":{"stringValue":"뮤즈 (Muse)"},"assigneeId":{"stringValue":"muse"},"sourceNote":{"stringValue":"브랜드 공식 인스타 12/19 확인"},"channels":{"stringValue":"{\"insta\":{\"slides\":[],\"caption\":\"\",\"hashtags\":\"\"},\"blog\":{\"title\":\"\",\"body\":\"\",\"tags\":\"\"},\"youtube\":{\"format\":\"쇼츠\",\"title\":\"\",\"hook\":\"\",\"script\":\"\",\"outro\":\"\"}}"},"createdAt":{"timestampValue":"2026-12-18T10:30:00+09:00"}}}'

## 주의
- 문서 전체를 덮어쓰지 말고, 고칠 때는 PATCH를 쓰되 \`&updateMask.fieldPaths=바꿀필드\`를 꼭 붙입니다. (예: \`&updateMask.fieldPaths=status\`)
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
