// AI 玩家 (client): read the AI players' speeches aloud, and — while it's your own turn to speak — turn
// what you say into text for them with the browser's speech recognition (Cantonese, yue-Hant-HK).
// Nothing is recorded: only the recognised words of your own speech turn are sent, and only to the AIs.
import { useEffect, useRef, useState } from 'react';
import { socket } from './socket';
import { speakAi } from './audio';

/** Speak each new AI line in game.speechLog once. */
export function useAiVoices(game: any, P: Record<string, any>) {
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const log = game?.speechLog || [];
    const last = log.length ? log[log.length - 1].at : 0;
    if (seen.current === null) { seen.current = last; return; }   // don't read out lines from before we arrived
    for (const m of log) {
      if (m.at <= seen.current) continue;
      if (P[m.pid]?.ai) speakAi(m.text, m.seat);
    }
    seen.current = Math.max(seen.current, last);
  }, [game?.speechLog, P]);
}

const Recognition: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
export const canListen = () => !!Recognition;

/** While game.aiListen and it's my speech, listen and send what I say. Returns the listening state. */
export function useAiListen(game: any, myId?: string) {
  const ph = game?.phase;
  const myTurn = !!(game?.aiListen && myId && ph?.type === 'speech' && ph.data?.pid === myId);
  const [state, setState] = useState<'off' | 'on' | 'unsupported' | 'denied'>('off');
  useEffect(() => {
    if (!myTurn) { setState('off'); return undefined; }
    if (!Recognition) { setState('unsupported'); return undefined; }
    let stopped = false;
    let rec: any = null;
    const start = () => {
      if (stopped) return;
      try {
        rec = new Recognition();
        rec.lang = 'yue-Hant-HK';
        rec.continuous = true;
        rec.interimResults = false;
        rec.onresult = (e: any) => {
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            const text = r.isFinal ? String(r[0]?.transcript || '').trim() : '';
            if (text) socket.emit('act', { type: 'heard', text });
          }
        };
        rec.onerror = (e: any) => { if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') { stopped = true; setState('denied'); } };
        rec.onend = () => { if (!stopped) setTimeout(start, 250); };   // recognition stops after silences: keep going for the whole turn
        rec.start();
        setState('on');
      } catch { setTimeout(start, 1000); }
    };
    start();
    return () => { stopped = true; try { rec?.stop(); } catch { /* ignore */ } };
  }, [myTurn, ph?.id]);
  return state;
}
