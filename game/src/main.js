// TRANSMUTE! — the word alchemy game.
//
// Every apprentice knows the Great Work: turn LEAD into GOLD. In this
// alchemist's workshop you do it with words. Each transmutation gives you
// a START word and a TARGET word, and you climb the ladder between them
// one letter at a time: every word you place must be a real word from the
// dictionary and must differ from the word below it by EXACTLY ONE LETTER.
//
//   LEAD -> LOAD -> GOAD -> GOLD   (the final transmutation, par 3)
//
// Systems that make the ladder a game and not a worksheet:
//   * ESSENCE — every transmutation starts with 100 essence. Placing a
//     word costs 4, a fizzle costs 6, asking for a hint costs 10. Run
//     dry and the brew evaporates: you lose a vial and start that
//     transmutation over.
//   * FIZZLES — a guess that is not a word, repeats the word below, or
//     changes two or more letters makes the flask fizzle and shake.
//     Three fizzles in one transmutation crack a vial too.
//   * PAR — each ladder's par is its true shortest path (the dictionary
//     graph is searched breadth-first, so par is provably minimal).
//     Finish under par for a fat elixir bonus; match it exactly for a
//     PERFECT MEASURE bonus.
//   * HINTS — press TAB and the master alchemist whispers the next word on
//     a shortest path from wherever you stand. It costs essence, and the
//     shortest path is recomputed from your current word, so a hint
//     never strands you even if you wandered off the ideal route.
//   * THE CAMPAIGN — ten transmutations of rising ambition: 3-letter
//     words, then 4, then 5, longer and longer ladders, and at the end
//     the classic itself: LEAD into GOLD. Three vials for the whole
//     campaign. Complete all ten and the flask turns to gold — the
//     Philosopher's Stone, a score, and a rank (Apprentice, Alchemist,
//     or Grand Alchemist).
//
// The dictionary (2,300+ common words, 3–5 letters) lives in words.js.
// Ladders are dealt by BFS over the one-letter graph, so every deal is
// guaranteed solvable at exactly its par. All art is drawn on the canvas
// at runtime — the lab, the shelves of bottles, the great flask with its
// rising liquid and bubbles, the glass ladder, the campaign flasks —
// there are no image assets. Seeded RNG (mulberry32); deterministic
// ?shot=title|play|deep|win scenes exist so screenshots always show the same
// game. Vanilla JS, ES modules, no dependencies.

import { WORD_SET, pickLadder, bfsPath } from "./words.js";

// ---------- deterministic RNG ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get("seed") || "20261204", 10) || 20261204;
const rng = mulberry32(seed);
const shot = params.get("shot");

// ---------- the campaign: ten transmutations ----------
const CAMPAIGN = [
  { len: 3, dist: 2 }, { len: 3, dist: 3 },
  { len: 4, dist: 3 }, { len: 4, dist: 3 },
  { len: 4, dist: 4 }, { len: 4, dist: 4 },
  { len: 5, dist: 3 }, { len: 5, dist: 4 },
  { len: 4, dist: 5 },
  { fixed: ["LEAD", "LOAD", "GOAD", "GOLD"] },
];
const LIQUID_HUES = [168, 190, 210, 265, 300, 330, 20, 45, 90, 48];

// ---------- state ----------
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
const W = 1280, H = 800;

let state = "title"; // title | play | solved | over | win
let tick = 0;
let level = 0;              // campaign index
let ladder = null;          // {start, target, path, par}
let steps = [];             // words placed, starting with the start word
let input = "";
let essence = 100;
let fizzles = 0;
let vials = 3;
let score = 0;
let totalSteps = 0;
let perfects = 0;
let solvedAt = 0;
let shake = 0;
let message = "";
let messageKind = "";       // good | bad | info
let log = [];
let hintWord = "";
let bubbles = [];

function say(text, kind = "info") { message = text; messageKind = kind; }
function logLine(text) { log.unshift(text); log = log.slice(0, 7); }

function dealLevel() {
  const cfg = CAMPAIGN[level];
  if (cfg.fixed) {
    ladder = { start: cfg.fixed[0], target: cfg.fixed[cfg.fixed.length - 1], path: cfg.fixed, par: cfg.fixed.length - 1 };
  } else {
    ladder = pickLadder(rng, cfg.len, cfg.dist);
  }
  steps = [ladder.start];
  input = ""; hintWord = ""; fizzles = 0; essence = 100;
  bubbles = [];
  logLine(`No. ${level + 1}: ${ladder.start} → ${ladder.target} (par ${ladder.par})`);
}

