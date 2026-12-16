// The message a person signs to adopt an agent. Shared by the page (to sign it) and the server (to check it). It names the
// agent and the code, so a signature for one agent can't adopt another.
export const claimMessage = (c: { label: string; id: string; code: string; address: string; isoTime: string }) =>
  `Tadashi · Adopt an AI agent\nLet this agent use the Tadashi API with my wallet's free key.\nThis doesn't move funds or cost anything. The agent gets no access to my wallet.\nAgent: ${c.label} (${c.id})\nCode: ${c.code}\nWallet: ${c.address}\nTime: ${c.isoTime}`;
