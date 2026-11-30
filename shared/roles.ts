// 月夜狼人殺 — shared role, pack and rule definitions (used by server and client)

export const ROLES = {
  werewolf: {
    name: '狼人', team: 'wolf', kind: 'wolf', color: '#d8434c',
    desc: '每晚與狼隊友睜眼，共同選擇一名玩家擊殺。白天發言時可「自爆」，直接結束白天進入黑夜。',
  },
  wolfKing: {
    name: '狼王', team: 'wolf', kind: 'wolf', color: '#e07a3a',
    desc: '狼人陣營。出局時可開槍帶走一名玩家（被女巫毒殺或自爆時不能開槍）。',
  },
  whiteWolfKing: {
    name: '白狼王', team: 'wolf', kind: 'wolf', color: '#c9d4e6',
    desc: '狼人陣營。白天發言時可自爆，並帶走一名玩家。',
  },
  mechWolf: {
    name: '機械狼', team: 'wolf', kind: 'wolf', color: '#93a5b8',
    desc: '狼人陣營，但不與狼隊友見面。首夜學習一名玩家的技能，次夜起使用；其他狼人全部出局後，獲得夜間擊殺能力。',
  },
  wolfBeauty: {
    name: '狼美人', team: 'wolf', kind: 'wolf', color: '#d9789c',
    desc: '狼人陣營，與狼隊友一同擊殺。每晚另外魅惑一名玩家；狼美人出局時，當晚被魅惑的玩家隨她殉情（不能開槍、沒有遺言）。狼美人不能自爆。',
  },
  gargoyle: {
    name: '石像鬼', team: 'wolf', kind: 'wolf', color: '#9a9aa8',
    desc: '狼人陣營，但不與狼隊友見面。每晚查驗一名玩家的具體身分；其他狼人全部出局後，獲得夜間擊殺能力。',
  },
  hiddenWolf: {
    name: '隱狼', team: 'wolf', kind: 'wolf', color: '#7d6f8a',
    desc: '狼人陣營。夜晚知道誰是狼人，但不與狼隊友睜眼，也不參與擊殺；狼隊友不知道你是誰。預言家、熊、騎士、獵魔人、守墓人都會把你看成好人。其他狼人全部出局後，獲得夜間擊殺能力。不能自爆。',
  },
  spiritKnight: {
    name: '惡靈騎士', team: 'wolf', kind: 'wolf', color: '#9a3b4a',
    desc: '狼人陣營，與狼隊友一同擊殺。免疫一切夜間死亡（狼刀、毒藥都無效），只能在白天被放逐或被帶走。擁有一次性反傷：被預言家查驗，預言家當晚死亡；被女巫毒，女巫當晚死亡。不能自爆。',
  },
  wolfBrother: {
    name: '狼兄', team: 'wolf', kind: 'wolf', color: '#b4404a',
    desc: '狼人陣營，與狼隊友一同擊殺。第一晚會與狼弟相認，讓狼弟知道狼隊是誰。',
  },
  wolfYounger: {
    name: '狼弟', team: 'wolf', kind: 'wolf', color: '#8f9bb0',
    desc: '狼人陣營，但預言家查驗是好人。不與狼隊見面，只在第一晚與狼兄相認（可以開咪傾）、得知狼隊。狼兄出局後進入「復仇」：只要狼隊仍有人在場，每晚單獨刀一人（守衛可守，女巫看不到）。其他狼人全部出局後，狼弟回歸狼隊，每晚可以刀兩人。',
  },
  bloodMoon: {
    name: '血月使徒', team: 'wolf', kind: 'wolf', color: '#c2283a',
    desc: '狼人陣營，與狼隊友一同擊殺。白天自爆後，當晚所有好人陣營的技能失效（血月）。',
  },
  nightmare: {
    name: '夢魘', team: 'wolf', kind: 'wolf', color: '#8a4fd6',
    desc: '狼人陣營，與狼隊友一同擊殺。每晚最先行動，「恐懼」一名玩家，他當晚不能使用技能；不能連續兩晚恐懼同一人。',
  },
  wolfWitch: {
    name: '狼巫', team: 'wolf', kind: 'wolf', color: '#7a4a8f',
    desc: '狼人陣營，與狼隊友一同擊殺。每晚查驗一名非狼人玩家的具體身分；從第二晚起，查驗到純白之女時，純白之女直接出局。',
  },
  seer: {
    name: '預言家', team: 'good', kind: 'god', color: '#d9b25c',
    desc: '每晚查驗一名玩家，得知其為「好人」或「狼人」。',
  },
  medium: {
    name: '通靈師', team: 'good', kind: 'god', color: '#6fb8a8',
    desc: '每晚查驗一名玩家，得知其具體身分。',
  },
  witch: {
    name: '女巫', team: 'good', kind: 'god', color: '#9b7fd1',
    desc: '擁有一瓶解藥與一瓶毒藥，各限用一次。同一晚不能同時使用兩瓶藥。',
  },
  hunter: {
    name: '獵人', team: 'good', kind: 'god', color: '#d08a4a',
    desc: '被狼人擊殺或被放逐出局時，可開槍帶走一名玩家；被毒殺時不能開槍。',
  },
  guard: {
    name: '守衛', team: 'good', kind: 'god', color: '#6a93c9',
    desc: '每晚守護一名玩家免受狼人擊殺，可自守，但不能連續兩晚守護同一人。',
  },
  idiot: {
    name: '白痴', team: 'good', kind: 'god', color: '#a7c27a',
    desc: '被投票放逐時翻牌免死，之後失去投票權，但仍可發言。',
  },
  knight: {
    name: '騎士', team: 'good', kind: 'god', color: '#d6d2c8',
    desc: '白天發言階段可翻牌與一名玩家決鬥（全場一次）：對方是狼人則其出局並立即入夜；否則騎士出局。',
  },
  gravekeeper: {
    name: '守墓人', team: 'good', kind: 'god', color: '#a8916a',
    desc: '從第二晚起，每晚得知前一天被放逐玩家屬於好人或狼人。',
  },
  bear: {
    name: '熊', team: 'good', kind: 'god', color: '#a8754a',
    desc: '每天天亮時，若與熊相鄰的兩名存活玩家中有狼人，法官宣布「熊咆哮了」；否則「熊沒有咆哮」。熊出局後不再咆哮。',
  },
  miracleMerchant: {
    name: '奇蹟商人', team: 'good', kind: 'god', color: '#d6a24a',
    desc: '每晚第一個行動。全場一次，選擇另一名玩家成為「幸運兒」，送他一個一次性技能：預言家的查驗、女巫的毒藥或守衛的守護。幸運兒可在當晚或之後任一晚最後行動時使用。若幸運兒是狼人，他得不到技能，而你會在天亮時出局。',
  },
  dreamweaver: {
    name: '攝夢人', team: 'good', kind: 'god', color: '#7f8fd6',
    desc: '每晚必須選擇另一名玩家成為「夢遊者」：夢遊者當晚免疫一切夜間死亡。若你在夜晚出局，夢遊者隨你出局；連續兩晚選中同一人，該玩家死亡。',
  },
  demonHunter: {
    name: '獵魔人', team: 'good', kind: 'god', color: '#8fa36a',
    desc: '從第二晚起，每晚可選擇狩獵一名玩家：對方是狼人則對方出局；對方是好人則你出局。女巫的毒藥對你無效。',
  },
  magician: {
    name: '魔術師', team: 'good', kind: 'god', color: '#9b4fd1',
    desc: '每晚最先行動，交換兩名玩家的號碼牌：當晚所有夜間技能（刀、毒、守、查驗）都會落在對調後的人身上。每名玩家整局只可被交換一次，可以不交換。',
  },
  silencer: {
    name: '禁言長老', team: 'good', kind: 'god', color: '#6b8f4a',
    desc: '每晚禁言一名玩家：他明天白天不能發言（仍可投票）。不能連續兩晚禁言同一人。',
  },
  whiteLady: {
    name: '純白之女', team: 'good', kind: 'god', color: '#e9d38a',
    desc: '每晚查驗一名玩家的具體身分；從第二晚起，查驗到狼人陣營的玩家時，該玩家直接出局。',
  },
  bomber: {
    name: '炸彈人', team: 'good', kind: 'god', color: '#e0782a',
    desc: '神職。被投票放逐時引爆炸彈：所有投票給你的玩家一同出局。晚上被殺或被毒不會爆炸。',
  },
  cupid: {
    name: '愛神', team: 'good', kind: 'god', color: '#f07aa8',
    desc: '第一晚連結兩名玩家成為情侶（可以包括自己）：一人出局，另一人立即殉情。若情侶一好一狼（人狼戀），情侶與愛神成為第三方，場上只剩他們時獲勝。',
  },
  halfBlood: {
    name: '混血兒', team: 'good', kind: 'villager', color: '#8a9a5b',
    desc: '第一晚選擇一名玩家作為「榜樣」，與榜樣同一陣營獲勝。預言家查驗你永遠是好人。',
  },
  thief: {
    name: '盜賊', team: 'good', kind: 'villager', color: '#8e3a6a',
    desc: '配置比人數多兩張底牌。第一晚最先行動，查看兩張底牌並選一張成為你的身分；兩張都是狼人陣營時必須選一張狼。也可以不換，當村民。',
  },
  villager: {
    name: '村民', team: 'good', kind: 'villager', color: '#c2b28e',
    desc: '沒有特殊技能。仔細聆聽、推理與投票，找出狼人。',
  },
};

