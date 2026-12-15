import { describe, expect, it } from "vitest";
import { buyFact, chatText, issuerFact, priceFact, shortIssuer, summaryFromReceipt, summaryState, verdictText, walletVerdict, X_HANDLES, X_LIMIT, xLength, xText, type Summary, type SummaryToken } from "@/lib/summary";

/** X's count, done by hand: each CJK character (kana, kanji, full-width punctuation) weighs 2, the rest 1. */
const cjkWeighted = (t: string) => [...t].reduce((n, ch) => n + (/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1), 0);

const tok = (issuer: string, symbol: string, o: Partial<SummaryToken> = {}): SummaryToken => ({
  issuer, symbol, buyable: true, why: null, powers: { freeze: true, move: true, pause: true }, ...o,
});

/** Nvidia as it looked on 14 Dec 2026: three buyable, Securitize for approved wallets only, Ondo without permanent delegate. */
const nvda: Summary = {
  ticker: "NVDA", name: "Nvidia", amountUsd: 500, closed: true,
  tokens: [
    tok("xStocks", "NVDAx"),
    tok("Ondo Finance", "NVDAon", { powers: { freeze: true, move: false, pause: true } }),
    tok("Backpack Securities", "NVDA"),
    tok("Securitize", "NVDA", { buyable: false, why: "approval" }),
  ],
  best: { issuer: "Ondo Finance", symbol: "NVDAon", costPerShareUsd: 128.41, gapPct: 0.5 },
  spreadUsd: 0.09,
};

