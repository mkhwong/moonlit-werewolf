// Scripted rule checks for tricky interactions.
process.env.WW_TIME_SCALE ||= '0.003';
const { Game } = await import('../server/game');
const { DEFAULT_SETTINGS } = await import('../shared/roles');
import assert from 'node:assert/strict';
const seen = new Set();

function setup(roles, settings = {}) {
  seen.clear();
  const roster = roles.map((_, i) => ({ id: 's' + (i + 1), name: 'P' + (i + 1), seat: i + 1 }));
  const counts = {};
  roles.forEach(r => { counts[r] = (counts[r] || 0) + 1; });
  let game;
  let handler: any = () => {};
  let scheduled = false;
  const notify = () => {
    if (scheduled) return;
    scheduled = true;
    setImmediate(() => { scheduled = false; handler(game); });
  };
  game = new Game({ roster, roleCounts: counts, settings: { ...structuredClone(DEFAULT_SETTINGS), ...settings }, notify });
  game.players.forEach((p, i) => { p.role = roles[i]; });
  return { game, on: fn => { handler = fn; } };
}
const id = n => 's' + n;
const once = (ph, k, fn) => { const key = ph.id + ':' + k; if (!seen.has(key)) { seen.add(key); fn(); } };

// A: 同守同救 kills; night-1 victim can win sheriff, then passes the badge.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager']);
  let checked = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && g.day === 1) {
      if (ph.data.step === 'guard') once(ph, 'g', () => act(8, { type: 'pick', target: id(5) }));
      if (ph.data.step === 'wolf') once(ph, 'w', () => [1, 2, 3, 4].forEach(n => { act(n, { type: 'pick', target: id(5) }); act(n, { type: 'lock' }); }));
      if (ph.data.step === 'witch') once(ph, 'wi', () => { assert.equal(g.viewFor(id(6)).phase.prompt.victim, id(5)); act(6, { type: 'save' }); });
      if (ph.data.step === 'seer') once(ph, 's', () => act(5, { type: 'pick', target: id(1) }));
    }
    if (ph.type === 'sheriffSignup') once(ph, 'su', () => { act(5, { type: 'signup', on: true }); act(9, { type: 'signup', on: true }); });
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote' && ph.data.kind === 'sheriff') once(ph, 'v', () => [1, 2, 3, 4, 6, 7, 8, 10, 11, 12].forEach(n => act(n, { type: 'vote', target: id(5) })));
    if (ph.type === 'badge') once(ph, 'b', () => { assert.equal(g.sheriffId, id(5)); assert.equal(g.isAlive(id(5)), false); act(5, { type: 'pick', target: id(9) }); });
    if (ph.type === 'speechDir') once(ph, 'd', () => { assert.equal(g.sheriffId, id(9)); checked = true; g.terminate(); });
  });
  await game.run();
  assert.ok(checked, 'scenario A reached speechDir with badge passed');
  console.log('A ok: 同守同救 death, dead sheriff passes badge');
}

// B: poisoned hunter cannot shoot; idiot survives exile; witch cannot self-save when rule = never.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager'], { sheriff: false, witchSelfSave: 'never' });
  let gotPoisonPrompt = false, idiotOk = false, selfBlocked = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && g.day === 1) {
      if (ph.data.step === 'wolf') once(ph, 'w', () => [1, 2, 3].forEach(n => { act(n, { type: 'pick', target: id(5) }); act(n, { type: 'lock' }); }));
      if (ph.data.step === 'witch') once(ph, 'wi', () => {
        const pr = g.viewFor(id(5)).phase.prompt;
        selfBlocked = pr.selfBlocked && !pr.canSave;
        act(5, { type: 'poison', target: id(6) });
      });
    }
    if (ph.type === 'skill' && ph.data.pid === id(6)) once(ph, 'sk', () => {
      const pr = g.viewFor(id(6)).phase.prompt;
      gotPoisonPrompt = pr.kind === 'info' && pr.text.includes('毒');
    });
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote' && ph.data.kind === 'exile' && g.day === 1) once(ph, 'v', () => g.alive().forEach(p => act(p.seat, { type: 'vote', target: id(7) })));
    if (ph.type === 'nightfall' && g.day === 2) once(ph, 'n2', () => {
      const idiot = g.get(id(7));
      idiotOk = idiot.alive && idiot.idiotRevealed && !idiot.canVote;
      g.terminate();
    });
  });
  await game.run();
  assert.ok(selfBlocked, 'witch self-save blocked');
  assert.ok(gotPoisonPrompt, 'poisoned hunter told they cannot shoot');
  assert.ok(idiotOk, 'idiot revealed and survived');
  console.log('B ok: witch self-save rule, poisoned hunter, idiot reveal');
}

