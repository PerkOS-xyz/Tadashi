// The message a wallet signs to talk with Aun. Shared by the page (to sign it) and the server (to check it).
export const signInMessage = (address: string, isoTime: string) =>
  `Tadashi · Aun\nSign in to talk with Aun. This doesn't move funds or cost anything.\nWallet: ${address}\nTime: ${isoTime}`;
