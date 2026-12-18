(function () {
  "use strict";

  const DATA = window.ZL_DATA;
  const UNITS = DATA.UNITS;
  const SKILLS = DATA.SKILLS;
  const BADGES = DATA.BADGES;
  const QUESTIONS = DATA.QUESTIONS;
  const UNIT_BY_ID = Object.fromEntries(UNITS.map((unit) => [unit.id, unit]));
  const SKILL_BY_ID = Object.fromEntries(SKILLS.map((skill) => [skill.id, skill]));
  const QUESTION_BY_ID = Object.fromEntries(QUESTIONS.map((question) => [question.id, question]));
  const BADGE_BY_ID = Object.fromEntries(BADGES.map((badge) => [badge.id, badge]));
  const STORAGE_KEY = "zilingdao_v1_2026";

  const STAGE_META = [
    { name: "识记热身", short: "热身", glyph: "一", desc: "4题 · 读准字音、认清字形、记住课文基础" },
    { name: "运用闯关", short: "闯关", glyph: "二", desc: "4题 · 词语搭配、连词成句、读短文" },
    { name: "岛主挑战", short: "挑战", glyph: "三", desc: "6题 · 综合运用与迁移挑战" }
  ];

  const LESSON_STEPS = [
    { key: "scene", name: "场景观察", glyph: "看" },
    { key: "cards", name: "知识精讲", glyph: "讲" },
    { key: "related", name: "关联拓展", glyph: "联" },
    { key: "task", name: "动脑挑战", glyph: "思" }
  ];

  const PET_LEVELS = [
    { at: 0, title: "墨团子" },
    { at: 80, title: "小书童" },
    { at: 190, title: "识字节灵" },
    { at: 340, title: "妙语精灵" },
    { at: 530, title: "故事行者" },
    { at: 780, title: "诗文小侠" },
    { at: 1100, title: "智慧岛主" },
    { at: 1500, title: "字灵大贤" }
  ];

  const SCARF_COLORS = [
    { name: "珊瑚橙", value: "#ff7659" },
    { name: "海松绿", value: "#2f9d8d" },
    { name: "星星黄", value: "#e7a92d" }
  ];

  const QUEST_DEFS = [
    { id: "daily", icon: "闯", title: "完成今日挑战", desc: "完成一次 6—10 题混合冒险", ink: 20, growth: 10, goal: 1 },
    { id: "correct", icon: "对", title: "今天答对 8 题", desc: "不限关卡，第一次答对就计数", ink: 10, growth: 8, goal: 8 },
    { id: "review", icon: "复", title: "回访 2 道错题", desc: "把错题宝库里的题改对", ink: 10, growth: 0, goal: 2 }
  ];

  const PRAISE = [
    "答对啦，真会思考！",
    "太棒了，汉字精灵为你鼓掌！",
    "漂亮！你把关键信息找出来了。",
    "就是它！这一步走得很稳。",
    "好眼力，知识点被你点亮了！",
    "真不错，墨墨又学会了一招！"
  ];

  const mainEl = document.getElementById("main");
  const quizRoot = document.getElementById("quizRoot");
  const modalRoot = document.getElementById("modalRoot");
  const toastRoot = document.getElementById("toastRoot");
  const confettiRoot = document.getElementById("confettiRoot");
  const soundToggle = document.getElementById("soundToggle");
  const AUDIO = window.ZL_AUDIO || { narrations: {}, mascot: {}, questions: {}, music: {}, sfx: {} };
  const LESSONS = window.ZL_LESSONS || {};

  let state = loadState();
  let currentView = "map";
  let wrongFilter = "all";
  let parentUnlocked = false;
  let gateAnswer = 0;
  let activeModal = null;
  let lastFocusedElement = null;
  let onboardScarf = state.child.scarf || SCARF_COLORS[0].value;
  let quizState = null;
  let lessonState = null;
  let audioContext = null;
  let audioState = {
    unlocked: false,
    musicEl: null,
    musicKey: null,
    musicFade: null,
    voiceEl: null,
    voiceKey: null,
    voiceKind: null,
    ducked: false,
    sfxPool: {},
    sfxIndex: {}
  };
  let writingCanvas = null;
  let writingContext = null;
  let writingDrawing = false;
  let writingLastPoint = null;

  // ───────────────────────────── Utilities ─────────────────────────────

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad2(number) {
    return String(number).padStart(2, "0");
  }

  function dateToString(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function todayString() {
    return dateToString(new Date());
  }

  function dateOffset(days) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return dateToString(date);
  }

  function lastSevenDates() {
    const dates = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      dates.push(dateOffset(offset));
    }
    return dates;
  }

  function weekdayLabel(dateString) {
    const date = new Date(dateString + "T12:00:00");
    return ["日", "一", "二", "三", "四", "五", "六"][date.getDay()];
  }

  function greetingText() {
    const hour = new Date().getHours();
    if (hour < 6) return "夜深了";
    if (hour < 11) return "早上好";
    if (hour < 14) return "中午好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  function hashString(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    let value = seed >>> 0;
    return function random() {
      value += 0x6d2b79f5;
      let result = value;
      result = Math.imul(result ^ (result >>> 15), result | 1);
      result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
      return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededShuffle(items, seedText) {
    const result = items.slice();
    const random = mulberry32(hashString(seedText));
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      const temporary = result[index];
      result[index] = result[swapIndex];
      result[swapIndex] = temporary;
    }
    return result;
  }

  function totalStars(unitId) {
    return state.units[unitId].stars.reduce((sum, value) => sum + value, 0);
  }

  function unitScenePath(unit) {
    return "assets/illustrations/" + unit.id + ".webp?v=2";
  }

  function unitSceneStyle(unit) {
    return unit.id === "u9" ? ' style="object-position:50% 30%"' : "";
  }

  function crystalCount() {
    return UNITS.filter((unit) => state.units[unit.id].crystal).length;
  }

  function totalCorrectAnswers() {
    return Object.values(state.history).reduce((sum, item) => sum + (item.correct || 0), 0);
  }

  function currentSemesterUnits() {
    const semester = state.ui.semester === "down" ? "down" : "up";
    return UNITS.filter((unit) => unit.sem === semester);
  }

  function isUnitUnlocked(unitId) {
    if (state.settings.freeExplore) return true;
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return false;
    const sameSemester = UNITS.filter((item) => item.sem === unit.sem);
    const index = sameSemester.findIndex((item) => item.id === unitId);
    if (index <= 0) return true;
    const previous = sameSemester[index - 1];
    return state.units[previous.id].stars.some((stars) => stars > 0);
  }

  function recommendedStage(unitId) {
    const stars = state.units[unitId].stars;
    const untouched = stars.findIndex((value) => value === 0);
    if (untouched !== -1) return untouched + 1;
    const lowest = Math.min(...stars);
    return stars.indexOf(lowest) + 1;
  }

  function getRecommendedUnit(semester) {
    const targetSemester = semester || (state.ui.semester === "down" ? "down" : "up");
    const units = UNITS.filter((unit) => unit.sem === targetSemester);
    const unlocked = units.filter((unit) => isUnitUnlocked(unit.id));
    const recommended =
      unlocked.find((unit) => state.units[unit.id].stars.some((stars) => stars === 0)) ||
      units.find((unit) => state.units[unit.id].stars.some((stars) => stars === 0)) ||
      unlocked[unlocked.length - 1] ||
      units[0];
    return recommended;
  }

  function getNextIncompleteUnit() {
    const preferred = currentSemesterUnits().find(
      (unit) => isUnitUnlocked(unit.id) && state.units[unit.id].stars.some((stars) => stars === 0)
    );
    if (preferred) return preferred;
    return (
      UNITS.find((unit) => isUnitUnlocked(unit.id) && state.units[unit.id].stars.some((stars) => stars === 0)) ||
      getRecommendedUnit()
    );
  }

  function getDisplayStreak() {
    const lastDate = state.streak.lastDate;
    if (lastDate === todayString() || lastDate === dateOffset(-1)) {
      return state.streak.count || 0;
    }
    return 0;
  }

  function getPetInfo() {
    const growth = state.pet.growth || 0;
    let levelIndex = 0;
    PET_LEVELS.forEach((item, index) => {
      if (growth >= item.at) levelIndex = index;
    });
    const level = levelIndex + 1;
    const current = PET_LEVELS[levelIndex];
    const next = PET_LEVELS[levelIndex + 1] || null;
    const progress = next ? clamp(Math.round(((growth - current.at) / (next.at - current.at)) * 100), 0, 100) : 100;
    return {
      level,
      title: current.title,
      growth,
      currentAt: current.at,
      nextAt: next ? next.at : growth,
      nextTitle: next ? next.title : null,
      progress,
      max: !next
    };
  }

  function getWrongEntries() {
    return Object.keys(state.wrong)
      .map((id) => {
        const question = QUESTION_BY_ID[id];
        if (!question) return null;
        return Object.assign({ question, id }, state.wrong[id]);
      })
      .filter(Boolean)
      .sort((a, b) => {
        const countDifference = (b.count || 0) - (a.count || 0);
        if (countDifference !== 0) return countDifference;
        return String(b.lastWrong || "").localeCompare(String(a.lastWrong || ""));
      });
  }

  function getFilteredWrongEntries() {
    const entries = getWrongEntries();
    if (wrongFilter === "all") return entries;
    return entries.filter((entry) => entry.question.unit === wrongFilter);
  }

  function unitMastery(unitId) {
    const questionIds = QUESTIONS.filter((question) => question.unit === unitId).map((question) => question.id);
    const attempted = questionIds.filter((id) => state.history[id] && state.history[id].attempts > 0);
    if (!attempted.length) return { percent: 0, attempted: 0, total: questionIds.length };
    const correctLast = attempted.filter((id) => state.history[id].lastCorrect).length;
    return {
      percent: Math.round((correctLast / attempted.length) * 100),
      attempted: attempted.length,
      total: questionIds.length
    };
  }

  function correctAnswerText(question) {
    if (question.type === "choice") {
      return question.options[question.answer];
    }
    if (question.type === "order") {
      return question.tokens.join("");
    }
    return question.pairs.map((pair) => pair[0] + " → " + pair[1]).join("；");
  }

  // ───────────────────────────── State ─────────────────────────────

  function createDefaultState() {
    const unitState = {};
    UNITS.forEach((unit) => {
      unitState[unit.id] = { stars: [0, 0, 0], best: [0, 0, 0], crystal: false, practiced: [], lessonDone: false };
    });
    const skillState = {};
    SKILLS.forEach((skill) => {
      skillState[skill.id] = { score: 0, attempts: 0, correct: 0 };
    });
    return {
      version: 1,
      onboarded: false,
      child: { name: "小探险家", scarf: SCARF_COLORS[0].value },
      settings: { sound: true, music: true, musicVolume: 22, dailyCount: 8, freeExplore: false },
      currency: { ink: 0 },
      streak: { count: 0, best: 0, lastDate: null, days: {} },
      daily: {
        date: todayString(),
        questionCount: 0,
        correctCount: 0,
        inkEarned: 0,
        stageDone: false,
        claimed: [],
        reviewCount: 0
      },
      pet: { growth: 0, fedDate: null },
      units: unitState,
      history: {},
      wrong: {},
      skills: skillState,
      activity: {},
      badges: [],
      stats: { stagesCompleted: 0, perfectStages: 0, reviewFixed: 0, maxCombo: 0, practiceChars: 0 },
      ui: { semester: "up" }
    };
  }

  function mergeState(base, saved) {
    if (!saved || typeof saved !== "object") return base;
    const result = base;
    Object.keys(saved).forEach((key) => {
      const savedValue = saved[key];
      const baseValue = result[key];
      if (Array.isArray(baseValue)) {
        result[key] = Array.isArray(savedValue) ? savedValue : baseValue;
      } else if (
        baseValue &&
        typeof baseValue === "object" &&
        savedValue &&
        typeof savedValue === "object" &&
        !Array.isArray(savedValue)
      ) {
        result[key] = mergeState(baseValue, savedValue);
      } else if (savedValue !== undefined) {
        result[key] = savedValue;
      }
    });
    return result;
  }

  function loadState() {
    const defaults = createDefaultState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      return mergeState(defaults, JSON.parse(raw));
    } catch (error) {
      return defaults;
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // The game still works in memory when storage is unavailable.
    }
  }

  function ensureDaily() {
    const today = todayString();
    if (!state.daily || state.daily.date !== today) {
      state.daily = {
        date: today,
        questionCount: 0,
        correctCount: 0,
        inkEarned: 0,
        stageDone: false,
        claimed: [],
        reviewCount: 0
      };
    }
    if (!Array.isArray(state.daily.claimed)) state.daily.claimed = [];
    if (!state.settings.dailyCount || ![6, 8, 10].includes(Number(state.settings.dailyCount))) {
      state.settings.dailyCount = 8;
    }
  }

  function ensureActivity(date) {
    const key = date || todayString();
    if (!state.activity[key]) {
      state.activity[key] = { questions: 0, correct: 0, seconds: 0, ink: 0, units: {}, skills: {} };
    }
    if (!state.activity[key].units) state.activity[key].units = {};
    if (!state.activity[key].skills) state.activity[key].skills = {};
    return state.activity[key];
  }

  function touchStreak() {
    const today = todayString();
    if (state.streak.lastDate === today) return;
    if (state.streak.lastDate === dateOffset(-1)) {
      state.streak.count = (state.streak.count || 0) + 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = today;
    state.streak.best = Math.max(state.streak.best || 0, state.streak.count);
    state.streak.days = state.streak.days || {};
    state.streak.days[today] = true;
    const cutoff = dateOffset(-90);
    Object.keys(state.streak.days).forEach((date) => {
      if (date < cutoff) delete state.streak.days[date];
    });
  }

  function checkBadges() {
    const newlyEarned = [];
    const add = (id) => {
      if (!state.badges.includes(id) && BADGE_BY_ID[id]) {
        state.badges.push(id);
        newlyEarned.push(id);
      }
    };
    if (state.onboarded) add("landing");
    if ((state.stats.perfectStages || 0) > 0) add("perfect");
    if (UNITS.some((unit) => state.units[unit.id].crystal)) add("crystal");
    if ((state.stats.maxCombo || 0) >= 5) add("combo");
    if ((state.stats.reviewFixed || 0) >= 5) add("fixer");
    if (getDisplayStreak() >= 7) add("week");
    const shi = state.skills.shi;
    if (shi && shi.attempts >= 5 && shi.score >= 85) add("poet");
    if (UNITS.every((unit) => state.units[unit.id].crystal)) add("master");
    if (UNITS.filter((unit) => state.units[unit.id].lessonDone).length >= 8) add("explorer");
    return newlyEarned;
  }

  // ───────────────────────────── Feedback effects ─────────────────────────────

  function toast(message, icon) {
    if (!toastRoot) return;
    const element = document.createElement("div");
    element.className = "toast";
    element.innerHTML =
      '<span class="toast-icon">' + escapeHtml(icon || "墨") + "</span><span>" + escapeHtml(message) + "</span>";
    toastRoot.appendChild(element);
    window.setTimeout(() => {
      element.classList.add("is-leaving");
      window.setTimeout(() => element.remove(), 280);
    }, 3000);
  }

  function showNewBadgeToasts(badgeIds) {
    (badgeIds || []).forEach((id, index) => {
      const badge = BADGE_BY_ID[id];
      if (!badge) return;
      window.setTimeout(() => toast("解锁新徽章：「" + badge.name + "」", badge.icon), 260 + index * 420);
    });
  }

  function playTone(frequency, startTime, duration, type, volume) {
    if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume || 0.08, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.03);
  }

  function preloadSfx() {
    Object.entries(AUDIO.sfx || {}).forEach(([name, src]) => {
      if (audioState.sfxPool[name]) return;
      audioState.sfxPool[name] = [0, 1].map(() => {
        const element = new Audio();
        element.preload = "auto";
        element.src = src;
        return element;
      });
    });
  }

  function playSound(name) {
    if (!state.settings.sound) return;
    const src = AUDIO.sfx && AUDIO.sfx[name];
    if (src && audioState.unlocked) {
      try {
        preloadSfx();
        const pool = audioState.sfxPool[name] || [];
        if (pool.length) {
          const index = (audioState.sfxIndex[name] || 0) % pool.length;
          audioState.sfxIndex[name] = index + 1;
          const element = pool[index];
          element.pause();
          element.currentTime = 0;
          element.volume = name === "win" ? 0.82 : name === "correct" || name === "reward" ? 0.72 : 0.58;
          const promise = element.play();
          if (promise && promise.catch) {
            promise.catch(() => {
              const fallbackName = { open: "click", pop: "click", flip: "click" }[name] || name;
              playSynthFallback(fallbackName);
            });
          }
          return;
        }
      } catch (error) {
        // Fall through to the synthesized fallback.
      }
    }
    const fallbackName = { open: "click", pop: "click", flip: "click" }[name] || name;
    playSynthFallback(fallbackName);
  }

  function playSynthFallback(name) {
    if (!state.settings.sound) return;
    try {
      if (!audioContext) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        audioContext = new Context();
      }
      if (audioContext.state === "suspended") audioContext.resume();
      const now = audioContext.currentTime;
      if (name === "click") {
        playTone(520, now, 0.06, "sine", 0.045);
      } else if (name === "correct") {
        playTone(659.25, now, 0.14, "sine", 0.075);
        playTone(783.99, now + 0.09, 0.18, "sine", 0.075);
      } else if (name === "wrong") {
        playTone(246.94, now, 0.13, "triangle", 0.055);
        playTone(196, now + 0.1, 0.18, "triangle", 0.05);
      } else if (name === "reward") {
        playTone(523.25, now, 0.11, "sine", 0.065);
        playTone(659.25, now + 0.08, 0.11, "sine", 0.065);
        playTone(783.99, now + 0.16, 0.2, "sine", 0.07);
      } else if (name === "win") {
        playTone(523.25, now, 0.15, "sine", 0.075);
        playTone(659.25, now + 0.11, 0.15, "sine", 0.075);
        playTone(783.99, now + 0.22, 0.15, "sine", 0.075);
        playTone(1046.5, now + 0.33, 0.34, "sine", 0.08);
      }
    } catch (error) {
      // Sound is an enhancement only.
    }
  }

  function baseMusicVolume() {
    return clamp((Number(state.settings.musicVolume) || 22) / 100, 0.05, 0.45);
  }

  function musicTargetVolume() {
    return baseMusicVolume() * (audioState.ducked ? 0.28 : 1);
  }

  function fadeMusicTo(target, duration, done) {
    const element = audioState.musicEl;
    if (!element) return;
    if (audioState.musicFade) {
      clearInterval(audioState.musicFade);
      audioState.musicFade = null;
    }
    const startVolume = element.volume;
    const startTime = performance.now();
    if (!duration) {
      element.volume = clamp(target, 0, 1);
      if (done) done();
      return;
    }
    const tick = () => {
      const progress = clamp((performance.now() - startTime) / duration, 0, 1);
      element.volume = clamp(startVolume + (target - startVolume) * progress, 0, 1);
      if (progress >= 1) {
        clearInterval(audioState.musicFade);
        audioState.musicFade = null;
        if (done) done();
      }
    };
    audioState.musicFade = setInterval(tick, 40);
  }

  function syncMusic() {
    if (!audioState.unlocked) return;
    if (!audioState.musicEl) {
      const element = new Audio();
      element.loop = true;
      element.preload = "auto";
      element.volume = 0;
      audioState.musicEl = element;
    }
    const element = audioState.musicEl;
    const enabled = Boolean(state.settings.music && AUDIO.music && Object.keys(AUDIO.music).length);
    if (!enabled) {
      if (!element.paused) {
        fadeMusicTo(0, 280, () => {
          element.pause();
          audioState.musicKey = null;
        });
      } else {
        element.volume = 0;
        audioState.musicKey = null;
      }
      return;
    }
    const key = quizState && !quizState.finished ? "focus" : "map";
    const src = AUDIO.music[key] || AUDIO.music.map;
    if (!src) return;
    const target = musicTargetVolume();
    if (audioState.musicKey === key) {
      if (element.paused) {
        const promise = element.play();
        if (promise && promise.then) promise.then(() => fadeMusicTo(target, 500)).catch(() => {});
      } else {
        fadeMusicTo(target, 420);
      }
      return;
    }
    const startNewTrack = () => {
      audioState.musicKey = key;
      element.pause();
      element.src = src;
      element.currentTime = 0;
      element.volume = 0;
      const promise = element.play();
      if (promise && promise.then) {
        promise.then(() => fadeMusicTo(target, 900)).catch(() => {
          audioState.musicKey = null;
        });
      } else {
        fadeMusicTo(target, 900);
      }
    };
    if (!element.paused && audioState.musicKey) fadeMusicTo(0, 220, startNewTrack);
    else startNewTrack();
  }

  function setMusicDucking(ducked) {
    if (audioState.ducked === ducked) return;
    audioState.ducked = ducked;
    if (
      audioState.unlocked &&
      state.settings.music &&
      audioState.musicEl &&
      audioState.musicKey &&
      !audioState.musicEl.paused
    ) {
      fadeMusicTo(musicTargetVolume(), 260);
    }
  }

  function unlockAudio() {
    if (audioState.unlocked) return;
    audioState.unlocked = true;
    preloadSfx();
    syncMusic();
    document.removeEventListener("pointerdown", unlockAudio, true);
    document.removeEventListener("keydown", unlockAudio, true);
  }

  function ensureVoiceElement() {
    if (!audioState.voiceEl) {
      const element = new Audio();
      element.preload = "auto";
      audioState.voiceEl = element;
    }
    return audioState.voiceEl;
  }

  function stopVoice() {
    if (audioState.voiceEl) {
      audioState.voiceEl.onended = null;
      audioState.voiceEl.onerror = null;
      audioState.voiceEl.pause();
      try {
        audioState.voiceEl.currentTime = 0;
      } catch (error) {
        // Ignore media reset errors.
      }
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (error) {
        // Ignore speech cancellation errors.
      }
    }
    audioState.voiceKey = null;
    audioState.voiceKind = null;
    setMusicDucking(false);
    updateAudioButtons();
  }

  function updateAudioButtons() {
    document.querySelectorAll(".scene-audio-btn").forEach((button) => {
      const playing =
        audioState.voiceKind === "narration" &&
        audioState.voiceKey === button.dataset.unit &&
        audioState.voiceEl &&
        !audioState.voiceEl.paused;
      button.classList.toggle("is-playing", Boolean(playing));
      button.setAttribute("aria-pressed", String(Boolean(playing)));
      const icon = button.querySelector(".audio-icon");
      const label = button.querySelector(".audio-label");
      if (icon) icon.textContent = playing ? "■" : "▶";
      if (label) label.textContent = playing ? "停止" : "听讲解";
    });
    const readButton = quizRoot.querySelector('.quiz-tool-btn[data-action="read-question"]');
    if (readButton && quizState && !quizState.finished) {
      const question = quizState.questions[quizState.index];
      const playing =
        audioState.voiceKind === "question" &&
        audioState.voiceKey === question.id &&
        audioState.voiceEl &&
        !audioState.voiceEl.paused;
      readButton.classList.toggle("is-speaking", Boolean(playing));
      const icon = readButton.querySelector(".tool-icon");
      const label = readButton.querySelector("span:last-child");
      if (icon) icon.textContent = playing ? "■" : "声";
      if (label) label.textContent = playing ? "停止" : "读题";
    }
  }

  function playVoiceClip(src, key, kind, options) {
    const opts = options || {};
    if (!state.settings.sound || !src) return false;
    if (!audioState.unlocked) unlockAudio();
    stopVoice();
    const element = ensureVoiceElement();
    element.onended = null;
    element.onerror = null;
    element.src = src;
    element.volume = opts.volume == null ? 0.95 : opts.volume;
    try {
      element.currentTime = 0;
    } catch (error) {
      // Ignore media reset errors.
    }
    audioState.voiceKey = key;
    audioState.voiceKind = kind;
    setMusicDucking(true);
    const reset = () => {
      if (audioState.voiceEl !== element || audioState.voiceKey !== key || audioState.voiceKind !== kind) return;
      audioState.voiceKey = null;
      audioState.voiceKind = null;
      setMusicDucking(false);
      updateAudioButtons();
    };
    element.onended = reset;
    element.onerror = () => {
      reset();
      if (opts.fallback) opts.fallback();
    };
    const promise = element.play();
    if (promise && promise.catch) {
      promise.catch(() => {
        reset();
        if (opts.fallback) opts.fallback();
      });
    }
    updateAudioButtons();
    return true;
  }

  function playMascotVoice(id) {
    const item = AUDIO.mascot && AUDIO.mascot[id];
    if (!item) return false;
    return playVoiceClip(item.src, id, "mascot", { volume: 0.95 });
  }

  function playNarration(unitId) {
    const item = AUDIO.narrations && AUDIO.narrations[unitId];
    if (!item) {
      toast("这幅图的讲解音频暂时没有准备好。", "听");
      return;
    }
    if (
      audioState.voiceKind === "narration" &&
      audioState.voiceKey === unitId &&
      audioState.voiceEl &&
      !audioState.voiceEl.paused
    ) {
      stopVoice();
      return;
    }
    playVoiceClip(item.src, unitId, "narration", { volume: 0.96 });
  }

  function launchConfetti(count) {
    if (!confettiRoot) return;
    const colors = ["#f16f57", "#f5bd42", "#2b9688", "#4d9fd0", "#8b6fd1", "#ffd66b"];
    const total = count || 36;
    for (let index = 0; index < total; index += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "%";
      piece.style.background = colors[index % colors.length];
      piece.style.setProperty("--drift", Math.round((Math.random() - 0.5) * 220) + "px");
      piece.style.setProperty("--spin", Math.round(480 + Math.random() * 760) + "deg");
      piece.style.setProperty("--dur", (1.9 + Math.random() * 1.1).toFixed(2) + "s");
      piece.style.setProperty("--delay", (Math.random() * 0.35).toFixed(2) + "s");
      if (index % 3 === 0) {
        piece.style.borderRadius = "50%";
        piece.style.width = "9px";
        piece.style.height = "9px";
      }
      confettiRoot.appendChild(piece);
      window.setTimeout(() => piece.remove(), 3700);
    }
  }

  function speakText(text) {
    if (!("speechSynthesis" in window)) {
      toast("这个浏览器暂时不能朗读，请让家长陪你一起读题。", "读");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      utterance.rate = 0.9;
      utterance.pitch = 1.04;
      utterance.onstart = () => setMusicDucking(true);
      utterance.onend = () => setMusicDucking(false);
      utterance.onerror = () => setMusicDucking(false);
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      toast("朗读暂时没有启动，再点一次试试看。", "读");
    }
  }

  function syncBodyClasses() {
    document.body.classList.toggle("modal-open", modalRoot.children.length > 0);
    document.body.classList.toggle("quiz-open", quizRoot.children.length > 0);
  }

  function openModal(content, options) {
    const opts = options || {};
    if (!modalRoot.children.length) lastFocusedElement = document.activeElement;
    modalRoot.innerHTML =
      '<div class="modal-backdrop" data-modal-backdrop>' +
      '<div class="modal-panel ' +
      (opts.size || "") +
      '" role="dialog" aria-modal="true" aria-label="' +
      escapeHtml(opts.label || "对话框") +
      '">' +
      content +
      "</div></div>";
    activeModal = opts.name || "modal";
    syncBodyClasses();
    window.setTimeout(() => {
      const focusTarget =
        (opts.focus && modalRoot.querySelector(opts.focus)) ||
        modalRoot.querySelector("input:not([type='hidden']), button:not([disabled]), select");
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }, 40);
  }

  function closeModal() {
    if (audioState.voiceKind === "narration") stopVoice();
    modalRoot.innerHTML = "";
    activeModal = null;
    lessonState = null;
    writingCanvas = null;
    writingContext = null;
    syncBodyClasses();
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      try {
        lastFocusedElement.focus({ preventScroll: true });
      } catch (error) {
        // Ignore focus restoration errors.
      }
    }
  }

  function modalShell(title, body, options) {
    const opts = options || {};
    return (
      '<div class="modal-head"><h2>' +
      escapeHtml(title) +
      '</h2><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button></div>' +
      '<div class="modal-body">' +
      body +
      "</div>" +
      (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "")
    );
  }

  // ───────────────────────────── Chrome & navigation ─────────────────────────────

  function updateChrome() {
    ensureDaily();
    const inkCount = document.getElementById("inkCount");
    const streakCount = document.getElementById("streakCount");
    const wrongCount = Object.keys(state.wrong).length;
    if (inkCount) inkCount.textContent = state.currency.ink || 0;
    if (streakCount) streakCount.textContent = getDisplayStreak();
    [document.getElementById("wrongNavBadge"), document.getElementById("wrongNavBadgeMobile")].forEach((badge) => {
      if (!badge) return;
      badge.textContent = wrongCount > 99 ? "99+" : String(wrongCount);
      badge.hidden = wrongCount === 0;
    });
    if (soundToggle) {
      const anyAudio = Boolean(state.settings.sound || state.settings.music);
      soundToggle.classList.toggle("is-muted", !anyAudio);
      soundToggle.setAttribute("aria-label", anyAudio ? "关闭全部声音" : "开启全部声音");
      soundToggle.innerHTML = '<span class="sound-on">' + (anyAudio ? "♪" : "×") + "</span>";
    }
    document.documentElement.style.setProperty("--scarf", state.child.scarf || SCARF_COLORS[0].value);
    document.querySelectorAll('[data-action="nav"]').forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === currentView);
    });
    const parentEntry = document.querySelector(".parent-entry");
    if (parentEntry) parentEntry.classList.toggle("is-active", currentView === "parent");
  }

  function renderApp() {
    ensureDaily();
    updateChrome();
    if (currentView === "map") renderMap();
    else if (currentView === "today") renderToday();
    else if (currentView === "wrong") renderWrong();
    else if (currentView === "pet") renderPet();
    else if (currentView === "parent") renderParent();
    else renderMap();
    syncMusic();
  }

  function navigate(view, options) {
    const opts = options || {};
    if (view === "parent" && !parentUnlocked) {
      openParentGate();
      return;
    }
    currentView = view;
    renderApp();
    if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ───────────────────────────── Map view ─────────────────────────────

  function islandCardHtml(unit, recommendedId) {
    const unitState = state.units[unit.id];
    const unlocked = isUnitUnlocked(unit.id);
    const isCurrent = unlocked && recommendedId === unit.id && unitState.stars.some((stars) => stars === 0);
    const lessons = unit.lessons
      .slice(0, 4)
      .map((lesson) => '<span class="lesson-pill">' + escapeHtml(lesson) + "</span>")
      .join("");
    const stageDots = unitState.stars
      .map(
        (stars, index) =>
          '<span class="stage-dot ' +
          (stars > 0 ? "is-done" : "") +
          '" title="' +
          STAGE_META[index].name +
          "：" +
          stars +
          '星">' +
          (index + 1) +
          "</span>"
      )
      .join("");
    const starIcons = unitState.stars
      .map((stars) => '<span class="star ' + (stars > 0 ? "is-on" : "") + '">★</span>')
      .join("");
    return (
      '<article class="island-card ' +
      (unlocked ? "" : "is-locked") +
      '" style="--c:' +
      unit.color +
      ";--soft:" +
      unit.soft +
      ";--deep:" +
      unit.deep +
      '" data-action="open-unit" data-unit="' +
      unit.id +
      '" role="button" tabindex="0" aria-label="' +
      escapeHtml("第" + unit.no + "岛 " + unit.title + (unlocked ? "，查看关卡" : "，尚未解锁，可预习")) +
      '">' +
      '<span class="island-sun"></span><span class="island-wave"></span>' +
      (isCurrent ? '<span class="island-current-flag">墨墨推荐</span>' : "") +
      '<div class="island-top"><span class="island-no"><b>' +
      pad2(unit.no) +
      "</b>" +
      escapeHtml(unit.theme) +
      '</span><span class="island-crystal ' +
      (unitState.crystal ? "is-lit" : "") +
      '" title="' +
      (unitState.crystal ? "字灵石已点亮" : "完成三关点亮字灵石") +
      '"><span>◆</span></span></div>' +
      '<div class="island-art"><img class="island-scene" src="' +
      unitScenePath(unit) +
      '"' +
      unitSceneStyle(unit) +
      ' alt="' +
      escapeHtml(unit.sceneAlt) +
      '" loading="lazy" decoding="async"><div class="glyph-blob">' +
      escapeHtml(unit.glyph) +
      '</div><div class="island-stages">' +
      stageDots +
      "</div></div>" +
      '<div class="island-body"><div class="island-theme">' +
      escapeHtml(unit.theme) +
      '</div><h3 class="island-title">' +
      escapeHtml(unit.title) +
      '</h3><p class="island-tagline">' +
      escapeHtml(unit.tagline) +
      '</p><div class="island-lessons">' +
      lessons +
      "</div></div>" +
      '<div class="island-foot">' +
      (unlocked
        ? '<span class="island-stars" title="三关共可得 9 颗星">' +
          starIcons +
          '<small class="island-star-total">' +
          totalStars(unit.id) +
          "/9</small></span>"
        : '<span class="island-lock-note">完成上一岛任意一关解锁</span>') +
      '<span class="island-open-btn">' +
      (unlocked ? "上岛看看 →" : "先看秘籍") +
      "</span></div></article>"
    );
  }

  function renderMap() {
    const semester = state.ui.semester === "down" ? "down" : "up";
    const units = UNITS.filter((unit) => unit.sem === semester);
    const recommended = getRecommendedUnit(semester);
    const dailyCount = state.settings.dailyCount || 8;
    const dailyPercent = clamp(Math.round((state.daily.questionCount / dailyCount) * 100), 0, 100);
    const childName = escapeHtml(state.child.name || "小探险家");
    const crystals = crystalCount();
    const heroTitle = state.daily.stageDone
      ? "今天的冒险已经完成，<br>要不要再点亮一颗<em>字灵石</em>？"
      : "嗨，" + childName + "！<br>今天把汉字变成<em>超能力</em>。";
    const heroDesc = state.daily.stageDone
      ? "今日挑战已完成。你可以去错题宝库巩固一下，或者回到岛上继续闯关。每一次认真思考，都在让墨墨长大。"
      : "墨墨已经在岛口等你啦。每天 10 分钟，读一读、连一连、想一想，把课本里的知识变成自己的本领。";
    const cards = units.map((unit) => islandCardHtml(unit, recommended.id)).join("");
    mainEl.innerHTML =
      '<section class="view view-map">' +
      '<div class="hero-card">' +
      '<div class="hero-copy">' +
      '<div class="hero-kicker"><span class="dot"></span>今日推荐 · ' +
      escapeHtml(recommended.title) +
      " · 第 " +
      recommendedStage(recommended.id) +
      " 关</div>" +
      '<h1 class="hero-title">' +
      heroTitle +
      "</h1>" +
      '<p class="hero-desc">' +
      heroDesc +
      "</p>" +
      '<div class="hero-actions">' +
      '<button type="button" class="btn btn-primary btn-arrow" data-action="start-daily">' +
      (state.daily.stageDone ? "再练一遍今日题" : "开始今日挑战") +
      "</button>" +
      '<button type="button" class="btn btn-secondary" data-action="nav" data-view="today">查看今日任务</button>' +
      "</div>" +
      '<div class="hero-stats">' +
      '<span class="hero-stat"><strong>' +
      crystals +
      "/16</strong>字灵石</span>" +
      '<span class="hero-stat"><strong>' +
      getDisplayStreak() +
      "</strong>连续学习天数</span>" +
      '<span class="hero-stat"><strong>' +
      totalCorrectAnswers() +
      "</strong>累计答对</span>" +
      "</div>" +
      "</div>" +
      '<div class="hero-art">' +
      '<div class="hero-postcard" style="--c:' +
      recommended.color +
      ";--deep:" +
      recommended.deep +
      '"><img class="hero-scene" src="' +
      unitScenePath(recommended) +
      '"' +
      unitSceneStyle(recommended) +
      ' alt="' +
      escapeHtml(recommended.sceneAlt) +
      '"><span class="hero-postcard-caption"><b>' +
      escapeHtml(recommended.glyph) +
      "</b>" +
      escapeHtml(recommended.sceneCaption) +
      "</span></div>" +
      '<span class="hero-float-tag tag-one"><b>墨</b>每天进步一点点</span>' +
      '<svg class="hero-mascot mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg>' +
      "</div>" +
      "</div>" +
      '<div class="map-toolbar">' +
      '<div class="semester-tabs" role="tablist" aria-label="选择学期">' +
      '<button type="button" class="semester-tab ' +
      (semester === "up" ? "is-active" : "") +
      '" data-action="switch-semester" data-semester="up" role="tab" aria-selected="' +
      (semester === "up") +
      '">秋日航线 <small>二年级上册</small></button>' +
      '<button type="button" class="semester-tab ' +
      (semester === "down" ? "is-active" : "") +
      '" data-action="switch-semester" data-semester="down" role="tab" aria-selected="' +
      (semester === "down") +
      '">春风航线 <small>二年级下册</small></button>' +
      "</div>" +
      '<span class="map-tip"><span class="tip-mark">i</span>先探秘，再闯关，收集字灵石 · 每岛 14 题</span>' +
      "</div>" +
      '<div class="island-grid">' +
      cards +
      "</div>" +
      '<div class="map-footnote"><span>◆</span><span>题目依据 <b>统编版（人教社出版）二年级语文上下册现行修订版</b> 编写 · 原创题库，不替代课堂教学 · 进度仅保存在本机</span></div>' +
      "</section>";
  }

  // ───────────────────────────── Today view ─────────────────────────────

  function getQuestProgress(id) {
    if (id === "daily") return state.daily.stageDone ? 1 : 0;
    if (id === "correct") return Math.min(8, state.daily.correctCount || 0);
    if (id === "review") return Math.min(2, state.daily.reviewCount || 0);
    return 0;
  }

  function questListHtml() {
    return QUEST_DEFS.map((quest) => {
      const progress = getQuestProgress(quest.id);
      const complete = progress >= quest.goal;
      const claimed = state.daily.claimed.includes(quest.id);
      const progressPercent = clamp(Math.round((progress / quest.goal) * 100), 0, 100);
      return (
        '<div class="quest-item ' +
        (complete ? "is-done" : "") +
        '">' +
        '<span class="quest-check">' +
        (complete ? "✓" : quest.icon) +
        "</span>" +
        '<div class="quest-copy"><strong>' +
        escapeHtml(quest.title) +
        "</strong><small>" +
        escapeHtml(quest.desc) +
        " · 奖励 " +
        quest.ink +
        " 墨晶" +
        (quest.growth ? " + 成长 " + quest.growth : "") +
        "</small>" +
        '<div class="quest-progress"><i style="width:' +
        progressPercent +
        '%"></i></div></div>' +
        '<button type="button" class="claim-btn" data-action="claim-quest" data-quest="' +
        quest.id +
        '" ' +
        (complete && !claimed ? "" : "disabled") +
        ">" +
        (claimed ? "已领取" : complete ? "领取" : progress + "/" + quest.goal) +
        "</button></div>"
      );
    }).join("");
  }

  function renderToday() {
    const dailyCount = state.settings.dailyCount || 8;
    const dailyPercent = clamp(Math.round((state.daily.questionCount / dailyCount) * 100), 0, 100);
    const petInfo = getPetInfo();
    const wrongEntries = getWrongEntries();
    const recommended = getNextIncompleteUnit();
    const dates = lastSevenDates();
    const today = todayString();
    const weekHtml = dates
      .map((date) => {
        const active = Boolean(state.streak.days[date] || (state.activity[date] && state.activity[date].questions > 0));
        return (
          '<div class="day-cell ' +
          (active ? "is-active " : "") +
          (date === today ? "is-today" : "") +
          '"><span class="day-dot">' +
          (active ? "✓" : "·") +
          '</span><span>周' +
          weekdayLabel(date) +
          "</span></div>"
        );
      })
      .join("");
    const thirdCard = wrongEntries.length
      ? '<button type="button" class="warmup-card" data-action="start-wrong-all"><span class="warmup-icon">复</span><span class="warmup-copy"><strong>错题回访</strong><small>' +
        wrongEntries.length +
        " 道错题等你收服，连续答对 2 次就毕业</small></span></button>"
      : '<button type="button" class="warmup-card" data-action="open-unit" data-unit="' +
        recommended.id +
        '"><span class="warmup-icon">' +
        escapeHtml(recommended.glyph) +
        '</span><span class="warmup-copy"><strong>看看本岛秘籍</strong><small>知识点、写字屋和家长辅导卡都在这里</small></span></button>';
    mainEl.innerHTML =
      '<section class="view view-today">' +
      '<div class="eyebrow">今日挑战</div>' +
      '<div class="today-grid">' +
      "<div>" +
      '<div class="mission-card">' +
      '<div class="mission-top">' +
      "<div>" +
      '<span class="mission-label">今日混合冒险 · ' +
      dailyCount +
      " 题</span>" +
      "<h1>" +
      (state.daily.stageDone ? "今日挑战完成啦！" : "墨墨把今天的任务卡交给你") +
      "</h1>" +
      "<p>" +
      (state.daily.stageDone
        ? "可以领取今日任务奖励，也可以再练一遍。错题会自动进入错题宝库，等你在回访时把它们变成本领。"
        : "题目会从当前推荐岛、已解锁的旧岛和错题宝库里挑选，让会的更牢，怕的变少。没有倒计时，慢慢想。") +
      "</p>" +
      "</div>" +
      '<div class="mission-ring" style="--pct:' +
      dailyPercent +
      '%"><div class="mission-ring-content"><strong>' +
      Math.min(state.daily.questionCount, 999) +
      "</strong><small>今日已练</small></div></div>" +
      "</div>" +
      '<div class="mission-actions">' +
      '<button type="button" class="btn btn-primary btn-arrow" data-action="start-daily">' +
      (state.daily.stageDone ? "再练一遍" : "出发闯关") +
      "</button>" +
      '<button type="button" class="btn btn-secondary" data-action="nav" data-view="map">回地图选岛</button>' +
      "</div>" +
      "</div>" +
      '<div class="warmup-grid">' +
      '<button type="button" class="warmup-card" data-action="start-extra" data-type="quick"><span class="warmup-icon">快</span><span class="warmup-copy"><strong>5 题热身</strong><small>从已解锁的岛里抽 5 道基础题</small></span></button>' +
      '<button type="button" class="warmup-card" data-action="start-extra" data-type="weak"><span class="warmup-icon">练</span><span class="warmup-copy"><strong>薄弱点加练</strong><small>哪项能力最弱，就先补哪一项</small></span></button>' +
      thirdCard +
      "</div>" +
      "</div>" +
      '<div class="side-stack">' +
      '<button type="button" class="today-scene-card" data-action="open-unit" data-unit="' +
      recommended.id +
      '"><img src="' +
      unitScenePath(recommended) +
      '"' +
      unitSceneStyle(recommended) +
      ' alt="' +
      escapeHtml(recommended.sceneAlt) +
      '" loading="lazy" decoding="async"><span class="today-scene-copy"><small>今日推荐图景</small><strong>' +
      escapeHtml(recommended.sceneCaption) +
      "</strong><em>查看本岛秘籍 →</em></span></button>" +
      '<div class="paper-card companion-card"><svg class="companion-mini mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg><div class="companion-copy"><strong>墨墨 · Lv.' +
      petInfo.level +
      "</strong><p>" +
      escapeHtml(petInfo.title) +
      "，今天也在等你一起变厉害。</p>" +
      '<button type="button" class="btn btn-secondary btn-small" data-action="nav" data-view="pet">去墨墨小窝</button></div></div>' +
      '<div class="paper-card streak-card"><h3>最近 7 天</h3><div class="streak-week">' +
      weekHtml +
      "</div></div>" +
      "</div>" +
      "</div>" +
      '<div class="section-head"><div><div class="eyebrow">今日任务单</div><h2>完成三件小事，领墨晶</h2><p>任务每天零点刷新，答题和错题回访都会自动计入。</p></div></div>' +
      '<div class="paper-card quest-panel"><div class="quest-list">' +
      questListHtml() +
      "</div></div>" +
      "</section>";
  }

  // ───────────────────────────── Wrong book view ─────────────────────────────

  function renderWrong() {
    const allEntries = getWrongEntries();
    const availableUnits = Array.from(new Set(allEntries.map((entry) => entry.question.unit)));
    if (wrongFilter !== "all" && !availableUnits.includes(wrongFilter)) wrongFilter = "all";
    const entries = getFilteredWrongEntries();
    const filterButtons =
      '<button type="button" class="filter-chip ' +
      (wrongFilter === "all" ? "is-active" : "") +
      '" data-action="filter-wrong" data-unit="all">全部 ' +
      allEntries.length +
      "</button>" +
      availableUnits
        .map((unitId) => {
          const unit = UNIT_BY_ID[unitId];
          const count = allEntries.filter((entry) => entry.question.unit === unitId).length;
          return (
            '<button type="button" class="filter-chip ' +
            (wrongFilter === unitId ? "is-active" : "") +
            '" data-action="filter-wrong" data-unit="' +
            unitId +
            '">' +
            pad2(unit.no) +
            " " +
            escapeHtml(unit.theme) +
            " " +
            count +
            "</button>"
          );
        })
        .join("");
    const cards = entries
      .map((entry) => {
        const question = entry.question;
        const unit = UNIT_BY_ID[question.unit];
        const skill = SKILL_BY_ID[question.skill];
        return (
          '<article class="wrong-card">' +
          '<div class="wrong-top"><span class="tag" style="color:' +
          unit.deep +
          ";background:" +
          unit.soft +
          '">' +
          pad2(unit.no) +
          " " +
          escapeHtml(unit.title) +
          '</span><span class="tag">' +
          escapeHtml(skill.name) +
          '</span><span class="wrong-count">错过 ' +
          (entry.count || 1) +
          " 次 · 已连对 " +
          (entry.correctStreak || 0) +
          "/2</span></div>" +
          '<p class="wrong-prompt">' +
          escapeHtml(question.prompt) +
          "</p>" +
          (question.passage ? '<p class="wrong-passage">' + escapeHtml(question.passage) + "</p>" : "") +
          '<div class="wrong-answer"><b>答案</b><span>' +
          escapeHtml(correctAnswerText(question)) +
          "</span></div>" +
          '<p class="wrong-explain">' +
          escapeHtml(question.explain) +
          "</p>" +
          '<div class="wrong-actions"><button type="button" class="btn btn-secondary btn-small" data-action="start-wrong-single" data-id="' +
          question.id +
          '">单独重练</button></div>' +
          "</article>"
        );
      })
      .join("");
    mainEl.innerHTML =
      '<section class="view view-wrong">' +
      '<div class="paper-card wrong-summary"><div><div class="eyebrow">错题宝库</div><h1>错题不是敌人，<br>是还没收服的小怪兽。</h1><p>每次答错都会自动收藏到这里，并附上答案、解析和墨墨的小提示。同一道题连续答对 2 次，就能从宝库毕业。</p></div>' +
      '<div class="wrong-summary-actions">' +
      (entries.length
        ? '<button type="button" class="btn btn-coral btn-arrow" data-action="start-wrong-all">重练' +
          (wrongFilter === "all" ? "全部错题" : "这一岛错题") +
          "</button>"
        : "") +
      '<button type="button" class="btn btn-secondary" data-action="nav" data-view="map">回地图继续闯关</button>' +
      (entries.length ? "<small>连续答对 2 次自动毕业</small>" : "") +
      "</div></div>" +
      (allEntries.length
        ? '<div class="filter-row">' + filterButtons + "</div>"
        : "") +
      (entries.length
        ? '<div class="wrong-grid">' + cards + "</div>"
        : '<div class="empty-state" style="margin-top:20px"><svg class="empty-mascot mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg><h2>' +
          (allEntries.length ? "这个筛选下没有错题" : "宝库空空的，真厉害！") +
          "</h2><p>" +
          (allEntries.length
            ? "换一个筛选看看，或者回到地图继续冒险。"
            : "继续闯关吧。如果遇到答错的题，墨墨会帮你收在这里，过几天再回来复习。") +
          '</p><button type="button" class="btn btn-primary btn-arrow" data-action="' +
          (allEntries.length ? "filter-wrong" : "nav") +
          '" data-unit="all" data-view="map">' +
          (allEntries.length ? "查看全部错题" : "去冒险地图") +
          "</button></div>") +
      "</section>";
  }

  // ───────────────────────────── Pet view ─────────────────────────────

  function petSpeech() {
    if (state.daily.stageDone) return "今天的冒险完成啦！你认真思考的样子，比满星还闪亮。";
    if (getDisplayStreak() >= 3) return "我们已经连续学习 " + getDisplayStreak() + " 天啦！今天也一起点亮新知识吧。";
    const lines = [
      "你好呀，我是墨墨。答对题我会长大，错题也会被我们收服！",
      "别怕不会，先读题、找关键词，再点开我的小提示。",
      "今天想先去哪座岛？我会一直在你旁边。",
      "慢慢想，不着急。没有倒计时，想清楚再选。"
    ];
    return lines[(new Date().getDate() + getPetInfo().level) % lines.length];
  }

  function renderPet() {
    const petInfo = getPetInfo();
    const fedToday = state.pet.fedDate === todayString();
    const badgesHtml = BADGES.map((badge) => {
      const earned = state.badges.includes(badge.id);
      return (
        '<div class="badge-item ' +
        (earned ? "is-earned" : "") +
        '" style="--badge:' +
        badge.color +
        '"><span class="badge-icon">' +
        escapeHtml(badge.icon) +
        "</span><strong>" +
        escapeHtml(badge.name) +
        "</strong><small>" +
        escapeHtml(badge.desc) +
        "</small></div>"
      );
    }).join("");
    const crystalsHtml = UNITS.map((unit) => {
      const lit = state.units[unit.id].crystal;
      return (
        '<div class="crystal-item ' +
        (lit ? "is-lit" : "") +
        '" style="--c:' +
        unit.color +
        ";--soft:" +
        unit.soft +
        '" title="' +
        escapeHtml(unit.title + (lit ? "：字灵石已点亮" : "：尚未点亮")) +
        '"><span class="crystal-gem"><span>' +
        escapeHtml(unit.glyph) +
        "</span></span><span>" +
        (unit.sem === "up" ? "上" : "下") +
        pad2(unit.no) +
        "</span></div>"
      );
    }).join("");
    const feedLabel = fedToday ? "今天已喂过墨墨" : state.currency.ink < 15 ? "墨晶不足 15" : "喂墨墨 · 15 墨晶";
    mainEl.innerHTML =
      '<section class="view view-pet">' +
      '<div class="pet-layout">' +
      '<div class="pet-stage">' +
      '<div class="pet-bubble">' +
      escapeHtml(petSpeech()) +
      "</div>" +
      '<div class="pet-mascot-wrap"><svg class="pet-mascot mascot-svg" data-action="pat-pet" role="button" tabindex="0" aria-label="摸摸墨墨"><use href="#mascot"></use></svg></div>' +
      '<div class="pet-name-row"><h1>墨墨</h1><span class="level-pill">Lv.' +
      petInfo.level +
      "</span></div>" +
      '<div class="pet-title">' +
      escapeHtml(petInfo.title) +
      " · 陪你闯过 " +
      (state.stats.stagesCompleted || 0) +
      " 关</div>" +
      '<div class="growth-box"><div class="growth-label"><span>成长值 ' +
      petInfo.growth +
      "</span><span>" +
      (petInfo.max ? "已经满级啦" : "下一级 " + petInfo.nextAt + " · " + escapeHtml(petInfo.nextTitle)) +
      '</span></div><div class="growth-bar"><div class="growth-fill" style="width:' +
      petInfo.progress +
      '%"></div></div></div>' +
      '<div class="pet-actions">' +
      '<button type="button" class="btn btn-primary" data-action="feed-pet" ' +
      (fedToday || state.currency.ink < 15 ? "disabled" : "") +
      ">" +
      feedLabel +
      "</button>" +
      '<button type="button" class="btn btn-secondary" data-action="pat-pet">和墨墨击掌</button>' +
      '<button type="button" class="btn btn-secondary" data-action="nav" data-view="map">一起去冒险</button>' +
      "</div>" +
      "</div>" +
      '<div class="pet-side">' +
      '<div class="paper-card pet-panel"><div class="panel-title-row"><h2>成长徽章</h2><small>已获得 ' +
      state.badges.length +
      "/" +
      BADGES.length +
      '</small></div><div class="badge-grid">' +
      badgesHtml +
      "</div></div>" +
      '<div class="paper-card pet-panel"><div class="panel-title-row"><h2>字灵石收藏册</h2><small>已点亮 ' +
      crystalCount() +
      "/16</small></div><div class=\"crystal-grid\">" +
      crystalsHtml +
      "</div></div>" +
      "</div>" +
      "</div>" +
      "</section>";
  }

  // ───────────────────────────── Parent view ─────────────────────────────

  function getWeekSummary() {
    const dates = lastSevenDates();
    const rows = dates.map((date) => {
      const activity = state.activity[date] || { questions: 0, correct: 0, seconds: 0 };
      return {
        date,
        label: "周" + weekdayLabel(date),
        questions: activity.questions || 0,
        correct: activity.correct || 0,
        seconds: activity.seconds || 0
      };
    });
    const questions = rows.reduce((sum, row) => sum + row.questions, 0);
    const correct = rows.reduce((sum, row) => sum + row.correct, 0);
    const seconds = rows.reduce((sum, row) => sum + row.seconds, 0);
    return {
      rows,
      questions,
      correct,
      seconds,
      minutes: Math.round(seconds / 60),
      accuracy: questions ? Math.round((correct / questions) * 100) : 0
    };
  }

  function getParentRecommendations() {
    const rec = getNextIncompleteUnit();
    const stage = recommendedStage(rec.id);
    const recMastery = unitMastery(rec.id);
    const attemptedSkills = SKILLS.map((skill) => Object.assign({ id: skill.id, name: skill.name }, state.skills[skill.id])).filter(
      (skill) => skill.attempts > 0
    );
    attemptedSkills.sort((a, b) => a.score - b.score);
    const weakestSkill = attemptedSkills[0] || null;
    const attemptedUnits = UNITS.map((unit) => Object.assign({ unit }, unitMastery(unit.id))).filter(
      (item) => item.attempted > 0
    );
    attemptedUnits.sort((a, b) => a.percent - b.percent);
    const weakestUnit = attemptedUnits[0] || null;
    const cards = [];
    if (recMastery.attempted < recMastery.total) {
      cards.push({
        icon: "岛",
        color: rec.color,
        title: "今天先攻「" + rec.title + "」第 " + stage + " 关",
        text:
          "这一岛已探索 " +
          recMastery.attempted +
          "/" +
          recMastery.total +
          " 题。先让孩子独立完成，遇到卡住的地方只读题，不急着报答案。"
      });
    } else {
      cards.push({
        icon: "岛",
        color: rec.color,
        title: "「" + rec.title + "」已经全部探索过",
        text: "建议用错题宝库做一次回访，再从“薄弱点加练”里选一组 5 题，检查是否真正掌握。"
      });
    }
    if (weakestSkill) {
      cards.push({
        icon: "练",
        color: weakestSkill.color,
        title: "能力观察：" + weakestSkill.name + "约 " + weakestSkill.score + "%",
        text:
          "已练 " +
          weakestSkill.attempts +
          " 题，答对 " +
          weakestSkill.correct +
          " 题。今天可安排“薄弱点加练”，控制在 5—8 题，避免疲劳刷题。"
      });
    } else {
      cards.push({
        icon: "练",
        color: "#4d9fd0",
        title: "还缺少练习数据",
        text: "先完成一次今日挑战，系统就会按识字、词语、句子、诗文、阅读五个维度生成观察建议。"
      });
    }
    const chatUnit = weakestUnit ? weakestUnit.unit : rec;
    cards.push({
      icon: "聊",
      color: "#d48a25",
      title: "3 分钟亲子聊",
      text: chatUnit.ask + " 让孩子先说，再一起回到课文找证据。"
    });
    return { cards, rec, weakestUnit, weakestSkill };
  }

  function renderParent() {
    const week = getWeekSummary();
    const recs = getParentRecommendations();
    const rec = recs.rec;
    const maxQuestions = Math.max(1, ...week.rows.map((row) => row.questions));
    const overview = [
      { label: "本周答题", value: week.questions, suffix: "题", note: "近 7 天累计", color: "#d8f1ea" },
      {
        label: "本周正确率",
        value: week.questions ? week.accuracy + "%" : "—",
        suffix: "",
        note: week.questions ? "首次答对率" : "完成练习后生成",
        color: "#fff0bf"
      },
      { label: "本周学习时长", value: week.minutes, suffix: "分钟", note: "不含离开页面的时间", color: "#dceffb" },
      { label: "连续学习", value: getDisplayStreak(), suffix: "天", note: "最长 " + (state.streak.best || 0) + " 天", color: "#ffe0d9" }
    ];
    const overviewHtml = overview
      .map(
        (item) =>
          '<div class="overview-card" style="--oc:' +
          item.color +
          '"><small>' +
          item.label +
          "</small><strong>" +
          item.value +
          (item.suffix ? '<span style="font-size:13px;font-family:var(--font-body);margin-left:3px">' + item.suffix + "</span>" : "") +
          "</strong><span>" +
          item.note +
          "</span></div>"
      )
      .join("");
    const skillHtml = SKILLS.map((skill) => {
      const skillState = state.skills[skill.id];
      const hasData = skillState.attempts > 0;
      const score = hasData ? skillState.score : 0;
      return (
        '<div class="skill-row"><span class="skill-name"><i style="--sc:' +
        skill.color +
        '">' +
        skill.short +
        "</i>" +
        skill.name +
        '</span><div class="skill-track"><div class="skill-fill" style="width:' +
        score +
        "%;--sc:" +
        skill.color +
        '"></div></div><span class="skill-value">' +
        (hasData ? score + "%" : "—") +
        '</span></div><div class="skill-desc">' +
        (hasData
          ? "已练 " + skillState.attempts + " 题，答对 " + skillState.correct + " 题 · " + skill.desc
          : "尚未探索 · " + skill.desc) +
        "</div>"
      );
    }).join("");
    const weekChartHtml = week.rows
      .map((row, index) => {
        const height = row.questions ? Math.max(8, Math.round((row.questions / maxQuestions) * 86)) : 5;
        const isToday = index === week.rows.length - 1;
        return (
          '<div class="week-col"><div class="week-bar-wrap"><div class="week-bar ' +
          (isToday ? "is-today" : "") +
          '" style="height:' +
          height +
          '%">' +
          (row.questions ? "<b>" + row.questions + "</b>" : "") +
          "</div></div><span>" +
          row.label +
          "</span></div>"
        );
      })
      .join("");
    const recommendHtml = recs.cards
      .map(
        (card) =>
          '<div class="recommend-card" style="--rc:' +
          card.color +
          '"><span class="recommend-no">' +
          card.icon +
          "</span><div><strong>" +
          escapeHtml(card.title) +
          "</strong><p>" +
          escapeHtml(card.text) +
          "</p></div></div>"
      )
      .join("");
    const unitRows = UNITS.map((unit) => {
      const mastery = unitMastery(unit.id);
      return (
        '<div class="unit-mastery-row" data-action="open-unit" data-unit="' +
        unit.id +
        '" role="button" tabindex="0"><span class="unit-mini-glyph" style="--uc:' +
        unit.color +
        '">' +
        escapeHtml(unit.glyph) +
        '</span><span class="unit-mastery-name">' +
        (unit.sem === "up" ? "上册" : "下册") +
        " " +
        pad2(unit.no) +
        " " +
        escapeHtml(unit.title) +
        "<small>已探索 " +
        mastery.attempted +
        "/" +
        mastery.total +
        " 题 · " +
        totalStars(unit.id) +
        '/9 星</small></span><span class="unit-mastery-track"><i style="width:' +
        mastery.percent +
        "%;--uc:" +
        unit.color +
        '"></i></span><span class="unit-mastery-pct">' +
        (mastery.attempted ? mastery.percent + "%" : "0%") +
        "</span></div>"
      );
    }).join("");
    mainEl.innerHTML =
      '<section class="view view-parent">' +
      '<div class="parent-head"><div><div class="eyebrow">家长中心</div><h1>看懂进度，再陪他走一步</h1><p>不排名、不制造焦虑。这里只告诉您：孩子练了什么、哪里还不稳、下一步怎样陪。</p></div>' +
      '<div class="parent-head-actions"><button type="button" class="btn btn-secondary btn-small" data-action="print-report">打印周报</button><button type="button" class="btn btn-primary btn-small" data-action="nav" data-view="map">返回地图</button></div></div>' +
      '<div class="overview-grid">' +
      overviewHtml +
      "</div>" +
      '<div class="parent-grid">' +
      '<div class="paper-card parent-panel span-7"><h2>五维能力观察</h2><p class="panel-sub">根据最近答题动态估算，不是考试分数；有练习才会逐渐准确。</p><div class="skill-bars">' +
      skillHtml +
      "</div></div>" +
      '<div class="paper-card parent-panel span-5"><h2>最近 7 天练习量</h2><p class="panel-sub">柱顶数字为当天完成题数。每天 8—12 题、10—15 分钟即可。</p><div class="week-chart">' +
      weekChartHtml +
      "</div></div>" +
      '<div class="paper-card parent-panel span-6"><h2>今天怎么陪</h2><p class="panel-sub">按当前进度自动生成，一次只抓一个重点。</p><div class="recommend-list">' +
      recommendHtml +
      "</div></div>" +
      '<div class="paper-card parent-panel span-6"><h2>16 岛掌握度</h2><p class="panel-sub">按最近一次作答统计；点击任意一岛，可直接查看知识点和辅导卡。</p><div class="unit-mastery-list">' +
      unitRows +
      "</div></div>" +
      '<div class="paper-card parent-panel span-12 parent-tip-panel"><div><div class="eyebrow">本阶段辅导卡 · ' +
      escapeHtml(rec.title) +
      "</div><h2>把“不会”变成一次好问题</h2><p>" +
      escapeHtml(rec.parentTip) +
      '</p><div class="ask-line">可以问孩子：' +
      escapeHtml(rec.ask) +
      "</div></div><svg class=\"parent-tip-mascot mascot-svg\" aria-hidden=\"true\"><use href=\"#mascot\"></use></svg></div>" +
      '<div class="paper-card parent-panel span-12"><div class="panel-title-row"><h2>陪玩设置</h2><small>修改后立即生效</small></div><div class="setting-list">' +
      '<div class="setting-row"><div class="setting-copy"><strong>孩子昵称</strong><small>显示在首页问候中，最多 10 个字</small></div><div style="display:flex;gap:7px;align-items:center"><input id="parentNameInput" class="text-input" maxlength="10" value="' +
      escapeHtml(state.child.name || "小探险家") +
      '" aria-label="孩子昵称"><button type="button" class="btn btn-secondary btn-small" data-action="save-child-name">保存</button></div></div>' +
      '<div class="setting-row"><div class="setting-copy"><strong>每日挑战题量</strong><small>6 题约 6 分钟，8 题约 8—10 分钟，10 题约 12 分钟</small></div><select id="dailyCountSelect" class="select-input" aria-label="每日挑战题量"><option value="6" ' +
      (Number(state.settings.dailyCount) === 6 ? "selected" : "") +
      '>6 题</option><option value="8" ' +
      (Number(state.settings.dailyCount) === 8 ? "selected" : "") +
      '>8 题</option><option value="10" ' +
      (Number(state.settings.dailyCount) === 10 ? "selected" : "") +
      '>10 题</option></select></div>' +
      '<div class="setting-row"><div class="setting-copy"><strong>游戏音效与配音</strong><small>答题提示音、通关旋律与墨墨人声配音</small></div><button type="button" class="switch ' +
      (state.settings.sound ? "is-on" : "") +
      '" data-action="toggle-sound" aria-label="切换游戏音效" aria-pressed="' +
      state.settings.sound +
      '"></button></div>' +
      '<div class="setting-row"><div class="setting-copy"><strong>场景背景音乐</strong><small>地图与答题时自动切换轻柔的五声音阶背景音乐，讲解时自动压低音量</small></div><button type="button" class="switch ' +
      (state.settings.music ? "is-on" : "") +
      '" data-action="toggle-music" aria-label="切换场景背景音乐" aria-pressed="' +
      state.settings.music +
      '"></button></div>' +
      '<div class="setting-row"><div class="setting-copy"><strong>背景音乐音量</strong><small>建议保持 18%—26%，让讲解和孩子思考始终清楚</small></div><div class="volume-control"><input id="musicVolumeInput" class="range-input" type="range" min="8" max="40" step="2" value="' +
      (Number(state.settings.musicVolume) || 22) +
      '" aria-label="背景音乐音量"><span id="musicVolumeValue">' +
      (Number(state.settings.musicVolume) || 22) +
      "%</span></div></div>" +
      '<div class="setting-row"><div class="setting-copy"><strong>自由探索全部岛屿</strong><small>默认按顺序解锁；开启后可直接进入任意单元，方便针对性辅导</small></div><button type="button" class="switch ' +
      (state.settings.freeExplore ? "is-on" : "") +
      '" data-action="toggle-free-explore" aria-label="切换自由探索" aria-pressed="' +
      state.settings.freeExplore +
      '"></button></div>' +
      '<div class="setting-row"><div class="setting-copy"><strong>学习记录</strong><small>所有数据只保存在本机浏览器，不会上传网络</small></div><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end"><button type="button" class="btn btn-secondary btn-small" data-action="export-data">导出 JSON</button><button type="button" class="btn btn-secondary btn-small" style="color:var(--danger)" data-action="ask-reset">重置全部进度</button></div></div>' +
      "</div></div>" +
      "</div>" +
      '<div class="parent-footnote">题目为原创练习，依据统编版二年级语文上下册编写，不代表官方教材或考试原题。<br>建议每次陪玩不超过 15 分钟；孩子答错时，先问“你是怎么想的”，再一起看解析。</div>' +
      "</section>";
  }

  // ───────────────────────────── Onboarding ─────────────────────────────

  function openOnboarding() {
    onboardScarf = state.child.scarf || SCARF_COLORS[0].value;
    const swatches = SCARF_COLORS.map(
      (color) =>
        '<button type="button" class="swatch ' +
        (color.value === onboardScarf ? "is-active" : "") +
        '" data-action="choose-scarf" data-color="' +
        color.value +
        '" aria-pressed="' +
        (color.value === onboardScarf) +
        '"><i style="--sw:' +
        color.value +
        '"></i>' +
        color.name +
        "</button>"
    ).join("");
    const content =
      '<div class="onboarding-top"><div><div class="onboarding-kicker">欢迎来到字灵岛</div><h2>嗨，未来的<br>字灵探险家！</h2><p>我是墨墨。接下来，我们会一起闯过 16 座小岛，把二年级语文课本里的知识，变成真正属于你的超能力。</p></div><svg class="onboarding-mascot mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg></div>' +
      '<div class="onboarding-body">' +
      '<label class="field-label" for="onboardName">怎么称呼你？</label>' +
      '<input id="onboardName" class="name-input" maxlength="10" value="' +
      escapeHtml(state.child.name || "小探险家") +
      '" placeholder="比如：小宇、朵朵" autocomplete="off">' +
      '<label class="field-label" style="margin-top:17px">给墨墨选一条围巾</label>' +
      '<div class="swatch-row">' +
      swatches +
      "</div>" +
      '<div class="onboarding-points">' +
      '<div class="onboarding-point"><b>224</b>道原创互动题</div>' +
      '<div class="onboarding-point"><b>16</b>座课本主题岛</div>' +
      '<div class="onboarding-point"><b>0</b>倒计时压力</div>' +
      "</div>" +
      '<div class="onboarding-actions">' +
      '<button type="button" class="link-btn" data-action="skip-onboard">先看看，等会儿再起名</button>' +
      '<button type="button" class="btn btn-coral btn-arrow" data-action="finish-onboard">出发，去字灵岛</button>' +
      "</div></div>";
    openModal(content, {
      size: "modal-wide onboarding-panel",
      label: "欢迎来到字灵岛",
      name: "onboarding",
      focus: "#onboardName"
    });
    document.documentElement.style.setProperty("--scarf", onboardScarf);
  }

  function chooseScarf(color) {
    if (!SCARF_COLORS.some((item) => item.value === color)) return;
    onboardScarf = color;
    document.documentElement.style.setProperty("--scarf", color);
    modalRoot.querySelectorAll(".swatch").forEach((button) => {
      const active = button.dataset.color === color;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    playSound("click");
  }

  function finishOnboarding(skip) {
    const input = document.getElementById("onboardName");
    const enteredName = input ? input.value.trim().slice(0, 10) : "";
    state.child.name = skip ? state.child.name || "小探险家" : enteredName || "小探险家";
    state.child.scarf = onboardScarf;
    state.onboarded = true;
    const newBadges = checkBadges();
    saveState();
    closeModal();
    updateChrome();
    renderApp();
    playSound("win");
    launchConfetti(24);
    showNewBadgeToasts(newBadges);
    toast("欢迎登岛，" + state.child.name + "！墨墨已经准备好啦。", "墨");
    window.setTimeout(() => {
      if (!modalRoot.children.length && currentView === "map") playMascotVoice("welcome");
    }, 650);
  }

  // ───────────────────────────── Parent gate & actions ─────────────────────────────

  function openParentGate() {
    const a = 12 + Math.floor(Math.random() * 12);
    const b = 3 + Math.floor(Math.random() * 4);
    const c = 5 + Math.floor(Math.random() * 15);
    gateAnswer = a * b - c;
    const content =
      '<div class="gate-card">' +
      '<div class="gate-seal">家</div>' +
      "<h2>家长验证</h2>" +
      "<p>为了不让孩子误触设置，请家长完成这道小题。</p>" +
      '<div class="gate-question">' +
      a +
      " × " +
      b +
      " − " +
      c +
      " = ？</div>" +
      '<input id="gateInput" class="gate-input" type="number" inputmode="numeric" autocomplete="off" placeholder="输入答案" aria-label="家长验证答案">' +
      '<div class="gate-error" id="gateError" aria-live="polite"></div>' +
      '<div class="gate-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="button" class="btn btn-primary" data-action="verify-gate">进入家长中心</button></div>' +
      "</div>";
    openModal(content, { size: "modal-small", label: "家长验证", name: "gate", focus: "#gateInput" });
  }

  function verifyParentGate() {
    const input = document.getElementById("gateInput");
    const error = document.getElementById("gateError");
    if (!input || !error) return;
    const raw = input.value.trim();
    if (!raw) {
      error.textContent = "请先输入计算结果。";
      input.focus();
      return;
    }
    if (Number(raw) !== gateAnswer) {
      error.textContent = "答案还不对，再算一遍试试。";
      input.select();
      playSound("wrong");
      return;
    }
    closeModal();
    parentUnlocked = true;
    playSound("correct");
    navigate("parent");
    toast("已进入家长中心。", "家");
  }

  function saveChildName() {
    const input = document.getElementById("parentNameInput");
    if (!input) return;
    const name = input.value.trim().slice(0, 10);
    if (!name) {
      toast("昵称不能是空的，可以填“小探险家”。", "名");
      input.focus();
      return;
    }
    state.child.name = name;
    saveState();
    updateChrome();
    renderApp();
    toast("昵称已保存：" + name, "名");
  }

  function toggleMasterAudio() {
    const next = !(state.settings.sound || state.settings.music);
    state.settings.sound = next;
    state.settings.music = next;
    saveState();
    if (next) {
      unlockAudio();
      playSound("click");
      syncMusic();
    } else {
      stopVoice();
      syncMusic();
    }
    updateChrome();
    if (currentView === "parent") renderApp();
    toast(next ? "全部声音已开启。" : "全部声音已关闭。", "♪");
  }

  function toggleSound() {
    state.settings.sound = !state.settings.sound;
    saveState();
    if (!state.settings.sound) {
      stopVoice();
    } else {
      unlockAudio();
      playSound("click");
    }
    updateChrome();
    syncMusic();
    if (currentView === "parent") renderApp();
    toast(state.settings.sound ? "音效与配音已开启。" : "音效与配音已关闭。", "♪");
  }

  function toggleMusic() {
    state.settings.music = !state.settings.music;
    saveState();
    if (state.settings.music) unlockAudio();
    syncMusic();
    updateChrome();
    if (currentView === "parent") renderApp();
    toast(state.settings.music ? "场景背景音乐已开启。" : "场景背景音乐已关闭。", "乐");
  }

  function toggleFreeExplore() {
    state.settings.freeExplore = !state.settings.freeExplore;
    saveState();
    renderApp();
    playSound("click");
    toast(
      state.settings.freeExplore
        ? "已开启自由探索，所有岛屿都可以直接进入。"
        : "已恢复顺序解锁：完成上一岛任意一关，下一岛就会开放。",
      "岛"
    );
  }

  function exportLearningData() {
    const exportObject = {
      app: "字灵岛 · 二年级语文大冒险",
      exportedAt: new Date().toISOString(),
      note: "学习记录仅包含本机浏览器中的答题进度与设置。",
      state: state
    };
    const blob = new Blob([JSON.stringify(exportObject, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "字灵岛学习记录-" + todayString() + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("学习记录已导出为 JSON 文件。", "存");
  }

  function askResetProgress() {
    const content = modalShell(
      "重置全部进度？",
      '<div style="display:grid;grid-template-columns:96px minmax(0,1fr);gap:16px;align-items:center"><svg class="mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg><div><p style="margin:0 0 8px;font-size:15px;font-weight:850">这会清空昵称、星星、字灵石、错题、墨晶和全部学习记录。</p><p style="margin:0;color:var(--muted);font-size:12px;line-height:1.7">适合换一个孩子重新开始，或想把游戏完全恢复初始状态。此操作无法撤销。</p></div></div>',
      {
        footer:
          '<button type="button" class="btn btn-secondary" data-action="close-modal">先不重置</button><button type="button" class="btn btn-coral" data-action="confirm-reset">确认全部清空</button>'
      }
    );
    openModal(content, { size: "modal-small", label: "重置全部进度", name: "reset" });
  }

  function confirmResetProgress() {
    state = createDefaultState();
    parentUnlocked = false;
    currentView = "map";
    wrongFilter = "all";
    onboardScarf = state.child.scarf;
    closeModal();
    saveState();
    updateChrome();
    renderApp();
    toast("学习记录已清空，重新开始新的冒险吧。", "新");
    window.setTimeout(openOnboarding, 250);
  }

  // ───────────────────────────── Unit guide & writing ─────────────────────────────

  function openUnitModal(unitId) {
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return;
    const unitState = state.units[unitId];
    const unlocked = isUnitUnlocked(unitId);
    const focusItems = unit.focus.map((item) => "<li>" + escapeHtml(item) + "</li>").join("");
    const stageRows = STAGE_META.map((meta, index) => {
      const stars = unitState.stars[index];
      const starHtml = [0, 1, 2]
        .map((star) => '<span class="' + (star < stars ? "is-on" : "") + '">★</span>')
        .join("");
      const button = unlocked
        ? '<button type="button" class="btn btn-primary btn-small" data-action="start-stage" data-unit="' +
          unit.id +
          '" data-stage="' +
          (index + 1) +
          '">' +
          (stars > 0 ? "再练" : "开始") +
          "</button>"
        : '<button type="button" class="btn btn-secondary btn-small" disabled>未解锁</button>';
      return (
        '<div class="stage-row"><span class="stage-index">' +
        meta.glyph +
        '</span><div class="stage-info"><strong>' +
        meta.name +
        "</strong><small>" +
        meta.desc +
        (stars > 0 ? " · 最好成绩 " + unitState.best[index] + "%" : "") +
        '</small></div><span class="stage-stars" aria-label="' +
        stars +
        '颗星">' +
        starHtml +
        "</span>" +
        button +
        "</div>"
      );
    }).join("");
    const keyChars = unit.keyChars
      .map(
        (item) =>
          '<button type="button" class="key-char" data-action="open-writing" data-unit="' +
          unit.id +
          '" data-char="' +
          item.c +
          '"><span class="char-tile">' +
          escapeHtml(item.c) +
          '</span><span class="key-char-copy"><strong>' +
          escapeHtml(item.p) +
          "</strong><small>" +
          escapeHtml(item.w) +
          " · 去写字</small></span></button>"
      )
      .join("");
    const lockedNote = unlocked
      ? ""
      : '<div class="result-unlock" style="margin:14px 0 0"><b>锁</b><span><strong>这座岛还没有开放。</strong>先完成上一岛任意一关就能解锁；家长也可以在「家长中心 → 陪玩设置」里开启「自由探索全部岛屿」。</span></div>';
    const lesson = LESSONS[unit.id];
    const lessonDone = Boolean(state.units[unit.id].lessonDone);
    const lessonLaunch = lesson
      ? '<div class="lesson-launch-card" style="--c:' +
        unit.color +
        ";--soft:" +
        unit.soft +
        ";--deep:" +
        unit.deep +
        '"><span class="lesson-launch-icon">讲</span><div class="lesson-launch-copy"><strong>先探秘，再闯关</strong><p>看场景 · 学知识 · 连关联 · 动脑挑战，约 3 分钟</p></div><button type="button" class="btn ' +
        (lessonDone ? "btn-secondary" : "btn-coral") +
        ' btn-small" data-action="start-lesson" data-unit="' +
        unit.id +
        '">' +
        (lessonDone ? "✓ 再探秘" : "开始探秘 →") +
        "</button></div>"
      : "";
    const body =
      '<div class="prep-scene"><img src="' +
      unitScenePath(unit) +
      '"' +
      unitSceneStyle(unit) +
      ' alt="' +
      escapeHtml(unit.sceneAlt) +
      '"><button type="button" class="scene-audio-btn" data-action="play-narration" data-unit="' +
      unit.id +
      '" aria-label="听墨墨讲解这幅图" aria-pressed="false"><span class="audio-icon">▶</span><span class="audio-label">听讲解</span></button><div class="prep-scene-caption"><span>原创情境图</span><strong>' +
      escapeHtml(unit.sceneCaption) +
      "</strong></div></div>" +
      '<div class="prep-hero" style="--c:' +
      unit.color +
      ";--soft:" +
      unit.soft +
      ";--deep:" +
      unit.deep +
      '"><div class="prep-glyph">' +
      escapeHtml(unit.glyph) +
      '</div><div class="prep-hero-copy"><div class="prep-theme">第 ' +
      pad2(unit.no) +
      " 岛 · " +
      escapeHtml(unit.theme) +
      " · " +
      (unit.sem === "up" ? "二年级上册" : "二年级下册") +
      "</div><h2>" +
      escapeHtml(unit.title) +
      "</h2><p>" +
      escapeHtml(unit.tagline) +
      '</p><div class="prep-lessons">' +
      unit.lessons.map((lesson) => "<span>" + escapeHtml(lesson) + "</span>").join("") +
      "</div></div></div>" +
      lockedNote +
      lessonLaunch +
      '<div class="prep-section" style="--c:' +
      unit.color +
      '"><div class="prep-section-title">本岛知识点<small>先把地图装进脑袋</small></div><ul class="focus-list">' +
      focusItems +
      "</ul></div>" +
      '<div class="prep-section" style="--c:' +
      unit.color +
      '"><div class="prep-section-title">三关闯关<small>每关可反复练，取最好成绩</small></div><div class="stage-list">' +
      stageRows +
      "</div></div>" +
      '<div class="prep-section" style="--c:' +
      unit.color +
      '"><div class="prep-section-title">米字格写字屋<small>点击生字，练一遍再自评</small></div><div class="key-char-list">' +
      keyChars +
      "</div></div>" +
      '<div class="parent-tip-card"><span class="tip-icon">家</span><div><strong>给家长的一句辅导提示</strong><p>' +
      escapeHtml(unit.parentTip) +
      '</p><div class="ask">可以这样问孩子：' +
      escapeHtml(unit.ask) +
      "</div></div></div>";
    openModal(modalShell("第 " + unit.no + " 岛 · 本岛秘籍", body), {
      size: "modal-xl",
      label: unit.title + " 本岛秘籍",
      name: "unit",
      focus: ".modal-close"
    });
    playSound("open");
  }

  // ───────────────────────────── Knowledge lesson ─────────────────────────────

  function createLessonState(unitId) {
    const lesson = LESSONS[unitId];
    const stateObj = {
      unitId,
      step: 0,
      visitedSteps: new Set([0]),
      found: new Set(),
      selectedHotspot: null,
      viewedCards: new Set([0]),
      currentCard: 0,
      viewedRelated: new Set(),
      selectedRelated: null,
      taskSelected: [],
      taskPicked: [],
      taskResult: null,
      taskAttempts: 0,
      taskShuffled: null
    };
    if (lesson && lesson.task && lesson.task.type === "order") {
      const shuffled = seededShuffle(
        lesson.task.tokens.map((text, original) => ({ text, original })),
        "lesson|" + unitId
      );
      if (shuffled.every((token, index) => token.original === index)) shuffled.push(shuffled.shift());
      stateObj.taskShuffled = shuffled;
    }
    return stateObj;
  }

  function openLessonModal(unitId) {
    if (!LESSONS[unitId]) return;
    if (!modalRoot.children.length) lastFocusedElement = document.activeElement;
    lessonState = createLessonState(unitId);
    activeModal = "lesson";
    drawLessonModal();
    syncBodyClasses();
    playSound("open");
  }

  function lessonCanContinue() {
    if (!lessonState) return false;
    const lesson = LESSONS[lessonState.unitId];
    if (!lesson) return false;
    if (lessonState.step === 0) return true;
    if (lessonState.step === 1) return lessonState.viewedCards.size >= lesson.cards.length;
    if (lessonState.step === 2) return lessonState.viewedRelated.size >= lesson.related.length;
    return lessonState.taskResult === "correct";
  }

  function lessonFooterHtml() {
    const step = lessonState.step;
    const lesson = LESSONS[lessonState.unitId];
    let hint = "";
    if (step === 0) {
      hint =
        lessonState.found.size >= lesson.hotspots.length
          ? "线索全部找到了，点下一步学知识"
          : "点亮点图中的数字线索，看看画面里藏着什么知识";
    }
    else if (step === 1) hint = "已学习 " + lessonState.viewedCards.size + " / " + lesson.cards.length + " 个知识点";
    else if (step === 2) hint = "已连接 " + lessonState.viewedRelated.size + " / " + lesson.related.length + " 个关联知识";
    else hint = lessonState.taskResult === "correct" ? "太棒了，完成探秘！" : "先完成动脑挑战，再继续闯关";
    const nextButton =
      step < LESSON_STEPS.length - 1
        ? '<button type="button" class="btn btn-primary btn-arrow" data-action="lesson-next" ' +
          (lessonCanContinue() ? "" : "disabled") +
          ">下一步</button>"
        : '<button type="button" class="btn btn-coral btn-arrow" data-action="finish-lesson" ' +
          (lessonCanContinue() ? "" : "disabled") +
          ">完成探秘，去闯关</button>";
    return (
      '<div class="lesson-foot"><button type="button" class="btn btn-ghost btn-small" data-action="lesson-prev" ' +
      (step === 0 ? "disabled" : "") +
      '>上一步</button><span class="lesson-foot-hint">' +
      hint +
      "</span>" +
      nextButton +
      "</div>"
    );
  }

  function lessonSceneHtml(lesson, unit) {
    const hotspots = lesson.hotspots
      .map((hotspot, index) => {
        const found = lessonState.found.has(index);
        const active = lessonState.selectedHotspot === index;
        return (
          '<button type="button" class="hotspot-dot ' +
          (found ? "is-found " : "") +
          (active ? "is-active" : "") +
          '" style="left:' +
          hotspot.x +
          "%;top:" +
          hotspot.y +
          '%" data-action="lesson-hotspot" data-index="' +
          index +
          '" aria-label="观察线索' +
          (index + 1) +
          "：" +
          escapeHtml(hotspot.label) +
          '"><span>' +
          (found ? "✓" : index + 1) +
          "</span></button>"
        );
      })
      .join("");
    const selected =
      lessonState.selectedHotspot == null ? null : lesson.hotspots[lessonState.selectedHotspot];
    const discovery = selected
      ? '<span class="discovery-tag">观察发现 ' +
        (lessonState.selectedHotspot + 1) +
        "</span><strong>" +
        escapeHtml(selected.label) +
        "</strong><p>" +
        escapeHtml(selected.text) +
        "</p>"
      : '<span class="discovery-tag">小小观察员</span><strong>先来点亮画面里的线索</strong><p>点击图中发光的数字圆点，看看小蝌蚪、树朋友或故事场景里藏着什么知识。</p>';
    return (
      '<div class="lesson-step-intro"><span class="lesson-step-badge">第 1 步 · 看</span><h3>先观察画面，再提出问题</h3><p>插图不是装饰，它和课文里的时间、地点、人物、动作一一对应。</p></div>' +
      '<div class="lesson-scene-stage"><img src="' +
      unitScenePath(unit) +
      '"' +
      unitSceneStyle(unit) +
      ' alt="' +
      escapeHtml(unit.sceneAlt) +
      '"><button type="button" class="scene-audio-btn" data-action="play-narration" data-unit="' +
      unit.id +
      '" aria-label="听墨墨讲解这幅图" aria-pressed="false"><span class="audio-icon">▶</span><span class="audio-label">听讲解</span></button>' +
      hotspots +
      '</div><div class="lesson-discovery">' +
      discovery +
      '</div><p class="lesson-progress-note">已发现 ' +
      lessonState.found.size +
      " / " +
      lesson.hotspots.length +
      " 条线索 · 全部找到会更容易理解下面的知识</p>"
    );
  }

  function lessonCardsHtml(lesson) {
    const current = lesson.cards[lessonState.currentCard] || lesson.cards[0];
    const tabs = lesson.cards
      .map(
        (card, index) =>
          '<button type="button" class="lesson-card-tab ' +
          (index === lessonState.currentCard ? "is-active " : "") +
          (lessonState.viewedCards.has(index) ? "is-viewed" : "") +
          '" data-action="lesson-card" data-index="' +
          index +
          '"><span>' +
          escapeHtml(card.icon) +
          "</span><b>" +
          escapeHtml(card.title) +
          "</b></button>"
      )
      .join("");
    return (
      '<div class="lesson-step-intro"><span class="lesson-step-badge">第 2 步 · 讲</span><h3>把知识讲清楚，再记牢</h3><p>每个知识点都有“课文例子”和“记忆小锦囊”，先理解，再记忆。</p></div>' +
      '<div class="lesson-card-tabs">' +
      tabs +
      '</div><article class="lesson-knowledge-card"><div class="lesson-card-icon">' +
      escapeHtml(current.icon) +
      '</div><div class="lesson-knowledge-copy"><h3>' +
      escapeHtml(current.title) +
      "</h3><p>" +
      escapeHtml(current.body) +
      '</p><div class="lesson-example"><b>课文里的例子</b><span>' +
      escapeHtml(current.example) +
      '</span></div><div class="lesson-memory"><b>记忆小锦囊</b><span>' +
      escapeHtml(current.memory) +
      "</span></div></div></article>" +
      '<p class="lesson-progress-note">已学习 ' +
      lessonState.viewedCards.size +
      " / " +
      lesson.cards.length +
      " 个知识点 · 点一点上方标签切换</p>"
    );
  }

  function lessonRelatedHtml(lesson, unit) {
    const nodes = lesson.related
      .map(
        (item, index) =>
          '<button type="button" class="mind-node ' +
          (lessonState.selectedRelated === index ? "is-active " : "") +
          (lessonState.viewedRelated.has(index) ? "is-viewed" : "") +
          '" data-action="lesson-related" data-index="' +
          index +
          '"><span class="mind-node-tag">' +
          escapeHtml(item.tag) +
          "</span><strong>" +
          escapeHtml(item.title) +
          "</strong></button>"
      )
      .join("");
    const selected =
      lessonState.selectedRelated == null ? null : lesson.related[lessonState.selectedRelated];
    const detail = selected
      ? '<span class="related-detail-tag">' +
        escapeHtml(selected.tag) +
        "</span><strong>" +
        escapeHtml(selected.title) +
        "</strong><p>" +
        escapeHtml(selected.text) +
        "</p>"
      : '<span class="related-detail-tag">知识连线</span><strong>把新知识接到已经会的内容上</strong><p>点击四周的知识卡片，看看这座岛和课文、科学、生活之间有什么联系。</p>';
    return (
      '<div class="lesson-step-intro"><span class="lesson-step-badge">第 3 步 · 联</span><h3>把知识连成一张网</h3><p>会背一个知识点不够，能把它和别的课文、生活现象联系起来，才算真正学会。</p></div>' +
      '<div class="lesson-mindmap"><div class="mind-center"><span>' +
      escapeHtml(unit.glyph) +
      "</span><strong>" +
      escapeHtml(lesson.title) +
      "</strong><small>" +
      escapeHtml(unit.theme) +
      '</small></div><div class="mind-nodes">' +
      nodes +
      '</div></div><div class="lesson-discovery lesson-related-detail">' +
      detail +
      '</div><p class="lesson-progress-note">已连接 ' +
      lessonState.viewedRelated.size +
      " / " +
      lesson.related.length +
      " 个关联知识</p>"
    );
  }

  function lessonTaskFeedbackHtml(task) {
    if (!lessonState.taskResult) return "";
    const ok = lessonState.taskResult === "correct";
    return (
      '<div class="lesson-task-feedback ' +
      (ok ? "is-correct" : "is-wrong") +
      '"><strong>' +
      (ok ? "思路正确！" : "再想一想") +
      "</strong><p>" +
      escapeHtml(ok ? task.explain : task.hint) +
      "</p></div>"
    );
  }

  function lessonTaskHtml(lesson) {
    const task = lesson.task;
    const done = lessonState.taskResult === "correct";
    if (task.type === "pick") {
      const options = task.options
        .map((option, index) => {
          const selected = lessonState.taskSelected.includes(index);
          return (
            '<button type="button" class="lesson-task-option ' +
            (selected ? "is-selected " : "") +
            (done && task.answer.includes(index) ? "is-correct" : "") +
            '" data-action="lesson-task-option" data-index="' +
            index +
            '" ' +
            (done ? "disabled" : "") +
            '><span class="task-option-mark">' +
            (selected ? "✓" : "") +
            "</span><span>" +
            escapeHtml(option) +
            "</span></button>"
          );
        })
        .join("");
      return (
        '<div class="lesson-step-intro"><span class="lesson-step-badge">第 4 步 · 思</span><h3>动脑挑战：用证据说明想法</h3><p>这次不只选一个答案，要找出最合适的 ' +
        task.answer.length +
        " 项，并说出为什么。</p></div>" +
        '<div class="lesson-task-prompt">' +
        escapeHtml(task.prompt) +
        '</div><div class="lesson-task-options">' +
        options +
        '</div><div class="lesson-task-actions"><button type="button" class="btn btn-primary btn-small" data-action="lesson-task-submit" ' +
        (lessonState.taskSelected.length === task.answer.length && !done ? "" : "disabled") +
        ">检查我的发现</button></div>" +
        lessonTaskFeedbackHtml(task)
      );
    }
    const picked = lessonState.taskPicked;
    const slotCount = task.tokens.length;
    let slots = "";
    for (let index = 0; index < slotCount; index += 1) {
      if (picked[index] !== undefined) {
        let stateClass = "";
        if (lessonState.taskResult === "correct") stateClass = "is-correct";
        else if (lessonState.taskResult === "wrong") stateClass = "is-wrong";
        slots +=
          '<button type="button" class="order-slot is-filled ' +
          stateClass +
          '" data-action="lesson-task-remove" data-slot="' +
          index +
          '" ' +
          (done ? "disabled" : "") +
          ">" +
          escapeHtml(task.tokens[picked[index]]) +
          "</button>";
      } else {
        slots += '<span class="order-slot is-placeholder">…</span>';
      }
    }
    const tokens = lessonState.taskShuffled
      .map((token) => {
        const used = picked.includes(token.original);
        return (
          '<button type="button" class="token-btn ' +
          (used ? "is-used" : "") +
          '" data-action="lesson-task-pick" data-orig="' +
          token.original +
          '" ' +
          (used || done ? "disabled" : "") +
          ">" +
          escapeHtml(token.text) +
          "</button>"
        );
      })
      .join("");
    return (
      '<div class="lesson-step-intro"><span class="lesson-step-badge">第 4 步 · 思</span><h3>动脑挑战：把顺序想清楚</h3><p>先找起点，再找变化，最后检查前后是否连得起来。</p></div>' +
      '<div class="lesson-task-prompt">' +
      escapeHtml(task.prompt) +
      '</div><div class="order-area"><div class="order-slots">' +
      slots +
      '</div><div class="token-bank">' +
      tokens +
      '</div><div class="order-actions"><button type="button" class="btn btn-ghost btn-small" data-action="lesson-task-reset" ' +
      (done || picked.length === 0 ? "disabled" : "") +
      '>重新排列</button><button type="button" class="btn btn-primary btn-small" data-action="lesson-task-submit" ' +
      (picked.length < slotCount || done ? "disabled" : "") +
      ">检查我的思路</button></div></div>" +
      lessonTaskFeedbackHtml(task)
    );
  }

  function drawLessonModal() {
    if (!lessonState) return;
    const lesson = LESSONS[lessonState.unitId];
    const unit = UNIT_BY_ID[lessonState.unitId];
    if (!lesson || !unit) return;
    const stepMeta = LESSON_STEPS[lessonState.step];
    const steps = LESSON_STEPS.map((step, index) => {
      const reachable = index <= lessonState.step || lessonState.visitedSteps.has(index);
      const done = lessonState.visitedSteps.has(index) && index !== lessonState.step;
      return (
        '<button type="button" class="lesson-step-pill ' +
        (index === lessonState.step ? "is-active " : "") +
        (done ? "is-done " : "") +
        '" data-action="lesson-step" data-step="' +
        index +
        '" ' +
        (reachable ? "" : "disabled") +
        '><span>' +
        (done ? "✓" : step.glyph) +
        "</span><b>" +
        step.name +
        "</b></button>"
      );
    }).join("");
    let content = "";
    if (lessonState.step === 0) content = lessonSceneHtml(lesson, unit);
    else if (lessonState.step === 1) content = lessonCardsHtml(lesson);
    else if (lessonState.step === 2) content = lessonRelatedHtml(lesson, unit);
    else content = lessonTaskHtml(lesson);
    modalRoot.innerHTML =
      '<div class="modal-backdrop" data-modal-backdrop><div class="modal-panel modal-xl lesson-panel" role="dialog" aria-modal="true" aria-label="' +
      escapeHtml(unit.title + " 知识探秘课") +
      '"><div class="lesson-head"><div class="lesson-head-copy"><span class="lesson-kicker">知识探秘课 · ' +
      escapeHtml(unit.theme) +
      " · " +
      (unit.sem === "up" ? "二年级上册" : "二年级下册") +
      "</span><h2>" +
      escapeHtml(unit.title) +
      " · " +
      escapeHtml(lesson.title) +
      "</h2><p>" +
      escapeHtml(lesson.intro) +
      '</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button></div>' +
      '<div class="lesson-steps">' +
      steps +
      '</div><div class="lesson-body" data-lesson-step="' +
      stepMeta.key +
      '">' +
      content +
      "</div>" +
      lessonFooterHtml() +
      "</div></div>";
    syncBodyClasses();
    updateAudioButtons();
  }

  function changeLessonStep(nextStep) {
    if (!lessonState) return;
    const step = clamp(nextStep, 0, LESSON_STEPS.length - 1);
    if (step === lessonState.step) return;
    if (audioState.voiceKind === "narration") stopVoice();
    lessonState.step = step;
    lessonState.visitedSteps.add(step);
    playSound("click");
    drawLessonModal();
  }

  function lessonHotspot(index) {
    if (!lessonState) return;
    const lesson = LESSONS[lessonState.unitId];
    if (!lesson || !lesson.hotspots[index]) return;
    lessonState.found.add(index);
    lessonState.selectedHotspot = index;
    playSound("pop");
    drawLessonModal();
    window.requestAnimationFrame(() => {
      const detail = modalRoot.querySelector(".lesson-discovery");
      if (detail) detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  function lessonCard(index) {
    if (!lessonState) return;
    const lesson = LESSONS[lessonState.unitId];
    if (!lesson || !lesson.cards[index]) return;
    lessonState.currentCard = index;
    lessonState.viewedCards.add(index);
    playSound("click");
    drawLessonModal();
  }

  function lessonRelated(index) {
    if (!lessonState) return;
    const lesson = LESSONS[lessonState.unitId];
    if (!lesson || !lesson.related[index]) return;
    lessonState.selectedRelated = index;
    lessonState.viewedRelated.add(index);
    playSound("pop");
    drawLessonModal();
    window.requestAnimationFrame(() => {
      const detail = modalRoot.querySelector(".lesson-related-detail");
      if (detail) detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  function lessonTaskOption(index) {
    if (!lessonState || lessonState.taskResult === "correct") return;
    const task = LESSONS[lessonState.unitId].task;
    if (task.type !== "pick" || !task.options[index]) return;
    const selected = lessonState.taskSelected;
    if (selected.includes(index)) {
      lessonState.taskSelected = selected.filter((item) => item !== index);
    } else {
      if (selected.length >= task.answer.length) {
        toast("最多选 " + task.answer.length + " 项，先取消一项再选。", "思");
        return;
      }
      lessonState.taskSelected = selected.concat(index);
    }
    lessonState.taskResult = null;
    playSound("click");
    drawLessonModal();
  }

  function lessonTaskPick(original) {
    if (!lessonState || lessonState.taskResult === "correct") return;
    const task = LESSONS[lessonState.unitId].task;
    if (task.type !== "order" || lessonState.taskPicked.includes(original)) return;
    lessonState.taskPicked.push(original);
    lessonState.taskResult = null;
    playSound("pop");
    drawLessonModal();
  }

  function lessonTaskRemove(slotIndex) {
    if (!lessonState || lessonState.taskResult === "correct") return;
    lessonState.taskPicked.splice(slotIndex, 1);
    lessonState.taskResult = null;
    playSound("click");
    drawLessonModal();
  }

  function lessonTaskReset() {
    if (!lessonState || lessonState.taskResult === "correct") return;
    lessonState.taskPicked = [];
    lessonState.taskSelected = [];
    lessonState.taskResult = null;
    playSound("click");
    drawLessonModal();
  }

  function lessonTaskSubmit() {
    if (!lessonState || lessonState.taskResult === "correct") return;
    const task = LESSONS[lessonState.unitId].task;
    let correct = false;
    if (task.type === "pick") {
      if (lessonState.taskSelected.length !== task.answer.length) return;
      const selected = lessonState.taskSelected.slice().sort((a, b) => a - b);
      const answer = task.answer.slice().sort((a, b) => a - b);
      correct = selected.every((value, index) => value === answer[index]);
    } else {
      if (lessonState.taskPicked.length !== task.tokens.length) return;
      correct = lessonState.taskPicked.every((original, index) => original === index);
    }
    lessonState.taskAttempts += 1;
    lessonState.taskResult = correct ? "correct" : "wrong";
    playSound(correct ? "correct" : "wrong");
    drawLessonModal();
    if (correct) {
      window.setTimeout(() => {
        if (lessonState && lessonState.taskResult === "correct") playMascotVoice("correct_1");
      }, 260);
    }
  }

  function finishLesson() {
    if (!lessonState || lessonState.taskResult !== "correct") return;
    const unitId = lessonState.unitId;
    const wasDone = Boolean(state.units[unitId].lessonDone);
    state.units[unitId].lessonDone = true;
    if (!wasDone) {
      state.currency.ink = (state.currency.ink || 0) + 8;
      state.pet.growth = (state.pet.growth || 0) + 6;
      ensureActivity(todayString()).ink = (ensureActivity(todayString()).ink || 0) + 8;
      touchStreak();
    }
    const newBadges = checkBadges();
    saveState();
    closeModal();
    updateChrome();
    renderApp();
    playSound("reward");
    if (!wasDone) launchConfetti(28);
    showNewBadgeToasts(newBadges);
    toast(wasDone ? "探秘复习完成！可以继续闯关了。" : "探秘完成！获得 8 墨晶，墨墨成长 +6。", "讲");
    window.setTimeout(() => {
      if (!modalRoot.children.length) openUnitModal(unitId);
    }, 420);
  }

  function openWritingModal(unitId, charValue) {
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return;
    const charInfo = unit.keyChars.find((item) => item.c === charValue);
    if (!charInfo) return;
    const practiced = state.units[unitId].practiced.includes(charValue);
    const body =
      '<div class="writing-layout">' +
      '<div class="writing-board"><span class="writing-guide" aria-hidden="true">' +
      escapeHtml(charInfo.c) +
      '</span><canvas id="writingCanvas" aria-label="在米字格里写“' +
      escapeHtml(charInfo.c) +
      '”"></canvas></div>' +
      '<div class="writing-copy"><div class="eyebrow">米字格写字屋</div><h3>写一个端端正正的“' +
      escapeHtml(charInfo.c) +
      '”</h3><div class="writing-word">' +
      escapeHtml(charInfo.p) +
      " · " +
      escapeHtml(charInfo.w) +
      "</div>" +
      '<ul class="writing-checks"><li>笔顺正确，先看范字再落笔</li><li>结构匀称，部件不挤也不散</li><li>占格居中，不碰边框和横竖中线</li></ul>' +
      '<p class="writing-note">' +
      (practiced
        ? "这一格已经练过啦，再写一遍会更稳。这里不自动评分，请孩子自己对照范字，或请家长看一看。"
        : "在米字格里写一遍，写完自己对照范字检查。第一次完成可得到 5 墨晶，墨墨也会成长一点。") +
      "</p>" +
      '<div class="writing-actions"><button type="button" class="btn btn-secondary" data-action="clear-writing">清空重写</button><button type="button" class="btn btn-primary btn-arrow" data-action="finish-writing" data-unit="' +
      unitId +
      '" data-char="' +
      charValue +
      '">我写好了</button></div></div></div>';
    openModal(modalShell("米字格写字屋", body), {
      size: "modal-wide",
      label: "米字格写字屋",
      name: "writing",
      focus: ".modal-close"
    });
    window.setTimeout(setupWritingCanvas, 30);
  }

  function setupWritingCanvas() {
    writingCanvas = document.getElementById("writingCanvas");
    if (!writingCanvas) return;
    writingContext = writingCanvas.getContext("2d");
    const rect = writingCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    writingCanvas.width = Math.max(1, Math.round(rect.width * dpr));
    writingCanvas.height = Math.max(1, Math.round(rect.height * dpr));
    writingContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    writingContext.lineCap = "round";
    writingContext.lineJoin = "round";
    writingContext.strokeStyle = "#173b3a";
    writingContext.fillStyle = "#173b3a";
    writingContext.lineWidth = Math.max(10, rect.width * 0.048);
    writingDrawing = false;
    writingLastPoint = null;
    const pointFromEvent = (event) => {
      const box = writingCanvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    writingCanvas.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      writingDrawing = true;
      writingLastPoint = pointFromEvent(event);
      try {
        writingCanvas.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture is optional.
      }
      writingContext.beginPath();
      writingContext.arc(writingLastPoint.x, writingLastPoint.y, writingContext.lineWidth / 2, 0, Math.PI * 2);
      writingContext.fill();
    });
    writingCanvas.addEventListener("pointermove", (event) => {
      if (!writingDrawing || !writingLastPoint) return;
      event.preventDefault();
      const point = pointFromEvent(event);
      writingContext.beginPath();
      writingContext.moveTo(writingLastPoint.x, writingLastPoint.y);
      writingContext.lineTo(point.x, point.y);
      writingContext.stroke();
      writingLastPoint = point;
    });
    const stopDrawing = () => {
      writingDrawing = false;
      writingLastPoint = null;
    };
    writingCanvas.addEventListener("pointerup", stopDrawing);
    writingCanvas.addEventListener("pointercancel", stopDrawing);
    writingCanvas.addEventListener("pointerleave", stopDrawing);
  }

  function clearWritingCanvas() {
    setupWritingCanvas();
    playSound("click");
  }

  function finishWriting(unitId, charValue) {
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return;
    const unitState = state.units[unitId];
    const isNew = !unitState.practiced.includes(charValue);
    if (isNew) {
      unitState.practiced.push(charValue);
      state.currency.ink += 5;
      state.pet.growth += 4;
      state.stats.practiceChars = (state.stats.practiceChars || 0) + 1;
      ensureActivity(todayString()).ink += 5;
      touchStreak();
    }
    const newBadges = checkBadges();
    saveState();
    updateChrome();
    playSound(isNew ? "reward" : "correct");
    showNewBadgeToasts(newBadges);
    openUnitModal(unitId);
    toast(isNew ? "描红完成！获得 5 墨晶，墨墨成长 +4。" : "又认真写了一遍，笔画会记得更牢。", "写");
  }

  // ───────────────────────────── Quiz selection & session ─────────────────────────────

  function questionSeen(id) {
    return Boolean(state.history[id] && state.history[id].attempts > 0);
  }

  function prepareQuestion(question, salt) {
    const prepared = Object.assign({}, question);
    if (question.type === "choice") {
      prepared.displayOptions = seededShuffle(
        question.options.map((text, original) => ({ text, original })),
        question.id + "|choice-order-v1"
      );
      prepared.correctDisplay = prepared.displayOptions.findIndex((option) => option.original === question.answer);
    } else if (question.type === "order") {
      const shuffled = seededShuffle(
        question.tokens.map((text, original) => ({ text, original })),
        question.id + "|order-order-v1"
      );
      if (shuffled.every((token, index) => token.original === index)) {
        shuffled.push(shuffled.shift());
      }
      prepared.shuffledTokens = shuffled;
    } else if (question.type === "match") {
      prepared.rightOrder = seededShuffle(
        question.pairs.map((pair, original) => ({ text: pair[1], original })),
        question.id + "|match-order-v1"
      );
    }
    return prepared;
  }

  function pickBalancedQuestions(pool, count, seed, preferUnseen) {
    const remaining = seededShuffle(pool, seed);
    if (preferUnseen) {
      remaining.sort((a, b) => Number(questionSeen(a.id)) - Number(questionSeen(b.id)));
    }
    const picked = [];
    const skillCounts = {};
    while (picked.length < count && remaining.length) {
      remaining.sort((a, b) => {
        const skillDifference = (skillCounts[a.skill] || 0) - (skillCounts[b.skill] || 0);
        if (skillDifference !== 0) return skillDifference;
        if (preferUnseen) {
          const seenDifference = Number(questionSeen(a.id)) - Number(questionSeen(b.id));
          if (seenDifference !== 0) return seenDifference;
        }
        return 0;
      });
      const next = remaining.shift();
      picked.push(next);
      skillCounts[next.skill] = (skillCounts[next.skill] || 0) + 1;
    }
    return picked;
  }

  function selectDailyQuestions(count) {
    const selected = [];
    const selectedIds = new Set();
    const add = (question) => {
      if (question && !selectedIds.has(question.id) && selected.length < count) {
        selectedIds.add(question.id);
        selected.push(question);
        return true;
      }
      return false;
    };
    getWrongEntries()
      .slice(0, Math.min(2, Math.max(0, count - 4)))
      .forEach((entry) => add(entry.question));
    const recommended = getNextIncompleteUnit();
    const stage = recommendedStage(recommended.id);
    const focusCount = Math.min(3, Math.max(1, count - selected.length - 2));
    const focusPool = QUESTIONS.filter((question) => question.unit === recommended.id && question.stage === stage);
    pickBalancedQuestions(
      focusPool,
      focusCount,
      "daily-focus|" + todayString() + "|" + recommended.id + "|" + stage,
      true
    ).forEach(add);
    const unlockedIds = new Set(UNITS.filter((unit) => isUnitUnlocked(unit.id)).map((unit) => unit.id));
    const currentSemester = state.ui.semester === "down" ? "down" : "up";
    const restPool = QUESTIONS.filter((question) => unlockedIds.has(question.unit) && !selectedIds.has(question.id));
    restPool.sort((a, b) => {
      const semesterDifference =
        Number(UNIT_BY_ID[b.unit].sem === currentSemester) - Number(UNIT_BY_ID[a.unit].sem === currentSemester);
      return semesterDifference;
    });
    pickBalancedQuestions(restPool, count - selected.length, "daily-rest|" + todayString() + "|" + Date.now(), true).forEach(
      add
    );
    if (selected.length < count) {
      pickBalancedQuestions(
        QUESTIONS.filter((question) => !selectedIds.has(question.id)),
        count - selected.length,
        "daily-fallback|" + Date.now(),
        true
      ).forEach(add);
    }
    return seededShuffle(selected, "daily-order|" + todayString() + "|" + Date.now());
  }

  function selectExtraQuestions(type) {
    const unlockedIds = new Set(UNITS.filter((unit) => isUnitUnlocked(unit.id)).map((unit) => unit.id));
    const unlocked = QUESTIONS.filter((question) => unlockedIds.has(question.unit));
    const seed = "extra|" + type + "|" + Date.now();
    if (type === "weak") {
      const attemptedSkills = SKILLS.map((skill) =>
        Object.assign({ id: skill.id, name: skill.name }, state.skills[skill.id])
      )
        .filter((skill) => skill.attempts > 0)
        .sort((a, b) => a.score - b.score);
      if (attemptedSkills.length) {
        const weakestSkillId = attemptedSkills[0].id;
        const picked = pickBalancedQuestions(
          unlocked.filter((question) => question.skill === weakestSkillId),
          6,
          seed,
          true
        );
        if (picked.length < 6) {
          const pickedIds = new Set(picked.map((question) => question.id));
          pickBalancedQuestions(
            unlocked.filter((question) => !pickedIds.has(question.id)),
            6 - picked.length,
            seed + "|fill",
            true
          ).forEach((question) => picked.push(question));
        }
        return picked;
      }
      const recommended = getNextIncompleteUnit();
      const stage = Math.min(recommendedStage(recommended.id), 2);
      const pool = QUESTIONS.filter((question) => question.unit === recommended.id && question.stage <= stage);
      const picked = pickBalancedQuestions(pool, 6, seed, true);
      if (picked.length < 6) {
        const pickedIds = new Set(picked.map((question) => question.id));
        pickBalancedQuestions(
          unlocked.filter((question) => !pickedIds.has(question.id)),
          6 - picked.length,
          seed + "|fill",
          true
        ).forEach((question) => picked.push(question));
      }
      return picked;
    }
    const quickPool = unlocked.filter((question) => question.stage <= 2);
    const picked = pickBalancedQuestions(quickPool, 5, seed, true);
    if (picked.length < 5) {
      const pickedIds = new Set(picked.map((question) => question.id));
      pickBalancedQuestions(
        unlocked.filter((question) => !pickedIds.has(question.id)),
        5 - picked.length,
        seed + "|fill",
        true
      ).forEach((question) => picked.push(question));
    }
    return picked;
  }

  function resetQuestionRuntime(session) {
    session.answered = false;
    session.selectedDisplayIndex = null;
    session.answerResult = null;
    session.lastReward = null;
    session.hintVisible = false;
    session.orderPicked = [];
    session.match = { selectedLeft: null, matched: [], mismatches: 0, flash: null };
  }

  function createSession(rawQuestions, meta) {
    if (!rawQuestions || !rawQuestions.length) {
      toast("暂时没有可用的题目，请换一种练习方式。", "题");
      return;
    }
    stopVoice();
    const salt = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    const session = Object.assign(
      {
        questions: rawQuestions.map((question, index) => prepareQuestion(question, salt + "-" + index)),
        index: 0,
        answers: [],
        combo: 0,
        maxCombo: 0,
        inkEarned: 0,
        growthEarned: 0,
        startedAt: Date.now(),
        lastTick: Date.now(),
        finished: false,
        result: null,
        salt,
        levelBefore: getPetInfo().level
      },
      meta
    );
    resetQuestionRuntime(session);
    if (modalRoot.children.length) {
      modalRoot.innerHTML = "";
      activeModal = null;
      writingCanvas = null;
      writingContext = null;
    }
    quizState = session;
    renderQuiz();
    syncBodyClasses();
    playSound("open");
  }

  function startUnitStage(unitId, stage) {
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return;
    if (!isUnitUnlocked(unitId)) {
      toast("先完成上一岛任意一关，这座岛就会解锁。", "锁");
      return;
    }
    const raw = seededShuffle(
      QUESTIONS.filter((question) => question.unit === unitId && question.stage === stage),
      unitId + "|" + stage + "|" + Date.now()
    );
    createSession(raw, {
      mode: "unit",
      unitId,
      stage,
      themeUnitId: unitId,
      title: unit.title + " · 第" + stage + "关",
      kicker: "第 " + pad2(unit.no) + " 岛 · " + unit.theme,
      restartSpec: { mode: "unit", unitId, stage }
    });
  }

  function startDaily() {
    ensureDaily();
    const count = Number(state.settings.dailyCount) || 8;
    const raw = selectDailyQuestions(count);
    const recommended = getNextIncompleteUnit();
    createSession(raw, {
      mode: "daily",
      unitId: null,
      stage: 0,
      themeUnitId: recommended.id,
      title: "今日冒险",
      kicker: "今日挑战 · " + count + "题混合",
      restartSpec: { mode: "daily" }
    });
  }

  function startWrongReview(ids) {
    let entries = getWrongEntries();
    if (ids && ids.length) {
      const allowed = new Set(ids);
      entries = entries.filter((entry) => allowed.has(entry.id));
    }
    entries.sort((a, b) => {
      const streakDifference = (a.correctStreak || 0) - (b.correctStreak || 0);
      if (streakDifference !== 0) return streakDifference;
      return (b.count || 0) - (a.count || 0);
    });
    const raw = entries.slice(0, 8).map((entry) => entry.question);
    if (!raw.length) {
      toast("这里暂时没有错题，去闯一关吧。", "复");
      return;
    }
    createSession(raw, {
      mode: "wrong",
      unitId: null,
      stage: 0,
      themeUnitId: raw[0].unit,
      title: "错题回访",
      kicker: "错题宝库 · 连续答对 2 次就毕业",
      restartSpec: { mode: "wrong", ids: raw.map((question) => question.id) }
    });
  }

  function startExtra(type) {
    const kind = type === "weak" ? "weak" : "quick";
    const raw = selectExtraQuestions(kind);
    if (!raw.length) return;
    createSession(raw, {
      mode: "extra",
      unitId: null,
      stage: 0,
      themeUnitId: raw[0].unit,
      title: kind === "weak" ? "薄弱点加练" : "5题热身",
      kicker: "自由练习 · 答对也会计入今日任务",
      restartSpec: { mode: "extra", type: kind }
    });
  }

  function flushQuizTime() {
    if (!quizState || !quizState.lastTick || quizState.finished) return;
    const now = Date.now();
    const seconds = clamp(Math.floor((now - quizState.lastTick) / 1000), 0, 120);
    quizState.lastTick = now;
    if (seconds > 0) {
      ensureActivity(todayString()).seconds += seconds;
    }
  }

  function recordAnswer(question, correct) {
    flushQuizTime();
    ensureDaily();
    touchStreak();
    quizState.answers.push({
      id: question.id,
      unit: question.unit,
      skill: question.skill,
      correct: Boolean(correct),
      ink: 0
    });
    const today = todayString();
    const mode = quizState.mode;
    const baseReward = correct ? { unit: 8, daily: 9, wrong: 10, extra: 6 }[mode] || 8 : 0;
    let comboBonus = 0;
    if (correct) {
      quizState.combo += 1;
      quizState.maxCombo = Math.max(quizState.maxCombo, quizState.combo);
      state.stats.maxCombo = Math.max(state.stats.maxCombo || 0, quizState.combo);
      comboBonus = Math.min(6, Math.floor(quizState.combo / 3) * 2);
    } else {
      quizState.combo = 0;
    }
    const inkEarned = baseReward + comboBonus;
    quizState.answers[quizState.answers.length - 1].ink = inkEarned;
    if (inkEarned > 0) {
      state.currency.ink = (state.currency.ink || 0) + inkEarned;
      quizState.inkEarned += inkEarned;
      state.daily.inkEarned = (state.daily.inkEarned || 0) + inkEarned;
    }
    state.daily.questionCount = (state.daily.questionCount || 0) + 1;
    if (correct) state.daily.correctCount = (state.daily.correctCount || 0) + 1;
    const activity = ensureActivity(today);
    activity.questions += 1;
    if (correct) activity.correct += 1;
    activity.ink = (activity.ink || 0) + inkEarned;
    activity.units[question.unit] = (activity.units[question.unit] || 0) + 1;
    activity.skills[question.skill] = (activity.skills[question.skill] || 0) + 1;

    const history = state.history[question.id] || {
      attempts: 0,
      correct: 0,
      lastCorrect: false,
      streak: 0,
      lastSeen: null
    };
    history.attempts += 1;
    if (correct) history.correct += 1;
    history.lastCorrect = correct;
    history.lastSeen = today;
    history.streak = correct ? (history.streak || 0) + 1 : 0;
    state.history[question.id] = history;

    let removed = false;
    let newlyWrong = false;
    const existingWrong = state.wrong[question.id];
    if (correct) {
      if (existingWrong) {
        existingWrong.correctStreak = (existingWrong.correctStreak || 0) + 1;
        existingWrong.lastCorrect = today;
        state.daily.reviewCount = (state.daily.reviewCount || 0) + 1;
        if (existingWrong.correctStreak >= 2) {
          delete state.wrong[question.id];
          state.stats.reviewFixed = (state.stats.reviewFixed || 0) + 1;
          removed = true;
        }
      }
    } else if (existingWrong) {
      existingWrong.count = (existingWrong.count || 1) + 1;
      existingWrong.correctStreak = 0;
      existingWrong.lastWrong = today;
    } else {
      state.wrong[question.id] = { count: 1, correctStreak: 0, lastWrong: today };
      newlyWrong = true;
    }

    const skillState = state.skills[question.skill] || { score: 0, attempts: 0, correct: 0 };
    const previousScore = skillState.attempts === 0 ? 50 : skillState.score;
    const targetScore = correct ? 100 : 25;
    skillState.score = clamp(Math.round(previousScore * 0.65 + targetScore * 0.35), 0, 100);
    skillState.attempts += 1;
    if (correct) skillState.correct += 1;
    state.skills[question.skill] = skillState;

    let leveledUp = false;
    if (correct) {
      const levelBefore = getPetInfo().level;
      state.pet.growth = (state.pet.growth || 0) + 4;
      quizState.growthEarned += 4;
      leveledUp = getPetInfo().level > levelBefore;
    }
    const newBadges = checkBadges();
    saveState();
    return {
      ink: inkEarned,
      base: baseReward,
      bonus: comboBonus,
      removed,
      newlyWrong,
      newBadges,
      leveledUp,
      levelAfter: getPetInfo().level
    };
  }

  // ───────────────────────────── Quiz rendering ─────────────────────────────

  function getQuizThemeUnit() {
    const question = quizState.questions[quizState.index] || quizState.questions[0];
    return UNIT_BY_ID[quizState.themeUnitId] || (question && UNIT_BY_ID[question.unit]) || UNITS[0];
  }

  function getModeLabel() {
    if (quizState.mode === "unit") {
      return STAGE_META[(quizState.stage || 1) - 1].short;
    }
    if (quizState.mode === "daily") return "今日挑战";
    if (quizState.mode === "wrong") return "错题回访";
    return "自由练习";
  }

  function choiceHtml(question) {
    const letters = ["A", "B", "C", "D", "E"];
    return (
      '<div class="choice-grid">' +
      question.displayOptions
        .map((option, index) => {
          let classes = "";
          let key = letters[index] || String(index + 1);
          if (quizState.answered) {
            if (index === question.correctDisplay) {
              classes = "is-correct";
              key = "✓";
            } else if (index === quizState.selectedDisplayIndex) {
              classes = "is-wrong";
              key = "×";
            } else {
              classes = "is-dimmed";
            }
          }
          return (
            '<button type="button" class="choice-btn ' +
            classes +
            '" data-action="choose-option" data-index="' +
            index +
            '" ' +
            (quizState.answered ? "disabled" : "") +
            '><span class="choice-key">' +
            key +
            '</span><span class="choice-text">' +
            escapeHtml(option.text) +
            "</span></button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function orderHtml(question) {
    const picked = quizState.orderPicked;
    const slotCount = question.tokens.length;
    let slots = "";
    for (let index = 0; index < slotCount; index += 1) {
      if (picked[index] !== undefined) {
        let stateClass = "";
        if (quizState.answered) stateClass = quizState.answerResult ? "is-correct" : "is-wrong";
        slots +=
          '<button type="button" class="order-slot is-filled ' +
          stateClass +
          '" data-action="remove-order" data-slot="' +
          index +
          '" ' +
          (quizState.answered ? "disabled" : "") +
          ' aria-label="移回第 ' +
          (index + 1) +
          ' 个词">' +
          escapeHtml(question.tokens[picked[index]]) +
          "</button>";
      } else {
        slots += '<span class="order-slot is-placeholder" aria-hidden="true">…</span>';
      }
    }
    const tokens = question.shuffledTokens
      .map((token) => {
        const used = picked.includes(token.original);
        return (
          '<button type="button" class="token-btn ' +
          (used ? "is-used" : "") +
          '" data-action="pick-token" data-orig="' +
          token.original +
          '" ' +
          (used || quizState.answered ? "disabled" : "") +
          ">" +
          escapeHtml(token.text) +
          "</button>"
        );
      })
      .join("");
    return (
      '<div class="order-area"><div class="order-slots" aria-label="句子排列区">' +
      slots +
      '</div><div class="token-bank" aria-label="词语卡片">' +
      tokens +
      '</div><div class="order-actions"><button type="button" class="btn btn-ghost btn-small" data-action="reset-order" ' +
      (quizState.answered || picked.length === 0 ? "disabled" : "") +
      '>重新排列</button><button type="button" class="btn btn-primary btn-small" data-action="check-order" ' +
      (quizState.answered || picked.length < slotCount ? "disabled" : "") +
      ">检查句子</button></div></div>"
    );
  }

  function matchHtml(question) {
    const match = quizState.match;
    const left = question.pairs
      .map((pair, index) => {
        const matched = match.matched.includes(index);
        const picked = match.selectedLeft === index;
        const mismatch = match.flash && match.flash.left === index;
        return (
          '<button type="button" class="match-btn ' +
          (matched ? "is-matched " : "") +
          (picked ? "is-picked " : "") +
          (mismatch ? "is-mismatch " : "") +
          '" data-action="match-left" data-index="' +
          index +
          '" ' +
          (matched || quizState.answered ? "disabled" : "") +
          '><span class="match-dot">' +
          (matched ? "✓" : String.fromCharCode(65 + index)) +
          "</span><span>" +
          escapeHtml(pair[0]) +
          "</span></button>"
        );
      })
      .join("");
    const right = question.rightOrder
      .map((item) => {
        const matched = match.matched.includes(item.original);
        const mismatch = match.flash && match.flash.right === item.original;
        return (
          '<button type="button" class="match-btn ' +
          (matched ? "is-matched " : "") +
          (mismatch ? "is-mismatch " : "") +
          '" data-action="match-right" data-index="' +
          item.original +
          '" ' +
          (matched || quizState.answered ? "disabled" : "") +
          '><span class="match-dot">' +
          (matched ? "✓" : "·") +
          "</span><span>" +
          escapeHtml(item.text) +
          "</span></button>"
        );
      })
      .join("");
    return (
      '<div class="match-board"><div class="match-col"><div class="match-col-title">先点左边</div>' +
      left +
      '</div><div class="match-col"><div class="match-col-title">再点右边配对</div>' +
      right +
      '</div></div><div class="match-hint">' +
      (match.mismatches > 0 ? "有一次没配准，全部配完会一起看解析。" : "全部配对成功后会自动检查，点错了可以重新选。") +
      "</div>"
    );
  }

  function feedbackHtml(question) {
    const correct = quizState.answerResult;
    const reward = quizState.lastReward || { ink: 0, removed: false, newlyWrong: false, newBadges: [] };
    const praise = PRAISE[hashString(question.id + "|" + quizState.combo) % PRAISE.length];
    const title = correct ? praise : "差一点，记住它就会啦";
    const isLast = quizState.index === quizState.questions.length - 1;
    const answerLine =
      !correct || question.type !== "choice"
        ? '<div class="feedback-answer">正确答案：' + escapeHtml(correctAnswerText(question)) + "</div>"
        : "";
    const rewardLabels = [];
    if (reward.ink > 0) rewardLabels.push("+" + reward.ink + " 墨晶");
    if (reward.removed) rewardLabels.push("错题毕业");
    if (reward.newlyWrong) rewardLabels.push("已收入错题宝库");
    if (reward.newBadges && reward.newBadges.length) rewardLabels.push("新徽章 +" + reward.newBadges.length);
    const tipLine = reward.newlyWrong
      ? "已收进错题宝库，之后连续答对 2 次就能毕业。"
      : question.hint;
    return (
      '<div class="feedback ' +
      (correct ? "is-correct" : "is-wrong") +
      '" aria-live="polite"><div class="feedback-inner"><span class="feedback-icon">' +
      (correct ? "✓" : "!") +
      '</span><div><div class="feedback-title-row"><h3 class="feedback-title">' +
      escapeHtml(title) +
      "</h3>" +
      rewardLabels.map((label) => '<span class="feedback-reward">' + escapeHtml(label) + "</span>").join("") +
      "</div>" +
      answerLine +
      '<p class="feedback-text">' +
      escapeHtml(question.explain) +
      '</p><div class="feedback-tip"><b>小提示</b><span>' +
      escapeHtml(tipLine) +
      '</span></div><div class="feedback-actions"><button type="button" class="btn btn-primary btn-arrow" data-action="next-question">' +
      (isLast ? "查看战果" : "下一题") +
      "</button></div></div></div></div>"
    );
  }

  function renderQuiz() {
    if (!quizState) {
      quizRoot.innerHTML = "";
      syncBodyClasses();
      syncMusic();
      return;
    }
    if (quizState.finished && quizState.result) {
      renderQuizResult();
      syncMusic();
      return;
    }
    const question = quizState.questions[quizState.index];
    const unit = getQuizThemeUnit();
    const skill = SKILL_BY_ID[question.skill] || { name: "语文能力" };
    const total = quizState.questions.length;
    const progress = Math.round(((quizState.index + 1) / total) * 100);
    const typeLabel = question.type === "choice" ? "选一选" : question.type === "order" ? "排一排" : "连一连";
    const passageHtml = question.passage
      ? '<div class="passage"><span class="passage-label">读一读</span>' + escapeHtml(question.passage) + "</div>"
      : "";
    const hintHtml = quizState.hintVisible
      ? '<div class="passage"><span class="passage-label">墨墨的小提示</span>' + escapeHtml(question.hint) + "</div>"
      : "";
    let interaction = "";
    if (question.type === "choice") interaction = choiceHtml(question);
    else if (question.type === "order") interaction = orderHtml(question);
    else interaction = matchHtml(question);
    const comboVisible = quizState.combo >= 2;
    quizRoot.innerHTML =
      '<div class="quiz-overlay" style="--unit-color:' +
      unit.color +
      ";--unit-soft:" +
      unit.soft +
      ";--unit-deep:" +
      unit.deep +
      '">' +
      '<header class="quiz-top">' +
      '<button type="button" class="quiz-exit" data-action="exit-quiz" aria-label="退出闯关">‹<span>退出</span></button>' +
      '<div class="quiz-heading"><span class="quiz-kicker">' +
      escapeHtml(quizState.kicker) +
      '</span><strong class="quiz-title">' +
      escapeHtml(quizState.title) +
      "</strong></div>" +
      '<div class="quiz-tools">' +
      '<button type="button" class="quiz-tool-btn" data-action="read-question" aria-label="朗读题目" title="朗读题目"><span class="tool-icon">声</span><span>读题</span></button>' +
      '<button type="button" class="quiz-tool-btn ' +
      (quizState.hintVisible ? "is-active" : "") +
      '" data-action="show-hint" aria-label="显示小提示" aria-pressed="' +
      quizState.hintVisible +
      '" title="小提示"><span class="tool-icon">灯</span><span>提示</span></button>' +
      "</div></header>" +
      '<div class="quiz-progress-track"><div class="quiz-progress-fill" style="width:' +
      progress +
      '%"></div></div>' +
      '<main class="quiz-main"><div class="quiz-stage-wrap">' +
      '<div class="quiz-status-row"><span class="quiz-step">第 ' +
      (quizState.index + 1) +
      " / " +
      total +
      " 题 · " +
      getModeLabel() +
      '</span><span class="combo-chip ' +
      (comboVisible ? "is-visible" : "") +
      '">连对 ' +
      quizState.combo +
      " 题</span></div>" +
      '<article class="question-card question-enter"><div class="question-inner">' +
      '<div class="question-meta"><span class="meta-chip">' +
      pad2(unit.no) +
      " " +
      escapeHtml(unit.theme) +
      '</span><span class="meta-chip skill-chip">' +
      escapeHtml(skill.name) +
      '</span><span class="meta-chip skill-chip">' +
      typeLabel +
      "</span></div>" +
      '<h1 class="question-prompt">' +
      escapeHtml(question.prompt) +
      "</h1>" +
      passageHtml +
      hintHtml +
      interaction +
      (quizState.answered ? feedbackHtml(question) : "") +
      "</div></article>" +
      "</div></main></div>";
    const scrollArea = quizRoot.querySelector(".quiz-main");
    if (scrollArea) scrollArea.scrollTop = 0;
    syncBodyClasses();
    syncMusic();
    updateAudioButtons();
  }

  // ───────────────────────────── Quiz interactions ─────────────────────────────

  function finalizeAnswer(correct) {
    if (!quizState || quizState.finished || quizState.answered) return;
    if (audioState.voiceKind === "question") stopVoice();
    const question = quizState.questions[quizState.index];
    quizState.answerResult = correct;
    quizState.answered = true;
    const reward = recordAnswer(question, correct);
    quizState.lastReward = reward;
    playSound(correct ? "correct" : "wrong");
    renderQuiz();
    showNewBadgeToasts(reward.newBadges);
    if (reward.leveledUp) {
      window.setTimeout(() => toast("墨墨升级到 Lv." + reward.levelAfter + " 啦！", "墨"), 420);
    }
    const wrongCount = quizState.answers.filter((answer) => !answer.correct).length;
    window.setTimeout(() => {
      if (!quizState || quizState.finished) return;
      if (reward.leveledUp) {
        playMascotVoice("level_up");
      } else if (!correct && wrongCount === 1) {
        playMascotVoice("wrong_1");
      } else if (correct && quizState.combo > 0 && quizState.combo % 3 === 0) {
        playMascotVoice(quizState.combo >= 6 ? "combo" : "correct_1");
      }
    }, 360);
    window.setTimeout(() => {
      const nextButton = quizRoot.querySelector('[data-action="next-question"]');
      if (nextButton) nextButton.focus({ preventScroll: true });
    }, 40);
  }

  function handleChoice(index) {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "choice") return;
    quizState.selectedDisplayIndex = index;
    finalizeAnswer(index === question.correctDisplay);
  }

  function pickToken(original) {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "order" || quizState.orderPicked.includes(original)) return;
    quizState.orderPicked.push(original);
    playSound("click");
    renderQuiz();
  }

  function removeOrder(slotIndex) {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "order") return;
    quizState.orderPicked.splice(slotIndex, 1);
    playSound("click");
    renderQuiz();
  }

  function resetOrder() {
    if (!quizState || quizState.finished || quizState.answered) return;
    quizState.orderPicked = [];
    playSound("click");
    renderQuiz();
  }

  function checkOrder() {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "order" || quizState.orderPicked.length !== question.tokens.length) return;
    const correct = quizState.orderPicked.every((original, index) => original === index);
    finalizeAnswer(correct);
  }

  function handleMatchLeft(index) {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "match") return;
    const match = quizState.match;
    if (match.matched.includes(index)) return;
    match.selectedLeft = match.selectedLeft === index ? null : index;
    match.flash = null;
    playSound("click");
    renderQuiz();
  }

  function handleMatchRight(original) {
    if (!quizState || quizState.finished || quizState.answered) return;
    const question = quizState.questions[quizState.index];
    if (question.type !== "match") return;
    const match = quizState.match;
    if (match.matched.includes(original)) return;
    if (match.selectedLeft === null) {
      toast("先点左边的一项，再点右边和它配对。", "配");
      return;
    }
    const left = match.selectedLeft;
    if (left === original) {
      match.matched.push(original);
      match.selectedLeft = null;
      match.flash = null;
      playSound("click");
      if (match.matched.length === question.pairs.length) {
        finalizeAnswer(match.mismatches === 0);
      } else {
        renderQuiz();
      }
    } else {
      match.mismatches += 1;
      match.selectedLeft = null;
      match.flash = { left, right: original };
      playSound("wrong");
      renderQuiz();
      const matchReference = match;
      window.setTimeout(() => {
        if (quizState && quizState.match === matchReference && !quizState.answered) {
          matchReference.flash = null;
          renderQuiz();
        }
      }, 480);
    }
  }

  function nextQuestion() {
    if (!quizState || quizState.finished || !quizState.answered) return;
    if (quizState.index + 1 < quizState.questions.length) {
      quizState.index += 1;
      resetQuestionRuntime(quizState);
      playSound("click");
      renderQuiz();
    } else {
      finishQuiz();
    }
  }

  function buildReadText(question) {
    const labels = ["第一项", "第二项", "第三项", "第四项"];
    let text = (question.passage ? question.passage + "。" : "") + question.prompt + "。";
    if (question.type === "choice") {
      text += question.displayOptions
        .map((option, index) => (labels[index] || "下一项") + "，" + option.text + "。")
        .join("");
    } else if (question.type === "order") {
      text += "词语卡片有：" + question.shuffledTokens.map((token) => token.text).join("，") + "。";
    } else {
      text += "左边有：" + question.pairs.map((pair) => pair[0]).join("，") + "。右边有：" + question.rightOrder.map((item) => item.text).join("，") + "。";
    }
    return text;
  }

  function readCurrentQuestion() {
    if (!quizState || quizState.finished) return;
    const question = quizState.questions[quizState.index];
    const src = AUDIO.questions && AUDIO.questions[question.id];
    if (src) {
      if (
        audioState.voiceKind === "question" &&
        audioState.voiceKey === question.id &&
        audioState.voiceEl &&
        !audioState.voiceEl.paused
      ) {
        stopVoice();
        return;
      }
      playVoiceClip(src, question.id, "question", {
        volume: 0.96,
        fallback: () => speakText(buildReadText(question))
      });
      return;
    }
    speakText(buildReadText(question));
    playSound("click");
  }

  function showHint() {
    if (!quizState || quizState.finished) return;
    quizState.hintVisible = true;
    playSound("click");
    renderQuiz();
  }

  // ───────────────────────────── Finishing & results ─────────────────────────────

  function finishQuiz() {
    if (!quizState || quizState.finished) return;
    flushQuizTime();
    quizState.lastTick = null;
    const correctCount = quizState.answers.filter((answer) => answer.correct).length;
    const total = quizState.answers.length || quizState.questions.length;
    const accuracy = total ? Math.round((correctCount / total) * 100) : 0;
    const stars = accuracy >= 90 ? 3 : accuracy >= 65 ? 2 : 1;
    const today = todayString();
    ensureDaily();
    const currentUnit = quizState.mode === "unit" ? UNIT_BY_ID[quizState.unitId] : null;
    let nextUnit = null;
    let wasUnlockedNext = false;
    if (currentUnit) {
      const sameSemester = UNITS.filter((unit) => unit.sem === currentUnit.sem);
      const currentIndex = sameSemester.findIndex((unit) => unit.id === currentUnit.id);
      nextUnit = sameSemester[currentIndex + 1] || null;
      wasUnlockedNext = nextUnit ? isUnitUnlocked(nextUnit.id) : false;
    }
    let bonusInk = 0;
    let crystalBonus = 0;
    let crystalNew = false;
    let unlockedNext = null;
    if (quizState.mode === "unit" && currentUnit) {
      const unitState = state.units[currentUnit.id];
      const stageIndex = quizState.stage - 1;
      unitState.stars[stageIndex] = Math.max(unitState.stars[stageIndex] || 0, stars);
      unitState.best[stageIndex] = Math.max(unitState.best[stageIndex] || 0, accuracy);
      state.stats.stagesCompleted = (state.stats.stagesCompleted || 0) + 1;
      if (stars === 3) state.stats.perfectStages = (state.stats.perfectStages || 0) + 1;
      bonusInk = 10 + stars * 5;
      if (unitState.stars.every((value) => value > 0) && !unitState.crystal) {
        unitState.crystal = true;
        crystalNew = true;
        crystalBonus = 20;
      }
      if (nextUnit && !wasUnlockedNext && isUnitUnlocked(nextUnit.id)) {
        unlockedNext = nextUnit;
      }
    } else if (quizState.mode === "daily") {
      bonusInk = 12 + stars * 4;
      state.daily.stageDone = true;
    } else if (quizState.mode === "wrong") {
      bonusInk = 8 + stars * 2;
    } else {
      bonusInk = 6 + stars;
    }
    const totalBonus = bonusInk + crystalBonus;
    if (totalBonus > 0) {
      state.currency.ink = (state.currency.ink || 0) + totalBonus;
      quizState.inkEarned += totalBonus;
      state.daily.inkEarned = (state.daily.inkEarned || 0) + totalBonus;
      ensureActivity(today).ink += totalBonus;
    }
    const growthBonus = 8 + stars * 3 + (crystalNew ? 20 : 0);
    state.pet.growth = (state.pet.growth || 0) + growthBonus;
    quizState.growthEarned += growthBonus;
    const newBadges = checkBadges();
    saveState();
    const levelAfter = getPetInfo().level;
    quizState.result = {
      stars,
      accuracy,
      correctCount,
      total,
      inkTotal: quizState.inkEarned,
      growthGain: quizState.growthEarned,
      maxCombo: quizState.maxCombo,
      crystalNew,
      crystalBonus,
      unlockedNext,
      newBadges,
      levelUp: levelAfter > quizState.levelBefore,
      levelAfter
    };
    quizState.finished = true;
    updateChrome();
    renderQuiz();
    playSound("win");
    window.setTimeout(() => {
      if (!quizState || !quizState.finished) return;
      if (quizState.mode === "daily") playMascotVoice("daily_done");
      else playMascotVoice(quizState.result.stars === 3 ? "perfect" : "stage_complete");
    }, 520);
    launchConfetti(stars === 3 ? 72 : 44);
    showNewBadgeToasts(newBadges);
    if (quizState.result.levelUp) {
      window.setTimeout(() => toast("墨墨升级到 Lv." + levelAfter + " 啦！", "墨"), 480);
    }
  }

  function renderQuizResult() {
    const result = quizState.result;
    const unit = UNIT_BY_ID[quizState.themeUnitId] || UNITS[0];
    const title = result.stars === 3 ? "满星通关！" : result.stars === 2 ? "漂亮过关！" : "勇敢完成！";
    const kicker =
      quizState.mode === "unit"
        ? "第 " + pad2(unit.no) + " 岛 · 第 " + quizState.stage + " 关完成"
        : quizState.mode === "daily"
          ? "今日挑战 · 完成"
          : quizState.mode === "wrong"
            ? "错题回访 · 完成"
            : "自由练习 · 完成";
    const sub =
      quizState.mode === "unit"
        ? "「" + unit.title + "」又向你交出了一块知识宝石。"
        : quizState.mode === "daily"
          ? "今天的混合冒险收工啦，错题和薄弱点都已经记下。"
          : quizState.mode === "wrong"
            ? "每改对一次，知识就长牢一点。"
            : "练习不会白费，每一次思考都算数。";
    const starHtml = [0, 1, 2]
      .map((index) => '<span class="' + (index < result.stars ? "is-on" : "") + '">★</span>')
      .join("");
    let unlockHtml = "";
    if (result.crystalNew) {
      unlockHtml =
        '<div class="result-unlock"><b>◆</b><span><strong>字灵石点亮！</strong>「' +
        escapeHtml(unit.title) +
        "」已收入墨墨的小窝。" +
        (result.unlockedNext ? " 下一座「" + escapeHtml(result.unlockedNext.title) + "」也解锁啦！" : "") +
        "</span></div>";
    } else if (result.unlockedNext) {
      unlockHtml =
        '<div class="result-unlock"><b>+</b><span><strong>新岛屿解锁！</strong>下一站：「' +
        escapeHtml(result.unlockedNext.title) +
        "」。带上刚才学到的方法，继续出发吧。</span></div>";
    }
    const rewardPills = [
      '<span class="reward-pill">◆ +' + result.inkTotal + " 墨晶</span>",
      '<span class="reward-pill">墨墨成长 +' + result.growthGain + "</span>"
    ];
    if (result.maxCombo >= 2) rewardPills.push('<span class="reward-pill">最高连对 ' + result.maxCombo + " 题</span>");
    if (result.levelUp) rewardPills.push('<span class="reward-pill">墨墨升到 Lv.' + result.levelAfter + "</span>");
    let primaryAction = "";
    let ghostAction = "";
    if (quizState.mode === "unit" && result.unlockedNext) {
      primaryAction =
        '<button type="button" class="btn btn-primary btn-arrow" data-action="result-next-unit" data-unit="' +
        result.unlockedNext.id +
        '">去下一岛</button>';
      ghostAction = '<button type="button" class="btn btn-ghost" data-action="result-go" data-view="map">返回地图</button>';
    } else if (quizState.mode === "daily") {
      primaryAction = '<button type="button" class="btn btn-primary btn-arrow" data-action="result-go" data-view="today">查看今日任务</button>';
      ghostAction = '<button type="button" class="btn btn-ghost" data-action="result-go" data-view="map">返回地图</button>';
    } else if (quizState.mode === "wrong") {
      primaryAction = '<button type="button" class="btn btn-primary btn-arrow" data-action="result-go" data-view="wrong">回错题宝库</button>';
      ghostAction = '<button type="button" class="btn btn-ghost" data-action="result-go" data-view="map">返回地图</button>';
    } else {
      primaryAction = '<button type="button" class="btn btn-primary btn-arrow" data-action="result-go" data-view="map">继续探索</button>';
    }
    quizRoot.innerHTML =
      '<div class="quiz-overlay" style="--unit-color:' +
      unit.color +
      ";--unit-soft:" +
      unit.soft +
      ";--unit-deep:" +
      unit.deep +
      '"><div class="result-screen"><div class="result-card">' +
      '<div class="result-top"><span class="result-kicker">' +
      escapeHtml(kicker) +
      '</span><svg class="result-mascot mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg><div class="result-stars" aria-label="' +
      result.stars +
      '颗星">' +
      starHtml +
      '</div><h1 class="result-title">' +
      title +
      '</h1><p class="result-sub">' +
      escapeHtml(sub) +
      "</p></div>" +
      '<div class="result-body"><div class="result-stats"><div class="result-stat"><strong>' +
      result.accuracy +
      '%</strong><small>正确率</small></div><div class="result-stat"><strong>' +
      result.correctCount +
      "/" +
      result.total +
      '</strong><small>首次答对</small></div><div class="result-stat"><strong>' +
      result.maxCombo +
      '</strong><small>最高连对</small></div></div><div class="result-rewards">' +
      rewardPills.join("") +
      "</div>" +
      unlockHtml +
      '<div class="result-actions"><button type="button" class="btn btn-secondary" data-action="result-again">再练一次</button>' +
      primaryAction +
      ghostAction +
      "</div></div></div></div></div>";
    const scrollArea = quizRoot.querySelector(".result-screen");
    if (scrollArea) scrollArea.scrollTop = 0;
    syncBodyClasses();
  }

  function clearQuiz() {
    if (quizState && !quizState.finished) flushQuizTime();
    stopVoice();
    quizState = null;
    quizRoot.innerHTML = "";
    syncBodyClasses();
    syncMusic();
    saveState();
  }

  function goFromResult(view) {
    const themeId = quizState && quizState.themeUnitId;
    if (view === "map" && themeId && UNIT_BY_ID[themeId]) {
      state.ui.semester = UNIT_BY_ID[themeId].sem;
      saveState();
    }
    clearQuiz();
    currentView = view;
    renderApp();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restartFromResult() {
    if (!quizState) return;
    const spec = Object.assign({}, quizState.restartSpec);
    clearQuiz();
    if (spec.mode === "unit") {
      startUnitStage(spec.unitId, spec.stage);
    } else if (spec.mode === "daily") {
      startDaily();
    } else if (spec.mode === "extra") {
      startExtra(spec.type);
    } else if (spec.mode === "wrong") {
      const raw = (spec.ids || []).map((id) => QUESTION_BY_ID[id]).filter(Boolean);
      if (raw.length) {
        createSession(raw, {
          mode: "wrong",
          unitId: null,
          stage: 0,
          themeUnitId: raw[0].unit,
          title: "错题回访",
          kicker: "错题宝库 · 连续答对 2 次就毕业",
          restartSpec: spec
        });
      } else {
        currentView = "wrong";
        renderApp();
      }
    } else {
      currentView = "map";
      renderApp();
    }
  }

  function resultNextUnit(unitId) {
    const unit = UNIT_BY_ID[unitId];
    if (!unit) return;
    clearQuiz();
    state.ui.semester = unit.sem;
    saveState();
    currentView = "map";
    startUnitStage(unitId, 1);
  }

  function requestExitQuiz() {
    if (!quizState) return;
    if (quizState.finished) {
      goFromResult("map");
      return;
    }
    const answered = quizState.answers.length;
    const body =
      '<div style="display:grid;grid-template-columns:94px minmax(0,1fr);gap:16px;align-items:center"><svg class="mascot-svg" aria-hidden="true"><use href="#mascot"></use></svg><div><p style="margin:0 0 7px;font-size:15px;font-weight:850">已经完成 ' +
      answered +
      ' 题。</p><p style="margin:0;color:var(--muted);font-size:12px;line-height:1.75">答对的墨晶和墨墨的成长都会保留；本关的星星和完成奖励，要等全部题目做完才会结算。</p></div></div>';
    openModal(
      modalShell("先歇一会儿？", body, {
        footer:
          '<button type="button" class="btn btn-secondary" data-action="close-modal">继续闯关</button><button type="button" class="btn btn-coral" data-action="confirm-exit-quiz">保存并退出</button>'
      }),
      { size: "modal-small", label: "退出闯关", name: "exit-quiz" }
    );
  }

  function confirmExitQuiz() {
    clearQuiz();
    closeModal();
    updateChrome();
    renderApp();
    toast("已保存已经获得的墨晶和成长值。", "存");
  }

  // ───────────────────────────── Small page actions ─────────────────────────────

  function switchSemester(semester) {
    if (semester !== "up" && semester !== "down") return;
    state.ui.semester = semester;
    saveState();
    renderApp();
    playSound("click");
  }

  function filterWrong(unitId) {
    wrongFilter = unitId || "all";
    playSound("click");
    renderWrong();
  }

  function claimQuest(id) {
    const quest = QUEST_DEFS.find((item) => item.id === id);
    if (!quest) return;
    ensureDaily();
    if (state.daily.claimed.includes(id)) {
      toast("这份奖励已经领过啦。", "奖");
      return;
    }
    const progress = getQuestProgress(id);
    if (progress < quest.goal) {
      toast("还差一点点，完成后就能领取。", "奖");
      return;
    }
    state.daily.claimed.push(id);
    state.currency.ink = (state.currency.ink || 0) + quest.ink;
    const levelBefore = getPetInfo().level;
    if (quest.growth) state.pet.growth = (state.pet.growth || 0) + quest.growth;
    state.daily.inkEarned = (state.daily.inkEarned || 0) + quest.ink;
    ensureActivity(todayString()).ink = (ensureActivity(todayString()).ink || 0) + quest.ink;
    const levelAfter = getPetInfo().level;
    saveState();
    updateChrome();
    renderApp();
    playSound("reward");
    launchConfetti(22);
    toast(
      "领取成功：+" + quest.ink + " 墨晶" + (quest.growth ? "，墨墨成长 +" + quest.growth : "") + "。",
      "奖"
    );
    if (levelAfter > levelBefore) {
      window.setTimeout(() => toast("墨墨升级到 Lv." + levelAfter + " 啦！", "墨"), 500);
    }
  }

  function feedPet() {
    if (state.pet.fedDate === todayString()) {
      toast("墨墨今天已经吃饱啦，明天再来喂它吧。", "墨");
      return;
    }
    if ((state.currency.ink || 0) < 15) {
      toast("墨晶还差一点，去答对几道题就能赚到。", "墨");
      return;
    }
    state.currency.ink -= 15;
    state.pet.growth = (state.pet.growth || 0) + 25;
    state.pet.fedDate = todayString();
    saveState();
    updateChrome();
    renderPet();
    playSound("reward");
    playMascotVoice("feed");
    const mascot = mainEl.querySelector(".pet-mascot");
    if (mascot) {
      mascot.classList.add("is-happy");
      window.setTimeout(() => mascot.classList.remove("is-happy"), 900);
    }
    toast("墨墨吃得真开心！成长 +25。", "墨");
  }

  function patPet() {
    playSound("pop");
    playMascotVoice("pet_pat");
    const mascot = mainEl.querySelector(".pet-mascot");
    if (mascot) {
      mascot.classList.remove("is-bounce");
      void mascot.offsetWidth;
      mascot.classList.add("is-bounce");
      window.setTimeout(() => mascot.classList.remove("is-bounce"), 650);
    }
    toast("墨墨收到你的击掌啦！", "墨");
  }

  // ───────────────────────────── Event handling ─────────────────────────────

  function handleDocumentClick(event) {
    const target = event.target && event.target.closest ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.dataset.action;
    switch (action) {
      case "nav":
        playSound("click");
        navigate(target.dataset.view);
        break;
      case "toggle-sound":
        toggleSound();
        break;
      case "toggle-master-audio":
        toggleMasterAudio();
        break;
      case "toggle-music":
        toggleMusic();
        break;
      case "play-narration":
        playNarration(target.dataset.unit);
        break;
      case "open-parent":
        if (parentUnlocked) {
          playSound("click");
          navigate("parent");
        } else {
          openParentGate();
        }
        break;
      case "close-modal":
        closeModal();
        break;
      case "switch-semester":
        switchSemester(target.dataset.semester);
        break;
      case "start-daily":
        startDaily();
        break;
      case "start-extra":
        startExtra(target.dataset.type);
        break;
      case "open-unit":
        openUnitModal(target.dataset.unit);
        break;
      case "filter-wrong":
        filterWrong(target.dataset.unit || "all");
        break;
      case "start-wrong-all": {
        const entries = currentView === "wrong" ? getFilteredWrongEntries() : getWrongEntries();
        startWrongReview(entries.map((entry) => entry.id));
        break;
      }
      case "start-wrong-single":
        startWrongReview([target.dataset.id]);
        break;
      case "claim-quest":
        claimQuest(target.dataset.quest);
        break;
      case "feed-pet":
        feedPet();
        break;
      case "pat-pet":
        patPet();
        break;
      case "start-stage":
        startUnitStage(target.dataset.unit, Number(target.dataset.stage));
        break;
      case "start-lesson":
        openLessonModal(target.dataset.unit);
        break;
      case "lesson-step": {
        if (!lessonState) break;
        const step = Number(target.dataset.step);
        if (step <= lessonState.step || lessonState.visitedSteps.has(step)) changeLessonStep(step);
        break;
      }
      case "lesson-next":
        if (lessonState && lessonCanContinue()) changeLessonStep(lessonState.step + 1);
        break;
      case "lesson-prev":
        if (lessonState) changeLessonStep(lessonState.step - 1);
        break;
      case "lesson-hotspot":
        lessonHotspot(Number(target.dataset.index));
        break;
      case "lesson-card":
        lessonCard(Number(target.dataset.index));
        break;
      case "lesson-related":
        lessonRelated(Number(target.dataset.index));
        break;
      case "lesson-task-option":
        lessonTaskOption(Number(target.dataset.index));
        break;
      case "lesson-task-pick":
        lessonTaskPick(Number(target.dataset.orig));
        break;
      case "lesson-task-remove":
        lessonTaskRemove(Number(target.dataset.slot));
        break;
      case "lesson-task-reset":
        lessonTaskReset();
        break;
      case "lesson-task-submit":
        lessonTaskSubmit();
        break;
      case "finish-lesson":
        finishLesson();
        break;
      case "open-writing":
        openWritingModal(target.dataset.unit, target.dataset.char);
        break;
      case "clear-writing":
        clearWritingCanvas();
        break;
      case "finish-writing":
        finishWriting(target.dataset.unit, target.dataset.char);
        break;
      case "choose-scarf":
        chooseScarf(target.dataset.color);
        break;
      case "finish-onboard":
        finishOnboarding(false);
        break;
      case "skip-onboard":
        finishOnboarding(true);
        break;
      case "verify-gate":
        verifyParentGate();
        break;
      case "save-child-name":
        saveChildName();
        break;
      case "toggle-free-explore":
        toggleFreeExplore();
        break;
      case "export-data":
        exportLearningData();
        break;
      case "ask-reset":
        askResetProgress();
        break;
      case "confirm-reset":
        confirmResetProgress();
        break;
      case "print-report":
        playSound("click");
        window.print();
        break;
      case "exit-quiz":
        requestExitQuiz();
        break;
      case "confirm-exit-quiz":
        confirmExitQuiz();
        break;
      case "choose-option":
        handleChoice(Number(target.dataset.index));
        break;
      case "pick-token":
        pickToken(Number(target.dataset.orig));
        break;
      case "remove-order":
        removeOrder(Number(target.dataset.slot));
        break;
      case "reset-order":
        resetOrder();
        break;
      case "check-order":
        checkOrder();
        break;
      case "match-left":
        handleMatchLeft(Number(target.dataset.index));
        break;
      case "match-right":
        handleMatchRight(Number(target.dataset.index));
        break;
      case "next-question":
        nextQuestion();
        break;
      case "read-question":
        readCurrentQuestion();
        break;
      case "show-hint":
        showHint();
        break;
      case "result-go":
        goFromResult(target.dataset.view || "map");
        break;
      case "result-again":
        restartFromResult();
        break;
      case "result-next-unit":
        resultNextUnit(target.dataset.unit);
        break;
      default:
        break;
    }
  }

  function handleDocumentChange(event) {
    if (event.target && event.target.id === "dailyCountSelect") {
      const value = Number(event.target.value);
      if ([6, 8, 10].includes(value)) {
        state.settings.dailyCount = value;
        saveState();
        renderApp();
        playSound("click");
        toast("每日挑战已调整为 " + value + " 题。", "设");
      }
    }
    if (event.target && event.target.id === "musicVolumeInput") {
      const value = clamp(Number(event.target.value) || 22, 8, 40);
      state.settings.musicVolume = value;
      saveState();
      const label = document.getElementById("musicVolumeValue");
      if (label) label.textContent = value + "%";
      syncMusic();
    }
  }

  function handleKeydown(event) {
    if (event.key === "Escape") {
      if (modalRoot.children.length) {
        if (activeModal === "onboarding" && !state.onboarded) finishOnboarding(true);
        else closeModal();
        return;
      }
      if (quizRoot.children.length) {
        requestExitQuiz();
        return;
      }
    }
    if (event.key === "Enter" && modalRoot.children.length) {
      const activeId = document.activeElement && document.activeElement.id;
      if (activeModal === "gate" && activeId === "gateInput") {
        event.preventDefault();
        verifyParentGate();
        return;
      }
      if (activeModal === "onboarding" && activeId === "onboardName") {
        event.preventDefault();
        finishOnboarding(false);
        return;
      }
    }
    if (
      !modalRoot.children.length &&
      quizRoot.children.length &&
      quizState &&
      !quizState.finished &&
      !quizState.answered &&
      quizState.questions[quizState.index].type === "choice" &&
      !(event.target instanceof HTMLInputElement) &&
      !(event.target instanceof HTMLTextAreaElement)
    ) {
      const key = event.key.toLowerCase();
      let index = -1;
      if (["1", "2", "3", "4"].includes(key)) index = Number(key) - 1;
      else if (["a", "b", "c", "d"].includes(key)) index = "abcd".indexOf(key);
      if (index >= 0 && index < quizState.questions[quizState.index].displayOptions.length) {
        event.preventDefault();
        handleChoice(index);
        return;
      }
    }
    if (event.key === "Enter" || event.key === " ") {
      const roleTarget =
        event.target && event.target.closest ? event.target.closest('[role="button"]') : null;
      if (
        roleTarget &&
        !roleTarget.matches("button") &&
        !modalRoot.contains(roleTarget) &&
        !quizRoot.contains(roleTarget)
      ) {
        event.preventDefault();
        roleTarget.click();
      }
    }
  }

  function bindEvents() {
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("change", handleDocumentChange);
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("pointerdown", unlockAudio, true);
    document.addEventListener("keydown", unlockAudio, true);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (audioState.musicEl) audioState.musicEl.pause();
        stopVoice();
      } else {
        syncMusic();
      }
    });
    window.addEventListener("pagehide", stopVoice);
    modalRoot.addEventListener("click", (event) => {
      if (event.target && event.target.matches && event.target.matches("[data-modal-backdrop]")) {
        if (activeModal === "onboarding" && !state.onboarded) finishOnboarding(true);
        else closeModal();
      }
    });
  }

  function init() {
    ensureDaily();
    renderApp();
    bindEvents();
    if (!state.onboarded) {
      window.setTimeout(openOnboarding, 140);
    }
    if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {
          // Offline caching is optional; the game remains fully usable when served directly.
        });
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
