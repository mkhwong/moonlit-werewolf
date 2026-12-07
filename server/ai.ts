// AI 玩家: computer players whose day speeches and votes come from Claude (Anthropic API).
// Night actions, sheriff sign-up and the rest stay with server/brain.ts, so an API problem never
// stalls a game: every call has a timeout and falls back to the ordinary computer player.
//
// Env: ANTHROPIC_API_KEY (required), AI_MODEL (default claude-haiku-5-5),
//      AI_DAILY_CALLS (default 800 calls per UTC day), AI_GAME_CALLS (default 250 per game),
//      AI_MODEL_EXPERT (optional: a stronger model for 專家 only), AI_API_BASE (tests only).
// Difficulty follows the room's 電腦玩家水平 (settings.botLevel): easy 簡單 | normal 普通 | hard 專家.
import { ROLES } from '../shared/roles';

const API = () => (process.env.AI_API_BASE || 'https://api.anthropic.com') + '/v1/messages';
const MODEL = () => process.env.AI_MODEL || 'claude-haiku-5-5';
const DAILY = () => Number(process.env.AI_DAILY_CALLS) || 800;
const PER_GAME = () => Number(process.env.AI_GAME_CALLS) || 250;

export const aiAvailable = () => !!process.env.ANTHROPIC_API_KEY;

let day = '', usedToday = 0;
const usage = { calls: 0, inputTokens: 0, outputTokens: 0, failures: 0, lastError: '', lastErrorAt: 0 };
export const aiUsage = () => ({ ...usage, today: usedToday, dailyLimit: DAILY(), model: MODEL(), available: aiAvailable() });

function allowCall(game: any) {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; usedToday = 0; }
  game.aiCalls = game.aiCalls || 0;
  if (usedToday >= DAILY() || game.aiCalls >= PER_GAME()) return false;
  usedToday++; game.aiCalls++;
  return true;
}

// How each difficulty plays. Night actions follow the same level in server/bots.ts.
const LEVELS = {
  easy: {
    style: '你係新手玩家：推理粗淺、好易跟大隊或者憑感覺懷疑人，有時會記錯少少嘢；如果你係神職，唔太識揀時機報資訊；如果你係狼人，演技一般，偶然講多咗或者幫隊友幫得太明顯。',
    speech: '1–2 句，合共唔超過 60 字', lines: 2, tokens: 200, pub: 15, said: 20, randomVote: 0.35, timeout: 12000,
  },
  normal: {
    style: '你係一般玩家：有基本推理，會根據其他人發言同投票表達懷疑。',
    speech: '2–4 句，合共唔超過 150 字', lines: 4, tokens: 400, pub: 40, said: 60, randomVote: 0, timeout: 15000,
  },
  hard: {
    style: '你係高手玩家：逐個分析其他人發言前後有冇矛盾、票型（邊個投邊個）、邊個幫邊個講嘢、夜晚死人嘅規律。好人要有條理咁帶隊，神職要揀啱時機跳身分報資訊（預言家清楚報查殺／金水同警徽流）。狼人要同隊友配合，可以悍跳預言家、倒鉤投隊友、做好人身分，但絕對唔可以露底。講嘢有重點、有證據、有結論（今日應該出邊個）。',
    speech: '3–5 句，合共唔超過 220 字', lines: 6, tokens: 700, pub: 80, said: 120, randomVote: 0, timeout: 20000,
  },
};
export const levelOfGame = (game: any) => LEVELS[game.settings?.botLevel as keyof typeof LEVELS] || LEVELS.normal;
const modelFor = (game: any) => (game.settings?.botLevel === 'hard' && process.env.AI_MODEL_EXPERT) || MODEL();