// C: wolf self-destructs during sheriff election → badge lost, night deaths still announced, straight to night.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'villager', 'hunter', 'werewolf'], { boomRule: 'single' });
  let ok = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf' && g.day === 1) once(ph, 'w', () => [1, 2, 9].forEach(n => { act(n, { type: 'pick', target: id(5) }); act(n, { type: 'lock' }); }));
    if (ph.type === 'night' && ph.data.step === 'witch') once(ph, 'wi', () => act(4, { type: 'skip' }));
    if (ph.type === 'sheriffSignup') once(ph, 'su', () => setTimeout(() => act(1, { type: 'selfDestruct' }), 20));
    if (ph.type === 'nightfall' && g.day === 2) once(ph, 'n2', () => {
      ok = g.badgeLost && !g.isAlive(id(1)) && !g.isAlive(id(5)) && g.publicLog.some(e => e.kind === 'boom');
      g.terminate();
    });
  });
  await game.run();
  assert.ok(ok, 'self-destruct during election');
  console.log('C ok: self-destruct in election → badge lost, deaths announced, night falls');
}

// D: knight duel on a villager kills the knight and the speech round continues; duel on a wolf ends the day.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'werewolf', 'whiteWolfKing', 'seer', 'witch', 'guard', 'knight', 'villager', 'villager', 'villager', 'villager'], { sheriff: false });
  let knightDied = false, speechesAfter = 0;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf') once(ph, 'w', () => [1, 2, 3, 4].forEach(n => act(n, { type: 'skip' })));
    if (ph.type === 'speech' && ph.data.kind === 'day') once(ph, 'sp', () => {
      if (!g.knightUsed && g.isAlive(id(8))) act(8, { type: 'duel', target: id(9) });
      else { if (knightDied) speechesAfter++; act(g.seat(ph.data.pid), { type: 'endSpeech' }); }
    });
    if (ph.type === 'duelFx') once(ph, 'dx', () => { knightDied = ph.data.success === false; });
    if (ph.type === 'vote') once(ph, 'v', () => g.terminate());
  });
  await game.run();
  assert.ok(knightDied && !game.isAlive(id(8)), 'knight died after failed duel');
  assert.ok(speechesAfter > 3, 'speeches continued after failed duel');
  console.log('D ok: failed knight duel');
}

// E: gargoyle sees exact role; gravekeeper learns the exiled player's camp; bear roars next to a wolf.
{
  const { game, on } = setup(['werewolf', 'bear', 'werewolf', 'gargoyle', 'seer', 'witch', 'hunter', 'gravekeeper', 'villager', 'villager', 'villager', 'villager'], { sheriff: false });
  let garg = null, grave = null, roar = null;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf') once(ph, 'w', () => [1, 3].forEach(n => act(n, { type: 'skip' })));
    if (ph.type === 'night' && ph.data.step === 'gargoyle' && g.day === 1) once(ph, 'g', () => { act(4, { type: 'pick', target: id(5) }); setTimeout(() => { garg = g.viewFor(id(4)).phase.prompt; }, 5); });
    if (ph.type === 'night' && ph.data.step === 'grave') once(ph, 'gr', () => { grave = g.viewFor(id(8)).phase.prompt; g.terminate(); });
    if (ph.type === 'bearFx' && roar === null) roar = ph.data.roar;
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote') once(ph, 'v', () => g.alive().forEach(p => act(p.seat, { type: 'vote', target: id(1) })));
  });
  await game.run();
  assert.equal(garg?.kind, 'result'); assert.equal(garg.value, 'seer');
  assert.equal(roar, true, 'bear between seat 1 wolf and seat 3 wolf roars');
  assert.equal(grave?.mode, 'grave'); assert.equal(grave.target, id(1)); assert.equal(grave.value, 'wolf');
  console.log('E ok: 石像鬼查身分, 熊咆哮, 守墓人驗放逐者');
}

// F: wolf beauty poisoned at night → charmed player dies with her, no skill window for the charmed hunter.
{
  const { game, on } = setup(['wolfBeauty', 'werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard', 'knight', 'villager', 'villager', 'villager', 'villager'], { sheriff: false });
  let deaths = null, hunterSkill = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf') once(ph, 'w', () => [1, 2, 3].forEach(n => act(n, { type: 'skip' })));
    if (ph.type === 'night' && ph.data.step === 'beauty') once(ph, 'b', () => act(1, { type: 'pick', target: id(6) }));
    if (ph.type === 'night' && ph.data.step === 'witch') once(ph, 'wi', () => act(5, { type: 'poison', target: id(1) }));
    if (ph.type === 'announce') once(ph, 'a', () => { deaths = ph.data.deaths; });
    if (ph.type === 'skill' && ph.data.pid === id(6)) hunterSkill = true;
    if (ph.type === 'speechOrder') once(ph, 'so', () => g.terminate());
  });
  await game.run();
  assert.deepEqual(deaths, [id(1), id(6)]);
  assert.equal(game.get(id(6)).deathCause, 'charm');
  assert.equal(hunterSkill, false);
  console.log('F ok: 狼美人殉情');
}


