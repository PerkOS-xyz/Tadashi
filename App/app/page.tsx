/** Placeholder until the screens land: what Tadashi is, in both languages. */
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <div className="flex items-center gap-3">
        <span className="seal grid h-12 w-12 place-items-center rounded-xl text-2xl font-bold" aria-hidden>正</span>
        <div>
          <p className="text-xl font-semibold">Tadashi</p>
          <p className="text-sm text-mute">Stock Tokens · Built by PerkOS</p>
        </div>
      </div>
      <h1 className="mt-10 text-3xl font-semibold leading-tight sm:text-4xl">Which version should I buy, and what does it really cost?</h1>
      <p className="mt-4 text-mute">Before you buy a tokenized stock on Solana, Tadashi compares every version against the real stock, checks the all-in cost for your amount, and leaves a receipt you can verify.</p>
      <p className="mt-3 text-mute" lang="es">Antes de comprar una acción tokenizada en Solana, Tadashi compara todas sus versiones contra la acción real, revisa el costo total para tu monto y te deja un recibo verificable.</p>
      <p className="mt-10 text-sm text-mute">Coming this week. Not financial advice. Buying in the app is not available to US persons.</p>
    </main>
  );
}