function startCampaign() {
  level = 0; score = 0; vials = 3; totalSteps = 0; perfects = 0; log = [];
  dealLevel();
  state = "play";
  say(`Transmutation No. 1: turn ${ladder.start} into ${ladder.target}. One letter at a time.`, "info");
}

function currentWord() { return steps[steps.length - 1]; }

function diffCount(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

function crackVial(reason) {
  vials--;
  shake = 18;
  if (vials <= 0) {
    state = "over";
    say("", "info");
    return;
  }
  logLine(`${reason} A vial cracks! ${vials} left.`);
  steps = [ladder.start];
  input = ""; hintWord = ""; fizzles = 0; essence = 100;
  say(`${reason} The ladder resets — climb again.`, "bad");
}

function placeWord() {
  const w = input.toUpperCase();
  const cur = currentWord();
  if (w.length !== cur.length) { fizzle(`A ${cur.length}-letter word is needed.`); return; }
  if (w === cur) { fizzle("That is the word you already stand on."); return; }
  if (!WORD_SET.has(w)) { fizzle(`"${w}" is not in the alchemist's dictionary.`); return; }
  const d = diffCount(w, cur);
  if (d !== 1) { fizzle(`Too violent — that changes ${d} letters. Exactly ONE.`); return; }
  // a clean step up the ladder
  steps.push(w);
  input = ""; hintWord = "";
  essence -= 4;
  totalSteps++;
  const gained = 40 + w.length * 10;
  score += gained;
  logLine(`${cur} → ${w}  (+${gained})`);
  if (w === ladder.target) { solveLevel(); return; }
  say(`${cur} becomes ${w}. ${ladder.par - (steps.length - 1)} from par — keep climbing.`, "good");
  if (essence <= 0) crackVial("The essence ran dry and the brew evaporated.");
}

function fizzle(why) {
  fizzles++;
  essence -= 6;
  shake = 12;
  input = "";
  logLine(`Fizzle! ${why}`);
  if (fizzles >= 3) { crackVial("Three fizzles in one brew."); return; }
  if (essence <= 0) { crackVial("The essence ran dry and the brew evaporated."); return; }
  say(`Fizzle! ${why}`, "bad");
}

function solveLevel() {
  const used = steps.length - 1;
  let bonus = 100 + Math.max(0, essence) * 2;
  let note = `base +${100 + Math.max(0, essence) * 2}`;
  if (used < ladder.par) { bonus += (ladder.par - used) * 150; note += `, under par +${(ladder.par - used) * 150}`; }
  if (used === ladder.par) { bonus += 75; perfects++; note += ", PERFECT MEASURE +75"; }
  score += bonus;
  logLine(`✦ ${ladder.start} → ${ladder.target} in ${used} steps! Bonus ${bonus} (${note})`);
  say(`TRANSMUTED! ${ladder.target} in ${used} steps — bonus ${bonus}.`, "good");
  state = "solved";
  solvedAt = tick;
}

function useHint() {
  if (state !== "play" || essence < 10) { if (essence < 10) say("Not enough essence for a hint (needs 10).", "bad"); return; }
  const path = bfsPath(currentWord(), ladder.target);
  if (path && path.length > 1) {
    essence -= 10;
    hintWord = path[1];
    input = hintWord;
    logLine(`The master whispers: try ${hintWord}. (−10 essence)`);
    say(`Hint placed in the tiles: ${hintWord}. Press ENTER to use it.`, "info");
  }
}

window.addEventListener("keydown", (e) => {
  if (state === "title" || state === "over" || state === "win") {
    if (e.key === "Enter") startCampaign();
    return;
  }
  if (state === "solved") return;
  if (e.key === "Tab") {
    useHint();
    e.preventDefault();
    return;
  }
  if (/^[a-zA-Z]$/.test(e.key) && input.length < currentWord().length) {
    input += e.key.toUpperCase();
  } else if (e.key === "Backspace") {
    input = input.slice(0, -1);
  } else if (e.key === "Enter") {
    if (input.length) placeWord();
  }
  if (["Backspace", " "].includes(e.key)) e.preventDefault();
});

// ---------- drawing helpers ----------
function text(str, x, y, size, color, align = "left", font = "Georgia, serif", weight = "") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const BRASS = "#b08d57", GOLD = "#e8b64c", PARCH = "#d8cfb8", DIM = "#8fa0b5";

function drawLab() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#131b2c"); g.addColorStop(1, "#0b0f18");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // lamp glow
  const rg = ctx.createRadialGradient(600, 130, 30, 600, 130, 420);
  rg.addColorStop(0, "rgba(232,182,76,0.16)"); rg.addColorStop(1, "rgba(232,182,76,0)");
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // shelves with bottles (left and right edges)
  ctx.fillStyle = "#241a12";
  for (const sy of [150, 250]) { ctx.fillRect(8, sy, 150, 8); ctx.fillRect(1122, sy, 150, 8); }
  const bottleCols = ["#3f6d5a", "#5a4a7a", "#7a4a3a", "#3a5a7a", "#6d5a2e"];
  for (let s = 0; s < 2; s++) {
    for (let i = 0; i < 4; i++) {
      for (const baseX of [18, 1132]) {
        const bx = baseX + i * 36, by = [150, 250][s];
        ctx.fillStyle = bottleCols[(i + s * 2) % bottleCols.length];
        roundRect(bx, by - 34 - (i % 2) * 8, 20, 34 + (i % 2) * 8, 5); ctx.fill();
        ctx.fillRect(bx + 6, by - 44 - (i % 2) * 8, 8, 12);
      }
    }
  }
}

