// 月夜狼人殺 — full-stack server for Google AI Studio (and any Node host).
// Express serves the React client (Vite middleware in development, the built
// dist/ folder in production) and Socket.io runs the real-time game rooms.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Game, shuffle } from './server/game';
import { botThink, botName, renameBot } from './server/bots';
import { AccountStore, outcomes, OWNER_SCOPES } from './server/accounts';
import { getUsage, isOwnerEmail } from './server/usage';
import { Gate } from './server/gate';
import { aiAvailable, aiUsage } from './server/ai';
import { hostAllowed, OFFICIAL_URL, UNOFFICIAL_TITLE, UNOFFICIAL_TEXT } from './shared/official';
import {
  ROLES, ROLE_ORDER, DEFAULT_SETTINGS, TIMER_FIELDS, MAX_PLAYERS, MIN_PLAYERS, packById, countRoles, PACKS, sizeDefaults, seatCount,
} from './shared/roles';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
// Voice: STUN by default; set VOICE_ICE_SERVERS to a JSON array to add a TURN relay.
const ICE_SERVERS = (() => {
  try { if (process.env.VOICE_ICE_SERVERS) return JSON.parse(process.env.VOICE_ICE_SERVERS); } catch { /* fall through */ }
  return [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
})();

const app = express();
const http = createServer(app);
// 官方網站鎖: ALLOW_HOSTS adds custom domains (comma-separated). Pages, assets and game connections
// from anywhere else are refused, so a copied front end can't use this server or its art.
const EXTRA_HOSTS = (process.env.ALLOW_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const allowed = (host?: string | null) => hostAllowed(host, EXTRA_HOSTS);
const originHost = (v?: string | string[]) => { try { return v ? new URL(String(v)).hostname : ''; } catch { return '-'; } };
const io = new Server(http, {
  cors: { origin: (origin, cb) => cb(null, !origin || allowed(originHost(origin))) },
  // A browser always sends Origin; scripts and tests may not.
  allowRequest: (req, cb) => cb(null, !req.headers.origin || allowed(originHost(req.headers.origin))),
  pingInterval: 10000,
  pingTimeout: 20000,
  // Accept both transports so players behind proxies that block WebSockets still connect.
  transports: ['websocket', 'polling'],
});

app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size, accounts: accounts.status }));
const unofficialPage = `<!doctype html><html lang="zh-HK"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${UNOFFICIAL_TITLE}</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;text-align:center;background:#0b0810;color:#e8dcc0;font-family:system-ui,'Noto Sans TC',sans-serif">
<h1 style="margin:0;color:#d6b062">${UNOFFICIAL_TITLE}</h1><p style="margin:0">${UNOFFICIAL_TEXT}</p>
<p><a style="color:#d6b062" href="${OFFICIAL_URL}">前往官方網站</a></p><p style="opacity:.6;font-size:12px">© 2026 月夜狼人殺　版權所有</p></body></html>`;
// Anything served under another address (a re-hosted copy of this server) shows the notice instead;
// art, clips and voice can't be embedded by pages on other sites (saves bandwidth too).
app.use((req, res, next) => {
  if (!allowed(req.hostname)) return res.status(403).send(unofficialPage);
  const ref = req.get('referer');
  if (ref && /^\/(characters|voice|turns|assets|help)\//.test(req.path) && !allowed(originHost(ref))) return res.status(403).end();
  next();
});
// 個人帳戶: the client needs the Google client ID to show the sign-in button.
const accounts = new AccountStore();
app.get('/api/auth-config', (_req, res) => res.json({ clientId: accounts.clientId || null, storage: accounts.status }));
// 頭像: served from the server (the Drive files stay private to the owner).
app.get('/avatar/:id', async (req, res) => {
  try {
    const img = await accounts.avatar(String(req.params.id));
    if (!img) return res.status(404).end();
    res.set({ 'content-type': img.type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' }).send(img.buf);
  } catch (e) { console.error('[accounts] avatar', req.params.id, e.message); res.status(502).end(); }
});
// 私隱政策 / 服務條款 — linked from the Google sign-in consent screen (Branding page).
const legal = (title, lead, sections) => `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}・月夜狼人殺</title>
<style>
  body { font: 16px/1.75 system-ui, sans-serif; background: #120d1c; color: #e9e4f2; max-width: 720px; margin: 40px auto; padding: 0 18px; }
  h1 { color: #e6c37a; font-size: 26px; margin-bottom: 4px; } .upd { color: #9a92ab; margin-top: 0; }
  .lead { border: 1px solid #6b5a33; background: #1d1529; border-radius: 10px; padding: 14px 16px; margin: 20px 0 8px; }
  h2 { font-size: 17px; color: #e6c37a; margin: 26px 0 6px; } ul { margin: 0; padding-left: 1.3em; } li { margin: 3px 0; }
  a { color: #e6c37a; } footer { margin-top: 36px; padding-top: 14px; border-top: 1px solid #2c2440; color: #9a92ab; font-size: 14px; }
</style>
<h1>月夜狼人殺・${title}</h1><p class="upd">最後更新：2026 年 11 月</p>
<div class="lead">${lead}</div>
${sections.map(([h, items], i) => `<h2>${i + 1}. ${h}</h2><ul>${items.map(t => `<li>${t}</li>`).join('')}</ul>`).join('')}
<footer><a href="/">返回遊戲</a>　·　<a href="/privacy">私隱政策</a>　·　<a href="/terms">服務條款</a></footer></html>`;
app.get('/privacy', (_req, res) => res.send(legal('私隱政策',
  '<b>一句講晒：</b>Google 登入資料只用作登入及記錄你的遊戲戰績，<b>絕不出售，亦不會向任何第三方披露</b>。不登入亦可以訪客身份遊玩。',
  [
    ['訪客', ['不登入亦可遊玩，我們不會收集訪客的任何個人資料。']],
    ['登入時取得的資料', [
      'Google 帳戶編號：用作辨認你的帳戶。',
      '電郵地址：只有遊戲營運者看得到，其他玩家看不到。',
      '名稱及 Google 頭像：作為預設暱稱及頭像，你可以隨時更改。',
    ]],
    ['用途（只限以下）', [
      '登入及保持登入狀態（30 日）。',
      '顯示你的暱稱、個人簡介及頭像。',
      '記錄勝負戰績。',
      '記錄登入時間，只供遊戲營運者監察服務運作。',
      '不會用作廣告、推廣或寄發電郵。',
    ]],
    ['其他玩家看到甚麼', ['暱稱、個人簡介、頭像及勝負戰績。', '其他玩家看不到你的電郵地址或 Google 帳戶編號。']],
    ['AI 玩家（只限營運者開設的測試局）', [
      '房間開咗 AI 玩家時，遊戲畫面會顯示「AI 玩家參與中」。',
      '只有輪到你發言嗰段時間，你講嘅嘢會由你部機的瀏覽器轉成文字（部分瀏覽器會用其語音辨識服務），文字只會交俾 AI 玩家參考；遊戲唔會錄音。',
      'AI 玩家的發言由 Anthropic 的 Claude 服務生成：遊戲會將該局的公開紀錄、發言文字及 AI 自己身分可知的資訊傳送過去，不會傳送你的電郵或帳戶資料。',
      '呢啲文字只保存喺該局遊戲期間，遊戲結束後唔會保存。',
    ]],
    ['資料存放', [
      '帳戶資料及上載的頭像，存放於遊戲營運者 Google Drive 的專用資料夾（一個試算表及圖片檔）。',
      '遊戲伺服器只能存取它自己建立的檔案，不能讀取 Drive 內其他資料。',
    ]],
    ['不會分享', ['我們不會出售、出租或向任何第三方提供你的資料。']],
    ['語音', ['遊戲語音在玩家之間直接傳送，伺服器不會錄音或保存。']],
    ['刪除資料', [
      '如要刪除帳戶、戰績及頭像，請聯絡遊戲營運者，我們會從試算表及資料夾中移除。',
      '你亦可隨時在 Google 帳戶「安全性 → 第三方應用程式」撤銷授權。',
    ]],
  ])));
app.get('/terms', (_req, res) => res.send(legal('服務條款',
  '月夜狼人殺是一個免費的線上狼人殺遊戲。使用本遊戲即表示你同意以下條款。',
  [
    ['服務', ['本遊戲按現狀免費提供，可能隨時更改、暫停或終止。']],
    ['帳戶', ['登入是自選的。', '請勿冒充他人，或在暱稱、簡介、頭像中使用冒犯、違法或侵權的內容；營運者可移除相關內容或帳戶。']],
    ['行為', ['請尊重其他玩家。', '禁止騷擾、作弊或干擾遊戲運作。']],
    ['責任', ['在法律容許的範圍內，營運者不會就使用本遊戲引致的任何損失負責。']],
    ['版權', [
      '月夜狼人殺的程式碼、角色插畫、角色動畫、旁白錄音及介面設計均受版權保護，© 2026 月夜狼人殺，版權所有。',
      '未經許可，不得複製、下載後重新發佈、轉載、修改或以任何形式重新託管本遊戲或其任何部分。',
      '本遊戲只在官方網站 moonlit-werewolf.onrender.com 提供；其他網址上的複製版本均未經授權。',
    ]],
    ['私隱', ['個人資料的處理方式見 <a href="/privacy">私隱政策</a>。']],
  ])));

// One-time owner connection: /admin/google?key=ADMIN_KEY → Google consent → refresh token to paste into Render.
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const adminState = () => crypto.createHmac('sha256', ADMIN_KEY).update('moonlit-admin').digest('hex').slice(0, 32);
const callbackUrl = req => `${/^(localhost|127\.0\.0\.1)(:|$)/.test(req.get('host')) ? 'http' : 'https'}://${req.get('host')}/admin/google/callback`;
const page = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font:16px/1.6 system-ui,sans-serif;background:#120d1c;color:#eee;max-width:640px;margin:40px auto;padding:0 16px"><h2 style="color:#e6c37a">${title}</h2>${body}</body>`;
app.get('/admin/usage', async (req, res) => {
  if (!ADMIN_KEY || req.query.key !== ADMIN_KEY) return res.status(403).json({ ok: false, error: '未授權' });
  res.json(await getUsage({ force: req.query.force === '1' }));
});
app.get('/admin/google', (req, res) => {
  if (!ADMIN_KEY || req.query.key !== ADMIN_KEY) return res.status(403).send(page('未授權', '<p>需要正確嘅 ADMIN_KEY。</p>'));
  if (!accounts.clientId || !accounts.clientSecret) return res.status(400).send(page('未設定', '<p>請先喺 Render 設定 GOOGLE_CLIENT_ID 同 GOOGLE_CLIENT_SECRET。</p>'));
  const url = accounts.ownerClient(callbackUrl(req)).generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: OWNER_SCOPES, state: adminState() });
  res.redirect(url);
});
app.get('/admin/google/callback', async (req, res) => {
  if (!ADMIN_KEY || req.query.state !== adminState()) return res.status(403).send(page('未授權', '<p>連結已失效，請重新開始。</p>'));
  try {
    const { tokens } = await accounts.ownerClient(callbackUrl(req)).getToken(String(req.query.code || ''));
    if (!tokens.refresh_token) throw new Error('Google 冇俾 refresh token，請去 Google 帳戶「第三方存取權」移除呢個 App 再試');
    await accounts.connect(tokens.refresh_token);
    const esc = String(tokens.refresh_token).replace(/[<>&"]/g, '');
    res.send(page('已連接 Google Drive', `<p>伺服器已經喺你嘅 Drive 開咗「月夜狼人殺」資料夾，入面有「月夜狼人殺 帳戶」試算表，玩家頭像都會放喺度。</p>
<p>最後一步：將下面呢段複製，喺 Render → Environment 新增 <b>GOOGLE_REFRESH_TOKEN</b>，咁伺服器重啟後都會記得。</p>
<textarea readonly style="width:100%;height:110px;background:#000;color:#9f9;border:1px solid #555;padding:8px" onclick="this.select()">${esc}</textarea>
<p style="color:#f99">呢段等同你 Drive 資料夾嘅鑰匙，唔好俾其他人。</p>`));
  } catch (e) {
    res.status(500).send(page('連接失敗', `<p>${String(e.message || e).replace(/[<>&]/g, '')}</p>`));
  }
});

// ───────────────────────── rooms ─────────────────────────
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}
const newId = () => crypto.randomBytes(6).toString('hex');
const MAX_SPECTATORS = 12;
const newToken = () => crypto.randomBytes(16).toString('hex');

class Room { [key: string]: any;
  constructor(code) {
    this.code = code;
    this.players = [];
    this.hostId = null;
    this.status = 'lobby';
    this.config = {
      mode: 'preset',
      packId: 'p12a',
      custom: { ...packById('p12a').roles },
      settings: structuredClone(DEFAULT_SETTINGS),
      testMode: false,
      spectators: true,   // 觀眾: people who arrive when every seat is taken (or mid-game) watch instead
    };
    this.log = [];        // short lobby notices for the 法官 board
    this.game = null;
    this.pastGames = [];  // finished games of this room session (newest last), for 「本房戰績」
    this.gameNo = 0;
    this.botMemo = new Map();
    this.botTimers = new Set();
    this.voice = new Map();     // pid -> { mic } for players who switched voice on
    this.talking = new Map();   // pid -> { channel, listeners } while holding the talk button
    this.lastActive = Date.now();
    this.createdAt = Date.now();
    this.pending = false;
  }

  get(id) { return this.players.find(p => p.id === id); }

  note(text, kind = null) {
    // Repeated setup changes (stepping the player count) replace the previous notice instead of piling up.
    const last = this.log[this.log.length - 1];
    if (kind && last && last.kind === kind) this.log.pop();
    this.log.push({ t: Date.now(), text, kind });
    if (this.log.length > 30) this.log.splice(0, this.log.length - 30);
  }

  seated() { return this.players.filter(p => p.seat != null); }

  // ── Lobby seating plan: one chair per role in the chosen setup; players can stand up and pick a chair ──
  seatCount() {
    return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, seatCount(this.roleCounts())));
  }

  /** Lowest empty chair, or null when every chair is taken (the player stands). */
  freeSeat() {
    const used = new Set(this.players.map(p => p.seat));
    for (let s = 1; s <= this.seatCount(); s++) if (!used.has(s)) return s;
    return null;
  }

  /** Keep seats valid when the setup changes: chairs that disappear send their player standing, then
   *  anyone who did not choose to stand takes a free chair. */
  normalizeSeats() {
    if (this.status !== 'lobby') return;
    const N = this.seatCount();
    const seen = new Set();
    for (const p of [...this.players].sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))) {
      if (p.seat != null && (p.seat > N || seen.has(p.seat))) p.seat = null;
      if (p.seat != null) seen.add(p.seat);
    }
    for (const p of this.players) if (p.seat == null && !p.stood) p.seat = this.freeSeat();
  }

  sit(p, seat) {
    if (this.status !== 'lobby') return '遊戲已開始';
    if (!Number.isInteger(seat) || seat < 1 || seat > this.seatCount()) return '沒有這個座位';
    if (this.players.some(o => o.id !== p.id && o.seat === seat)) return '這個座位已經有人';
    p.seat = seat;
    p.stood = false;
    return null;
  }

  stand(p) {
    if (this.status !== 'lobby') return '遊戲已開始';
    p.seat = null;
    p.stood = true;
    p.ready = false;
    // A host who stands up to watch hands the room to the next seated player.
    if (this.hostId === p.id) {
      const next = this.seated().filter(o => !o.bot && o.online).sort((a, b) => a.seat - b.seat)[0];
      if (next) { this.hostId = next.id; this.note(`${p.name || '房主'} 起身觀戰，${next.name} 成為房主`); }
    }
    return null;
  }

  addPlayer() {
    // Mid-game joiners watch; in the lobby you get the lowest free chair, or watch until one frees up.
    const seat = this.status === 'lobby' ? this.freeSeat() : null;
    const p = { id: newId(), token: newToken(), name: null, seat, online: true, socketId: null };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    return p;
  }

  addBot() {
    const taken = new Set<string>(this.players.map(p => p.name).filter(Boolean));
    const p = { id: newId(), token: null, name: botName(taken, !!this.config.ai), seat: this.freeSeat(), online: true, socketId: null, bot: true };
    this.players.push(p);
    return p;
  }

  humans() { return this.players.filter(p => !p.bot); }

  removePlayer(id) {
    this.players = this.players.filter(p => p.id !== id);
    if (this.hostId === id) this.pickNewHost();
    this.dropAiWithoutOwner();
  }

  // AI 玩家 runs on the owner's Claude credit, so it only stays on while an owner account is in the room.
  ownerHere() { return this.humans().some(p => p.online && isOwnerEmail(accounts.get(p.accountId)?.email)); }
  dropAiWithoutOwner() {
    if (!this.config.ai || this.ownerHere()) return;
    this.config.ai = false;
    for (const b of this.players) if (b.bot) b.name = renameBot(b.name, false);
    this.note('遊戲擁有者已離開，AI 玩家已關閉');
  }

  pickNewHost() {
    const humans = [...this.humans()].sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99));
    const next = humans.find(p => p.online) || humans[0];
    this.hostId = next ? next.id : null;
  }

  roleCounts() {
    if (this.config.mode === 'preset') return { ...(packById(this.config.packId)?.roles || {}) };
    return { ...this.config.custom };
  }

  startProblem() {
    if (this.status !== 'lobby') return '遊戲已開始';
    const seated = this.seated();
    if (seated.some(p => !p.name)) return '還有玩家未輸入暱稱';
    if (!this.config.spectators && seated.length !== this.players.length) return '還有玩家站著，請先入座';
    const counts = this.roleCounts();
    const total = seatCount(counts);
    if (seated.length < total) return `還差 ${total - seated.length} 人入座`;
    if (seated.length < MIN_PLAYERS) return `至少需要 ${MIN_PLAYERS} 名玩家`;
    // Everyone seated (except the host, whose 開始遊戲 is their ready) must press 準備.
    const notReady = seated.filter(p => !p.bot && p.id !== this.hostId && !p.ready).length;
    if (notReady) return `還有 ${notReady} 位玩家未準備`;
    if (total !== seated.length) return `角色共 ${total} 個${counts.thief ? '（另加兩張盜賊底牌）' : ''}，但目前有 ${seated.length} 名玩家入座`;
    const wolves = ROLE_ORDER.filter(r => ROLES[r].team === 'wolf').reduce((a, r) => a + (counts[r] || 0), 0);
    if (!wolves) return '至少需要一名狼人陣營角色';
    if (wolves >= total) return '至少需要一名好人陣營角色';
    if ((counts.mechWolf || 0) > 0 && wolves === counts.mechWolf) return '機械狼需要至少一名其他狼人';
    return null;
  }

  start() {
    const problem = this.startProblem();
    if (problem) return problem;
    // Only seated players play; everyone standing watches.
    const ordered = this.seated().sort((a, b) => a.seat - b.seat);
    const seats = ordered.map((_, i) => i + 1);
    if (this.config.settings.randomSeats) shuffle(seats);
    ordered.forEach((p, i) => { p.seat = seats[i]; });
    const roster = ordered.map(p => ({ id: p.id, name: p.name, seat: p.seat, bot: !!p.bot }));
    this.game = new Game({
      roster,
      roleCounts: this.roleCounts(),
      settings: { ...structuredClone(this.config.settings), ...(this.config.mode === 'preset' && packById(this.config.packId)?.winMode ? { winMode: packById(this.config.packId).winMode } : {}) },
      notify: () => this.broadcast(),
    });
    // AI 玩家 (owner only, 測試模式): every computer player at the table speaks and votes with Claude.
    if (this.config.ai && this.config.testMode && aiAvailable() && this.ownerHere()) this.game.aiPlayers = new Set(this.players.filter(p => p.bot).map(p => p.id));
    if (this.config.ai) console.log(`[ai] room ${this.code} game start: ${this.game.aiPlayers ? `${this.game.aiPlayers.size} AI players, level ${this.config.settings.botLevel || 'normal'}` : `AI off (key ${aiAvailable() ? 'ok' : 'missing'}, test ${!!this.config.testMode}, owner online ${this.ownerHere()})`}`);
    // With computer players at the table, deal so the real players split evenly between
    // good and wolf (couples of humans face each other; bots fill whatever wolf seats remain).
    balanceHumanTeams(this.game);
    // 測試模式: give each human the role they asked for, swapping with whoever drew it.
    if (this.config.testMode) {
      const fixed = new Set();
      for (const h of this.humans()) {
        if (h.seat == null) continue;
        if (!h.pref || !this.game.composition[h.pref]) continue;
        const me = this.game.get(h.id);
        const other = this.game.players.find(x => x.role === h.pref && !fixed.has(x.id));
        if (me && other) [me.role, other.role] = [other.role, me.role];
        fixed.add(h.id);
      }
    }
    // Test hook: WW_TEST_ROLE=witch gives the host that role (only when the env var is set).
    const forced = process.env.WW_TEST_ROLE;
    if (forced) {
      const host = this.game.get(this.hostId);
      const other = this.game.players.find(x => x.role === forced);
      if (host && other) [host.role, other.role] = [other.role, host.role];
    }
    this.status = 'playing';
    this.lastGame = null;
    for (const p of this.players) p.atResult = false;
    const game = this.game;
    const no = ++this.gameNo;
    const label = this.config.mode === 'preset' ? packById(this.config.packId)?.name || '預設' : '自訂配置';
    game.run().then(result => {
      if (this.game !== game) return;
      if (result === 'over') { this.status = 'ended'; this.archive(game, no, label); }
      else { this.status = 'lobby'; this.game = null; }
      this.broadcast();
    });
    this.broadcast();
    return null;
  }

  stopBots() {
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers.clear();
    this.botMemo.clear();
  }

  /** Back to the lobby. After a finished game each player goes back on their own (`by`): the first one
   *  reopens the lobby, and everyone else keeps the result screen (`atResult`) until they press it too. */
  backToLobby(by = null) {
    const fromResult = this.status === 'ended' && by && this.game;
    this.stopBots();
    if (this.game) this.game.terminate();
    this.lastGame = fromResult ? this.game : null;
    this.game = null;
    this.status = 'lobby';
    for (const p of this.players) {
      p.ready = false; // a new round: everyone presses 準備 again
      p.atResult = !!(fromResult && p.id !== by.id && !p.bot && this.lastGame.players.some(x => x.id === p.id));
    }
    this.broadcast();
  }

  /** Keep a finished game's full record (roles, night map, log) for the rest of this room session. */
  archive(game, no, label) {
    const v = game.viewFor(null);
    this.pastGames.push({
      no, label, endedAt: Date.now(), winner: game.winner, days: game.day, size: v.players.length,
      players: v.players.map(p => ({ id: p.id, seat: p.seat, name: p.name, role: p.role, alive: p.alive, deathCause: p.deathCause, team: p.team, third: p.third })),
      nightMap: v.nightMap, nightDeaths: v.nightDeaths, history: v.history, lovers: v.lovers,
      // per seat: role and whether they won — for 本房戰績 on each player's card in the lobby
      res: Object.fromEntries(v.players.map(p => [p.id, [p.role, game.winner === 'lovers' ? !!p.third : !p.third && p.team === game.winner]])),
    });
    if (this.pastGames.length > 30) this.pastGames.shift();
    // 個人戰績: each signed-in human player gets a win or a loss (test-mode games don't count).
    if (!this.config.testMode) for (const o of outcomes(game, this.players)) accounts.record(o.accountId, o.won);
  }

  /** One player leaves the result screen for the lobby. */
  leaveResult(p) {
    if (this.status === 'ended') return this.backToLobby(p);
    if (p.atResult) { p.atResult = false; this.broadcast(); }
  }

  // ───── voice rules: who may be heard, and by whom ─────
  canTalk(pid, ignoreIntro = false) {
    const p = this.get(pid);
    if (!p || p.bot || !this.voice.has(pid)) return null;
    const others = [...this.voice.keys()].filter(id => id !== pid);
    if (this.status !== 'playing' || !this.game) return { channel: 'room', listeners: others };
    const ph = this.game.phase;
    if (!ph || ph.done) return null;
    if (ph.type === 'gameOver') return { channel: 'room', listeners: others };
    const introOver = ignoreIntro || Date.now() >= ph.startedAt + ph.introMs;
    if (ph.type === 'speech' && ph.data.pid === pid && introOver) return { channel: 'speech', listeners: others };
    // Night team talk: the wolf pack, and 狼兄 + 狼弟 when they meet on night 1.
    if (ph.type === 'night' && (ph.data.step === 'wolf' || ph.data.step === 'brothers') && introOver && ph.priv.actors.includes(pid)) {
      return { channel: 'wolves', listeners: others.filter(id => ph.priv.actors.includes(id)) };
    }
    return null;
  }

  // Re-check everyone who is talking whenever the game moves on.
  checkTalkers() {
    let changed = false;
    for (const [pid, t] of this.talking) {
      const now = this.canTalk(pid);
      const sock = this.get(pid)?.socketId;
      if (!now || now.channel !== t.channel) {
        this.talking.delete(pid);
        changed = true;
        if (sock) io.to(sock).emit('vc:revoke');
      } else if (now.listeners.join() !== t.listeners.join()) {
        this.talking.set(pid, now);
        if (sock) io.to(sock).emit('vc:listeners', now.listeners);
      }
    }
    return changed;
  }

  voiceView(p) {
    const talking = [];
    for (const [pid, t] of this.talking) {
      if (t.channel !== 'wolves' || pid === p.id || t.listeners.includes(p.id)) talking.push({ pid, channel: t.channel });
    }
    const can = this.canTalk(p.id, true); // the client waits for the intro itself
    return {
      members: [...this.voice.keys()],
      talking,
      canTalk: !!can,
      // (client label only: 狼兄弟 night-1 talk shares the private 'wolves' channel)
      channel: can ? (can.channel === 'wolves' && this.game?.phase?.data?.step === 'brothers' ? 'brothers' : can.channel) : null,
      ice: ICE_SERVERS,
    };
  }

  view(p) {
    const atResult = !!(p.atResult && this.lastGame && this.status === 'lobby');
    return {
      serverNow: Date.now(),
      room: {
        code: this.code,
        status: atResult ? 'ended' : this.status,
        hostId: this.hostId,
        seatCount: this.seatCount(),
        log: this.log.slice(-8),
        players: [...this.players].sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))
          .map(x => ({ id: x.id, name: x.name, seat: x.seat, online: x.online, bot: !!x.bot, pref: x.pref || null, ready: !!x.ready || !!x.bot, acct: AccountStore.publicView(accounts.get(x.accountId)) })),
        config: this.config,
        aiReady: aiAvailable(),   // ANTHROPIC_API_KEY set on the server
        startProblem: this.status === 'lobby' ? this.startProblem() : null,
      },
      you: { id: p.id, name: p.name, seat: p.seat, isHost: p.id === this.hostId, pref: p.pref || null, ready: !!p.ready, account: AccountStore.selfView(accounts.get(p.accountId)) },
      game: atResult ? this.lastGame.viewFor(p.id) : this.game ? this.game.viewFor(p.id) : null,
      pastGames: this.pastGames.map(g => ({ no: g.no, label: g.label, endedAt: g.endedAt, winner: g.winner, size: g.size, days: g.days, res: g.res })),
      gameNo: this.gameNo,   // number of the game being played (or last started)
      othersInLobby: atResult ? this.players.filter(x => !x.bot && !x.atResult).length : undefined,
      voice: this.voiceView(p),
    };
  }

  // Batch many state changes in one tick into a single broadcast.
  broadcast() {
    this.lastActive = Date.now();
    if (this.pending) return;
    this.pending = true;
    setImmediate(() => {
      this.pending = false;
      this.normalizeSeats();
      this.checkTalkers();
      for (const p of this.players) {
        if (p.socketId) io.to(p.socketId).emit('state', this.view(p));
      }
      // Computer players react to the same state a human would see.
      if (this.game && this.status === 'playing') {
        for (const p of this.players) if (p.bot && this.game.get(p.id)) botThink(this.game, p.id, this.botMemo, this.botTimers, true);
      }
    });
  }
}

