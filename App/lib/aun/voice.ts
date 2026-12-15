"use client";
// Aun's ears and voice, behind two small interfaces so a paid realtime voice service can replace them later without
// touching the rest. This first one is the browser's own: free, no key, nothing sent anywhere but Tadashi's answer API.

export interface Ears { supported: boolean; listen(lang: string, onText: (text: string, final: boolean) => void, onEnd: () => void): () => void }
export interface Voice { supported: boolean; speak(text: string, lang: string, onStart: () => void, onEnd: () => void): () => void }

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start(): void; stop(): void;
};
type RecognitionCtor = new () => Recognition;

const ctor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const browserEars = (): Ears => ({
  supported: Boolean(ctor()),
  listen(lang, onText, onEnd) {
    const C = ctor();
    if (!C) { onEnd(); return () => {}; }
    const r = new C();
    r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e) => {
      let text = "", final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) { text += e.results[i][0].transcript; final = final || e.results[i].isFinal; }
      onText(text, final);
    };
    r.onend = onEnd;
    r.onerror = () => {};
    try { r.start(); } catch { onEnd(); }
    return () => { try { r.stop(); } catch { /* already stopped */ } };
  },
});

/** The voice that best fits the language: an exact locale first, then the language, preferring natural-sounding ones. */
function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  const base = lang.slice(0, 2).toLowerCase();
  const same = voices.filter((v) => v.lang.toLowerCase().startsWith(base));
  const good = (v: SpeechSynthesisVoice) => /natural|neural|premium|enhanced|google|siri/i.test(v.name);
  return same.find((v) => v.lang.toLowerCase() === lang.toLowerCase() && good(v)) ?? same.find(good) ?? same.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ?? same[0] ?? null;
}

export const browserVoice = (): Voice => ({
  supported: typeof window !== "undefined" && "speechSynthesis" in window,
  speak(text, lang, onStart, onEnd) {
    if (typeof speechSynthesis === "undefined") { onEnd(); return () => {}; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = 1.02;
    u.pitch = 0.9; // a little lower: Aun is a stone guardian
    u.onstart = onStart;
    u.onend = onEnd;
    u.onerror = onEnd;
    speechSynthesis.speak(u);
    return () => speechSynthesis.cancel();
  },
});

// ---------------------------------------------------------------------------------------------------------------
// ElevenLabs: Scribe realtime for the ears (the microphone streams straight to ElevenLabs with a single-use token
// from our server), Flash v2.5 for the voice (our server streams the MP3). Each falls back to the browser's own.

const SCRIBE = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";
const RATE = 16000;

/** Float32 samples at the microphone's rate → 16-bit PCM at 16 kHz, base64. */
export function toPcm16Base64(input: Float32Array, fromRate: number): string {
  const ratio = fromRate / RATE;
  const n = Math.floor(input.length / ratio);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(out.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const elevenEars = (fallback: Ears): Ears => ({
  supported: typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof WebSocket !== "undefined",
  listen(lang, onText, onEnd) {
    let closed = false;
    let ws: WebSocket | null = null;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let usedFallback: (() => void) | null = null;
    let heard = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      try { ws?.close(); } catch { /* closed */ }
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
      onEnd();
    };
    (async () => {
      const r = await fetch("/api/aun/token", { method: "POST" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (closed) return;
      if (!r?.token) { usedFallback = fallback.listen(lang, onText, onEnd); closed = true; return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      } catch { cleanup(); return; }
      if (closed) { stream.getTracks().forEach((t) => t.stop()); return; }
      const q = new URLSearchParams({ model_id: "scribe_v2_realtime", token: r.token, language_code: lang.slice(0, 2), audio_format: "pcm_16000", commit_strategy: "vad", vad_silence_threshold_secs: "1.0" });
      ws = new WebSocket(`${SCRIBE}?${q}`);
      ws.onmessage = (e) => {
        let m: { message_type?: string; text?: string };
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.message_type === "partial_transcript" && m.text) { heard = true; onText(m.text, false); }
        else if (m.message_type === "committed_transcript") {
          if (m.text?.trim()) { onText(m.text, true); cleanup(); }
        } else if (m.message_type && /error|exceeded|limited|overflow|exhausted/.test(m.message_type)) cleanup();
      };
      ws.onerror = cleanup;
      ws.onclose = () => { if (!closed) cleanup(); };
      ws.onopen = () => {
        if (!stream) return;
        ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        proc.onaudioprocess = (ev) => {
          if (ws?.readyState !== WebSocket.OPEN) return;
          ws.send(JSON.stringify({ message_type: "input_audio_chunk", audio_base_64: toPcm16Base64(ev.inputBuffer.getChannelData(0), ctx!.sampleRate), commit: false, sample_rate: RATE }));
        };
        src.connect(proc);
        proc.connect(ctx.destination);
      };
    })();
    return () => {
      if (usedFallback) { (usedFallback as () => void)(); return; }
      // Stopping by hand: commit what was said so far, then give Scribe a moment for the final text.
      if (ws?.readyState === WebSocket.OPEN && heard) {
        ws.send(JSON.stringify({ message_type: "input_audio_chunk", audio_base_64: "", commit: true, sample_rate: RATE }));
        setTimeout(cleanup, 2500);
      } else cleanup();
    };
  },
});

let player: HTMLAudioElement | null = null;

/** A twentieth of a second of silence as a WAV data URL: enough to start the player inside a tap. */
function silentWav(): string {
  const samples = 400, rate = 8000;
  const b = new DataView(new ArrayBuffer(44 + samples));
  const w = (o: number, t: string) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); b.setUint32(4, 36 + samples, true); w(8, "WAVE"); w(12, "fmt ");
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true);
  b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, "data"); b.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) b.setUint8(44 + i, 128);
  let bin = "";
  new Uint8Array(b.buffer).forEach((x) => { bin += String.fromCharCode(x); });
  return `data:audio/wav;base64,${btoa(bin)}`;
}
/** Call inside a tap: iPhones only play sound that a tap started, so the player is started (silent) right then. */
export function unlockAudio() {
  if (typeof Audio === "undefined") return;
  if (!player) player = new Audio();
  player.src = silentWav();
  void player.play().catch(() => {});
}

export const elevenVoice = (fallback: Voice): Voice => ({
  supported: true,
  speak(text, lang, onStart, onEnd) {
    let stopped = false;
    let stopFallback: (() => void) | null = null;
    let url: string | null = null;
    (async () => {
      const res = await fetch("/api/aun/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang: lang.slice(0, 2) }) }).catch(() => null);
      if (stopped) return;
      if (!res?.ok) { stopFallback = fallback.speak(text, lang, onStart, onEnd); return; }
      url = URL.createObjectURL(await res.blob());
      if (stopped) return;
      if (!player) player = new Audio();
      player.onplaying = onStart;
      player.onended = () => { if (url) URL.revokeObjectURL(url); onEnd(); };
      player.onerror = () => onEnd();
      player.src = url;
      await player.play().catch(() => { stopFallback = fallback.speak(text, lang, onStart, onEnd); });
    })();
    return () => {
      stopped = true;
      stopFallback?.();
      if (player) { player.pause(); player.onended = null; }
      onEnd();
    };
  },
});