// Helper: run a scripted game. `night(g, step, act)` drives night steps; stops at `stopAt(g, ph)`.
async function scripted(roles, settings, night, stopAt, day?) {
  const { game, on } = setup(roles, { sheriff: false, ...settings });
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (stopAt(g, ph)) { g.terminate(); return; }
    if (ph.type === 'night') once(ph, 'n', () => night(g, ph.data.step, act, ph));
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote') once(ph, 'v', () => (day ? day(g, act, ph) : g.alive().forEach(p => act(p.seat, { type: 'vote', target: null }))));
  });
  await game.run();
  return game;
}
const wolvesSkip = (act, seats) => seats.forEach(n => act(n, { type: 'skip' }));
const wolvesKill = (act, seats, t) => seats.forEach(n => { act(n, { type: 'pick', target: id(t) }); act(n, { type: 'lock' }); });

// G: 奇蹟商人 — gift to a good player (lucky checks a wolf), gift to a wolf kills the merchant.
{
  let luckyResult = null;
  const g1 = await scripted(
    ['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'miracleMerchant', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'merchant') act(6, { type: 'trade', target: id(7), skill: 'check' });
      if (step === 'wolf') wolvesSkip(act, [1, 2, 3]);
      if (step === 'witch') act(5, { type: 'skip' });
      if (step === 'lucky') {
        act(7, { type: 'pick', target: id(2) });
        setTimeout(() => { luckyResult = g.viewFor(id(7)).phase.prompt; }, 5);
      }
    },
    (g, ph) => ph.type === 'dawn');
  assert.equal(luckyResult?.kind, 'result'); assert.equal(luckyResult.value, 'wolf');
  assert.equal(g1.lucky.used, true);
  let deaths = null;
  await scripted(
    ['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'miracleMerchant', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'merchant') act(6, { type: 'trade', target: id(1), skill: 'poison' });
      if (step === 'wolf') wolvesSkip(act, [1, 2, 3]);
      if (step === 'witch') act(5, { type: 'skip' });
    },
    (g, ph) => { if (ph.type === 'announce') deaths = ph.data.deaths; return ph.type === 'announce'; });
  assert.deepEqual(deaths, [id(6)]);
  console.log('G ok: 奇蹟商人 gift + trade with wolf');
}

// H: 攝夢人 — dreamer survives the wolf kill; same dreamer two nights running dies.
{
  const seen = [];
  await scripted(
    ['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'dreamweaver', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'dream') act(6, { type: 'pick', target: id(7) });
      if (step === 'wolf') { if (g.day === 1) wolvesKill(act, [1, 2, 3], 7); else wolvesSkip(act, [1, 2, 3]); }
      if (step === 'witch') act(5, { type: 'skip' });
    },
    (g, ph) => { if (ph.type === 'announce') seen.push(ph.data.deaths); return ph.type === 'announce' && g.day === 2; });
  assert.deepEqual(seen, [[], [id(7)]]);
  let d2 = null;
  await scripted(
    ['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'dreamweaver', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'dream') act(6, { type: 'pick', target: id(8) });
      if (step === 'wolf') wolvesKill(act, [1, 2, 3], 6);
      if (step === 'witch') act(5, { type: 'skip' });
    },
    (g, ph) => { if (ph.type === 'announce') d2 = ph.data.deaths; return ph.type === 'announce'; });
  assert.deepEqual(d2, [id(6), id(8)]);
  console.log('H ok: 攝夢人 immunity, double-dream death, death link');
}

