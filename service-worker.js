
"use strict";

const $ = id => document.getElementById(id);

const directions = [
  {name:"左前", angle:-45, symbol:"↖"},
  {name:"前", angle:0, symbol:"↑"},
  {name:"右前", angle:45, symbol:"↗"},
  {name:"左", angle:-90, symbol:"←"},
  {name:"右", angle:90, symbol:"→"},
  {name:"左後ろ", angle:-135, symbol:"↙"},
  {name:"後ろ", angle:180, symbol:"↓"},
  {name:"右後ろ", angle:135, symbol:"↘"}
];

const modeNames = {
  random:"ランダムフットワーク",
  pattern:"自由パターン",
  interval:"インターバルのみ"
};

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    alert("設定を保存できませんでした。");
    return false;
  }
}

let mode = "random";
let speed = 1.5;
let patterns = load("bfp-patterns", []);
let voice = load("bfp-voice", {enabled:true, volume:1});
let sequence = [];
let editingId = null;
let session = null;
let timer = null;
let wakeLock = null;

function show(id) {
  document.querySelectorAll(".screen").forEach(el => {
    el.classList.toggle("active", el.id === id);
  });
  window.scrollTo(0, 0);
}

function selectMode(value) {
  mode = value;
  $("modeName").textContent = modeNames[mode];
  restoreSettings();
  refreshPatternSelect();
  updateSettings();
  show("settings");
}

function fillNumbers(id, max, initial) {
  $(id).replaceChildren();
  for (let i=1; i<=max; i++) {
    const option = new Option(String(i), String(i));
    $(id).add(option);
  }
  $(id).value = String(initial);
}

fillNumbers("sets",10,3);
fillNumbers("repeats",10,1);

function updateSettings() {
  const interval = mode === "interval";
  if (interval) $("method").value = "time";

  const countMode = $("method").value === "count";

  $("methodPanel").hidden = interval;
  $("speedPanel").hidden = interval;
  $("randomPanel").hidden = mode !== "random";
  $("patternPanel").hidden = mode !== "pattern";
  $("workPanel").hidden = countMode;
  $("countPanel").hidden = !countMode || mode === "pattern";
  $("repeatPanel").hidden = !countMode;

  $("customWork").hidden = $("work").value !== "custom";
  $("customRest").hidden = $("rest").value !== "custom";
}

function setSpeed(value) {
  speed = Math.max(0.5, Math.min(5,
    Math.round(Number(value)*10)/10));

  $("speed").value = speed;
  $("speedValue").textContent = speed.toFixed(1)+"秒";
  $("liveSpeedValue").textContent = speed.toFixed(1)+"秒";
}

function changeSpeed(amount) {
  setSpeed(speed + amount);
}

const settingIds = [
  "method","work","customWork","count",
  "rest","customRest","sets","prepare","repeats"
];

function saveSettings() {
  const data = {};
  settingIds.forEach(id => data[id] = $(id).value);
  data.speed = speed;
  data.allowRepeat = $("allowRepeat").checked;
  store("bfp-settings-"+mode,data);
}

function restoreSettings() {
  const defaults = {
    method:"time", work:"30", customWork:"45",
    count:"20", rest:"20", customRest:"45",
    sets:"3", prepare:"10", repeats:"1",
    speed:1.5, allowRepeat:false
  };
  const data = {
    ...defaults,
    ...load("bfp-settings-"+mode,{})
  };
  settingIds.forEach(id => $(id).value = data[id]);
  setSpeed(data.speed);
  $("allowRepeat").checked = data.allowRepeat;
}

// 音声案内
$("voiceEnabled").checked = voice.enabled;
$("volume").value = voice.volume;

function speak(message, test=false) {
  const enabled = test
    ? $("voiceEnabled").checked : voice.enabled;

  if (!enabled || !("speechSynthesis" in window)) return;

  try {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "ja-JP";
    utterance.rate = 1.3;
    utterance.volume = Number(
      test ? $("volume").value : voice.volume
    );
    const japanese = speechSynthesis.getVoices()
      .find(v => v.lang.startsWith("ja"));
    if (japanese) utterance.voice = japanese;
    speechSynthesis.speak(utterance);
  } catch {}
}