/** Humans half wolf, half good (rounded by coin flip), so the fewest possible bots play wolf. */
function balanceHumanTeams(game) {
  const humans = game.players.filter(p => !p.bot);
  const bots = game.players.filter(p => p.bot);
  if (!humans.length || !bots.length) return;
  const isWolf = p => ROLES[p.role].team === 'wolf';
  const wolfSeats = game.players.filter(isWolf).length;
  const goodSeats = game.players.length - wolfSeats;
  let want = Math.floor(humans.length / 2);
  // The odd human out is a wolf only as often as a random deal would make them one (e.g. 4 狼 / 12 = 33%),
  // not a coin flip — otherwise a lone host plays 狼人 half the time.
  if (humans.length % 2 && Math.random() < wolfSeats / game.players.length) want++;
  want = Math.max(humans.length - goodSeats, Math.min(wolfSeats, want));
  const swap = (a, b) => { [a.role, b.role] = [b.role, a.role]; };
  let guard = 50;
  while (humans.filter(isWolf).length < want && guard--) {
    const hg = shuffle(humans.filter(p => !isWolf(p)))[0];
    const bw = shuffle(bots.filter(isWolf))[0];
    if (!hg || !bw) break;
    swap(hg, bw);
  }
  while (humans.filter(isWolf).length > want && guard--) {
    const hw = shuffle(humans.filter(isWolf))[0];
    const bg = shuffle(bots.filter(p => !isWolf(p)))[0];
    if (!hw || !bg) break;
    swap(hw, bg);
  }
}

