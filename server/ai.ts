// AI 玩家: computer players whose day speeches and votes come from Claude (Anthropic API).
// Night actions, sheriff sign-up and the rest stay with server/brain.ts, so an API problem never
// stalls a game: every call has a timeout and falls back to the ordinary computer player.
//
// Env: ANTHROPIC_API_KEY (required), AI_MODEL (default claude-haiku-5-5),
//      AI_DAILY_CALLS (default 800 calls per UTC day), AI_GAME_CALLS (default 250 per game),
//      AI_API_BASE (tests only).
import { ROLES } from '../shared/roles';

const API = () => (process.env.AI_API_BASE || 'https://api.anthropic.com') + '/v1/messages';
const MODEL = () => process.env.AI_MODEL || 'claude-haiku-5-5';
const DAILY = () => Number(process.env.AI_DAILY_CALLS) || 800;
const PER_GAME = () => Number(process.env.AI_GAME_CALLS) || 250;

export const aiAvailable = () => !!process.env.ANTHROPIC_API_KEY;

let day = '', usedToday = 0;
const usage = { calls: 0, inputTokens: 0, outputTokens: 0, failures: 0 };
export const aiUsage = () => ({ ...usage, today: usedToday, dailyLimit: DAILY(), model: MODEL(), available: aiAvailable() });

function allowCall(game: any) {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; usedToday = 0; }
  game.aiCalls = game.aiCalls || 0;
  if (usedToday >= DAILY() || game.aiCalls >= PER_GAME()) return false;
  usedToday++; game.aiCalls++;
  return true;
}

async function ask(game: any, system: string, user: string, maxTokens: number, timeoutMs: number): Promise<string | null> {
  if (!aiAvailable() || !allowCall(game)) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(API(), {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL(), max_tokens: maxTokens, temperature: 0.9, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
    const j: any = await r.json();
    usage.calls++;
    usage.inputTokens += j.usage?.input_tokens || 0;
    usage.outputTokens += j.usage?.output_tokens || 0;
    return (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('').trim() || null;
  } catch (e: any) {
    usage.failures++;
    console.error('[ai] call failed:', String(e?.message || e).slice(0, 200));
    return null;
  } finally { clearTimeout(t); }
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
  const pub = (v.publicLog || []).slice(-40).map((e: any) => `- ${e.text}`);
  if (pub.length) lines.push('法官公佈（公開）：', ...pub);
  const said: string[] = [];
  for (const s of (v.speechLog || []).slice(-60)) said.push(`- 第${s.day}日 ${s.seat}號（文字）：${s.text}`);
  for (const h of (game.heardLog || []).filter((h: any) => h.day >= v.day - 1).slice(-60)) said.push(`- 第${h.day}日 ${h.seat}號（語音）：${h.text}`);
  if (said.length) lines.push('其他玩家發言（語音係自動轉文字，可能有錯字）：', ...said);
  const chat = (v.chat || []).filter((m: any) => !m.out).slice(-20).map((m: any) => `- ${who(m.pid)}：${m.text}`);
  if (chat.length) lines.push('場內文字聊天：', ...chat);
  return { v, text: lines.join('\n') };
}

const SYSTEM = `你係網上狼人殺遊戲「月夜狼人殺」入面嘅一位玩家（唔係法官、唔係助手）。
用香港廣東話口語、繁體中文講嘢，好似真人朋友聚會玩狼人殺咁自然：短句、有語氣、會提其他人嘅座號（例如「3號頭先講…」）。
絕對唔可以話自己係 AI、電腦或者語言模型，唔可以講遊戲規則以外嘅嘢，唔可以講粗口或者攻擊人。
只可以用你知道嘅資訊推理；唔好作其他人嘅身分做事實，除非你有真資訊（或者你係狼人刻意誤導）。`;

/** A day speech (or last words): 1–4 short lines, ~150 characters at most. Null → use the ordinary bot. */
export async function aiSpeech(game: any, pid: string, kind: string): Promise<string[] | null> {
  const { text } = context(game, pid);
  const task = kind === 'lastWords'
    ? '你啱啱出局，而家講遺言（最後一次發言）。'
    : kind === 'sheriff' ? '而家係警長競選發言，講你點解要做警長（或者點解支持某人）。' : '而家輪到你發言。';
  const reply = await ask(game, SYSTEM,
    `${text}\n\n${task}\n用 JSON 回覆，唔好有其他文字：{"speech": "你嘅發言（2–4 句，合共唔超過 150 字）", "suspect": 你最懷疑嘅座號或者 null}`,
    400, 15000);
  const j = json(reply);
  const s = typeof j?.speech === 'string' ? j.speech.replace(/\s+/g, ' ').trim() : '';
  if (!s) return null;
  if (/\b(AI|ChatGPT|Claude)\b|語言模型|人工智能/i.test(s)) return null;
  // Split into sentence-sized lines (each line ≤ 200 chars for 'say').
  const parts = s.split(/(?<=[。！？!?])/).map(x => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && (out[out.length - 1] + p).length <= 60) out[out.length - 1] += p;
    else out.push(p.slice(0, 200));
  }
  return out.slice(0, 4);
}

/** A vote: a seat's player id, null (棄票) or undefined (no answer → ordinary bot decides). */
export async function aiVote(game: any, pid: string, pr: any): Promise<string | null | undefined> {
  const { v, text } = context(game, pid);
  const targets: string[] = pr.targets || [];
  const seatOf = (id: string) => v.players.find((p: any) => p.id === id)?.seat;
  const options = targets.map(id => `${seatOf(id)}號`).join('、');
  const reply = await ask(game, SYSTEM,
    `${text}\n\n而家要投票${pr.title ? `（${pr.title}）` : ''}。可以投：${options}${pr.canAbstain === false ? '' : '，或者棄票（null）'}。\n用 JSON 回覆，唔好有其他文字：{"vote": 座號數字或者 null}`,
    60, 9000);
  const j = json(reply);
  if (!j || !('vote' in j)) return undefined;
  if (j.vote === null) return null;
  const id = targets.find(t => seatOf(t) === Number(j.vote));
  return id === undefined ? undefined : id;
}
