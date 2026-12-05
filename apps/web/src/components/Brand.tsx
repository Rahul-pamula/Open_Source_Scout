import { Link } from 'react-router-dom';

/** One shared logo lockup for public pages, documentation, and the app shell. */
export function Brand({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="GitPick home"
      className={`inline-flex w-fit shrink-0 items-center gap-2.5 rounded-md text-zinc-900 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${className}`}
    >
      <img
        src={`${import.meta.env.BASE_URL}logo.png`}
        alt=""
        width={154}
        height={226}
        className="block h-8 w-auto shrink-0"
      />
      <span className="block text-[22px] font-bold leading-none tracking-tight">GitPick</span>
    </Link>
  );
}