// I: 惡靈騎士 — wolves cannot kill him, seer who checks him dies, later poison does nothing.
{
  let d1 = null, d2 = null;
  await scripted(
    ['werewolf', 'werewolf', 'spiritKnight', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager', 'werewolf'], {},
    (g, step, act) => {
      if (step === 'wolf') wolvesKill(act, [1, 2, 3, 12], 3);
      if (step === 'witch') act(5, g.day === 1 ? { type: 'skip' } : { type: 'poison', target: id(3) });
      if (step === 'seer') act(4, { type: 'pick', target: id(3) });
      if (step === 'guard') act(7, { type: 'skip' });
    },
    (g, ph) => {
      if (ph.type === 'announce') { if (g.day === 1) d1 = ph.data.deaths; else d2 = ph.data.deaths; }
      return ph.type === 'announce' && g.day === 2;
    });
  assert.deepEqual(d1, [id(4)]);
  assert.deepEqual(d2, []);
  console.log('I ok: 惡靈騎士 immunity and one-time reflect');
}

// J: 獵魔人 — night 2 hunt on a wolf kills it; witch poison on the hunter does nothing; hunting a good player kills the hunter.
{
  let d2 = null, d3 = null;
  await scripted(
    ['werewolf', 'werewolf', 'werewolf', 'seer', 'witch', 'demonHunter', 'villager', 'villager', 'villager', 'villager', 'guard', 'werewolf'], {},
    (g, step, act) => {
      if (step === 'wolf') wolvesSkip(act, [1, 2, 3, 12]);
      if (step === 'witch') act(5, g.day === 2 ? { type: 'poison', target: id(6) } : { type: 'skip' });
      if (step === 'hunt') act(6, { type: 'pick', target: g.day === 2 ? id(1) : id(7) });
      if (step === 'guard') act(11, { type: 'skip' });
    },
    (g, ph) => {
      if (ph.type === 'announce' && g.day === 2) d2 = ph.data.deaths;
      if (ph.type === 'announce' && g.day === 3) d3 = ph.data.deaths;
      return ph.type === 'announce' && g.day === 3;
    });
  assert.deepEqual(d2, [id(1)]);
  assert.deepEqual(d3, [id(6)]);
  console.log('J ok: 獵魔人 hunt, poison immunity, backfire');
}

// K: 隱狼 — seer sees good, bear stays quiet next to him, he knows the wolves, cannot self-destruct.
{
  let seerSaw = null, roar = null, sawMates = null, canBoom = null;
  await scripted(
    ['werewolf', 'hiddenWolf', 'bear', 'villager', 'seer', 'witch', 'hunter', 'villager', 'villager', 'werewolf', 'werewolf', 'villager'], {},
    (g, step, act) => {
      if (step === 'wolf') wolvesSkip(act, [1, 10, 11]);
      if (step === 'witch') act(6, { type: 'skip' });
      if (step === 'seer') { act(5, { type: 'pick', target: id(2) }); setTimeout(() => { seerSaw = g.viewFor(id(5)).phase.prompt.value; }, 5); }
    },
    (g, ph) => {
      if (ph.type === 'bearFx') roar = ph.data.roar;
      if (ph.type === 'speech' && sawMates === null) {
        sawMates = g.viewFor(id(2)).players.filter(p => p.mate).map(p => p.seat);
        canBoom = g.canBoom(g.get(id(2)));
        return true;
      }
      return false;
    });
  assert.equal(seerSaw, 'good');
  assert.equal(roar, false);
  assert.deepEqual(sawMates, [1, 10, 11]);
  assert.equal(canBoom, false);
  console.log('K ok: 隱狼 hidden from seer and bear, knows wolves, no self-destruct');
}

// L: a hunter's shot names only the seats — the role stays hidden, and every skill window looks the same.
{
  let shot = null, logLine = null, revealedSeen = 'unset', windows = [];
  await scripted(
    ['werewolf', 'werewolf', 'wolfKing', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'wolf') wolvesKill(act, [1, 2, 3], 6);
      if (step === 'witch') act(5, { type: 'skip' });
      if (step === 'seer') act(4, { type: 'pick', target: id(7) });
    },
    (g, ph) => {
      if (ph.type === 'skill' && !windows.some(w => w.id === ph.id)) {
        windows.push({ id: ph.id, len: ph.endsAt - ph.startedAt, pid: ph.data.pid });
        if (ph.data.pid === id(6)) g.handle(id(6), { type: 'pick', target: id(1) });
      }
      if (ph.type === 'shotFx') shot = ph.data;
      if (shot && ph.type === 'speech') {
        logLine = g.publicLog.find(e => e.kind === 'shot')?.text;
        revealedSeen = g.viewFor(id(7)).players.find(p => p.seat === 6).revealed;
        return true;
      }
      return false;
    });
  assert.ok(shot, 'hunter shot');
  assert.equal(shot.role, undefined, 'shot cinematic carries no role');
  assert.equal(logLine, '6號 帶走了 1號');
  assert.equal(revealedSeen, null, 'shooter role not revealed on the seat');
  assert.ok(windows.length >= 2 && new Set(windows.map(w => w.len)).size === 1, 'all skill windows have the same timer');
  console.log('L ok: hunter shot announced as "6號 帶走了 1號", role hidden, skill windows identical');
}