export const ROLE_ORDER = [
  'werewolf', 'wolfKing', 'whiteWolfKing', 'wolfBeauty', 'spiritKnight', 'mechWolf', 'gargoyle', 'hiddenWolf',
  'wolfBrother', 'wolfYounger', 'bloodMoon', 'nightmare', 'wolfWitch',
  'seer', 'medium', 'witch', 'hunter', 'guard', 'idiot', 'knight', 'gravekeeper', 'bear',
  'miracleMerchant', 'dreamweaver', 'demonHunter', 'magician', 'silencer', 'whiteLady', 'bomber', 'cupid',
  'halfBlood', 'thief', 'villager',
];

// Wolf-team roles that do not open their eyes with the other wolves at night
export const LONE_WOLVES = ['mechWolf', 'gargoyle', 'hiddenWolf', 'wolfYounger'];
// Wolf-team roles that may not self-destruct during the day
export const NO_BOOM = ['wolfBeauty', 'gargoyle', 'hiddenWolf', 'spiritKnight'];

// Skills the Miracle Merchant can hand to the 幸運兒
export const LUCKY_SKILLS = {
  // item = the gift's name, art = public/items/<art>.webp
  check: { name: '查驗', from: '預言家', desc: '查驗一名玩家是好人或狼人', item: '預言之眼', art: 'check' },
  poison: { name: '毒藥', from: '女巫', desc: '毒殺一名玩家', item: '女巫毒藥', art: 'poison' },
  guard: { name: '守護', from: '守衛', desc: '守護一名玩家免受狼刀', item: '守護之盾', art: 'guard' },
};