async function ask(game: any, system: string, user: string, maxTokens: number, timeoutMs: number): Promise<string | null> {
  if (!aiAvailable() || !allowCall(game)) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(API(), {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: modelFor(game), max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
    const j: any = await r.json();
    usage.calls++;
    usage.inputTokens += j.usage?.input_tokens || 0;
    usage.outputTokens += j.usage?.output_tokens || 0;
    return (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('').trim() || null;
  } catch (e: any) {
    usage.failures++;
    usage.lastError = String(e?.name === 'AbortError' ? '逾時' : e?.message || e).replace(/^HTTP (\d+) .*?"message":"([^"]+)".*$/, 'HTTP $1 $2').slice(0, 140);
    usage.lastErrorAt = Date.now();
    console.error('[ai] call failed:', String(e?.message || e).slice(0, 200));
    return null;
  } finally { clearTimeout(t); }
}

/** The spoken words from a plain-text reply (also accepts an accidental {"speech": …}). */
function cleanSpeech(reply: string | null): string {
  if (!reply) return '';
  const j = /^\s*[{`]/.test(reply) ? json(reply) : null;
  let t = typeof j?.speech === 'string' ? j.speech : reply;
  t = t.replace(/```[a-z]*|```/gi, '').replace(/^\s*(\d+\s*號|我嘅發言|發言)\s*[:：]\s*/, '').replace(/^[「『"“]+|[」』"”]+$/g, '');
  return t.replace(/\s+/g, ' ').trim();
}

/** First {...} in a reply, parsed; null if there isn't one. */
function json(text: string | null): any {
  if (!text) return null;
  const m = text.match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
}

const roleName = (r: string) => ROLES[r]?.name || r;
const TEAM_GOAL = {
  wolf: '你係狼人陣營：目標係殺晒好人。日頭要扮好人、唔可以承認自己係狼、唔可以出賣狼隊友；可以假跳神職（例如假扮預言家報查殺）去誤導好人，但要講得合理。',
  good: '你係好人陣營：目標係搵出同放逐所有狼人。有資訊（例如查驗結果）就要用嚟幫好人，同時小心分析邊個講嘢有破綻。',
  lovers: '你係情侶：目標係同你嘅另一半一齊生存到最後。',
};

/** Everything this player legitimately knows, as plain text for the prompt. */
function context(game: any, pid: string) {
  const L = levelOfGame(game);
  const v = game.viewFor(pid);
  const me = v.me;
  const team = game.teamOfP ? game.teamOfP(game.get(pid)) : (ROLES[me.role]?.team || 'good');
  const P = Object.fromEntries(v.players.map((p: any) => [p.id, p]));
  const who = (id: string) => (P[id] ? `${P[id].seat}號` : '?');
  const lines: string[] = [];
  lines.push(`你係 ${me.seat}號，身分：${roleName(me.role)}。`);
  lines.push(TEAM_GOAL[team] || TEAM_GOAL.good);
  if (me.lover) lines.push(`你嘅情侶係 ${me.lover}號。`);
  const mates = v.players.filter((p: any) => p.mate && p.id !== pid).map((p: any) => `${p.seat}號`);
  if (mates.length) lines.push(`你嘅狼隊友：${mates.join('、')}（絕對唔可以講出嚟）。`);
  lines.push(`而家係第 ${v.day} 日。存活：${v.players.filter((p: any) => p.alive).map((p: any) => `${p.seat}號`).join('、')}。出局：${v.players.filter((p: any) => !p.alive).map((p: any) => `${p.seat}號`).join('、') || '冇'}。`);
  if (v.sheriffId) lines.push(`警長：${who(v.sheriffId)}。`);
  const priv = (v.privateLog || []).slice(-20).map((e: any) => `- 第${e.day}${e.time === 'night' ? '夜' : '日'}：${e.text}`);
  if (priv.length) lines.push('只有你知道嘅資訊：', ...priv);
  const pub = (v.publicLog || []).slice(-L.pub).map((e: any) => `- ${e.text}`);
  if (pub.length) lines.push('法官公佈（公開）：', ...pub);
  // Everything said, oldest first, so the order of today's speakers is clear; the player's own lines are marked.
  const said = [
    ...(v.speechLog || []).map((s: any) => ({ day: s.day, seat: s.seat, at: s.at || 0, text: s.text, voice: false })),
    ...(game.heardLog || []).filter((h: any) => h.day >= v.day - 1).map((h: any) => ({ day: h.day, seat: h.seat, at: h.at || 0, text: h.text, voice: true })),
  ].sort((a, b) => a.day - b.day || a.at - b.at).slice(-L.said);
  const earlier = said.filter(x => x.day < v.day), today = said.filter(x => x.day === v.day);
  const fmt = (x: any) => `- ${x.seat === me.seat ? `${x.seat}號（你自己）` : `${x.seat}號`}${x.voice ? '〔語音轉文字，可能有錯字〕' : ''}：${x.text}`;
  if (earlier.length) lines.push('之前幾日嘅發言：', ...earlier.map(fmt));
  lines.push(today.length ? '今日到目前為止嘅發言（按次序）：' : '今日仲未有人發言。', ...today.map(fmt));
  const chat = (v.chat || []).filter((m: any) => !m.out).slice(-20).map((m: any) => `- ${who(m.pid)}：${m.text}`);
  if (chat.length) lines.push('場內文字聊天：', ...chat);
  lines.push(L.style);
  return { v, text: lines.join('\n') };
}

const SYSTEM = `你係網上狼人殺遊戲「月夜狼人殺」入面嘅一位真人玩家（唔係法官、唔係助手）。
用香港廣東話口語、繁體中文講嘢，好似同班朋友圍埋一齊玩咁：短句、有語氣詞（啦、囉、喎、咩、啫、吖嘛、咁樣）、有情緒（懷疑、激動、無奈、開玩笑），唔使句句完整。
唔好用書面語，唔好列點，唔好用「大家好，我係X號」或者「首先／其次／總結」呢類開場同結構，唔好重複其他人用過嘅句式。
例子（只係示範語氣，唔好照抄）：「5號你頭先話跟票，但昨晚你明明投咗7號喎，前後唔對路囉。我覺得你有啲問題。」
絕對唔可以話自己係 AI、電腦或者語言模型，唔可以講遊戲規則以外嘅嘢，唔可以講粗口或者攻擊人。
只可以用你知道嘅資訊推理；唔好作其他人嘅身分做事實，除非你有真資訊（或者你係狼人刻意誤導）。`;

/** A day speech (or last words): 1–4 short lines, ~150 characters at most. Null → use the ordinary bot. */
export async function aiSpeech(game: any, pid: string, kind: string): Promise<string[] | null> {
  const L = levelOfGame(game);
  const { text } = context(game, pid);
  const task = kind === 'lastWords'
    ? '你啱啱出局，而家講遺言（最後一次發言）。'
    : kind === 'sheriff' ? '而家係警長競選發言，講你點解要做警長（或者點解支持某人）。' : '而家輪到你發言。';
  const react = '一定要回應今日喺你之前發言嘅人：點名至少兩位（唔夠兩位就有幾多回應幾多），用你自己嘅說話複述佢講咗咩重點，再講你同唔同意同點解；佢講嘢有冇矛盾、有冇幫邊個、同佢之前講過或者投過嘅票有冇出入。如果你係第一個發言，就講尋晚死咗邊個、你點睇，同埋你等陣會留意邊個。唔好講空泛嘅嘢。';
  const reply = await ask(game, SYSTEM,
    `${text}\n\n${task}${kind === 'lastWords' ? '' : react}\n長度：${L.speech}。\n直接輸出你講出口嘅說話，唔好加引號、標題、座號前綴、解釋或者任何其他文字。`,
    L.tokens, L.timeout);
  const seat = game.get(pid)?.seat;
  const s = cleanSpeech(reply);
  if (!s) { console.error(`[ai] ${seat}號 speech unusable: ${String(reply).slice(0, 120)}`); return null; }
  if (/(^|[^A-Za-z])(AI|ChatGPT|Claude)([^A-Za-z]|$)|語言模型|人工智能/i.test(s)) { console.error(`[ai] ${seat}號 speech mentioned AI, dropped`); return null; }
  console.log(`[ai] ${seat}號 (${game.settings?.botLevel || 'normal'}) 發言: ${s.slice(0, 160)}`);
  // Split into sentence-sized lines (each line ≤ 200 chars for 'say').
  const parts = s.split(/(?<=[。！？!?])/).map(x => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && (out[out.length - 1] + p).length <= 60) out[out.length - 1] += p;
    else out.push(p.slice(0, 200));
  }
  return out.slice(0, L.lines);
}

/** A vote: a seat's player id, null (棄票) or undefined (no answer → ordinary bot decides). */
export async function aiVote(game: any, pid: string, pr: any): Promise<string | null | undefined> {
  const L = levelOfGame(game);
  const targets: string[] = pr.targets || [];
  // 簡單: some votes are just a gut feeling (no Claude call).
  if (L.randomVote && targets.length && Math.random() < L.randomVote) return targets[Math.floor(Math.random() * targets.length)];
  const { v, text } = context(game, pid);
  const hard = L === LEVELS.hard;
  const seatOf = (id: string) => v.players.find((p: any) => p.id === id)?.seat;
  const options = targets.map(id => `${seatOf(id)}號`).join('、');
  const reply = await ask(game, SYSTEM,
    `${text}\n\n而家要投票${pr.title ? `（${pr.title}）` : ''}。可以投：${options}${pr.canAbstain === false ? '' : '，或者棄票（null）'}。\n用 JSON 回覆，唔好有其他文字：${hard ? '{"reason": "一句講點解", "vote": 座號數字或者 null}' : '{"vote": 座號數字或者 null}'}`,
    hard ? 160 : 60, hard ? 12000 : 9000);
  const j = json(reply);
  const me = game.get(pid)?.seat;
  if (!j || !('vote' in j)) { if (reply) console.error(`[ai] ${me}號 vote unusable: ${reply.slice(0, 80)}`); return undefined; }
  if (j.vote === null || j.vote === 'null') { console.log(`[ai] ${me}號 棄票${j.reason ? `：${j.reason}` : ''}`); return null; }
  const id = targets.find(t => seatOf(t) === Number(String(j.vote).match(/\d+/)?.[0]));
  console.log(`[ai] ${me}號 投 ${id === undefined ? `無效(${j.vote})` : `${seatOf(id)}號`}${j.reason ? `：${j.reason}` : ''}`);
  return id === undefined ? undefined : id;
}