// ───────────────────────── validation ─────────────────────────
/** 玩家人數: pick a preset of that size, or (custom / no preset) add or remove villagers, then wolves or gods. */
function resizeSetup(room, size) {
  const c = room.config;
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, size));
  const cur = room.roleCounts();
  if (seatCount(cur) === n) return;
  Object.assign(c.settings, sizeDefaults(n)); // ≤9 人 無警長; 10 人 有警長 + 單爆; 11+ 有警長 + 雙爆 — host can still change it
  // Stay on presets while one exists for this size (also when we only fell back to 自訂 for a size without one).
  if (c.mode === 'preset' || c.autoCustom) {
    const pk = PACKS.find(p => p.size === n);
    if (pk) { c.mode = 'preset'; c.autoCustom = false; c.packId = pk.id; room.note(`房主選擇了「${pk.name}」（${n}人）`, 'setup'); return; }
    if (c.mode === 'preset') { c.mode = 'custom'; c.autoCustom = true; }
  }
  const next = { ...cur };
  let d = n - seatCount(next);
  while (d > 0) {
    if ((next.villager || 0) < 8) next.villager = (next.villager || 0) + 1;
    else if ((next.werewolf || 0) < 8) next.werewolf = (next.werewolf || 0) + 1;
    else break;
    d--;
  }
  const gods = ROLE_ORDER.filter(r => ROLES[r].team === 'good' && r !== 'villager' && r !== 'thief').reverse();
  while (d < 0) {
    if ((next.villager || 0) > 0) next.villager--;
    else {
      const g = gods.find(r => next[r]);
      if (g) next[g]--; else if ((next.werewolf || 0) > 1) next.werewolf--; else break;
    }
    d++;
  }
  for (const k of Object.keys(next)) if (!next[k]) delete next[k];
  c.custom = next;
  room.note(`房主把人數改為 ${n} 人（自訂配置）`, 'setup');
}

