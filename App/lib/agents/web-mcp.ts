// WebMCP: the page's own tools for an AI agent browsing Tadashi (document.modelContext, or navigator.modelContext in
// older builds, where the browser offers it). They only read the page or open another one; nothing is bought or signed.
// An inline script in the layout's head, so the tools are there as the page loads, before React hydrates.
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const STOCKS = SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, name: s.name, tokens: s.versions.map((v) => ({ symbol: v.symbol, issuer: v.issuer, mint: v.mint })) }));

export const WEB_MCP_SCRIPT = `(function(){
var ctx=document.modelContext||navigator.modelContext;
if(!ctx||!ctx.registerTool)return;
var S=${JSON.stringify(STOCKS).replace(/</g, "\\u003c")};
var say=function(t){return{content:[{type:"text",text:t}]}};
var lang=function(){var m=/^\\/(en|es|pt|ja)(\\/|$)/.exec(location.pathname);return m?m[1]:"en"};
[
{name:"tadashi_list_stocks",description:"The stocks Tadashi checks on Solana, with their tokens (symbol, issuer, mint).",inputSchema:{type:"object",properties:{}},annotations:{readOnlyHint:true},
execute:async function(){return say(JSON.stringify(S))}},
{name:"tadashi_open_check",description:"Open Tadashi's check for a stock and an amount in USD: which tokens a normal wallet can buy, what the issuer can do, and the price against the estimated close.",
inputSchema:{type:"object",properties:{ticker:{type:"string",enum:S.map(function(s){return s.ticker})},amount:{type:"number",minimum:1,maximum:100000,description:"US dollars (default 500)"}},required:["ticker"]},
execute:async function(i){var t=String((i&&i.ticker)||"").toUpperCase();if(!S.some(function(s){return s.ticker===t}))return say("Tadashi doesn't cover "+t+".");
var u="/"+lang()+"/s/"+t+"?amount="+Math.round(Number(i.amount)||500);setTimeout(function(){location.assign(u)},50);return say("Opening "+u+". Then call tadashi_read_page to read the answer.")}},
{name:"tadashi_read_page",description:"Read the current Tadashi page as text (on a stock page: the answer and its three facts).",inputSchema:{type:"object",properties:{}},annotations:{readOnlyHint:true},
execute:async function(){var m=document.querySelector("main");return say(document.title+"\\n"+location.href+"\\n\\n"+((m&&m.innerText)||"").slice(0,6000))}}
].forEach(function(t){try{Promise.resolve(ctx.registerTool(t)).catch(function(){})}catch(e){}});
})();`;
