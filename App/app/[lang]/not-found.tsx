import Link from "next/link";

/** Unknown stock or page. The layout above already set the language; this copy is short and in both. */
export default function NotFound() {
  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold">We don&apos;t cover that one yet.</h1>
      <p className="mt-2 text-mute">Todavía no cubrimos esa acción o página.</p>
      <p className="mt-6 flex gap-4 text-sm">
        <Link href="/en" className="text-purple-light hover:underline">All stocks</Link>
        <Link href="/es" className="text-purple-light hover:underline">Todas las acciones</Link>
      </p>
    </main>
  );
}