// M: 延長發言 — host or sheriff adds 30 s (max 3 per speech); others can't; the room setting can turn it off.
{
  let res = null;
  await scripted(
    ['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'villager', 'villager'], {},
    (g, step, act) => {
      if (step === 'wolf') wolvesSkip(act, [1, 2]);
      if (step === 'witch') act(4, { type: 'skip' });
    },
    (g, ph) => {
      if (ph.type !== 'speech' || res) return !!res;
      const before = ph.endsAt;
      const outsider = g.alive().find(p => p.id !== ph.data.pid && p.id !== g.sheriffId && p.id !== id(6));
      const notAllowed = g.extendSpeech(outsider.id, false);
      const r1 = g.extendSpeech(id(6), true);
      const added = ph.endsAt - before;
      g.extendSpeech(id(6), true); g.extendSpeech(id(6), true);
      const capped = g.extendSpeech(id(6), true);
      res = { notAllowed, r1, added, ext: ph.data.ext, capped, log: g.publicLog.at(-1).text };
      return true;
    });
  assert.ok(res.notAllowed, 'non-host non-sheriff refused');
  assert.equal(res.r1, null);
  assert.equal(Math.round(res.added), Math.round(30000 * Number(process.env.WW_TIME_SCALE)));
  assert.equal(res.ext, 3);
  assert.ok(res.capped, 'fourth extension refused');
  let off = null;
  await scripted(['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'villager', 'villager'], { allowExtend: false },
    (g, step, act) => { if (step === 'wolf') wolvesSkip(act, [1, 2]); if (step === 'witch') act(4, { type: 'skip' }); },
    (g, ph) => { if (ph.type === 'speech') { off = g.extendSpeech(id(6), true); return true; } return false; });
  assert.ok(off, 'setting off refuses');
  console.log('M ok: 延長發言 by host/sheriff, +30 s, max 3, can be switched off');
}

// N: 面殺主持 — reveal waits for everyone (no timer), speeches never auto-cut, host skip / endSpeech moves on.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false, faceToFace: true });
  let revealOk = false, softOk = false, gapOk = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'nightGap') once(ph, 'gap', () => { assert.equal(g.viewFor(id(3)).phase.prompt.kind, 'sleep'); gapOk = true; });
    if (ph.type === 'reveal') once(ph, 'r', () => {
      assert.equal(ph.endsAt, null);
      act(1, { type: 'ready' });
      assert.equal(g.viewFor(id(2)).phase.prompt.readyN, 1);
      setTimeout(() => { assert.equal(g.phase.type, 'reveal'); revealOk = true; g.players.forEach(p => act(p.seat, { type: 'ready' })); }, 60);
    });
    if (ph.type === 'night') once(ph, 'n', () => { if (ph.data.step === 'wolf') [1, 2].forEach(n => { act(n, { type: 'pick', target: id(5) }); act(n, { type: 'lock' }); }); });
    if (ph.type === 'speech' && ph.data.kind === 'day') once(ph, 'sp', () => {
      assert.ok(ph.data.soft && ph.endsAt);
      setTimeout(() => {
        assert.equal(g.phase, ph, 'speech stays after its timer ran out');
        softOk = true;
        g.terminate();
      }, Math.max(0, ph.endsAt - Date.now()) + 80);
    });
    if (ph.type === 'speech' && ph.data.kind !== 'day') once(ph, 'lw', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
  });
  await game.run().catch(() => {});
  assert.ok(revealOk && softOk && gapOk, 'face-to-face reveal + night gap + soft speech');
  console.log('N ok: 面殺主持 reveal waits for all, 5 s eyes-closed gap between night roles, speech timer is advisory');
}

// O: 雙爆吞警徽 — the first 自爆 in the election postpones it to day 2; a second 自爆 then loses the badge.
//    Also: chat splits 場內 / 場外, and a speaker may extend their own speech.
{
  const { game, on } = setup(['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager', 'villager', 'hunter', 'werewolf'], { boomRule: 'double' });
  let postponed = false, rerun = false, lost = false, chatOk = false, extOk = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf') once(ph, 'w', () => [1, 2, 9].forEach(n => { if (g.isAlive(id(n))) { act(n, { type: 'pick', target: id(g.day === 1 ? 5 : 6) }); act(n, { type: 'lock' }); } }));
    if (ph.type === 'night' && ph.data.step === 'witch') once(ph, 'wi', () => act(4, { type: 'skip' }));
    if (ph.type === 'sheriffSignup' && g.day === 1) once(ph, 'su1', () => { [3, 7, 8].forEach(n => act(n, { type: 'signup', on: true })); setTimeout(() => act(1, { type: 'selfDestruct' }), 20); });
    if (ph.type === 'nightfall' && g.day === 2) once(ph, 'n2', () => {
      postponed = !g.badgeLost && g.electionPostponed === 2 && !g.isAlive(id(1));
      // 場外 chat from the dead wolf; 場內 chat from a living player
      act(1, { type: 'chat', text: '場外講嘢' }); act(3, { type: 'chat', text: '場內講嘢' });
      const alive = g.viewFor(id(3)).chat.map(m => m.text), dead = g.viewFor(id(1)).chat.map(m => m.text);
      chatOk = alive.length === 1 && alive[0] === '場內講嘢' && dead.length === 2;
    });
    if (ph.type === 'sheriffSignup' && g.day === 2) once(ph, 'su2', () => { act(4, { type: 'signup', on: true }); act(7, { type: 'signup', on: false }); rerun = g.election.resume && g.election.signed.has(id(3)) && !g.election.signed.has(id(4)) && g.election.withdrawn.has(id(7)); setTimeout(() => act(2, { type: 'selfDestruct' }), 20); });
    if (ph.type === 'speech' && ph.data.kind === 'day' && !extOk) once(ph, 'ext', () => {
      const before = ph.endsAt; const err = g.extendSpeech(ph.data.pid, false);
      extOk = !err && ph.endsAt > before;
    });
    if (ph.type === 'nightfall' && g.day === 3) once(ph, 'n3', () => { lost = g.badgeLost; g.terminate(); });
    if (ph.type === 'speech') once(ph, 'sp', () => setTimeout(() => { if (g.phase === ph) act(g.seat(ph.data.pid), { type: 'endSpeech' }); }, 30));
    if (ph.type === 'vote') once(ph, 'v', () => g.players.forEach(p => act(p.seat, { type: 'vote', target: null })));
  });
  await game.run().catch(() => {});
  assert.ok(postponed && rerun && lost, `double boom: postponed=${postponed} rerun=${rerun} lost=${lost}`);
  assert.ok(chatOk, 'chat 場內/場外');
  console.log('O ok: 雙爆吞警徽 postpones then loses the badge; 場內/場外 chat; speaker extends own speech' + (extOk ? '' : ' (ext not reached)'));
}

