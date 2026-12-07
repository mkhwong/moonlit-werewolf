// AI 玩家: speeches, votes, listening and fallbacks against a fake Anthropic API.
process.env.WW_TIME_SCALE ||= '0.01';
import http from 'node:http';
import assert from 'node:assert/strict';

const prompts: string[] = [];
let mode: 'ok' | 'fail' = 'ok';
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    const j = JSON.parse(body);
    const user = j.messages[0].content as string;
    prompts.push(user);
    assert.equal(req.headers['x-api-key'], 'test-key');
    assert.equal(req.headers['anthropic-version'], '2023-06-01');
    assert.ok(!('temperature' in j) && !('top_p' in j), 'no sampling parameters (current models reject them)');
    if (mode === 'fail') { res.statusCode = 500; return res.end('{"error":"boom"}'); }
    const voteOpts = user.match(/可以投：([^\n，]+)/);
    const text = voteOpts
      ? JSON.stringify({ vote: Number(voteOpts[1].match(/(\d+)號/)![1]) })
      : '「我係好人。頭先1號講嘢有啲閃縮，我會留意佢！」';
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ content: [{ type: 'text', text }], usage: { input_tokens: 900, output_tokens: 40 } }));
  });
});
await new Promise<void>(r => server.listen(3198, r));
process.env.ANTHROPIC_API_KEY = 'test-key';
process.env.AI_API_BASE = 'http://localhost:3198';

const { Game } = await import('../server/game');
const { DEFAULT_SETTINGS } = await import('../shared/roles');
const { botThink } = await import('../server/bots');
const { aiUsage } = await import('../server/ai');

async function play(failing = false, level = 'normal') {
  mode = failing ? 'fail' : 'ok';
  prompts.length = 0;
  const roles = ['villager', 'werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'werewolf', 'hunter', 'villager'];
  const roster = roles.map((_, i) => ({ id: 's' + (i + 1), name: i ? `AI・${i}` : '人類', seat: i + 1, bot: i > 0 }));
  const counts: any = {}; roles.forEach(r => { counts[r] = (counts[r] || 0) + 1; });
  const memo = new Map(), timers = new Set<NodeJS.Timeout>();
  let game: any, sched = false, heardSent = false, dayVoted = false, stopAt = 0;
  const human = 's1';
  const tick = () => {
    const ph = game.phase;
    if (!ph) return;
    for (const p of game.players) if (p.bot && p.alive) botThink(game, p.id, memo, timers, true);
    const pr = game.viewFor(human).phase?.prompt || {};
    if (ph.type === 'reveal') game.handle(human, { type: 'ready' });
    if (pr.kind === 'speaking' && !heardSent) {
      heardSent = true;
      game.handle(human, { type: 'heard', text: '我係村民，我覺得7號好可疑' });
      game.handle(human, { type: 'heard', text: '大家投7號啦' });
      setTimeout(() => game.handle(human, { type: 'endSpeech' }), 5);
    }
    if (pr.kind === 'vote' && !dayVoted) { dayVoted = true; game.handle(human, { type: 'vote', target: null }); }
    if (ph.type === 'night' && game.day === 2 && !stopAt) { stopAt = 1; game.terminate(); }
    if (game.finished) game.terminate();
  };
  const notify = () => { if (sched) return; sched = true; setImmediate(() => { sched = false; tick(); }); };
  game = new Game({ roster, roleCounts: counts, settings: { ...structuredClone(DEFAULT_SETTINGS), sheriff: false, botLevel: level }, notify });
  game.players.forEach((p: any, i: number) => { p.role = roles[i]; });
  game.aiPlayers = new Set(game.players.filter((p: any) => p.bot).map((p: any) => p.id));
  const guard = setTimeout(() => game.terminate(), 60_000);
  await game.run();
  clearTimeout(guard);
  timers.forEach(t => clearTimeout(t));
  return game;
}

const g = await play();
if (process.env.DUMP) (await import('node:fs')).writeFileSync(process.env.DUMP, prompts.filter(p => !p.includes('可以投')).slice(-1)[0]);
const aiSays = g.speechLog.filter((m: any) => m.pid !== 's1');
assert.ok(aiSays.length >= 3, `AI players spoke (${aiSays.length} lines)`);
assert.ok(aiSays.some((m: any) => m.text.includes('1號講嘢有啲閃縮')), 'speech text comes from Claude');
assert.equal(g.heardLog.length, 1, 'two chunks of the human speech merged into one entry');
assert.ok(g.heardLog[0].text.includes('7號好可疑') && g.heardLog[0].text.includes('投7號'), 'human words heard');
const later = prompts.filter(p => p.includes('7號好可疑'));
assert.ok(later.length > 0, 'AI prompts after the human spoke include what they said');
const villagerPrompt = prompts.find(p => p.includes('身分：村民') && !p.includes('可以投'));
assert.ok(villagerPrompt, 'a villager AI was asked to speak');
assert.ok(!/狼隊友|身分：狼人/.test(villagerPrompt!), 'villager AI is not told who the wolves are');
const wolfPrompt = prompts.find(p => p.includes('身分：狼人'));
assert.ok(wolfPrompt && wolfPrompt.includes('你嘅狼隊友'), 'wolf AI knows its teammates');
const seerPrompt = prompts.find(p => p.includes('身分：預言家'));
assert.ok(!seerPrompt || !/身分：(狼人|女巫|獵人)/.test(seerPrompt.replace('身分：預言家', '')), 'no other identities in a prompt');
assert.ok(prompts.some(p => p.includes('可以投')), 'AI votes asked for');
const u1 = aiUsage();
assert.ok(u1.calls > 0 && u1.inputTokens > 0, 'usage counted');
assert.ok(prompts.some(p => p.includes('今日到目前為止嘅發言') && p.includes('（你自己）')), 'today\'s speeches in order, own lines marked');
assert.ok(prompts.some(p => p.includes('一定要回應今日喺你之前發言嘅人')), 'AI must answer earlier speakers');
console.log(`ai ok: ${aiSays.length} AI lines, ${prompts.length} Claude calls, human speech heard and passed on, no hidden roles in prompts`);

// API down → ordinary bots take over; the game keeps going.
const g2 = await play(true);
assert.ok(g2.speechLog.filter((m: any) => m.pid !== 's1').length >= 1, 'bots still speak when Claude fails');
assert.ok(g2.publicLog.some((e: any) => /放逐|平安|棄票|投票/.test(e.text)), 'the day still reached the vote');
console.log('ai fallback ok: API errors fall back to the ordinary computer players');
// Difficulty: 簡單 / 專家 change the instructions, the speech length and how votes are made.
await play(false, 'easy');
const easy = [...prompts];
assert.ok(easy.some(p => p.includes('新手玩家') && p.includes('合共唔超過 60 字')), 'easy prompt');
const easyVotes = easy.filter(p => p.includes('可以投')).length;
await play(false, 'hard');
const hard = [...prompts];
assert.ok(hard.some(p => p.includes('高手玩家') && p.includes('合共唔超過 220 字')), 'expert prompt');
assert.ok(hard.some(p => p.includes('可以投') && p.includes('"reason"')), 'expert votes give a reason');
assert.ok(!hard.some(p => p.includes('新手玩家')), 'no easy wording in expert games');
console.log(`ai levels ok: 簡單 ${easyVotes} Claude votes (some by gut feeling), 專家 votes with reasons`);
server.close();
process.exit(0);