describe("the sentence and the three facts (lib/summary.ts)", () => {
  it("names issuers the way people do", () => {
    expect(shortIssuer("Ondo Finance")).toBe("Ondo");
    expect(shortIssuer("xStocks")).toBe("xStocks");
  });

  it("says how many can be bought and in how many the issuer can move the tokens", () => {
    expect(verdictText("en", nvda)).toBe("You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet.");
    expect(verdictText("es", nvda)).toBe("Puedes comprar 3 de los 4 tokens de Nvidia con una wallet normal. En 2 de ellos, el emisor puede sacarlos de tu wallet.");
    expect(verdictText("pt", nvda)).toBe("Você pode comprar 3 dos 4 tokens de Nvidia com uma carteira comum. Em 2 deles, o emissor pode tirá-los da sua carteira.");
  });

  it("says the sentence and the three facts in Brazilian Portuguese", () => {
    expect(buyFact("pt", nvda)).toBe("Sim: o da xStocks, o da Ondo e o da Backpack. O da Securitize não: só carteiras que o emissor já aprovou. Uma compra comum falharia.");
    expect(issuerFact("pt", nvda)).toBe("Todos podem congelar seus tokens e pausar as transferências. O da xStocks, o da Backpack e o da Securitize também podem tirá-los da sua carteira; o da Ondo não.");
    // Portuguese writes the decimal comma, and dollars the pt-BR way.
    expect(priceFact("pt", { ...nvda, best: { ...nvda.best!, gapPct: -1.2 }, spreadUsd: 9.99 })).toBe(
      "1,2% abaixo do fechamento estimado: cerca de $\u00a06,00 dos seus $\u00a0500, com taxas. Entre os 3 que você pode comprar, a diferença chega a $\u00a09,99.",
    );
    const timeout: Summary = { ...nvda, best: null, spreadUsd: null, tokens: nvda.tokens.map((t) => (t.why ? t : { ...t, buyable: false, why: "error" as const })) };
    expect(verdictText("pt", timeout)).toBe("Não conseguimos cotar NVDA agora: a Jupiter não respondeu a tempo. Isso não diz nada sobre o token.");
    const none: Summary = { ...nvda, best: null, spreadUsd: null, tokens: [tok("Securitize", "NVDA", { buyable: false, why: "approval" })] };
    expect(verdictText("pt", none)).toBe("Agora nenhum token de Nvidia pode ser comprado na Solana com uma carteira comum.");
    const text = chatText("pt", nvda);
    expect(text).toContain("Verifiquei Nvidia na Solana antes de comprar.");
    expect(text).toContain("O da Securitize não pode ser comprado com uma carteira comum.");
    expect(text).toContain("não é recomendação de investimento");
  });

  it("says the sentence and the three facts in Japanese, politely and in short sentences", () => {
    expect(verdictText("ja", nvda)).toBe("Nvidiaのトークン4種類のうち3種類は、通常のウォレットで購入できます。そのうち2種類は、発行体がトークンをウォレットから移動できます。");
    expect(buyFact("ja", nvda)).toBe("購入できるのは、xStocks、Ondo、Backpackのトークンです。Securitizeのトークンは購入できません。発行体の承認済みウォレットのみが対象で、通常の購入は失敗します。");
    expect(issuerFact("ja", nvda)).toBe("どの発行体もトークンの凍結と送金の一時停止ができます。xStocks、Backpack、Securitizeはウォレットからのトークンの移動もできますが、Ondoはできません。");
    expect(priceFact("ja", nvda)).toBe("推定終値より0.5%高い価格です。$500のうち約$2.50にあたります（手数料込み）。購入できる3種類の間の差は、数セント程度です。");
    expect(priceFact("ja", { ...nvda, best: { ...nvda.best!, gapPct: -1.2 }, spreadUsd: 9.99 })).toBe(
      "推定終値より1.2%低い価格です。$500のうち約$6.00にあたります（手数料込み）。購入できる3種類の間の差は、最大$9.99です。",
    );
    const one: Summary = { ...nvda, tokens: [tok("Ondo Finance", "XYZon", { powers: { freeze: true, move: false, pause: false } })], spreadUsd: null };
    expect(verdictText("ja", one)).toBe("Nvidiaのトークンは通常のウォレットで購入できます。発行体は、このトークンをウォレットから移動できません。");
    expect(issuerFact("ja", one)).toBe("発行体はトークンの凍結ができます。ウォレットからのトークンの移動はできません。");
    const timeout: Summary = { ...nvda, best: null, spreadUsd: null, tokens: nvda.tokens.map((t) => (t.why ? t : { ...t, buyable: false, why: "error" as const })) };
    expect(verdictText("ja", timeout)).toBe("NVDAの見積もりを今は取得できませんでした。Jupiterが時間内に応答しませんでした。トークン自体に問題があるという意味ではありません。");
    const none: Summary = { ...nvda, best: null, spreadUsd: null, tokens: [tok("Securitize", "NVDA", { buyable: false, why: "approval" })] };
    expect(verdictText("ja", none)).toBe("今は、Solana上のNvidiaのトークンはどれも通常のウォレットでは購入できません。");
    const text = chatText("ja", nvda);
    expect(text).toContain("購入前にSolana上のNvidiaを確認しました。");
    expect(text).toContain("Securitizeのトークンは通常のウォレットでは購入できません。");
    expect(text).toContain("投資助言ではありません。");
    // Japanese joins sentences with "。", never with a space.
    expect(text).not.toMatch(/。 /);
  });

  it("fact 1 lists what can be bought and why not the rest", () => {
    expect(buyFact("es", nvda)).toBe("Sí: el de xStocks, el de Ondo y el de Backpack. El de Securitize no: solo wallets que el emisor ya aprobó. Una compra normal fallaría.");
    expect(buyFact("en", nvda)).toContain("The one from Securitize, no: issuer-approved wallets only.");
  });

  it("fact 2 puts what all issuers share first, then what sets them apart", () => {
    expect(issuerFact("es", nvda)).toBe("Todos pueden congelar tus tokens y pausar las transferencias. El de xStocks, el de Backpack y el de Securitize además pueden sacarlos de tu wallet; el de Ondo no.");
    expect(issuerFact("en", nvda)).toBe("All of them can freeze your tokens and pause transfers. xStocks, Backpack and Securitize can also move them out of your wallet; Ondo can't.");
  });

  it("fact 3 gives the gap in percent and in dollars of the amount, and calls small spreads cents", () => {
    expect(priceFact("es", nvda)).toBe("0.5% por encima del cierre estimado: unos $2.50 de tus $500, con comisiones. Entre los 3 que puedes comprar, la diferencia es de centavos.");
    expect(priceFact("en", { ...nvda, best: { ...nvda.best!, gapPct: -1.2 }, spreadUsd: 9.99 })).toBe(
      "1.2% below the estimated close: about $6.00 of your $500, fees included. Among the 3 you can buy, the difference reaches $9.99.",
    );
  });

  it("never calls a missing quote 'can't be bought'", () => {
    const timeout: Summary = { ...nvda, best: null, spreadUsd: null, tokens: nvda.tokens.map((t) => (t.why ? t : { ...t, buyable: false, why: "error" as const })) };
    expect(summaryState(timeout)).toBe("unknown");
    expect(verdictText("en", timeout)).toBe("We couldn't get a quote for NVDA right now: Jupiter didn't answer in time. That says nothing about the token.");
    expect(verdictText("es", timeout)).toContain("No pudimos cotizar NVDA ahora");
    expect(buyFact("es", timeout)).toContain("no pudimos cotizarlo ahora");
    expect(priceFact("es", timeout)).toBeNull();
  });

  it("an unread mint is 'unknown' too, and is said in its own words", () => {
    const unread: Summary = { ...nvda, best: null, spreadUsd: null, tokens: nvda.tokens.map((t) => ({ ...t, buyable: false, why: "rules" as const, powers: null })) };
    expect(summaryState(unread)).toBe("unknown");
    expect(verdictText("es", unread)).toBe("No pudimos leer en Solana las reglas de los tokens de NVDA ahora. Eso no dice nada del token.");
    expect(buyFact("en", unread)).toContain("we couldn't read its rules on Solana right now, so it isn't counted");
    const mixed: Summary = { ...nvda, tokens: [nvda.tokens[0], { ...nvda.tokens[1], buyable: false, why: "rules", powers: null }] };
    expect(verdictText("en", mixed)).toBe("You can buy 1 of the 2 Nvidia tokens with a normal wallet. The issuer can move it out of your wallet.");
  });

  it("says so when nothing can be bought for a real reason", () => {
    const none: Summary = { ...nvda, best: null, spreadUsd: null, tokens: [tok("Securitize", "NVDA", { buyable: false, why: "approval" }), tok("xStocks", "NVDAx", { buyable: false, why: "no-route" })] };
    expect(summaryState(none)).toBe("none");
    expect(verdictText("es", none)).toBe("Ahora ningún token de Nvidia se puede comprar en Solana con una wallet normal.");
    expect(buyFact("en", none)).toContain("Jupiter finds no route");
  });

  it("handles a stock with a single token", () => {
    const one: Summary = { ...nvda, tokens: [tok("Ondo Finance", "XYZon", { powers: { freeze: true, move: false, pause: false } })], spreadUsd: null };
    expect(verdictText("en", one)).toBe("You can buy the Nvidia token with a normal wallet. The issuer can't move it out of your wallet.");
    expect(issuerFact("en", one)).toBe("The issuer can freeze your tokens. It can't move them out of your wallet.");
    expect(priceFact("en", one)).not.toContain("Among");
  });

  it("stays silent about issuer powers when the mint could not be read", () => {
    const blind: Summary = { ...nvda, tokens: nvda.tokens.map((t) => ({ ...t, powers: null })) };
    expect(verdictText("en", blind)).toBe("You can buy 3 of the 4 Nvidia tokens with a normal wallet.");
    expect(issuerFact("en", blind)).toBeNull();
  });

  it("the chat text carries the sentence, the blocked token and the disclaimer, and no price", () => {
    const text = chatText("es", nvda);
    expect(text).toContain("Revisé Nvidia en Solana antes de comprar.");
    expect(text).toContain("El de Securitize no se puede comprar con una wallet normal.");
    expect(text).toContain("no es consejo de inversión");
    expect(text).not.toMatch(/\$\d/);
  });

  it("the post for X names Tadashi and PerkOS on Solana, and always fits X's limit with the link", () => {
    const longName: Summary = { ...nvda, name: "SPDR S&P 500 ETF Trust" };
    const alphabet: Summary = { ...nvda, name: "Alphabet Class A" };
    const nfa = { en: "Not investment advice.", es: "No es consejo de inversión.", pt: "Não é recomendação de investimento.", ja: "投資助言ではありません。" };
    for (const lang of ["en", "es", "pt", "ja"] as const) {
      for (const s of [nvda, longName, alphabet]) {
        const post = xText(lang, s);
        expect(post).toContain(X_HANDLES.product);
        expect(post).toContain(X_HANDLES.hub);
        expect(post).toContain(nfa[lang]);
        expect(post.length + 1 + 23).toBeLessThanOrEqual(X_LIMIT);
        // X weighs each Japanese character as 2.
        expect(cjkWeighted(post) + 1 + 23).toBeLessThanOrEqual(X_LIMIT);
        expect(xLength(post)).toBe(cjkWeighted(post));
        expect(post).toContain(verdictText(lang, s));
        expect(post).not.toMatch(/\$PERKOS|\bbet\b|apuesta|apost/i);
      }
    }
    // What matters stays: the result, the token that can't be bought, and who checked it. The opening line goes first.
    expect(xText("en", nvda)).toBe("You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet. The one from Securitize can't be bought with a normal wallet. Checked with @PerkOS_Tadashi by @PerkOS_Solana. Not investment advice.");
    // A longer name in Spanish keeps the result and the accounts, and lets the blocked-token line go.
    expect(xText("es", alphabet)).toBe("Puedes comprar 3 de los 4 tokens de Alphabet Class A con una wallet normal. En 2 de ellos, el emisor puede sacarlos de tu wallet. Revisado con @PerkOS_Tadashi de @PerkOS_Solana. No es consejo de inversión.");
    // Portuguese runs longer: it keeps the result and the accounts, and stays inside the limit.
    const pt = xText("pt", nvda);
    expect(pt).toBe("Você pode comprar 3 dos 4 tokens de Nvidia com uma carteira comum. Em 2 deles, o emissor pode tirá-los da sua carteira. Verificado com @PerkOS_Tadashi da @PerkOS_Solana. Não é recomendação de investimento.");
    expect(pt.length + 1 + 23).toBeLessThanOrEqual(X_LIMIT);
    // Japanese counts double on X: it keeps the result, the accounts (spaced so X links them) and the disclaimer.
    const ja = xText("ja", nvda);
    expect(ja).toBe("Nvidiaのトークン4種類のうち3種類は、通常のウォレットで購入できます。そのうち2種類は、発行体がトークンをウォレットから移動できます。 @PerkOS_Solana の @PerkOS_Tadashi で確認しました。投資助言ではありません。");
    expect(cjkWeighted(ja) + 1 + 23).toBe(230);
    for (const lang of ["en", "es", "pt"] as const) expect(xLength(xText(lang, nvda))).toBe(xText(lang, nvda).length);
  });

  it("never recommends: no 'best', 'recommended' or 'safe' in any text", () => {
    for (const lang of ["en", "es", "pt"] as const) {
      const all = [verdictText(lang, nvda), buyFact(lang, nvda), issuerFact(lang, nvda), priceFact(lang, nvda), chatText(lang, nvda), xText(lang, nvda)].join(" ");
      expect(all).not.toMatch(/\b(best|recommend|safe|mejor|recomend|segur[oa])\b/i);
      expect(all).not.toMatch(/melhor|recomendad|segur[oa]|garantid|apost/i);
    }
    const ja = [verdictText("ja", nvda), buyFact("ja", nvda), issuerFact("ja", nvda), priceFact("ja", nvda), chatText("ja", nvda), xText("ja", nvda)].join("");
    expect(ja).not.toMatch(/おすすめ|推奨|最良|ベスト|安全|保証|確実|賭け|ベット|\$PERKOS/);
  });

  it("rebuilds the summary from a receipt, with and without issuer powers", () => {
    const body = {
      ticker: "NVDA", name: "Nvidia", amountUsd: 500, market: "closed",
      versions: [
        { symbol: "NVDAon", issuer: "Ondo Finance", available: true, blocked: null, costPerShareUsd: 128.41, costGapPct: 0.5, powers: { freeze: true, move: false, pause: true } },
        { symbol: "NVDAx", issuer: "xStocks", available: true, blocked: null, costPerShareUsd: 128.43, costGapPct: 0.51, powers: { freeze: true, move: true, pause: true } },
        { symbol: "NVDA", issuer: "Securitize", available: false, blocked: "issuer-approval", costPerShareUsd: null, costGapPct: null, powers: { freeze: true, move: true, pause: true } },
      ],
      best: { symbol: "NVDAon", issuer: "Ondo Finance", costPerShareUsd: 128.41 },
    };
    const s = summaryFromReceipt(body);
    expect(s.best?.gapPct).toBe(0.5);
    expect(s.spreadUsd).toBeCloseTo(500 * (128.43 / 128.41 - 1), 6);
    expect(verdictText("en", s)).toBe("You can buy 2 of the 3 Nvidia tokens with a normal wallet. On 1 of them, the issuer can move the tokens out of your wallet.");

    // A receipt made before issuer powers were stored: the name falls back to the ticker and fact 2 is left out.
    const old = summaryFromReceipt({ ...body, name: undefined, versions: body.versions.map((v) => ({ ...v, powers: undefined })) });
    expect(verdictText("en", old)).toBe("You can buy 2 of the 3 NVDA tokens with a normal wallet.");
    expect(issuerFact("en", old)).toBeNull();
  });
});