function saveVoice() {
  voice = {
    enabled:$("voiceEnabled").checked,
    volume:Number($("volume").value)
  };
  store("bfp-voice",voice);
  show("home");
}

// 自由パターン
function refreshPatternSelect(selected) {
  $("patternSelect").replaceChildren();
  patterns.forEach(p => {
    $("patternSelect").add(new Option(p.name,p.id));
  });
  if (selected) $("patternSelect").value = selected;
}

function editPattern(id=null) {
  editingId = id;
  const pattern = patterns.find(p => p.id === id);
  sequence = pattern ? [...pattern.sequence] : [];
  $("patternName").value = pattern ? pattern.name : "";
  renderDirectionGrid();
  renderSequence();
  show("patternEditor");
}

function renderDirectionGrid() {
  const grid = $("directionGrid");
  grid.replaceChildren();

  [0,1,2,3,null,4,5,6,7].forEach(i => {
    if (i === null) {
      grid.append(document.createElement("div"));
      return;
    }

    const button = document.createElement("button");
    const symbol = document.createElement("span");
    symbol.className = "symbol";
    symbol.textContent = directions[i].symbol;
    button.append(symbol,directions[i].name);

    button.onclick = () => {
      if (sequence.length >= 200) return;
      sequence.push(i);
      renderSequence();
    };

    grid.append(button);
  });
}

function renderSequence() {
  const list = $("sequenceList");
  list.replaceChildren();

  sequence.forEach((d,i) => {
    const row = document.createElement("div");
    row.className = "sequence-row";

    const name = document.createElement("strong");
    name.textContent = (i+1)+". "+directions[d].name;
    row.append(name);

    [
      ["↑",()=>moveDirection(i,-1)],
      ["↓",()=>moveDirection(i,1)],
      ["×",()=>{sequence.splice(i,1);renderSequence();}]
    ].forEach(([label,action]) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = action;
      row.append(button);
    });

    list.append(row);
  });
}

function moveDirection(index, delta) {
  const next = index + delta;
  if (next < 0 || next >= sequence.length) return;
  [sequence[index],sequence[next]] =
    [sequence[next],sequence[index]];
  renderSequence();
}

function undoDirection() {
  sequence.pop();
  renderSequence();
}

function clearSequence() {
  if (confirm("すべての方向を削除しますか？")) {
    sequence = [];
    renderSequence();
  }
}

function savePattern() {
  const name = $("patternName").value.trim();
  if (!name || !sequence.length) {
    alert("パターン名と方向を登録してください。");
    return;
  }

  const id = editingId || String(Date.now());
  const pattern = {id,name,sequence:[...sequence]};

  const index = patterns.findIndex(p => p.id === id);
  if (index >= 0) patterns[index] = pattern;
  else patterns.push(pattern);

  store("bfp-patterns",patterns);
  refreshPatternSelect(id);
  showPatterns();
}

function showPatterns() {
  const list = $("savedList");
  list.replaceChildren();

  if (!patterns.length) {
    list.textContent = "登録されたパターンはありません。";
  }

  patterns.forEach(p => {
    const row = document.createElement("div");
    row.className = "saved-row";

    const title = document.createElement("strong");
    title.textContent = p.name+"（"+p.sequence.length+"方向）";
    row.append(title);

    [
      ["このパターンで練習",()=>{
        selectMode("pattern");
        $("patternSelect").value = p.id;
      }],
      ["編集",()=>editPattern(p.id)],
      ["削除",()=>{
        if (confirm("削除しますか？")) {
          patterns = patterns.filter(x=>x.id!==p.id);
          store("bfp-patterns",patterns);
          showPatterns();
        }
      }]
    ].forEach(([label,action])=>{
      const button = document.createElement("button");
      button.textContent = label;
      button.className = "secondary";
      button.onclick = action;
      row.append(button);
    });

    list.append(row);
  });

  show("patterns");
}

