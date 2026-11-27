import type { CheckResult } from "@/app/actions";
import Spinner from "./Spinner";

const tone = (score: number) => (score >= 8 ? "#2e7d32" : score >= 5 ? "#e08a00" : "#d32f2f");
// Same O(...) after removing spaces and case counts as a match.
const same = (a: string, b: string) => a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();

export default function ChecksPanel({ check, checking, error }: { check: CheckResult | null; checking: boolean; error: string }) {
  if (checking) return <Loading />;
  if (!check)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="flex max-w-sm flex-col items-center gap-3">
          <Icon name="spark" className="size-10 text-plum" />
          <p className="font-display text-lg font-bold">{error ? "Checks could not run" : "No checks yet"}</p>
          <p className="text-sm text-zinc-600">{error || "Press Run Tests. The AI reviews your code after every run: complexity, approach, a score and logic issues. It never gives hints."}</p>
        </div>
      </div>
    );

  const color = tone(check.score);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center gap-6 border-[3px] border-ink p-5 motion-safe:animate-rise">
        <ScoreRing score={check.score} color={color} />
        <div className="flex min-w-60 flex-1 flex-col gap-2">
          <span className={`inline-flex w-fit -skew-x-12 px-3 py-0.5 font-display text-sm font-bold ${check.is_optimal ? "bg-pass text-pass-line" : "bg-[#fdebc8] text-[#9a5b00]"}`}>
            <span className="skew-x-12">{check.is_optimal ? "Optimal" : "Not optimal yet"}</span>
          </span>
          <p className="text-[15px] leading-relaxed text-zinc-700">{check.evaluation}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Complexity label="Time" yours={check.time_complexity} best={check.optimal_time_complexity} good={check.is_optimal} delay="60ms" />
        <Complexity label="Space" yours={check.space_complexity} best={check.optimal_space_complexity} good={same(check.space_complexity, check.optimal_space_complexity)} delay="120ms" />
      </div>

      <Card title="Approach" icon="route" delay="180ms">
        <p className="text-[15px] leading-relaxed">{check.approach}</p>
      </Card>

      {check.logic_issues.length ? (
        <Card title={`Logic issues (${check.logic_issues.length})`} icon="alert" tint="border-fail-line bg-fail/40" delay="240ms">
          <ul className="flex flex-col gap-2">
            {check.logic_issues.map((x, i) => (
              <li key={i} className="flex gap-3 text-[15px]"><span aria-hidden className="mt-2 size-1.5 shrink-0 bg-fail-line" />{x}</li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card title="No logic issues found" icon="check" tint="border-pass-line bg-pass/40" delay="240ms" />
      )}
    </div>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const full = 2 * Math.PI * 34;
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`Score ${score} out of 10`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r="34" fill="none" stroke="#e4e4e7" strokeWidth="8" />
        <circle cx="40" cy="40" r="34" fill="none" stroke={color} strokeWidth="8" strokeDasharray={full} strokeDashoffset={full * (1 - score / 10)} className="motion-safe:animate-ring" />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display">
        <span><b className="text-3xl" style={{ color }}>{score}</b><span className="text-sm text-zinc-500">/10</span></span>
      </span>
    </div>
  );
}

function Complexity({ label, yours, best, good, delay }: { label: string; yours: string; best: string; good: boolean; delay: string }) {
  return (
    <div className="flex flex-col gap-3 border-[3px] border-ink p-5 motion-safe:animate-rise" style={{ animationDelay: delay }}>
      <div className="flex items-center justify-between">
        <span className="font-display text-sm font-bold uppercase tracking-wider text-zinc-500">{label} complexity</span>
        <Icon name={good ? "check" : "up"} className={`size-5 ${good ? "text-pass-line" : "text-[#e08a00]"}`} label={good ? "matches the best" : "can be better"} />
      </div>
      <code className="font-mono text-2xl font-medium">{yours}</code>
      <span className="text-sm text-zinc-500">Best known: <code className="font-mono text-zinc-700">{best}</code></span>
    </div>
  );
}

function Card({ title, icon, tint = "border-ink", delay, children }: { title: string; icon: IconName; tint?: string; delay: string; children?: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-3 border-[3px] p-5 motion-safe:animate-rise ${tint}`} style={{ animationDelay: delay }}>
      <h3 className="flex items-center gap-2.5 font-display font-bold"><Icon name={icon} className="size-5" />{title}</h3>
      {children}
    </section>
  );
}

function Loading() {
  const bar = "bg-zinc-200 motion-safe:animate-shimmer";
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6" role="status">
      <p className="flex items-center gap-3 font-display font-medium text-plum"><Spinner className="size-5" />AI is reviewing your code…</p>
      <div className="flex items-center gap-6 border-[3px] border-zinc-200 p-5">
        <div className={`size-24 rounded-full ${bar}`} />
        <div className="flex flex-1 flex-col gap-3"><div className={`h-5 w-28 ${bar}`} /><div className={`h-4 w-4/5 ${bar}`} /><div className={`h-4 w-3/5 ${bar}`} /></div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {[0, 1].map((i) => <div key={i} className="flex flex-col gap-3 border-[3px] border-zinc-200 p-5"><div className={`h-4 w-32 ${bar}`} /><div className={`h-7 w-24 ${bar}`} /></div>)}
      </div>
    </div>
  );
}

type IconName = "check" | "up" | "alert" | "route" | "spark";
const PATHS: Record<IconName, string> = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  up: "M12 19V5M6 11l6-6 6 6",
  alert: "M12 8v5M12 16.5v.5M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  spark: "M12 3l2 6.5L20.5 12 14 14.5 12 21l-2-6.5L3.5 12 10 9.5z",
};

function Icon({ name, className, label }: { name: IconName; className: string; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={PATHS[name]} />
    </svg>
  );
}