/** The phase is a living human's after-death action — the host may not skip it. */
function deathActionBlocker(room) {
  const ph = room.game?.phase;
  if (!ph || ph.done) return null;
  const deathAct = ['skill', 'badge', 'wwkTake'].includes(ph.type) || (ph.type === 'speech' && ph.data?.kind === 'lastWords');
  const pl = deathAct && ph.data?.pid ? room.get(ph.data.pid) : null;
  if (!pl || pl.bot || !pl.online) return null;
  return `${pl.seat}號 正在進行出局後的行動，不能跳過`;
}

function sanitizeConfig(room, patch) {
  const c = room.config;
  if (patch.mode === 'preset' || patch.mode === 'custom') { c.mode = patch.mode; c.autoCustom = false; }
  if (typeof patch.packId === 'string' && packById(patch.packId)) {
    const changed = c.packId !== patch.packId;
    if (changed && !patch.copyToCustom) room.note(`房主選擇了「${packById(patch.packId).name}」`, 'setup');
    c.packId = patch.packId;
    // Picking a board applies its own win rule: 屠邊 unless the board says otherwise (諸神黃昏 is always 屠城).
    // Without this, 屠城 stayed on after switching away from 諸神黃昏 to e.g. a 9-player board.
    if (packById(patch.packId).winMode) { if (!patch.copyToCustom) c.settings.winMode = packById(patch.packId).winMode; }
    else if (changed || c.settings.winMode === 'all' && c.lastPackWinMode === 'all') c.settings.winMode = 'side';
    c.lastPackWinMode = packById(patch.packId).winMode || 'side';
    if (patch.copyToCustom) c.custom = { ...packById(patch.packId).roles };
  }
  if (patch.custom && typeof patch.custom === 'object') {
    const next = {};
    for (const r of ROLE_ORDER) {
      const v = Math.max(0, Math.min(r === 'werewolf' || r === 'villager' || r === 'hunter' ? 8 : 1, Math.floor(Number(patch.custom[r]) || 0)));
      if (v) next[r] = v;
    }
    c.custom = next;
  }
  if (Number.isInteger(patch.size)) resizeSetup(room, patch.size);
  if (typeof patch.spectators === 'boolean') c.spectators = patch.spectators;
  if (typeof patch.testMode === 'boolean') {
    c.testMode = patch.testMode;
    if (!c.testMode) {
      room.players = room.players.filter(p => !p.bot);
      for (const p of room.players) p.pref = null;
      c.ai = false;
    }
  }
  const s = patch.settings;
  if (s && typeof s === 'object') {
    const t = c.settings;
    if (typeof s.sheriff === 'boolean') t.sheriff = s.sheriff;
    if (['side', 'all'].includes(s.winMode)) t.winMode = s.winMode;
    if (['firstNight', 'never', 'always'].includes(s.witchSelfSave)) t.witchSelfSave = s.witchSelfSave;
    if (['first', 'all', 'none'].includes(s.lastWordsNight)) t.lastWordsNight = s.lastWordsNight;
    if (typeof s.randomSeats === 'boolean') t.randomSeats = s.randomSeats;
    if (typeof s.allowExtend === 'boolean') t.allowExtend = s.allowExtend;
    if (typeof s.faceToFace === 'boolean') t.faceToFace = s.faceToFace;
    if (['single', 'double'].includes(s.boomRule)) t.boomRule = s.boomRule;
    if (['easy', 'normal', 'hard'].includes(s.botLevel)) t.botLevel = s.botLevel;
    if (s.timers && typeof s.timers === 'object') {
      for (const f of TIMER_FIELDS) {
        const v = Number(s.timers[f.key]);
        if (Number.isFinite(v)) t.timers[f.key] = Math.max(f.min, Math.min(f.max, Math.round(v)));
      }
    }
  }
}