// Character art + full-screen transitions from the 「角色轉場」 pack (public/characters/<art>.webp).
// ms is each transition's natural length; the server sizes the night role-call intro to match.
export const CHARACTER_ART: Record<string, { art: string; ms: number }> = {
  werewolf: { art: 'werewolf', ms: 3800 },
  wolfKing: { art: 'wolf-king', ms: 4000 },
  whiteWolfKing: { art: 'white-wolf-king', ms: 4200 },
  wolfBeauty: { art: 'wolf-beauty', ms: 4000 },
  mechWolf: { art: 'mech-wolf', ms: 4000 },
  gargoyle: { art: 'gargoyle', ms: 4200 },
  seer: { art: 'seer', ms: 4200 },
  medium: { art: 'psychic', ms: 4200 },
  witch: { art: 'witch', ms: 4000 },
  hunter: { art: 'hunter', ms: 4000 },
  guard: { art: 'guard', ms: 4200 },
  idiot: { art: 'idiot', ms: 4200 },
  knight: { art: 'knight', ms: 3800 },
  gravekeeper: { art: 'gravekeeper', ms: 4200 },
  bear: { art: 'bear', ms: 4200 },
  villager: { art: 'villager', ms: 3800 },
  miracleMerchant: { art: 'miracle-merchant', ms: 4400 },
  spiritKnight: { art: 'ghost-knight', ms: 4400 },
  hiddenWolf: { art: 'hidden-wolf', ms: 4200 },
  dreamweaver: { art: 'dreamweaver', ms: 4400 },
  demonHunter: { art: 'demon-hunter', ms: 4200 },
  wolfBrother: { art: 'wolf-brother', ms: 4200 },
  wolfYounger: { art: 'wolf-younger', ms: 4000 },
  wolfYoungerRevenge: { art: 'wolf-younger-revenge', ms: 4200 }, // 狼弟 in 復仇 mode
  bloodMoon: { art: 'blood-moon', ms: 4400 },
  nightmare: { art: 'nightmare', ms: 4400 },
  wolfWitch: { art: 'wolf-witch', ms: 4400 },
  magician: { art: 'magician', ms: 4400 },
  silencer: { art: 'silencer', ms: 4200 },
  whiteLady: { art: 'white-lady', ms: 4400 },
  bomber: { art: 'bomber', ms: 4200 },
  cupid: { art: 'cupid', ms: 4200 },
  halfBlood: { art: 'half-blood', ms: 4200 },
  thief: { art: 'thief', ms: 4000 },
};
export const characterURL = (role: string) => (CHARACTER_ART[role] ? `/characters/${CHARACTER_ART[role].art}.webp` : null);
/** Looping, silent, transparent character clips (animated WebP) — used on the role card, the reveal transition
 *  and the bottom-left figure. Roles without a clip fall back to the still art. */