// P: 血月使徒 — after his day 自爆 the next night's good skills are sealed; 魔術師 swap redirects the wolf kill.
{
  const { game, on } = setup(['bloodMoon', 'werewolf', 'seer', 'witch', 'magician', 'villager', 'villager', 'hunter', 'werewolf'], { sheriff: false });
  let sealed = null, swapOk = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'magic' && g.day === 1) once(ph, 'mg', () => { act(5, { type: 'pick', target: id(6) }); act(5, { type: 'pick', target: id(7) }); });
    if (ph.type === 'night' && ph.data.step === 'wolf' && g.day === 1) once(ph, 'w', () => [1, 2, 9].forEach(n => act(n, { type: 'pick', target: id(6) })));
    if (ph.type === 'night' && ph.data.step === 'witch' && g.day === 1) once(ph, 'wi', () => act(4, { type: 'skip' }));
    if (ph.type === 'announce' && g.day === 1) once(ph, 'an', () => { swapOk = ph.data.deaths.length === 1 && ph.data.deaths[0] === id(7); });
    if (ph.type === 'speech' && ph.data.kind === 'day' && g.day === 1) once(ph, 'boom', () => setTimeout(() => act(1, { type: 'selfDestruct' }), 10));
    if (ph.type === 'speech' && ph.data.kind === 'lastWords') once(ph, 'lw', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'night' && ph.data.step === 'seer' && g.day === 2) once(ph, 's2', () => { sealed = ph.priv.actors.length === 0; g.terminate(); });
  });
  await game.run().catch(() => {});
  assert.ok(swapOk, '魔術師 swap moved the kill from 6 to 7');
  assert.ok(sealed, '血月: seer sealed on night 2');
  console.log('P ok: 魔術師 swap redirects the kill; 血月使徒 seals good skills after 自爆');
}

// Q: 炸彈人 is a 神職; voted out → everyone who voted for him dies with him.
{
  const { ROLES } = await import('../shared/roles');
  assert.equal(ROLES.bomber.kind, 'god', '炸彈人 is a 神職');
  const { game, on } = setup(['werewolf', 'werewolf', 'seer', 'witch', 'bomber', 'villager', 'villager', 'hunter', 'werewolf'], { sheriff: false });
  let bombLog = null;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (ph.type === 'night' && ph.data.step === 'wolf' && g.day === 1) once(ph, 'w', () => [1, 2, 9].forEach(n => { act(n, { type: 'pick', target: id(6) }); act(n, { type: 'lock' }); }));
    if (ph.type === 'night' && ph.data.step === 'witch' && g.day === 1) once(ph, 'wi', () => act(4, { type: 'skip' }));
    if (ph.type === 'vote' && ph.data.kind === 'exile' && g.day === 1) once(ph, 'v', () => {
      [1, 2, 9, 3].forEach(n => act(n, { type: 'vote', target: id(5) }));
      [4, 7, 8].forEach(n => act(n, { type: 'vote', target: id(1) }));
      act(5, { type: 'vote', target: id(3) });
    });
    if (ph.type === 'speech' && ph.data.kind === 'lastWords') once(ph, 'lw', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
  });
  const res = await game.run().catch(e => e);
  bombLog = game.publicLog.find(l => l.bomb);
  assert.ok(bombLog, 'bomb went off');
  assert.deepEqual([...bombLog.bomb.to].sort(), [id(1), id(2), id(3), id(9)].sort(), 'all four voters blown up');
  assert.ok(![1, 2, 3, 5, 9].some(n => game.isAlive(id(n))), 'bomber and voters are out');
  assert.ok([4, 7, 8].every(n => game.isAlive(id(n))), 'non-voters survive');
  assert.equal(game.winner, 'good', 'all wolves bombed → 好人勝');
  console.log('Q ok: 炸彈人 (神職) voted out takes all 4 of his voters; non-voters live');
}