// ───────────────────────── sockets ─────────────────────────
function bind(socket, room, player) {
  if (player.socketId && player.socketId !== socket.id) {
    io.sockets.sockets.get(player.socketId)?.disconnect(true);
  }
  player.socketId = socket.id;
  player.online = true;
  socket.data.code = room.code;
  socket.data.pid = player.id;
  if (socket.data.accountId) player.accountId = socket.data.accountId;
  socket.join(room.code);
  room.broadcast();
}

function ctx(socket) {
  const room = rooms.get(socket.data.code);
  const player = room?.get(socket.data.pid);
  return room && player ? { room, player } : null;
}

const gate = new Gate(accounts);
const isOwnerSocket = (socket: any) => isOwnerEmail(accounts.get(socket.data.accountId)?.email);
/** 進入密碼: is this connection still locked out of creating / joining rooms? */
const gateBlocks = (socket: any) => gate.on && socket.data.gateVer !== gate.version && !isOwnerSocket(socket);
const gateRefusal = { ok: false, gate: true, error: '需要進入密碼' };

/** 進行中房間 for the owner's front end: no tokens or roles, just who is where and what stage the game is at. */
function adminRooms() {
  return [...rooms.values()].map(r => {
    const humans = r.humans();
    const g = r.game;
    const pack = r.config.mode === 'preset' ? packById(r.config.packId) : null;
    return {
      code: r.code,
      status: r.status,
      host: r.get(r.hostId)?.name || '—',
      online: humans.filter(p => p.online).length,
      humans: humans.length,
      bots: r.players.filter(p => p.bot).length,
      seated: r.players.filter(p => p.seat != null).length,
      watching: humans.filter(p => p.seat == null).length,
      accounts: humans.filter(p => p.accountId).length,
      board: pack ? pack.name : '自訂',
      test: !!r.config.testMode,
      face: !!r.config.settings?.faceToFace,
      voice: r.voice.size,
      stage: g ? (g.finished ? '已完場' : !g.day ? '抽身分中' : `第 ${g.day} ${g.time === 'night' ? '夜' : '日'}`) : '等候中',
      alive: g ? g.alive().length : null,
      total: g ? g.players.length : null,
      games: r.pastGames.length,
      createdAt: r.createdAt,
      lastActive: r.lastActive,
    };
  }).sort((a, b) => (+(b.status !== 'lobby') - +(a.status !== 'lobby')) || b.lastActive - a.lastActive);   // games first, then most recent
}