function drawBench(y) {
  ctx.fillStyle = "#2a1d12"; ctx.fillRect(370, y, 460, 14);
  ctx.fillStyle = "#1c130b"; ctx.fillRect(390, y + 14, 420, 9);
}

function drawFlask(cx, cy, r, hue, fillFrac, goldMode = false, cracked = false) {
  const sx = shake > 0.3 ? Math.sin(tick * 3.1) * shake * 0.35 : 0;
  cx += sx;
  // stand
  ctx.fillStyle = "#3a2a18";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy + r + 26); ctx.lineTo(cx + r * 0.62, cy + r + 26);
  ctx.lineTo(cx + r * 0.34, cy + r * 0.55); ctx.lineTo(cx - r * 0.34, cy + r * 0.55);
  ctx.closePath(); ctx.fill();
  // neck
  ctx.fillStyle = "rgba(170,200,225,0.20)";
  ctx.fillRect(cx - 21, cy - r - 54, 42, 62);
  ctx.strokeStyle = "rgba(200,225,250,0.55)"; ctx.lineWidth = 2;
  ctx.strokeRect(cx - 21, cy - r - 54, 42, 62);
  ctx.fillStyle = "rgba(170,200,225,0.35)";
  ctx.fillRect(cx - 27, cy - r - 60, 54, 9);
  // body glass
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(150,185,220,0.10)"; ctx.fill();
  // liquid (clipped to the body)
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.clip();
  const top = cy + r - 5 - fillFrac * (2 * r - 10);
  const lg = ctx.createLinearGradient(0, top, 0, cy + r);
  if (goldMode) { lg.addColorStop(0, "#ffd968"); lg.addColorStop(1, "#c8862a"); }
  else { lg.addColorStop(0, `hsl(${hue},75%,58%)`); lg.addColorStop(1, `hsl(${hue},80%,38%)`); }
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r);
  for (let x = -r; x <= r; x += 8) ctx.lineTo(cx + x, top + Math.sin(tick * 0.06 + x * 0.08) * 3);
  ctx.lineTo(cx + r, cy + r); ctx.closePath(); ctx.fill();
  // bubbles
  for (const b of bubbles) {
    ctx.beginPath(); ctx.arc(cx + b.x, cy + b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fill();
  }
  ctx.restore();
  // glass outline + shine
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(205,230,250,0.65)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 9, Math.PI * 0.85, Math.PI * 1.25);
  ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 5; ctx.stroke();
  if (cracked) {
    ctx.strokeStyle = "rgba(230,240,250,0.8)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - r + 12); ctx.lineTo(cx - 6, cy - 30); ctx.lineTo(cx - 22, cy + 8);
    ctx.lineTo(cx - 4, cy + 44); ctx.lineTo(cx - 14, cy + r - 14); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 30); ctx.lineTo(cx + 26, cy - 12); ctx.lineTo(cx + 40, cy + 22); ctx.stroke();
  }
}