// R: 狼弟 checks as 好人; avenges 狼兄 alone; once the rest of the wolves are out he rejoins and kills two a night.
//    Also: a dead player only reaches 場外 after their own last words.
{
  const { game, on } = setup(['wolfBrother', 'wolfYounger', 'werewolf', 'seer', 'witch', 'guard', 'villager', 'villager', 'villager', 'villager', 'villager', 'villager'], { sheriff: false });
  let seerSaw = null, wolfActorsN3 = null, secondPrompt = null, deathsN2 = null, deathsN3 = null;
  let lwBlocked = null, outsideAfter = null;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    const step = ph.type === 'night' ? ph.data.step : null;
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (step === 'guard') once(ph, 'g', () => act(6, { type: 'skip' }));
    if (step === 'witch') once(ph, 'wi', () => act(5, { type: 'skip' }));
    if (step === 'seer' && g.day === 1) once(ph, 's', () => { act(4, { type: 'pick', target: id(2) }); setTimeout(() => { seerSaw = g.viewFor(id(4)).phase.prompt.value; }, 5); });
    if (step === 'seer' && g.day > 1) once(ph, 's', () => act(4, { type: 'pick', target: id(10) }));
    if (step === 'wolf') once(ph, 'w', () => {
      const k = { 1: 7, 2: 8, 3: 4 }[g.day];
      if (g.day === 3) wolfActorsN3 = [...ph.priv.actors];
      ph.priv.actors.forEach(a => act(g.seat(a), { type: 'pick', target: id(k) }));
    });
    if (step === 'revenge') once(ph, 'rv', () => {
      if (!ph.priv.actors.length) return;
      if (g.day === 3) secondPrompt = g.viewFor(id(2)).phase.prompt;
      act(2, { type: 'pick', target: id(g.day === 2 ? 9 : 5) });
    });
    if (ph.type === 'speech' && ph.data.kind === 'lastWords' && ph.data.pid === id(7)) once(ph, 'lw7', () => {
      const before = g.chat.length;
      g.handle(id(7), { type: 'chat', text: '我係村民' });
      lwBlocked = g.chat.length === before && !g.get(id(7)).outside && g.viewFor(id(7)).me.outside === false;
    });
    if (ph.type === 'speech' && ph.data.kind !== 'lastWords' && g.day === 1 && outsideAfter == null) {
      g.handle(id(7), { type: 'chat', text: '場外講嘢' });
      outsideAfter = g.chat.some(m => m.pid === id(7) && m.out) && !g.viewFor(id(8)).chat.some(m => m.out) && g.viewFor(id(7)).chat.some(m => m.out);
    }
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote' && ph.data.kind === 'exile') once(ph, 'v', () => {
      const t = g.day === 1 ? 1 : 3;
      g.alive().forEach(p => act(p.seat, { type: 'vote', target: id(t === p.seat ? 12 : t) }));
    });
    if (ph.type === 'announce') {
      if (g.day === 2) deathsN2 ??= [...ph.data.deaths].sort();
      if (g.day === 3) { deathsN3 ??= [...ph.data.deaths].sort(); g.terminate(); }
    }
  });
  await game.run();
  assert.equal(seerSaw, 'good', '預言家查狼弟 = 好人');
  assert.ok(lwBlocked, 'no 場外 chat during own last words');
  assert.ok(outsideAfter, 'after last words the dead player chats 場外, and the living never see it');
  assert.deepEqual(deathsN2, [id(8), id(9)].sort(), 'night 2: pack kill + 狼弟 revenge');
  assert.deepEqual(wolfActorsN3, [id(2)], 'night 3: 狼弟 is the wolf team');
  assert.equal(secondPrompt?.title, '狼弟・第二刀');
  assert.ok(!secondPrompt.targets.includes(id(4)), 'second knife can’t hit the first target');
  assert.deepEqual(deathsN3, [id(4), id(5)].sort(), 'night 3: two kills');
  assert.ok(game.nightMap.some(a => a.day === 1 && a.kind === 'checkGood' && a.from[0] === id(4) && a.to[0] === id(2)), 'night map: 預言家 → 狼弟 好人');
  assert.ok(game.nightMap.some(a => a.day === 3 && a.kind === 'knife' && a.label === '第二刀' && a.to[0] === id(5)), 'night map: 第二刀');
  assert.deepEqual(game.nightDeaths[2].map(d => d.pid).sort(), [id(8), id(9)].sort(), 'night map: dawn deaths');
  console.log('R ok: 狼弟 checks good, revenge knife, then 2 kills as last wolf; 場外 opens after last words');
}

