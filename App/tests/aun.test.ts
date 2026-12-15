import { describe, expect, it } from "vitest";
import { understand } from "@/lib/aun/understand";

// Aun understands what people say out loud, in four languages, with amounts as words, and never takes a buy order.
describe("what Aun understands (lib/aun/understand.ts)", () => {
  it("checks a stock at an amount said in words, as in the video", () => {
    expect(understand("Check Nvidia at fifty dollars", "en")).toEqual({ ask: "check", ticker: "NVDA", amount: 50 });
    expect(understand("revisa Tesla con quinientos dólares", "es")).toEqual({ ask: "check", ticker: "TSLA", amount: 500 });
    expect(understand("verifique Apple com cem dólares", "pt")).toEqual({ ask: "check", ticker: "AAPL", amount: 100 });
    expect(understand("エヌビディアを50ドルで確認", "ja")).toEqual({ ask: "check", ticker: "NVDA", amount: 50 });
    expect(understand("check TSLA", "en")).toEqual({ ask: "check", ticker: "TSLA", amount: null });
  });

  it("knows the follow-up questions from the check", () => {
    expect(understand("Which one can't I buy?", "en").ask).toBe("cant-buy");
    expect(understand("¿Cuál no puedo comprar?", "es").ask).toBe("cant-buy");
    expect(understand("What can the issuer do?", "en").ask).toBe("issuer");
    expect(understand("o que o emissor pode fazer?", "pt").ask).toBe("issuer");
    expect(understand("What am I paying?", "en").ask).toBe("price");
    expect(understand("¿cuánto estoy pagando?", "es").ask).toBe("price");
    expect(understand("いくら払う？", "ja").ask).toBe("price");
    expect(understand("Who holds the keys?", "en").ask).toBe("keys");
    expect(understand("¿quién tiene las llaves?", "es").ask).toBe("keys");
    expect(understand("did any rule change for Tesla?", "en")).toMatchObject({ ask: "changes", ticker: "TSLA" });
    expect(understand("what do I hold in my wallet?", "en").ask).toBe("wallet");
    expect(understand("can I sell?", "en").ask).toBe("sell");
  });

  it("never takes a buy order: buying is the person's own signature", () => {
    expect(understand("buy it for me", "en").ask).toBe("buy");
    expect(understand("cómpralo", "es").ask).toBe("buy");
    expect(understand("買って", "ja").ask).toBe("buy");
  });

  it("anything else gets the help, not a guess", () => {
    expect(understand("what's the weather?", "en")).toEqual({ ask: "help", ticker: null, amount: null });
    expect(understand("", "es").ask).toBe("help");
  });
});

import { toPcm16Base64 } from "@/lib/aun/voice";

// The microphone's audio, as ElevenLabs Scribe takes it: 16-bit PCM at 16 kHz, base64.
describe("microphone audio for Scribe (lib/aun/voice.ts)", () => {
  it("downsamples to 16 kHz and writes signed 16-bit samples", () => {
    const at48k = new Float32Array(480).fill(0.5); // 10 ms at 48 kHz
    const bytes = Uint8Array.from(atob(toPcm16Base64(at48k, 48000)), (c) => c.charCodeAt(0));
    expect(bytes.length).toBe(160 * 2); // 10 ms at 16 kHz
    expect(new Int16Array(bytes.buffer)[0]).toBe(Math.trunc(0.5 * 0x7fff));
  });
  it("clips loud samples instead of wrapping around", () => {
    const loud = Float32Array.from([2, -2, 2, -2]);
    const out = new Int16Array(Uint8Array.from(atob(toPcm16Base64(loud, 16000)), (c) => c.charCodeAt(0)).buffer);
    expect([...out]).toEqual([32767, -32768, 32767, -32768]);
  });
});
