import Link from "next/link";
import AuthButton from "./AuthButton";

export default function TopBar({ email }: { email: string | null }) {
  return (
    <header className="flex h-[68px] shrink-0 items-center border-b-[3px] border-ink px-4 sm:px-11">
      <Link href="/" className="flex items-center gap-4">
        <span aria-hidden className="grid size-9 place-items-center bg-fail-line font-display text-lg font-bold text-white">k</span>
        <span className="font-display text-[17px] font-bold">kata</span>
      </Link>
      <span className="ml-auto"><AuthButton email={email} /></span>
    </header>
  );
}
