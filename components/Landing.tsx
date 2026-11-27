import AuthButton from "./AuthButton";
import { BeltStrip } from "./Belt";

const STEPS = [
  ["Pick or add a question", "Belt test questions tagged with how often each one was asked, or any question you want to practise. Anyone can add one."],
  ["Code inside the block code", "The input and output code is locked, just like the test. You write only the solution, in Python, C++ or Java."],
  ["Pass all 10 tests", "3 tests are visible and 7 are hidden. After every run, an AI review grades your complexity and approach without giving the answer away."],
];

const FEATURES = [
  ["Hidden tests", "Expected outputs of hidden tests never reach the browser. They are judged in the database."],
  ["Python in the browser", "Code runs instantly with Pyodide. No installs, no waiting for a server."],
  ["AI checks, no spoilers", "Time and space complexity, a score out of 10, and logic issues. Never code or hints."],
  ["Create your own", "Remember a question vaguely? AI writes the full statement, block code and tests for you to review."],
];

export default function Landing() {
  return (
    <main className="w-full">
      <section className="border-b-[3px] border-ink bg-panel">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-16 sm:px-6 md:flex-row md:items-center md:py-24">
          <div className="flex flex-1 flex-col items-start gap-6">
            <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-plum">Coding dojo practice</p>
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">Train for your next belt test.</h1>
            <p className="max-w-xl text-lg text-zinc-600">Real belt test questions with locked block code, 10 tests each and an AI review after every run. And it is not only for belt tests: anyone can add any question they want to practise.</p>
            <AuthButton email={null} big />
          </div>
          <div className="flex flex-col items-start gap-3 md:items-end">
            <BeltStrip belt="all" size="lg" />
            <p className="text-sm text-zinc-500">Yellow to Blue belt, and counting.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-6">
        <SectionTitle>How it works</SectionTitle>
        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex flex-col gap-3">
              <span className="grid size-10 place-items-center border-[3px] border-ink font-display text-lg font-bold">{i + 1}</span>
              <h3 className="font-display text-lg font-bold">{title}</h3>
              <p className="text-zinc-600">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <SectionTitle>What you get</SectionTitle>
        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map(([title, body]) => (
            <div key={title} className="border-[3px] border-ink p-6">
              <h3 className="mb-2 font-display text-lg font-bold">{title}</h3>
              <p className="text-zinc-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t-[3px] border-ink">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-zinc-500 sm:px-6">
          <span className="font-display font-bold text-ink">kata</span>
          <span>A free practice site. Not affiliated with any college.</span>
        </div>
      </footer>
    </main>
  );
}

// Title followed by a thin rule across the rest of the line.
export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex items-center gap-5">
      <h2 className="font-display text-xl font-bold whitespace-nowrap">{children}</h2>
      <span aria-hidden className="h-px flex-1 bg-ink" />
      {action}
    </div>
  );
}