export const ANIMATED_ART = new Set(['bear', 'blood-moon', 'bomber', 'cupid', 'demon-hunter', 'dreamweaver', 'gargoyle', 'ghost-knight', 'gravekeeper', 'guard', 'half-blood', 'hidden-wolf', 'hunter', 'idiot', 'knight', 'magician', 'mech-wolf', 'miracle-merchant', 'nightmare', 'psychic', 'seer', 'silencer', 'thief', 'villager', 'werewolf', 'white-lady', 'white-wolf-king', 'witch', 'wolf-beauty', 'wolf-brother', 'wolf-king', 'wolf-witch', 'wolf-younger', 'wolf-younger-revenge']);
export const characterAnimURL = (role: string) => {
  const c = CHARACTER_ART[role];
  return c && ANIMATED_ART.has(c.art) ? `/characters/anim/${c.art}.webp` : characterURL(role);
};
/** 640px version of the clip for the full-screen transition scenes (the 360px one is for the card / corner). */
export const characterHdURL = (role: string) => {
  const c = CHARACTER_ART[role];
  return c && ANIMATED_ART.has(c.art) ? `/characters/anim-hd/${c.art}.webp` : characterURL(role);
};

export const TEAM_NAME = { wolf: '狼人陣營', good: '好人陣營' };
export const KIND_NAME = { wolf: '狼人', god: '神職', villager: '平民' };