describe("the sentence for a wallet (lib/summary.ts)", () => {
  const can = { powers: { freeze: true, move: true, pause: true } };
  const cant = { powers: { freeze: true, move: false, pause: true } };
  const unread = { powers: null };

  it("counts in how many holdings the issuer can move the tokens out", () => {
    expect(walletVerdict("es", [can, cant, can])).toBe("Tienes 3 tokens de acciones. En 2 de ellos, el emisor puede sacarlos de tu wallet.");
    expect(walletVerdict("en", [can, can])).toBe("You hold 2 stock tokens. On all of them, the issuer can move the tokens out of your wallet.");
    expect(walletVerdict("es", [cant, cant])).toBe("Tienes 2 tokens de acciones. En ninguno el emisor puede sacarlos de tu wallet.");
    expect(walletVerdict("en", [cant])).toBe("You hold 1 stock token. The issuer can't move it out of your wallet.");
    expect(walletVerdict("pt", [can, cant, can])).toBe("Você tem 3 tokens de ações. Em 2 deles, o emissor pode tirá-los da sua carteira.");
    expect(walletVerdict("pt", [can], false)).toBe("Esta carteira tem 1 token de ação. O emissor pode tirá-lo desta carteira.");
    expect(walletVerdict("pt", [cant, unread])).toBe("Você tem 2 tokens de ações. Lemos as regras de 1 dos 2. Nesse, o emissor não pode tirá-lo da sua carteira.");
    expect(walletVerdict("ja", [can, cant, can])).toBe("トークン化株式を3種類保有しています。そのうち2種類は、発行体がトークンをウォレットから移動できます。");
    expect(walletVerdict("ja", [can], false)).toBe("このウォレットはトークン化株式を1種類保有しています。発行体は、このトークンをこのウォレットから移動できます。");
    expect(walletVerdict("ja", [cant, cant])).toBe("トークン化株式を2種類保有しています。どれも、発行体がトークンをウォレットから移動することはできません。");
    expect(walletVerdict("ja", [can, cant, unread])).toBe("トークン化株式を3種類保有しています。3種類のうち2種類のルールを読み取れました。読み取れた2種類のうち1種類は、発行体がトークンをウォレットから移動できます。");
    expect(walletVerdict("ja", [unread])).toBe("トークン化株式を1種類保有しています。今はSolana上のルールを読み取れませんでした。");
  });

  it("talks about \"this wallet\" when the address was pasted, not connected", () => {
    expect(walletVerdict("es", [can], false)).toBe("Esta wallet tiene 1 token de acción. El emisor puede sacarlo de esta wallet.");
    expect(walletVerdict("en", [can, cant], false)).toBe("This wallet holds 2 stock tokens. On 1 of them, the issuer can move the tokens out of this wallet.");
  });

  it("never turns unread rules into a claim", () => {
    expect(walletVerdict("es", [unread])).toBe("Tienes 1 token de acción. No pudimos leer sus reglas en Solana ahora.");
    expect(walletVerdict("es", [cant, unread])).toBe("Tienes 2 tokens de acciones. Leímos las reglas de 1 de los 2. En ese, el emisor no puede sacarlo de tu wallet.");
    expect(walletVerdict("en", [can, can, unread])).toBe("You hold 3 stock tokens. We could read the rules of 2 of the 3. On all of those, the issuer can move the tokens out of your wallet.");
    expect(walletVerdict("es", [can, cant, unread])).toBe("Tienes 3 tokens de acciones. Leímos las reglas de 2 de los 3. En 1 de esos, el emisor puede sacarlos de tu wallet.");
  });
});