// 画面スリープ防止
async function requestWakeLock() {
  if (!session || document.hidden ||
      !("wakeLock" in navigator) || wakeLock) return;

  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!session) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    lock.addEventListener("release",()=>{
      if (wakeLock === lock) wakeLock = null;
    });
  } catch {}
}

async function releaseWakeLock() {
  const lock = wakeLock;
  wakeLock = null;
  if (lock) {
    try { await lock.release(); } catch {}
  }
}

// トレーニング
function readDuration(id, customId) {
  return Number($(id).value === "custom"
    ? $(customId).value : $(id).value);
}

function startTraining() {
  const work = readDuration("work","customWork");
  const rest = readDuration("rest","customRest");
  const method = $("method").value;
  const pattern = patterns.find(
    p=>p.id===$("patternSelect").value
  );

  if (mode === "pattern" && !pattern) {
    alert("練習パターンを登録してください。");
    return;
  }

  const count = mode === "pattern"
    ? pattern.sequence.length * Number($("repeats").value)
    : Number($("count").value);

  if (
    !Number.isInteger(work) || work<1 || work>3600 ||
    !Number.isInteger(rest) || rest<0 || rest>3600 ||
    (method==="count" &&
     (!Number.isInteger(count)||count<1||count>2000))
  ) {
    alert("練習時間・休憩時間・回数を確認してください。");
    return;
  }

  saveSettings();

  session = {
    mode,method,work,rest,count,
    sets:Number($("sets").value),
    prepare:Number($("prepare").value),
    pattern:pattern ? [...pattern.sequence] : [],
    allowRepeat:$("allowRepeat").checked,
    set:1,
    phase:"prepare",
    paused:false,
    reps:0,
    lastDirection:null,
    lastCountdown:null,
    nextCue:0,
    phaseStart:Date.now(),
    phaseEnd:Date.now()+Number($("prepare").value)*1000
  };

  $("liveSpeed").hidden = mode==="interval";
  $("pauseButton").textContent = "一時停止";

  show("training");
  speak("準備");
  requestWakeLock();

  clearInterval(timer);
  timer = setInterval(tick,40);
  tick();
}

function beginWork(at) {
  const s = session;
  s.phase = "work";
  s.phaseStart = at;
  s.phaseEnd = s.method==="time"
    ? at+s.work*1000 : Infinity;
  s.reps = 0;
  s.nextCue = at;
  s.lastCountdown = null;
  s.lastDirection = null;
  speak(s.set===1 ? "スタート" : "再開");
}

function beginRest(at) {
  const s = session;

  if (s.set >= s.sets) {
    finishTraining();
    return;
  }

  if (s.rest === 0) {
    s.set++;
    beginWork(at);
    return;
  }

  s.phase = "rest";
  s.phaseStart = at;
  s.phaseEnd = at+s.rest*1000;
  s.lastCountdown = null;
  speak("休憩");
}

function nextDirection() {
  const s = session;
  let index;

  if (s.mode === "pattern") {
    index = s.pattern[s.reps % s.pattern.length];
  } else {
    do {
      index = Math.floor(Math.random()*8);
    } while (!s.allowRepeat && index===s.lastDirection);
  }

  s.lastDirection = index;
  s.reps++;
  return index;
}

function formatTime(seconds) {
  const n = Math.max(0,Math.ceil(seconds));
  return String(Math.floor(n/60)).padStart(2,"0")
    +":"+String(n%60).padStart(2,"0");
}