// S: 局勢已定 — 屠城, 無警長, wolves = good and nobody can swing it → the living are asked; all agree → 狼人勝.
//    A 繼續 vote keeps playing; a witch with a potion left means nobody is asked at all.
for (const variant of ['agree', 'decline', 'witch']) {
  const roles = variant === 'witch'
    ? ['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager']
    : ['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager'];
  const { game, on } = setup(roles, { sheriff: false, winMode: 'all' });
  let asked = 0, declined = false;
  on(g => {
    const ph = g.phase;
    if (!ph) return;
    const act = (n, a) => g.handle(id(n), a);
    const step = ph.type === 'night' ? ph.data.step : null;
    if (ph.type === 'reveal') once(ph, 'r', () => g.players.forEach(p => act(p.seat, { type: 'ready' })));
    if (step === 'wolf') once(ph, 'w', () => { const t = g.alive().find(p => g.teamOfP(p) !== 'wolf' && p.role !== 'witch'); [1, 2].forEach(n => g.isAlive(id(n)) && act(n, { type: 'pick', target: t.id })); });
    if (step === 'witch') once(ph, 'wi', () => act(4, { type: 'skip' }));
    if (step === 'seer') once(ph, 's', () => act(3, { type: 'pick', target: id(1) }));
    if (ph.type === 'speech') once(ph, 'sp', () => act(g.seat(ph.data.pid), { type: 'endSpeech' }));
    if (ph.type === 'vote' && ph.data.kind === 'exile') once(ph, 'v', () => {
      const t = g.alive().find(p => g.teamOfP(p) !== 'wolf' && p.role !== 'seer' && p.role !== 'witch') || g.alive().find(p => g.teamOfP(p) !== 'wolf');
      g.alive().forEach(p => act(p.seat, { type: 'vote', target: t.id === p.id ? id(1) : t.id }));
    });
    if (ph.type === 'conclude') once(ph, 'c', () => {
      asked++;
      ph.priv.voters.forEach((pid, i) => g.handle(pid, { type: 'conclude', agree: !(variant === 'decline' && asked === 1 && i === ph.priv.voters.length - 1) }));
      if (variant === 'decline' && asked === 1) declined = true;
    });
    if (variant === 'witch' && g.day >= 3) g.terminate();
  });
  await game.run();
  if (variant === 'agree') {
    assert.equal(asked, 1, 'asked once');
    assert.equal(game.winner, 'wolf');
    assert.ok(game.alive().filter(p => game.teamOfP(p) !== 'wolf').length >= 1, 'ended while good players were still alive');
  } else if (variant === 'decline') {
    assert.ok(declined && asked >= 2, 'after 繼續 the game went on and asked again once the count changed');
    assert.equal(game.winner, 'wolf');
  } else {
    assert.equal(asked, 0, 'a witch with potions left → nobody is asked');
  }
}
console.log('S ok: 局勢已定 early end (agree / 繼續 / not offered while a witch still has potions)');

// T: 被帶走者遺言 — by default someone taken by the 狼王 gets no last words; taken by a hunter they do;
//    the room rule can give last words to both, or to neither.
{
  const run = async (shooterRole, rule?) => {
    let shot = false, words = false;
    await scripted(
      ['werewolf', 'werewolf', shooterRole === 'wolfKing' ? 'wolfKing' : 'werewolf', 'seer', 'witch', shooterRole === 'hunter' ? 'hunter' : 'villager', 'villager', 'villager', 'villager', 'villager'],
      rule ? { shotLastWords: rule } : {},
      (g, step, act) => {
        if (step === 'wolf') wolvesSkip(act, [1, 2, 3]);
        if (step === 'witch') act(5, { type: 'skip' });
        if (step === 'seer') act(4, { type: 'pick', target: id(8) });
      },
      (g, ph) => {
        const shooter = shooterRole === 'wolfKing' ? id(3) : id(6);
        if (ph.type === 'skill' && ph.data.pid === shooter) once(ph, 'shoot', () => g.handle(shooter, { type: 'pick', target: id(7) }));
        if (ph.type === 'shotFx') shot = true;
        if (ph.type === 'speech' && ph.data.kind === 'lastWords' && ph.data.pid === id(7)) words = true;
        return shot && (ph.type === 'night' || words || g.finished);
      },
      (g, act) => g.alive().forEach(p => act(p.seat, { type: 'vote', target: shooterRole === 'wolfKing' ? id(3) : id(6) })));
    assert.ok(shot, `${shooterRole} fired`);
    return words;
  };
  assert.equal(await run('wolfKing'), false, '狼王帶走: no last words by default');
  assert.equal(await run('hunter'), true, '獵人帶走: last words by default');
  assert.equal(await run('wolfKing', 'all'), true, 'rule 有: last words after 狼王 too');
  assert.equal(await run('hunter', 'none'), false, 'rule 一律無: no last words after a hunter either');
  console.log('T ok: 被帶走者遺言 — 狼王帶走無 by default, hunter keeps them, rule 有／一律無 respected');
}

console.log('all scenarios passed');
process.exit(0);
