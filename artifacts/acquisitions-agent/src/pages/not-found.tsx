import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="min-h-[60dvh] flex flex-col items-start justify-center max-w-xl rise">
      <div className="eyebrow">Error 404 · No such file</div>
      <h1 className="font-display text-6xl mt-2">This deal never <em className="text-signal">crossed the desk.</em></h1>
      <p className="text-muted-foreground mt-3">The route does not exist, or the file was moved. Head back to the book.</p>
      <Link href="/" className="mt-6 bg-ink text-background px-4 py-2 text-xs font-mono uppercase tracking-wider" data-testid="link-home">Command center</Link>
    </div>
  );
}