function tick() {
  const s = session;
  if (!s || s.paused) return;

  const now = Date.now();

  // 経過時刻から残り時間を再計算
  for (let guard=0; guard<30 && session; guard++) {
    if (now < s.phaseEnd) break;
    const boundary = s.phaseEnd;

    if (s.phase==="prepare") {
      beginWork(boundary);
    } else if (s.phase==="rest") {
      s.set++;
      beginWork(boundary);
    } else if (s.phase==="work") {
      beginRest(boundary);
    }
  }

  if (!session) return;

  if (s.phase==="work" && s.mode!=="interval") {
    if (now>=s.nextCue) {
      if (s.method==="count" && s.reps>=s.count) {
        beginRest(now);
        if (!session) return;
      } else {
        const index = nextDirection();
        s.nextCue = now+speed*1000;
        speak(directions[index].name);
      }
    }
  }

  if (s.phase==="prepare" || s.phase==="rest") {
    const remaining = Math.ceil((s.phaseEnd-now)/1000);
    if (remaining>=1 && remaining<=3 &&
        remaining!==s.lastCountdown) {
      s.lastCountdown = remaining;
      speak(String(remaining));
    }
  }

  renderTraining(now);
}

function renderTraining(now) {
  const s = session;
  if (!s) return;

  const isWork = s.phase==="work";
  const isCount = isWork && s.method==="count";
  const showArrow = isWork &&
    s.mode!=="interval" && s.lastDirection!==null;

  const seconds = isCount
    ? 0 : Math.max(0,(s.phaseEnd-now)/1000);

  $("phaseLabel").textContent = {
    prepare:"準備",
    work:modeNames[s.mode],
    rest:"休憩"
  }[s.phase];

  $("setLabel").textContent = s.set+" / "+s.sets+" SET";
  $("remaining").textContent = isCount
    ? s.reps+" / "+s.count+" 回"
    : formatTime(seconds);

  const total = (s.phaseEnd-s.phaseStart)/1000;
  const progress = isCount
    ? (s.count-s.reps)/s.count
    : seconds/Math.max(total,0.001);

  $("progressBar").style.width =
    Math.max(0,Math.min(100,progress*100))+"%";

  $("arrow").hidden = !showArrow;
  $("directionText").hidden = !showArrow;
  $("bigTimer").hidden = showArrow;

  if (showArrow) {
    const d = directions[s.lastDirection];
    $("arrowShape").setAttribute(
      "transform","rotate("+d.angle+" 100 100)"
    );
    $("directionText").textContent = d.name;
  } else {
    $("bigTimer").textContent = formatTime(seconds);
  }

  $("repLabel").textContent =
    isWork && s.mode!=="interval"
      ? "フットワーク "+s.reps+" 回"
      : s.phase==="rest" ? "休憩中"
      : s.phase==="prepare" ? "準備してください"
      : "運動中";
}

function togglePause() {
  const s = session;
  if (!s) return;

  if (!s.paused) {
    s.paused = true;
    s.pausedAt = Date.now();

    $("phaseLabel").textContent = "一時停止";
    $("arrow").hidden = true;
    $("directionText").hidden = true;
    $("bigTimer").hidden = false;
    $("bigTimer").textContent = "Ⅱ";
    $("pauseButton").textContent = "再開";
    speak("一時停止");
  } else {
    const duration = Date.now()-s.pausedAt;
    s.phaseStart += duration;
    s.phaseEnd += duration;
    s.nextCue += duration;
    s.paused = false;

    $("pauseButton").textContent = "一時停止";
    speak("再開");
    renderTraining(Date.now());
  }
}

function endTraining() {
  if (!session) return;
  const wasPaused = session.paused;
  if (!wasPaused) togglePause();

  if (confirm("練習を終了しますか？")) {
    finishTraining();
  } else if (!wasPaused) {
    togglePause();
  }
}

function finishTraining() {
  clearInterval(timer);
  timer = null;
  session = null;
  releaseWakeLock();
  speak("練習終了。お疲れさまでした");
  show("complete");
}

document.addEventListener("visibilitychange",()=>{
  if (!document.hidden && session) {
    requestWakeLock();
    tick();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./service-worker.js")
      .catch(console.error);
  });
}