function drawLadder() {
  const px = 36, pw = 320;
  roundRect(px, 78, pw, 622, 12);
  ctx.fillStyle = "rgba(24,32,48,0.92)"; ctx.fill();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2; ctx.stroke();
  text("THE LADDER", px + pw / 2, 106, 21, GOLD, "center", "Georgia, serif", "bold");
  const slots = ladder.par + 1;
  const rungH = 52;
  // the ladder stretches the panel: start rung at the bottom, target at top
  const topY = 138, bottomY = 640 - rungH;
  const stepY = slots > 1 ? (bottomY - topY) / (slots - 1) : 0;
  for (let idx = 0; idx < slots; idx++) {
    const yy = bottomY - idx * stepY;
    const word = steps[idx];
    const isTarget = idx === ladder.par;
    const isCurrent = idx === steps.length - 1;
    roundRect(px + 22, yy, pw - 44, rungH, 9);
    if (word) {
      ctx.fillStyle = isTarget ? "rgba(232,182,76,0.28)" : isCurrent ? "rgba(90,140,200,0.30)" : "rgba(120,150,190,0.16)";
      ctx.fill();
      ctx.strokeStyle = isTarget ? GOLD : isCurrent ? "#7db3e8" : "rgba(160,180,205,0.5)";
      ctx.lineWidth = isTarget || isCurrent ? 3 : 1.5; ctx.stroke();
      text(word, px + pw / 2, yy + rungH / 2 + 1, 27, isTarget ? GOLD : "#eef3fa", "center", "Georgia, serif", "bold");
    } else {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = isTarget ? GOLD : "rgba(150,170,200,0.45)";
      ctx.lineWidth = isTarget ? 2.5 : 1.5; ctx.stroke();
      ctx.setLineDash([]);
      text(isTarget ? ladder.target : "· · ·", px + pw / 2, yy + rungH / 2 + 1, isTarget ? 27 : 20,
        isTarget ? GOLD : "rgba(160,180,205,0.55)", "center", "Georgia, serif", "bold");
    }
    if (idx > 0) {
      text("↑ one letter", px + pw / 2, yy + rungH + (stepY - rungH) / 2 + 1, 12.5, "rgba(160,180,205,0.6)", "center", "system-ui, sans-serif");
    }
  }
  text(`PAR ${ladder.par} STEPS`, px + pw / 2, 668, 16, PARCH, "center", "system-ui, sans-serif", "bold");
}