export const PACKS = [
  // 小型局
  { id: 'p6', name: '新手入門局', size: 6, blurb: '規則最少，適合第一次玩。',
    roles: { werewolf: 2, seer: 1, witch: 1, villager: 2 } },
  { id: 'p7', name: '七人速戰', size: 7, blurb: '加入獵人，一局約十五分鐘。',
    roles: { werewolf: 2, seer: 1, witch: 1, hunter: 1, villager: 2 } },
  { id: 'p8', name: '八人預女獵', size: 8, blurb: '三狼對三神，村民只有兩位，每一票都關鍵。',
    roles: { werewolf: 3, seer: 1, witch: 1, hunter: 1, villager: 2 } },
  { id: 'p8h', name: '狼與獵人', size: 8, tag: '娛樂', blurb: '三隻普通狼對五個獵人，冇村民；每個獵人出局都可以開槍帶人（被毒除外）。',
    roles: { werewolf: 3, hunter: 5 } },
  { id: 'p8r', name: '諸神黃昏', size: 8, tag: '屠城', winMode: 'all', blurb: '白狼王、狼王、惡靈騎士對五神，冇村民；屠城局，狼人要殺光所有好人先贏。',
    roles: { whiteWolfKing: 1, wolfKing: 1, spiritKnight: 1, seer: 1, witch: 1, hunter: 1, idiot: 1, guard: 1 } },
  { id: 'p9', name: '標準局', size: 9, blurb: '三狼三神三民，節奏明快。',
    roles: { werewolf: 3, seer: 1, witch: 1, hunter: 1, villager: 3 } },
  { id: 'p9g', name: '九人守衛局', size: 9, blurb: '以守衛取代獵人，夜晚攻防更多變。',
    roles: { werewolf: 3, seer: 1, witch: 1, guard: 1, villager: 3 } },
  // 中型局
  { id: 'p10', name: '進階局', size: 10, blurb: '加入白痴，放逐投票更需謹慎。',
    roles: { werewolf: 3, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 3 } },
  { id: 'p10k', name: '十人狼王局', size: 10, blurb: '狼王帶槍，守衛與女巫要小心配合。',
    roles: { werewolf: 2, wolfKing: 1, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 3 } },
  { id: 'p10m', name: '十人奇蹟商人', size: 10, tag: '新角色', blurb: '萌狼場配置：商人把技能送給信任的人。',
    roles: { werewolf: 2, wolfKing: 1, seer: 1, witch: 1, miracleMerchant: 1, villager: 4 } },
  { id: 'p11', name: '十一人熊局', size: 11, blurb: '熊每天早上咆哮，座位就是線索。',
    roles: { werewolf: 3, seer: 1, witch: 1, hunter: 1, bear: 1, villager: 4 } },
  // 十二人競技
  { id: 'p12a', name: '預女獵白', size: 12, tag: '經典', blurb: '最經典的十二人競技配置。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 4 } },
  { id: 'p12b', name: '預女獵守', size: 12, blurb: '守衛登場，與女巫上演「同守同救」的博弈。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'p12c', name: '狼王守衛', size: 12, blurb: '狼王出局可開槍，狼隊更具反擊力。',
    roles: { werewolf: 3, wolfKing: 1, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'p12d', name: '白狼王騎士', size: 12, blurb: '白狼王自爆帶人，騎士白天決鬥。',
    roles: { werewolf: 3, whiteWolfKing: 1, seer: 1, witch: 1, guard: 1, knight: 1, villager: 4 } },
  { id: 'p12f', name: '白狼王守衛', size: 12, blurb: '白狼王配上預女獵守，神職最完整的一套。',
    roles: { werewolf: 3, whiteWolfKing: 1, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'p12g', name: '狼美人騎士', size: 12, tag: '新角色', blurb: '狼美人每晚魅惑一人，出局時帶著對方殉情。',
    roles: { werewolf: 3, wolfBeauty: 1, seer: 1, witch: 1, guard: 1, knight: 1, villager: 4 } },
  { id: 'p12h', name: '石像鬼守墓人', size: 12, tag: '新角色', blurb: '石像鬼獨自查身分，守墓人驗出放逐者的陣營。',
    roles: { werewolf: 3, gargoyle: 1, seer: 1, witch: 1, hunter: 1, gravekeeper: 1, villager: 4 } },
  { id: 'p12i', name: '預女獵熊', size: 12, tag: '新角色', blurb: '熊的咆哮讓座位推理成為主角。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, bear: 1, villager: 4 } },
  { id: 'p12m', name: '奇蹟商人', size: 12, tag: '新角色', blurb: '官方進階場配置：商人送出查驗、毒藥或守護，送錯給狼人自己就出局。',
    roles: { werewolf: 3, wolfKing: 1, seer: 1, witch: 1, guard: 1, miracleMerchant: 1, villager: 4 } },
  { id: 'p12j', name: '攝夢人', size: 12, tag: '新角色', blurb: '攝夢人每晚保護一人，但連續兩晚夢同一人會害死他。',
    roles: { werewolf: 3, wolfKing: 1, seer: 1, witch: 1, hunter: 1, dreamweaver: 1, villager: 4 } },
  { id: 'p12k', name: '獵魔人', size: 12, tag: '新角色', blurb: '獵魔人第二晚起出手狩獵，賭上自己的命。',
    roles: { werewolf: 3, whiteWolfKing: 1, seer: 1, witch: 1, guard: 1, demonHunter: 1, villager: 4 } },
  { id: 'p12l', name: '惡靈騎士', size: 12, tag: '新角色', blurb: '夜裡殺不死的惡靈騎士，查驗或毒他都要付出代價。',
    roles: { werewolf: 3, spiritKnight: 1, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'p12n', name: '隱狼', size: 12, tag: '新角色', blurb: '預言家驗不出的隱狼，躲到最後才出手。',
    roles: { werewolf: 3, hiddenWolf: 1, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 4 } },
  { id: 'p12e', name: '機械狼通靈師', size: 12, tag: '進階', blurb: '機械狼偷學技能，通靈師查驗具體身分。',
    roles: { werewolf: 3, mechWolf: 1, medium: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  // 新角色板子
  { id: 'n10thief', name: '盜賊局', size: 10, tag: '新角色', blurb: '十人局加兩張底牌（共十二張）：盜賊第一晚揀一張變身。',
    roles: { werewolf: 3, seer: 1, witch: 1, hunter: 1, guard: 1, thief: 1, villager: 4 } },
  { id: 'n12bro', name: '狼兄狼弟', size: 12, tag: '新角色', blurb: '狼兄與狼弟首夜相認；狼兄倒下，狼弟單獨復仇。',
    roles: { wolfBrother: 1, wolfYounger: 1, werewolf: 2, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'n12magic', name: '魔術夢魘', size: 12, tag: '新角色', blurb: '魔術師交換號碼牌，夢魘恐懼神職，技能互相干擾。',
    roles: { nightmare: 1, werewolf: 3, seer: 1, witch: 1, hunter: 1, magician: 1, villager: 4 } },
  { id: 'n12blood', name: '血月使徒', size: 12, tag: '新角色', blurb: '血月使徒自爆後，當晚好人技能全部失效。',
    roles: { bloodMoon: 1, werewolf: 3, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 4 } },
  { id: 'n12white', name: '純白狼巫', size: 12, tag: '新角色', blurb: '冇預言家！純白之女與狼巫互相查殺，運氣與擋刀都重要。',
    roles: { wolfWitch: 1, werewolf: 3, whiteLady: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } },
  { id: 'n12silence', name: '禁言混血', size: 12, tag: '新角色', blurb: '禁言長老封口，混血兒跟榜樣站隊。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, silencer: 1, halfBlood: 1, villager: 3 } },
  { id: 'n12bomb', name: '炸彈人局', size: 12, tag: '新角色', blurb: '放逐炸彈人，投佢嘅人一齊炸死，投票要小心。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, bomber: 1, villager: 4 } },
  { id: 'n12cupid', name: '愛神情侶', size: 12, tag: '新角色', blurb: '愛神連結情侶；人狼戀會變成第三方。',
    roles: { werewolf: 4, seer: 1, witch: 1, hunter: 1, cupid: 1, villager: 4 } },
  { id: 'n15all', name: '十五人新角色大亂鬥', size: 15, tag: '新角色', blurb: '狼兄狼弟、夢魘對魔術師、禁言長老、愛神，混亂又好玩。',
    roles: { wolfBrother: 1, wolfYounger: 1, nightmare: 1, werewolf: 2, seer: 1, witch: 1, hunter: 1, magician: 1, silencer: 1, cupid: 1, villager: 4 } },
  // 大型局
  { id: 'p14', name: '十四人狼美人局', size: 14, blurb: '五狼含狼美人，五神四民。',
    roles: { werewolf: 4, wolfBeauty: 1, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 1, villager: 4 } },
  { id: 'p15', name: '十五人大型局', size: 15, blurb: '五狼含狼王，五神五民，適合大聚會。',
    roles: { werewolf: 4, wolfKing: 1, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 1, villager: 5 } },
  { id: 'p16', name: '十六人全明星', size: 16, blurb: '白狼王與石像鬼對上六神，最熱鬧的配置。',
    roles: { werewolf: 3, whiteWolfKing: 1, gargoyle: 1, seer: 1, witch: 1, hunter: 1, guard: 1, knight: 1, gravekeeper: 1, villager: 5 } },
  { id: 'p16b', name: '十六人奇蹟夜', size: 16, tag: '新角色', blurb: '商人、攝夢人、獵魔人同場，對上隱狼與惡靈騎士。',
    roles: { werewolf: 3, spiritKnight: 1, hiddenWolf: 1, seer: 1, witch: 1, guard: 1, miracleMerchant: 1, dreamweaver: 1, demonHunter: 1, villager: 5 } },
  { id: 'p18', name: '十八人滿房局', size: 18, blurb: '六狼七神五民，房間坐滿時使用。',
    roles: { werewolf: 4, wolfKing: 1, wolfBeauty: 1, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 1, knight: 1, bear: 1, villager: 5 } },
];

export const PACK_GROUPS = [
  { id: 'small', label: '小型 6–9人', test: n => n <= 9 },
  { id: 'mid', label: '中型 10–11人', test: n => n >= 10 && n <= 11 },
  { id: 'twelve', label: '12人競技', test: n => n === 12 },
  { id: 'large', label: '大型 14人以上', test: n => n >= 13 },
];

export const DEFAULT_SETTINGS = {
  sheriff: true,             // 警長競選
  winMode: 'side',           // side = 屠邊, all = 屠城
  witchSelfSave: 'firstNight', // firstNight | never | always
  sameGuardSaveDies: true,   // 同守同救 → 死亡
  lastWordsNight: 'first',   // first | all | none  (夜晚死亡是否有遺言)
  shotLastWords: 'noWolf',   // 被帶走者遺言: noWolf = 被狼王等狼人帶走冇遺言 | all = 有 | none = 一律冇
  randomSeats: false,
  botLevel: 'normal',       // 電腦玩家水平: easy 新手 | normal 普通 | hard 高手
  allowExtend: true,
  faceToFace: false,
  boomRule: 'double',        // 上警自爆: single = 單爆吞警徽, double = 雙爆吞警徽（第一次自爆推遲競選）         // 面殺主持: 面對面遊戲，手機只負責抽牌、夜晚行動與輔助計時         // 房主／警長可延長發言 30 秒
  timers: { night: 25, signup: 15, sheriffSpeech: 60, speech: 90, vote: 20, lastWords: 60, skill: 15, reveal: 15 },
};

/** Defaults that follow the table size: ≤9 人 無警長; 10 人 有警長 + 單爆吞警徽; 11+ 人 有警長 + 雙爆吞警徽. */
export const sizeDefaults = (n: number) => ({ sheriff: n >= 10, boomRule: n >= 11 ? 'double' : 'single' });

export const TIMER_FIELDS = [
  { key: 'night', label: '夜晚行動', min: 10, max: 90, step: 5 },
  { key: 'signup', label: '上警報名', min: 10, max: 60, step: 5 },
  { key: 'sheriffSpeech', label: '競選發言', min: 15, max: 180, step: 15 },
  { key: 'speech', label: '每人發言', min: 15, max: 300, step: 15 },
  { key: 'vote', label: '投票', min: 10, max: 60, step: 5 },
  { key: 'lastWords', label: '遺言', min: 10, max: 180, step: 10 },
];

export const NIGHT_STEPS = {
  thief: { role: 'thief', title: '盜賊', sub: '查看兩張底牌，選一張成為你的身分', ambient: '盜賊正在換牌…' },
  cupid: { role: 'cupid', title: '愛神', sub: '選擇兩名玩家成為情侶', ambient: '愛神正在射箭…' },
  lovers: { role: 'cupid', title: '情侶', sub: '確認你的情侶', ambient: '情侶正在相認…' },
  brothers: { role: 'wolfBrother', title: '狼兄狼弟', sub: '狼兄與狼弟相認', ambient: '狼兄與狼弟正在相認…' },
  halfBlood: { role: 'halfBlood', title: '混血兒', sub: '選擇你的榜樣', ambient: '混血兒正在選擇榜樣…' },
  magic: { role: 'magician', title: '魔術師', sub: '選擇兩名玩家交換號碼牌', ambient: '魔術師正在變戲法…' },
  fear: { role: 'nightmare', title: '夢魘', sub: '選擇今晚要恐懼的玩家', ambient: '夢魘正在散播恐懼…' },
  merchant: { role: 'miracleMerchant', title: '奇蹟商人', sub: '選擇幸運兒與要送出的技能', ambient: '奇蹟商人正在交易…' },
  dream: { role: 'dreamweaver', title: '攝夢人', sub: '選擇今晚的夢遊者', ambient: '攝夢人正在編織夢境…' },
  mechLearn: { role: 'mechWolf', title: '機械狼', sub: '選擇一名玩家，學習他的技能', ambient: '機械狼正在學習技能…' },
  guard: { role: 'guard', title: '守衛', sub: '選擇今晚要守護的玩家', ambient: '守衛正在守護…' },
  wolf: { role: 'werewolf', title: '狼人', sub: '確認隊友，選擇今晚的獵物', ambient: '狼人正在獵殺…' },
  witch: { role: 'witch', title: '女巫', sub: '今晚要使用解藥或毒藥嗎？', ambient: '女巫正在調配藥水…' },
  seer: { role: 'seer', title: '預言家', sub: '選擇一名玩家查驗', ambient: '預言家正在占卜…' },
  beauty: { role: 'wolfBeauty', title: '狼美人', sub: '選擇今晚要魅惑的玩家', ambient: '狼美人正在魅惑…' },
  medium: { role: 'medium', title: '通靈師', sub: '選擇一名玩家，查驗具體身分', ambient: '通靈師正在通靈…' },
  gargoyle: { role: 'gargoyle', title: '石像鬼', sub: '選擇一名玩家，查驗具體身分', ambient: '石像鬼正在窺探…' },
  hunt: { role: 'demonHunter', title: '獵魔人', sub: '選擇要狩獵的玩家', ambient: '獵魔人正在狩獵…' },
  lucky: { role: 'lucky', title: '幸運兒', sub: '使用奇蹟商人送你的技能', ambient: '幸運兒正在行動…' },
  grave: { role: 'gravekeeper', title: '守墓人', sub: '查看昨天被放逐者的陣營', ambient: '守墓人正在守墓…' },
  mechAct: { role: 'mechWolf', title: '機械狼', sub: '使用學習到的技能', ambient: '機械狼正在行動…' },
  revenge: { role: 'wolfYoungerRevenge', title: '狼弟', sub: '為狼兄復仇，單獨選擇一名玩家擊殺', ambient: '狼弟正在復仇…' },
  wolfWitch: { role: 'wolfWitch', title: '狼巫', sub: '查驗一名非狼人玩家的具體身分', ambient: '狼巫正在施咒…' },
  purity: { role: 'whiteLady', title: '純白之女', sub: '查驗一名玩家的具體身分', ambient: '純白之女正在淨化…' },
  silence: { role: 'silencer', title: '禁言長老', sub: '選擇明天要禁言的玩家', ambient: '禁言長老正在施法…' },
};

// Skill a 機械狼 gains from the role it learns
export const MECH_SKILL = {
  seer: '每晚查驗陣營', medium: '每晚查驗身分', witch: '一瓶毒藥', guard: '每晚守護', hunter: '出局時可開槍',
};

export const MAX_PLAYERS = 18;
export const MIN_PLAYERS = 4;

export function packById(id) { return PACKS.find(p => p.id === id) || null; }
/** Players a setup seats: every card, minus the two 盜賊 bottom cards. */
export function seatCount(roles: Record<string, number> | null | undefined): number {
  return countRoles(roles) - (roles?.thief ? 2 : 0);
}
export function countRoles(roles: Record<string, number> | null | undefined): number {
  return Object.values(roles || {}).reduce((a, b) => a + (b || 0), 0);
}
export function nightNumberLabel(n) { return `第${toChineseNum(n)}夜`; }
export function dayNumberLabel(n) { return `第${toChineseNum(n)}天`; }

export function toChineseNum(n) {
  const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n < 10) return d[n];
  if (n < 20) return '十' + (n % 10 ? d[n % 10] : '');
  if (n < 100) return d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : '');
  return String(n);
}
