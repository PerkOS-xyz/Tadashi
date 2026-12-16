// The message a wallet signs to get its free API key. Shared by the page (to sign it) and the server (to check it).
// Replacing a key has its own text: a signature given to get a key can't be used to switch one off.
export const keyMessage = (address: string, isoTime: string, replace: boolean) =>
  `Tadashi · API key\n${replace ? "Replace my API key with a new one. The old one stops working." : "Give this wallet its free Trial API key."}\nThis doesn't move funds or cost anything.\nWallet: ${address}\nTime: ${isoTime}`;