function drawTiles() {
  const len = currentWord().length;
  const tw = 56, th = 66, gap = 10;
  const totalW = len * tw + (len - 1) * gap;
  const x0 = 600 - totalW / 2, y = 596;
  text("YOUR NEXT WORD", 600, 566, 15, DIM, "center", "system-ui, sans-serif", "bold");
  for (let i = 0; i < len; i++) {
    const x = x0 + i * (tw + gap);
    const ch = input[i];
    roundRect(x, y, tw, th, 8);
    if (ch) {
      ctx.fillStyle = hintWord && input === hintWord ? "rgba(150,110,220,0.35)" : "rgba(232,182,76,0.22)";
      ctx.fill();
      ctx.strokeStyle = hintWord && input === hintWord ? "#b79ae0" : GOLD; ctx.lineWidth = 2.5; ctx.stroke();
      text(ch, x + tw / 2, y + th / 2 + 2, 36, "#fff", "center", "Georgia, serif", "bold");
    } else {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(160,180,205,0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawPanel() {
  const px = 848, pw = 396;
  roundRect(px, 78, pw, 622, 12);
  ctx.fillStyle = "rgba(24,32,48,0.92)"; ctx.fill();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2; ctx.stroke();
  // essence
  text("ESSENCE", px + 24, 108, 16, PARCH, "left", "system-ui, sans-serif", "bold");
  text(String(Math.max(0, essence)), px + pw - 24, 108, 18, essence <= 25 ? "#e86a5a" : GOLD, "right", "system-ui, sans-serif", "bold");
  roundRect(px + 24, 122, pw - 48, 16, 8);
  ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fill();
  roundRect(px + 24, 122, (pw - 48) * Math.max(0, essence) / 100, 16, 8);
  ctx.fillStyle = essence <= 25 ? "#e86a5a" : "#58b368"; ctx.fill();
  // steps / par / fizzles
  text(`STEPS TAKEN  ${steps.length - 1} / PAR ${ladder.par}`, px + 24, 162, 16.5, "#eef3fa", "left", "system-ui, sans-serif", "bold");
  text(`FIZZLES  ${fizzles} / 3`, px + 24, 188, 16.5, fizzles ? "#e8a05a" : DIM, "left", "system-ui, sans-serif");
  // vials
  text("VIALS", px + 24, 222, 16, PARCH, "left", "system-ui, sans-serif", "bold");
  for (let i = 0; i < 3; i++) {
    const vx = px + 96 + i * 40, vy = 208;
    ctx.beginPath();
    ctx.moveTo(vx + 8, vy); ctx.lineTo(vx + 16, vy); ctx.lineTo(vx + 19, vy + 10);
    ctx.lineTo(vx + 22, vy + 26); ctx.quadraticCurveTo(vx + 12, vy + 34, vx + 2, vy + 26);
    ctx.lineTo(vx + 5, vy + 10); ctx.closePath();
    if (i < vials) { ctx.fillStyle = "rgba(88,179,104,0.55)"; ctx.fill(); ctx.strokeStyle = "#9ad8a8"; }
    else { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fill(); ctx.strokeStyle = "rgba(160,180,205,0.4)"; }
    ctx.lineWidth = 1.5; ctx.stroke();
  }
  // campaign flasks
  text("THE GREAT WORK — 10 TRANSMUTATIONS", px + 24, 262, 14.5, PARCH, "left", "system-ui, sans-serif", "bold");
  for (let i = 0; i < 10; i++) {
    const fx = px + 30 + (i % 5) * 72, fy = 282 + Math.floor(i / 5) * 52;
    ctx.beginPath(); ctx.arc(fx + 16, fy + 22, 15, 0, Math.PI * 2);
    if (i < level || state === "win") { ctx.fillStyle = "rgba(232,182,76,0.75)"; ctx.fill(); ctx.strokeStyle = GOLD; }
    else if (i === level) {
      ctx.fillStyle = `hsla(${LIQUID_HUES[i]},75%,55%,${0.45 + 0.25 * Math.sin(tick * 0.08)})`; ctx.fill();
      ctx.strokeStyle = "#eef3fa";
    } else { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fill(); ctx.strokeStyle = "rgba(160,180,205,0.4)"; }
    ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(fx + 11, fy - 2, 10, 10);
    text(String(i + 1), fx + 16, fy + 22, 12, i < level || state === "win" ? "#23180a" : DIM, "center", "system-ui, sans-serif", "bold");
  }
  // log
  text("ALCHEMIST'S LOG", px + 24, 402, 15, PARCH, "left", "system-ui, sans-serif", "bold");
  ctx.strokeStyle = "rgba(176,141,87,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(px + 24, 416); ctx.lineTo(px + pw - 24, 416); ctx.stroke();
  let ly = 438;
  for (const line of log) {
    // simple wrap at 44 chars
    const words = line.split(" ");
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > 46) { text(cur.trim(), px + 24, ly, 13.5, "#c9d4e4", "left", "system-ui, sans-serif"); ly += 17; cur = w; }
      else cur += " " + w;
    }
    text(cur.trim(), px + 24, ly, 13.5, "#c9d4e4", "left", "system-ui, sans-serif");
    ly += 24;
    if (ly > 676) break;
  }
}

function drawTopBar() {
  ctx.fillStyle = "rgba(10,14,22,0.85)"; ctx.fillRect(0, 0, W, 54);
  ctx.strokeStyle = BRASS; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, 54); ctx.lineTo(W, 54); ctx.stroke();
  text("TRANSMUTE!", 28, 28, 24, GOLD, "left", "Georgia, serif", "bold");
  text(`TRANSMUTATION ${Math.min(level + 1, 10)} / 10`, W / 2, 28, 19, PARCH, "center", "system-ui, sans-serif", "bold");
  text(`SCORE ${score.toLocaleString("en-US")}`, W - 28, 28, 21, GOLD, "right", "system-ui, sans-serif", "bold");
}

function drawPlay() {
  drawLab();
  drawTopBar();
  drawLadder();
  drawBench(534);
  // flask: fill = steps climbed toward par (min 1 rung of liquid)
  const fill = Math.min(1, (steps.length - 1) / Math.max(1, ladder.par)) * 0.82 + 0.10;
  drawFlask(600, 392, 118, LIQUID_HUES[level], state === "solved" ? 0.95 : fill, state === "solved");
  text(`${ladder.start}  →  ${ladder.target}`, 600, 158, 30, "#eef3fa", "center", "Georgia, serif", "bold");
  text("change exactly ONE letter per step", 600, 188, 16, DIM, "center", "system-ui, sans-serif");
  drawTiles();
  if (message) {
    text(message, 600, 700, 18, messageKind === "bad" ? "#e88a7a" : messageKind === "good" ? "#8fd89a" : PARCH, "center", "system-ui, sans-serif", messageKind === "info" ? "" : "bold");
  }
  drawPanel();
  ctx.fillStyle = "rgba(10,14,22,0.8)"; ctx.fillRect(0, 752, W, 48);
  text("TYPE a word  ·  ENTER place it  ·  TAB hint from the master (10 essence)  ·  BACKSPACE erase", W / 2, 776, 15.5, DIM, "center", "system-ui, sans-serif");
}

function drawTitle() {
  drawLab();
  drawBench(470);
  drawFlask(600, 330, 118, 48, 0.92, true);
  text("TRANSMUTE!", W / 2, 108, 84, GOLD, "center", "Georgia, serif", "bold");
  text("t h e   w o r d   a l c h e m y   g a m e", W / 2, 158, 20, PARCH, "center", "system-ui, sans-serif");
  // the hook: the classic ladder itself
  const words = ["LEAD", "LOAD", "GOAD", "GOLD"];
  const cw = 128, chh = 54, gapx = 42;
  const totalW = words.length * cw + (words.length - 1) * gapx;
  let x = W / 2 - totalW / 2;
  for (let i = 0; i < words.length; i++) {
    roundRect(x, 512, cw, chh, 9);
    ctx.fillStyle = i === 3 ? "rgba(232,182,76,0.30)" : "rgba(120,150,190,0.16)"; ctx.fill();
    ctx.strokeStyle = i === 3 ? GOLD : "rgba(160,180,205,0.6)"; ctx.lineWidth = 2; ctx.stroke();
    text(words[i], x + cw / 2, 512 + chh / 2 + 1, 27, i === 3 ? GOLD : "#eef3fa", "center", "Georgia, serif", "bold");
    if (i < 3) text("→", x + cw + gapx / 2, 512 + chh / 2, 26, GOLD, "center");
    x += cw + gapx;
  }
  text("Turn LEAD into GOLD — one letter at a time.", W / 2, 606, 24, "#eef3fa", "center", "Georgia, serif", "italic");
  text("Ten transmutations — three letters, then four, then five. Three vials. Mind your essence.", W / 2, 642, 17, DIM, "center", "system-ui, sans-serif");
  if (Math.floor(tick / 28) % 2 === 0) text("— press ENTER to begin the Great Work —", W / 2, 706, 21, GOLD, "center", "Georgia, serif", "bold");
}

function rankFor(s) { return s >= 6000 ? "GRAND ALCHEMIST" : s >= 3200 ? "ALCHEMIST" : "APPRENTICE OF THE GREAT WORK"; }

function drawWin() {
  drawLab();
  drawBench(510);
  drawFlask(600, 360, 128, 48, 0.95, true);
  text("THE PHILOSOPHER'S STONE", W / 2, 116, 52, GOLD, "center", "Georgia, serif", "bold");
  text("LEAD has become GOLD. The Great Work is complete.", W / 2, 162, 20, PARCH, "center", "Georgia, serif", "italic");
  text(`FINAL SCORE  ${score.toLocaleString("en-US")}`, W / 2, 576, 30, GOLD, "center", "system-ui, sans-serif", "bold");
  text(`Rank: ${rankFor(score)}   ·   ${totalSteps} steps climbed   ·   ${perfects} perfect measures   ·   ${vials} vials unbroken`, W / 2, 618, 17.5, "#eef3fa", "center", "system-ui, sans-serif");
  if (Math.floor(tick / 28) % 2 === 0) text("— press ENTER to work the Great Work again —", W / 2, 676, 19, GOLD, "center", "Georgia, serif", "bold");
}

function drawOver() {
  drawLab();
  drawBench(510);
  drawFlask(600, 360, 128, LIQUID_HUES[level], 0.35, false, true);
  text("THE GREAT WORK FAILS — FOR NOW", W / 2, 116, 44, "#e88a7a", "center", "Georgia, serif", "bold");
  text(`The last vial cracked during transmutation ${level + 1} of 10.`, W / 2, 162, 20, PARCH, "center", "Georgia, serif", "italic");
  text(`SCORE  ${score.toLocaleString("en-US")}`, W / 2, 576, 30, GOLD, "center", "system-ui, sans-serif", "bold");
  text(`${level} transmutations completed   ·   ${totalSteps} steps climbed   ·   ${perfects} perfect measures`, W / 2, 618, 17.5, "#eef3fa", "center", "system-ui, sans-serif");
  if (Math.floor(tick / 28) % 2 === 0) text("— press ENTER to try again —", W / 2, 676, 19, GOLD, "center", "Georgia, serif", "bold");
}

// ---------- screenshot scenes (deterministic) ----------
if (shot === "play") {
  level = 4;
  ladder = { start: "COLD", target: "WARM", path: ["COLD", "CORD", "WORD", "WARD", "WARM"], par: 4 };
  steps = ["COLD", "CORD", "WORD"];
  input = "WAR";
  essence = 68; fizzles = 1; vials = 3; score = 1240; totalSteps = 9; perfects = 1;
  log = [
    "CORD → WORD  (+80)",
    "Fizzle! \"WURD\" is not in the dictionary.",
    "COLD → CORD  (+80)",
    "No. 5: COLD → WARM (par 4)",
    "✦ BANK → BARK in 3 steps! PERFECT MEASURE +75",
  ];
  say("WARD is one step from WARM — finish it.", "info");
  state = "play";
} else if (shot === "deep") {
  // No. 8 — a five-letter transmutation, deep in the campaign: two steps
  // climbed, one fizzle, and the master's hint whispering the next word.
  level = 7;
  ladder = { start: "PLANT", target: "SLAVE", path: ["PLANT", "PLANE", "PLATE", "SLATE", "SLAVE"], par: 4 };
  steps = ["PLANT", "PLANE", "PLATE"];
  input = "SLATE"; hintWord = "SLATE";
  essence = 64; fizzles = 1; vials = 3; score = 3860; totalSteps = 24; perfects = 2;
  log = [
    "The master whispers: try SLATE. (−10 essence)",
    "PLANE → PLATE  (+80)",
    "Fizzle! \"PLATS\" is not in the dictionary.",
    "PLANT → PLANE  (+80)",
    "No. 8: PLANT → SLAVE (par 4)",
    "✦ COLD → WARM in 4 steps! PERFECT MEASURE +75",
  ];
  say("Hint placed in the tiles: SLATE. Press ENTER to use it.", "info");
  state = "play";
} else if (shot === "end" || shot === "win") {
  level = 9; score = 6480; totalSteps = 41; perfects = 3; vials = 2;
  state = "win";
} else if (shot === "start" || shot === "title") {
  state = "title";
}

// ---------- main loop ----------
function frame() {
  tick++;
  if (shake > 0.3) shake *= 0.88; else shake = 0;
  // bubbles rise inside the flask while playing
  if ((state === "play" || state === "solved") && tick % 7 === 0 && bubbles.length < 26) {
    bubbles.push({ x: (Math.sin(tick * 12.9898) * 43758.5453 % 1) * 150 - 75, y: 105, r: 2.5 + (tick % 5), spd: 0.7 + (tick % 3) * 0.3 });
  }
  for (const b of bubbles) { b.y -= b.spd; if (b.y < -105) b.y = 105; }
  if (state === "solved" && tick - solvedAt > 110) {
    level++;
    if (level >= CAMPAIGN.length) { state = "win"; }
    else { dealLevel(); state = "play"; say(`Transmutation No. ${level + 1}: turn ${ladder.start} into ${ladder.target}.`, "info"); }
  }
  ctx.clearRect(0, 0, W, H);
  if (state === "title") drawTitle();
  else if (state === "win") drawWin();
  else if (state === "over") drawOver();
  else drawPlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