io.on('connection', socket => {
  const ack = fn => (typeof fn === 'function' ? fn : () => {});

  // ───── 個人帳戶 ─────
  const signedIn = (a, cb) => {
    socket.data.accountId = a.id;
    const c = ctx(socket);
    if (c) { c.player.accountId = a.id; c.room.broadcast(); }
    ack(cb)({ ok: true, token: accounts.issue(a.id), account: AccountStore.selfView(a) });
  };
  socket.on('auth:google', async (p, cb) => {
    if (!accounts.enabled) return ack(cb)({ ok: false, error: '未開放帳戶登入' });
    try {
      const g = await accounts.verifyGoogle(String(p?.credential || ''));
      const a = await accounts.login(g);
      accounts.recordLogin(a, 'Google 登入');
      signedIn(a, cb);
    } catch (e) {
      ack(cb)({ ok: false, error: 'Google 登入失敗，請再試一次' });
    }
  });
  // Local testing only (never in production): AUTH_DEV_LOGIN=1 lets a test sign in without Google.
  if (!PROD && process.env.AUTH_DEV_LOGIN === '1') {
    socket.on('auth:dev', async (p, cb) => {
      const a = await accounts.login({ sub: `dev-${String(p?.name || 'x')}`, email: `${p?.name}@example.test`, name: String(p?.name || '測試'), picture: '' });
      accounts.recordLogin(a, 'Google 登入');
      signedIn(a, cb);
    });
  }
  socket.on('auth:resume', async (p, cb) => {
    const a = accounts.enabled ? await accounts.fromToken(p?.token) : null;
    if (!a) return ack(cb)({ ok: false });
    accounts.recordLogin(a, '自動登入');
    signedIn(a, cb);
  });
  // 登入紀錄 (owner only).
  socket.on('admin:logins', (_p, cb) => {
    const a = accounts.get(socket.data.accountId);
    if (!a || !isOwnerEmail(a.email)) return ack(cb)({ ok: false, error: '無權限' });
    ack(cb)({ ok: true, ...accounts.loginSummary() });
  });
  // 進行中房間 (owner only): a snapshot of every open room.
  socket.on('admin:rooms', (_p, cb) => {
    const a = accounts.get(socket.data.accountId);
    if (!a || !isOwnerEmail(a.email)) return ack(cb)({ ok: false, error: '無權限' });
    ack(cb)({ ok: true, rooms: adminRooms(), at: Date.now() });
  });
  // 伺服器用量: only for the owner's Google account (OWNER_EMAILS), checked here on the server.
  socket.on('admin:usage', async (p, cb) => {
    const a = accounts.get(socket.data.accountId);
    if (!a || !isOwnerEmail(a.email)) return ack(cb)({ ok: false, error: '無權限' });
    ack(cb)({ ...(await getUsage({ force: !!p?.force })), ai: aiUsage() });
  });
  socket.on('auth:logout', (_p, cb) => {
    socket.data.accountId = null;
    const c = ctx(socket);
    if (c) { c.player.accountId = null; c.room.broadcast(); }
    ack(cb)({ ok: true });
  });
  socket.on('account:update', (p, cb) => {
    const id = socket.data.accountId;
    const a = id ? accounts.update(id, { nickname: p?.nickname, message: p?.message }) : null;
    if (!a) return ack(cb)({ ok: false, error: '請先登入' });
    const c = ctx(socket);
    if (c) c.room.broadcast();
    ack(cb)({ ok: true, account: AccountStore.selfView(a) });
  });

  // 頭像: a data URL (the client already shrinks it to a 256×256 JPEG).
  socket.on('account:avatar', async (p, cb) => {
    const id = socket.data.accountId;
    if (!id) return ack(cb)({ ok: false, error: '請先登入' });
    try {
      let a;
      if (p?.clear) a = await accounts.clearAvatar(id);
      else {
        const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(p?.data || ''));
        if (!m) return ack(cb)({ ok: false, error: '只接受 JPG／PNG／WebP 圖片' });
        a = await accounts.setAvatar(id, Buffer.from(m[2], 'base64'), m[1]);
      }
      const c = ctx(socket);
      if (c) c.room.broadcast();
      ack(cb)({ ok: true, account: AccountStore.selfView(a) });
    } catch (e) {
      ack(cb)({ ok: false, error: e.message || '上載失敗' });
    }
  });

  // 進入密碼: status (a saved browser token unlocks it), unlocking with the password.
  socket.on('gate:status', (p, cb) => {
    if (gate.on && gate.tokenOk(p?.token)) socket.data.gateVer = gate.version;
    ack(cb)({ on: gate.on, ok: !gateBlocks(socket) });
  });
  socket.on('gate:unlock', (p, cb) => {
    if (!gate.on) return ack(cb)({ ok: true });
    // Wrong tries are counted per network address, so reconnecting doesn't reset them.
    const ip = String(socket.handshake.headers['x-forwarded-for'] || socket.handshake.address || socket.id).split(',')[0].trim();
    const r = gate.check(ip, p?.password);
    if (!r.ok) return ack(cb)(r);
    socket.data.gateVer = gate.version;
    ack(cb)({ ok: true, token: gate.token() });
  });
  socket.on('admin:gate', async (p, cb) => {
    if (!isOwnerSocket(socket)) return ack(cb)({ ok: false, error: '無權限' });
    if (!p || (p.on === undefined && !p.password)) return ack(cb)({ ok: true, ...gate.view(), saved: accounts.status === 'sheet' });
    const r = await gate.set({ on: p.on, password: p.password });
    if (r.ok) io.emit('gate', { on: gate.on });   // everyone re-checks; people already in a room stay in it
    ack(cb)(r);
  });

  socket.on('create', (_p, cb) => {
    if (gateBlocks(socket)) return ack(cb)(gateRefusal);
    const room = new Room(newCode());
    rooms.set(room.code, room);
    const player = room.addPlayer();
    bind(socket, room, player);
    ack(cb)({ ok: true, code: room.code, token: player.token });
  });

  socket.on('join', (p, cb) => {
    if (gateBlocks(socket)) return ack(cb)(gateRefusal);
    const code = String(p?.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return ack(cb)({ ok: false, error: '找不到這個房間代碼' });
    const watchOnly = room.status !== 'lobby' || room.freeSeat() == null;
    // Someone who dropped out (F5, lost connection) can come back by typing the same name — so let
    // people in even when the room is full or the game has started, as long as a named player is offline.
    const canReclaim = room.players.some(x => !x.bot && x.name && !x.online);
    if (watchOnly && !room.config.spectators && !canReclaim) {
      return ack(cb)({ ok: false, error: room.status !== 'lobby' ? '遊戲已開始，無法加入' : '座位已滿' });
    }
    if (room.players.length >= MAX_PLAYERS + MAX_SPECTATORS && !canReclaim) return ack(cb)({ ok: false, error: '房間已滿' });
    const player = room.addPlayer();
    bind(socket, room, player);
    ack(cb)({ ok: true, code: room.code, token: player.token });
  });

  socket.on('resume', (p, cb) => {
    const room = rooms.get(String(p?.code || '').toUpperCase());
    const player = room?.players.find(x => x.token === p?.token);
    if (!room || !player) return ack(cb)({ ok: false });
    bind(socket, room, player);
    ack(cb)({ ok: true, code: room.code });
  });

  socket.on('setName', (p, cb) => {
    const c = ctx(socket);
    if (!c) return ack(cb)({ ok: false, error: '連線已中斷' });
    const name = String(p?.name || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    if (!name) return ack(cb)({ ok: false, error: '請輸入暱稱' });
    if (c.room.status !== 'lobby' && c.player.name) return ack(cb)({ ok: false, error: '遊戲中不能更改暱稱' });
    const dup = c.room.players.find(x => x.id !== c.player.id && x.name === name);
    if (dup) {
      // 重新連線: a fresh, nameless connection that types the name of an offline player takes that seat back.
      if (!c.player.name && !dup.bot && !dup.online) {
        const temp = c.player;
        c.room.removePlayer(temp.id);
        bind(socket, c.room, dup);
        c.room.note(`${name} 重新連線`);
        c.room.broadcast();
        return ack(cb)({ ok: true, code: c.room.code, token: dup.token, reclaimed: true });
      }
      return ack(cb)({ ok: false, error: dup.online ? '這位玩家正在遊戲中，不能使用這個暱稱' : '這個暱稱已被使用' });
    }
    // Let in only to reclaim a seat (spectators off / room full): any other name is turned away.
    if (!c.player.name && c.player.seat == null && !c.room.config.spectators) {
      return ack(cb)({ ok: false, error: '只可以用斷線玩家的暱稱重新加入' });
    }
    if (!c.player.name) c.room.note(c.player.seat != null ? `${name} 加入了房間` : `${name} 進房觀戰`);
    c.player.name = name;
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('config', (patch, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby') return ack(cb)({ ok: false });
    sanitizeConfig(c.room, patch || {});
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('kick', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby') return ack(cb)({ ok: false });
    const target = c.room.get(p?.id);
    if (!target || target.id === c.player.id) return ack(cb)({ ok: false });
    if (target.socketId) io.to(target.socketId).emit('kicked');
    if (target.name) c.room.note(`${target.name} 被移出房間`);
    c.room.removePlayer(target.id);
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  // 測試模式: computer players and role choice
  socket.on('addBots', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby' || !c.room.config.testMode) return ack(cb)({ ok: false });
    const free = c.room.seatCount() - c.room.seated().length;
    if (free <= 0) return ack(cb)({ ok: false, error: '座位已滿' });
    const n = Math.max(1, Math.min(free, Math.floor(Number(p?.count) || 1)));
    for (let i = 0; i < n; i++) c.room.addBot();
    c.room.broadcast();
    ack(cb)({ ok: true, added: n });
  });

  // AI 玩家: only the owner (OWNER_EMAILS) can switch it on, and only with ANTHROPIC_API_KEY set.
  socket.on('setAi', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby') return ack(cb)({ ok: false });
    const on = !!p?.on;
    if (on && !isOwnerSocket(socket)) return ack(cb)({ ok: false, error: '只有遊戲擁有者可以開 AI 玩家' });
    if (on && !aiAvailable()) return ack(cb)({ ok: false, error: '伺服器未設定 ANTHROPIC_API_KEY' });
    if (on && !c.room.config.testMode) return ack(cb)({ ok: false, error: '請先開測試模式' });
    c.room.config.ai = on;
    for (const b of c.room.players) if (b.bot) b.name = renameBot(b.name, on);
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('removeBots', (_p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby') return ack(cb)({ ok: false });
    c.room.players = c.room.players.filter(x => !x.bot);
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('setPref', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.status !== 'lobby' || !c.room.config.testMode) return ack(cb)({ ok: false });
    const r = p?.role;
    c.player.pref = typeof r === 'string' && ROLES[r] ? r : null;
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('sit', (p, cb) => {
    const c = ctx(socket);
    if (!c) return ack(cb)({ ok: false });
    const was = c.player.seat;
    const err = c.room.sit(c.player, p?.seat);
    if (!err && was == null && c.player.name) c.room.note(`${c.player.name} 坐到 ${c.player.seat}號`);
    if (!err) c.room.broadcast();
    ack(cb)(err ? { ok: false, error: err } : { ok: true });
  });

  socket.on('stand', (_p, cb) => {
    const c = ctx(socket);
    if (!c) return ack(cb)({ ok: false });
    const err = c.room.stand(c.player);
    if (!err && c.player.name) c.room.note(`${c.player.name} 起身觀戰`);
    if (!err) c.room.broadcast();
    ack(cb)(err ? { ok: false, error: err } : { ok: true });
  });

  socket.on('ready', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.status !== 'lobby' || c.player.seat == null) return ack(cb)({ ok: false });
    c.player.ready = !!p?.on;
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  // 交房主: the host hands the room to another (human) player.
  socket.on('giveHost', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id) return ack(cb)({ ok: false });
    const target = c.room.get(p?.id);
    if (!target || target.bot || target.id === c.player.id) return ack(cb)({ ok: false, error: '不能交給這位玩家' });
    c.room.hostId = target.id;
    c.room.note(`${c.player.name} 把房主交給 ${target.name}`);
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('shuffleSeats', (_p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id || c.room.status !== 'lobby') return ack(cb)({ ok: false });
    // Shuffle the people who are sitting (or waiting for a chair); spectators who stood up stay standing.
    const N = c.room.seatCount();
    const seats = shuffle(Array.from({ length: N }, (_, i) => i + 1));
    const pool = c.room.players.filter(pl => pl.seat != null || !pl.stood);
    shuffle(pool).forEach((pl, i) => { pl.seat = seats[i] ?? null; });
    c.room.broadcast();
    ack(cb)({ ok: true });
  });

  socket.on('start', (_p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id) return ack(cb)({ ok: false, error: '只有房主可以開始遊戲' });
    const err = c.room.start();
    ack(cb)(err ? { ok: false, error: err } : { ok: true });
  });

  socket.on('extendSpeech', (_p, cb) => {
    const c = ctx(socket);
    if (!c || !c.room.game || c.room.status !== 'playing') return ack(cb)({ ok: false });
    const err = c.room.game.extendSpeech(c.player.id, c.room.hostId === c.player.id);
    ack(cb)(err ? { ok: false, error: err } : { ok: true });
  });

  socket.on('act', a => {
    const c = ctx(socket);
    if (!c || !c.room.game || c.room.status !== 'playing') return;
    c.room.game.handle(c.player.id, a);
  });

  // 擲物: eggs, mouldy tomatoes and poop thrown at another player — pure fun, seen by everyone.
  // Only living players by day (or anyone once the game is over), so nobody can pass hidden information.
  socket.on('throw', (p, cb) => {
    const c = ctx(socket);
    const reply = ack(cb);
    if (!c) return reply({ ok: false });
    const item = p?.item;
    if (!['egg', 'tomato', 'poop'].includes(item)) return reply({ ok: false });
    // In the waiting room anyone sitting can throw at anyone sitting.
    const lobby = c.room.status === 'lobby';
    const g = c.room.game;
    if (!lobby && (!g || c.room.status !== 'playing')) return reply({ ok: false });
    const me = lobby ? (c.player.seat != null ? c.player : null) : g.get(c.player.id);
    const target = lobby ? c.room.seated().find(x => x.id === p?.target) : g.get(p?.target);
    if (!target || target.id === c.player.id) return reply({ ok: false, error: '請選擇其他玩家' });
    if (lobby && !me) return reply({ ok: false, error: '入座後才能擲物' });
    if (!lobby && !g.finished) {
      if (!me || !me.alive) return reply({ ok: false, error: '出局的玩家不能擲物' });
      if (g.time !== 'day') return reply({ ok: false, error: '晚上不能擲物' });
    }
    const t = Date.now();
    if (t - (c.player.lastThrow || 0) < 1500) return reply({ ok: false, error: '慢一點…' });
    c.player.lastThrow = t;
    for (const pl of c.room.players) if (pl.socketId) io.to(pl.socketId).emit('fx:throw', { from: c.player.id, to: target.id, item, at: t });
    reply({ ok: true });
  });

  socket.on('host', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.room.hostId !== c.player.id) return ack(cb)({ ok: false });
    if (p?.cmd === 'skip' && c.room.game && c.room.status === 'playing') {
      // Never skip a real player's after-death action (遺言、開槍、白狼王帶人、移交警徽) while they're here.
      const blocker = deathActionBlocker(c.room);
      if (blocker) return ack(cb)({ ok: false, error: blocker });
      c.room.game.skipPhase();
    }
    else if (p?.cmd === 'end' || p?.cmd === 'lobby') c.room.backToLobby();
    ack(cb)({ ok: true });
  });

  // 返回大廳 from the result screen — each player for themselves.
  // 本房戰績: the full record of an earlier game in this room.
  socket.on('pastGame', (p, cb) => {
    const c = ctx(socket);
    const g = c?.room.pastGames.find(x => x.no === Number(p?.no));
    ack(cb)(g ? { ok: true, game: g } : { ok: false });
  });

  socket.on('toLobby', (p, cb) => {
    const c = ctx(socket);
    if (!c) return ack(cb)({ ok: false });
    c.room.leaveResult(c.player);
    ack(cb)({ ok: true });
  });

  // ───── voice ─────
  socket.on('vc:join', (p, cb) => {
    const c = ctx(socket);
    if (!c || c.player.bot) return ack(cb)({ ok: false });
    c.room.voice.set(c.player.id, { mic: !!p?.mic });
    c.room.broadcast();
    ack(cb)({ ok: true, ice: ICE_SERVERS });
  });

  socket.on('vc:leave', (_p, cb) => {
    const c = ctx(socket);
    if (c) { c.room.voice.delete(c.player.id); c.room.talking.delete(c.player.id); c.room.broadcast(); }
    ack(cb)({ ok: true });
  });

  // WebRTC offers/answers/candidates between two players in voice in the same room.
  socket.on('vc:signal', p => {
    const c = ctx(socket);
    if (!c || !c.room.voice.has(c.player.id)) return;
    const t = c.room.get(p?.to);
    if (!t || !t.socketId || !c.room.voice.has(t.id)) return;
    io.to(t.socketId).emit('vc:signal', { from: c.player.id, data: p.data });
  });

  socket.on('vc:talk', (p, cb) => {
    const c = ctx(socket);
    if (!c) return ack(cb)({ ok: false });
    if (!p?.on) {
      c.room.talking.delete(c.player.id);
      c.room.broadcast();
      return ack(cb)({ ok: true });
    }
    const perm = c.room.canTalk(c.player.id);
    if (!perm) return ack(cb)({ ok: false, error: '現在不是你的發言時間' });
    c.room.talking.set(c.player.id, perm);
    c.room.broadcast();
    ack(cb)({ ok: true, listeners: perm.listeners, channel: perm.channel });
  });

  // Fallback audio (μ-law, 16 kHz) for listeners a direct connection could not reach.
  socket.on('vc:pcm', p => {
    const c = ctx(socket);
    if (!c) return;
    const t = c.room.talking.get(c.player.id);
    if (!t || !Array.isArray(p?.to) || !p.data || p.data.byteLength > 8000) return;
    for (const id of p.to) {
      if (!t.listeners.includes(id)) continue;
      const sock = c.room.get(id)?.socketId;
      if (sock) io.to(sock).emit('vc:pcm', { from: c.player.id, data: p.data });
    }
  });

  socket.on('leave', (_p, cb) => {
    const c = ctx(socket);
    if (c) {
      c.room.voice.delete(c.player.id);
      c.room.talking.delete(c.player.id);
      socket.leave(c.room.code);
      if (c.room.status === 'lobby') { if (c.player.name) c.room.note(`${c.player.name} 離開了房間`); c.room.removePlayer(c.player.id); }
      else { c.player.online = false; c.player.socketId = null; }
      if (!c.room.humans().length) { c.room.stopBots(); c.room.game?.terminate(); rooms.delete(c.room.code); }
      else c.room.broadcast();
    }
    socket.data = {};
    ack(cb)({ ok: true });
  });

  socket.on('disconnect', () => {
    const c = ctx(socket);
    if (!c || c.player.socketId !== socket.id) return;
    c.player.online = false;
    c.player.socketId = null;
    c.room.voice.delete(c.player.id);
    c.room.talking.delete(c.player.id);
    if (c.room.status === 'lobby' && c.room.hostId === c.player.id) {
      const other = c.room.players.find(x => x.online && !x.bot);
      if (other) c.room.hostId = other.id;
    }
    c.room.broadcast();
  });
});

// Clean up rooms that have been idle with nobody connected.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const anyone = room.players.some(p => p.online && !p.bot);
    if ((!anyone && now - room.lastActive > 30 * 60 * 1000) || now - room.lastActive > 6 * 3600 * 1000) {
      room.stopBots();
      room.game?.terminate();
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000).unref();


// ───────────────────────── startup ─────────────────────────
async function start() {
  const built = fs.existsSync(path.join(DIST, 'index.html'));
  if (PROD && built) {
    app.use(express.static(DIST, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
  } else {
    if (PROD) console.warn('[月夜狼人殺] dist/ not found — serving through Vite instead. Run `npm run build` first.');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // AI Studio sets DISABLE_HMR=true; otherwise hot reload shares this HTTP server.
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: http },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }
  http.listen(PORT, '0.0.0.0', () => {
    console.log(`[月夜狼人殺] ${PROD && built ? 'production' : 'development'} server on http://0.0.0.0:${PORT}`);
  });
}

start().catch(err => {
  console.error('[月夜狼人殺] failed to start', err);
  process.exit(1);
});
