"use client";
import { Award, ChevronLeft, ChevronRight, Clock, ListChecks, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { rs } from "@/components/learn/shared";
import type { StudentCourse } from "@/components/learn/types";
import { useTitle } from "@/components/panel/AppShell";
import { useLoad } from "@/components/panel/ui";
import { api } from "@/lib/api";

type Paper = { attempt: number; questions: { id: number; text: string; options: string[] }[]; answers: Record<string, number>; ends_at: string | null };
type Result = { score: number; correct_count: number; total: number; passed: boolean; pass_mark: number; status: string; fee: string; certificate: string | null;
  test: { can_start: boolean; reason: string; attempts_used: number; attempts_allowed: number } };

const LETTERS = "ABCDEFGH";

function Ring({ value, fail }: { value: number; fail?: boolean }) {
  const r = 70, len = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = setTimeout(() => setShown(value), 60); return () => clearTimeout(t); }, [value]);
  return (
    <div className={`lx-ring ${fail ? "fail" : ""}`} role="img" aria-label={`Score ${value}%`}>
      <svg viewBox="0 0 168 168"><circle className="bg" cx="84" cy="84" r={r} /><circle className="fg" cx="84" cy="84" r={r} strokeDasharray={len} strokeDashoffset={len * (1 - shown / 100)} /></svg>
      <div><b>{value}%</b><small>your score</small></div>
    </div>
  );
}

export default function TestPage() {
  const { id } = useParams<{ id: string }>();
  useTitle("Final test");
  const [d] = useLoad<StudentCourse>(`learn/courses/${id}`);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [at, setAt] = useState(0);
  const [review, setReview] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const submitted = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submit = useCallback(async (a: Record<string, number>) => {
    if (!paper || submitted.current) return;
    submitted.current = true; setBusy(true); setErr("");
    try { setResult(await api<Result>(`learn/attempts/${paper.attempt}`, { body: { answers: a } })); window.scrollTo({ top: 0 }); }
    catch (e) { setErr((e as Error).message); submitted.current = false; } finally { setBusy(false); }
  }, [paper]);

  async function start() {
    setErr(""); setBusy(true);
    try {
      const p = await api<Paper>(`learn/courses/${id}/test`, { body: {} });
      setPaper(p); setAnswers(p.answers || {}); setAt(0); setReview(false); setResult(null); submitted.current = false;
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  // countdown + auto-submit when time runs out
  useEffect(() => {
    if (!paper?.ends_at || result) return;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(paper.ends_at!).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) submit(answersRef.current);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [paper, result, submit]);

  // keyboard: A-D / 1-4 to answer, arrows to move
  useEffect(() => {
    if (!paper || result || review) return;
    const q = paper.questions[at];
    const k = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.tagName === "INPUT") return;
      const n = "1234".indexOf(ev.key) >= 0 ? Number(ev.key) - 1 : "abcd".indexOf(ev.key.toLowerCase());
      if (n >= 0 && n < q.options.length) pick(q.id, n);
      if (ev.key === "ArrowRight" && at < paper.questions.length - 1) setAt(at + 1);
      if (ev.key === "ArrowLeft" && at > 0) setAt(at - 1);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });

  function pick(qid: number, i: number) {
    const a = { ...answersRef.current, [String(qid)]: i };
    setAnswers(a);
    api(`learn/attempts/${paper!.attempt}`, { method: "PUT", body: { answers: a } }).catch(() => {});   // autosave
  }

  const back = <Link className="btn btn-ghost" href={`/learn/course/${id}`}>Back to the course</Link>;

  if (result) {
    const triesLeft = result.test.attempts_allowed - result.test.attempts_used;
    return (
      <div className="lx-result" style={{ margin: "0 auto" }}>
        <Ring value={result.score} fail={!result.passed} />
        <h2>{result.passed ? "Congratulations, you passed!" : "Not passed this time"}</h2>
        <p className="lx-passmark">{result.correct_count} of {result.total} answers right. The pass mark is {result.pass_mark}%.</p>
        {result.passed && result.certificate && <><p>Your certificate has been issued. It has its own number and QR code.</p><Link className="btn" href={`/learn/certificates/${result.certificate}`}><Award /> View and download certificate</Link></>}
        {result.passed && !result.certificate && <><p>You can now get your Xeon Net certificate for {rs(result.fee)}. Pay from your course page and it is issued as soon as we confirm the payment.</p><Link className="btn" href={`/learn/course/${id}#certificate`}><Award /> Get my certificate</Link></>}
        {!result.passed && <p>{result.test.can_start ? `You have ${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left. Review the lessons, then try again.` : result.test.reason}</p>}
        <div className="row" style={{ justifyContent: "center" }}>
          {back}
          {!result.passed && result.test.can_start && <button className="btn" disabled={busy} onClick={start}><RotateCcw /> Try again</button>}
        </div>
      </div>
    );
  }

  if (!paper) {
    const t = d?.test;
    return (
      <div className="stack" style={{ ["--gap" as string]: "24px", maxWidth: 760 }}>
        <div className="lx-lesson-head"><small>{d?.course.title ?? "Final test"}</small><h3>Final test</h3></div>
        {t && (
          <div className="lx-rules">
            <div><b>{t.questions}</b><span>questions</span></div>
            <div><b>{t.pass_mark}%</b><span>to pass</span></div>
            <div><b>{t.time_limit ? `${t.time_limit} min` : "No limit"}</b><span>time</span></div>
            <div><b>{Math.max(0, t.attempts_allowed - t.attempts_used)} of {t.attempts_allowed}</b><span>tries left</span></div>
          </div>
        )}
        <ul className="lx-ticks">
          <li><ListChecks />One answer per question. Your answers are saved as you go, so you can continue if the page closes.</li>
          <li><Clock />If there is a time limit, the test is sent by itself when the time ends.</li>
          <li><Award />The test is free. Submitting uses one try.</li>
        </ul>
        {t && !t.can_start && <p className="alert alert-err">{t.reason}</p>}
        {err && <p className="alert alert-err">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy || !!(t && !t.can_start)} onClick={start}>{busy ? "Loading…" : "Start the test"}</button>
          {back}
        </div>
      </div>
    );
  }

  const qs = paper.questions, q = qs[at];
  const answered = qs.filter((x) => answers[String(x.id)] !== undefined).length;
  const clock = left !== null && <span className={`lx-clock ${left < 60 ? "low" : ""}`} aria-live={left < 60 ? "polite" : "off"}><Clock size={15} />{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
  const nav = (
    <aside className="lx-qnav" aria-label="Questions">
      <div className="lx-testbar"><b>{answered} of {qs.length} answered</b>{clock}</div>
      <div className="lx-qnav-grid">
        {qs.map((x, n) => <button key={x.id} className={`${answers[String(x.id)] !== undefined ? "ans" : ""} ${!review && n === at ? "cur" : ""}`} onClick={() => { setReview(false); setAt(n); }} aria-label={`Question ${n + 1}${answers[String(x.id)] !== undefined ? ", answered" : ""}`}>{n + 1}</button>)}
      </div>
      <div className="lx-legend"><span><i className="ans" />Answered</span><span><i />Not answered</span></div>
      <button className="btn btn-sm" onClick={() => setReview(true)}>Review and submit</button>
    </aside>
  );

  if (review) {
    const missing = qs.length - answered;
    return (
      <div className="lx-test">
        <div className="lx-q">
          <small>Review</small>
          <h3>{missing ? `${missing} ${missing === 1 ? "question is" : "questions are"} not answered yet` : "All questions are answered"}</h3>
          <p className="muted">{missing ? "You can go back and answer them, or submit now. Questions without an answer count as wrong." : "Check any answer by choosing its number, or submit your test now."}</p>
          {err && <p className="alert alert-err">{err}</p>}
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => submit(answers)}>{busy ? "Marking…" : "Submit test"}</button>
            {missing > 0 && <button className="btn btn-ghost" onClick={() => { setReview(false); setAt(qs.findIndex((x) => answers[String(x.id)] === undefined)); }}>Answer the rest</button>}
          </div>
        </div>
        {nav}
      </div>
    );
  }

  return (
    <div className="lx-test">
      <div className="stack" style={{ ["--gap" as string]: "16px" }}>
        <div className="lx-q">
          <small>Question {at + 1} of {qs.length}</small>
          <h3>{q.text}</h3>
          <div className="lx-opts" role="radiogroup" aria-label={`Question ${at + 1}`}>
            {q.options.map((o, i) => (
              <button key={i} role="radio" aria-checked={answers[String(q.id)] === i} className="lx-opt" onClick={() => pick(q.id, i)}><i>{LETTERS[i]}</i><span>{o}</span></button>
            ))}
          </div>
        </div>
        <div className="lx-nav" style={{ borderTop: 0, paddingTop: 0 }}>
          <button className="btn btn-ghost btn-sm" disabled={at === 0} onClick={() => setAt(at - 1)}><ChevronLeft /> Previous</button>
          {at < qs.length - 1
            ? <button className="btn btn-sm" onClick={() => setAt(at + 1)}>Next question <ChevronRight /></button>
            : <button className="btn btn-sm" onClick={() => setReview(true)}>Review and submit</button>}
        </div>
      </div>
      {nav}
    </div>
  );
}
