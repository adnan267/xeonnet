"use client";
import { Award, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, ExternalLink, FileText, ListChecks, Lock, PanelLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import CertificatePay from "@/components/learn/CertificatePay";
import { CertPath, groupLessons, KIND, KindIcon, LessonBody, Video } from "@/components/learn/shared";
import { stepOf, type StudentCourse } from "@/components/learn/types";
import { useTitle } from "@/components/panel/AppShell";
import { Flash, Progress, useLoad } from "@/components/panel/ui";
import { api } from "@/lib/api";

const KEY = (id: string) => `xn-learn-last-${id}`;

export default function CoursePlayer() {
  const { id } = useParams<{ id: string }>();
  const [d, reload, err, setD] = useLoad<StudentCourse>(`learn/courses/${id}`);
  useTitle("My course");
  const [current, setCurrent] = useState<number | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { try { const v = Number(localStorage.getItem(KEY(id))); if (v) setCurrent(v); } catch { /* storage off */ } }, [id]);
  useEffect(() => { if (current) try { localStorage.setItem(KEY(id), String(current)); } catch { /* storage off */ } }, [id, current]);

  if (err) return <p className="alert alert-err">{err}</p>;
  if (!d) return <p className="muted">Loading your course…</p>;

  const e = d.enrollment, total = d.lessons.length;
  const lesson = d.lessons.find((l) => l.id === current) ?? d.lessons.find((l) => !d.done.includes(l.id)) ?? d.lessons[0];
  const idx = lesson ? d.lessons.indexOf(lesson) : -1;
  const isDone = lesson ? d.done.includes(lesson.id) : false;
  const allDone = total > 0 && d.done.length >= total;
  const step = stepOf(e, d.done.length, total);
  const pct = total ? Math.round((d.done.length * 100) / total) : 0;
  const go = (lid: number) => { setCurrent(lid); setSideOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); };

  async function mark(done: boolean) {
    if (!lesson) return;
    setBusy(true);
    try {
      const r = await api<{ done: number[]; test: StudentCourse["test"] }>(`learn/courses/${id}/lessons/${lesson.id}`, { body: { done } });
      setD({ ...d!, done: r.done, test: r.test, enrollment: { ...e, progress: Math.round((r.done.length * 100) / Math.max(1, total)) } });
      if (done && idx < total - 1) go(d!.lessons[idx + 1].id);
    } catch (x) { setMsg({ ok: false, text: (x as Error).message }); } finally { setBusy(false); }
  }

  const testItem = (
    <Link href={`/learn/course/${id}/test`} className={`lx-item ${d.test.can_start || step >= 3 ? "" : "locked"}`} onClick={(ev) => { if (!d.test.can_start) ev.preventDefault(); }} aria-disabled={!d.test.can_start}>
      {step >= 3 ? <CheckCircle2 size={18} className="ok" /> : d.test.can_start ? <ListChecks size={18} /> : <Lock size={18} />}
      <span className="grow"><span>Final test</span><small>{step >= 3 ? `Passed${e.best_score != null ? `, ${e.best_score}%` : ""}` : `${d.test.questions} questions, pass mark ${d.test.pass_mark}%`}</small></span>
    </Link>
  );

  return (
    <div>
      <Flash msg={msg} onDone={() => setMsg(null)} />
      <header className="lx-top">
        <Link className="link small" href="/learn"><ChevronLeft size={15} style={{ verticalAlign: -3 }} /> My courses</Link>
        <div className="lx-top-row">
          <h2>{d.course.title}</h2>
          <div className="lx-progress"><span><b>{pct}% complete</b>, {d.done.length} of {total} lessons</span><Progress value={pct} /></div>
        </div>
        <CertPath fee={d.test.certificate_fee} at={step} compact />
      </header>

      {e.status === "cancelled" && <p className="alert alert-err" style={{ marginBottom: 20 }}>This enrolment was cancelled. Please contact Xeon Net if you think this is a mistake.</p>}
      {d.certificate && (
        <div className="lx-card-step hl" style={{ marginBottom: 24 }}>
          <div className="row between">
            <div className="row" style={{ ["--gap" as string]: "12px" }}><Award size={26} className="accent" /><div><h3>You are certified</h3><p className="small">Certificate number <b style={{ color: "var(--text)" }}>{d.certificate.code}</b></p></div></div>
            <Link className="btn btn-sm" href={`/learn/certificates/${d.certificate.code}`}>View and download</Link>
          </div>
        </div>
      )}
      {(e.status === "passed" || e.status === "review") && (
        <div id="certificate" style={{ marginBottom: 28 }} className="stack">
          <p className="alert alert-ok">You passed the final test{e.best_score != null ? ` with ${e.best_score}%` : ""}. Well done!</p>
          <CertificatePay data={d} reload={reload} />
        </div>
      )}

      <button className="btn btn-ghost btn-sm lx-side-toggle" style={{ marginBottom: 14 }} onClick={() => setSideOpen(!sideOpen)} aria-expanded={sideOpen}>
        <span className="row" style={{ ["--gap" as string]: "8px" }}><PanelLeft size={16} /> Course content</span><span className="muted small">{d.done.length} / {total} done</span>
      </button>

      <div className="lx-player">
        <aside className={`lx-side ${sideOpen ? "open" : ""}`} aria-label="Course content">
          <div className="lx-side-head">Course content <small>{d.done.length} / {total}</small></div>
          {groupLessons(d.course.syllabus).map((g, gi) => (
            <details key={`${g.section}-${gi}`} className="lx-sec" open={g.items.some((l) => l.id === lesson?.id) || undefined}>
              <summary><ChevronDown size={16} className="chev" /><span className="grow">{g.section || "Lessons"}</span><small>{g.items.filter((l) => d.done.includes(l.id)).length}/{g.items.length}</small></summary>
              {g.items.map((l) => {
                const available = d.lessons.some((x) => x.id === l.id), done = d.done.includes(l.id);
                return available ? (
                  <button key={l.id} className={`lx-item ${lesson?.id === l.id ? "on" : ""}`} onClick={() => go(l.id)} aria-current={lesson?.id === l.id ? "true" : undefined}>
                    {done ? <CheckCircle2 size={18} className="ok" aria-label="Done" /> : <Circle size={18} aria-label="Not done" />}
                    <span className="grow"><span>{l.title}</span><small><KindIcon k={l.kind} size={13} />{KIND[l.kind]}{l.minutes ? `, ${l.minutes} min` : ""}</small></span>
                  </button>
                ) : <div key={l.id} className="lx-item locked"><Lock size={18} /><span className="grow">{l.title}</span></div>;
              })}
            </details>
          ))}
          <div className="lx-endsec">
            {testItem}
            <Link href={d.certificate ? `/learn/certificates/${d.certificate.code}` : "#certificate"} className={`lx-item ${step >= 3 ? "" : "locked"}`} onClick={(ev) => { if (step < 3) ev.preventDefault(); }}>
              {step >= 4 ? <CheckCircle2 size={18} className="ok" /> : <Award size={18} />}
              <span className="grow"><span>Certificate</span><small>{step >= 4 ? "Issued" : e.status === "review" ? "Payment being checked" : step === 3 ? "Ready to get" : "After you pass the test"}</small></span>
            </Link>
          </div>
        </aside>

        <div className="lx-stage">
          {lesson ? (
            <article className="stack" style={{ ["--gap" as string]: "22px" }}>
              <div className="lx-lesson-head">
                <small>Lesson {idx + 1} of {total}{lesson.section ? `, ${lesson.section}` : ""}{lesson.minutes ? `, ${lesson.minutes} min` : ""}</small>
                <h3>{lesson.title}</h3>
              </div>
              {lesson.video_url && <Video url={lesson.video_url} title={lesson.title} />}
              {lesson.body && <LessonBody text={lesson.body} />}
              {lesson.file_url && (
                <a className="lx-res" href={lesson.file_url} target="_blank" rel="noopener noreferrer">
                  <FileText size={22} /><span className="grow"><b>{lesson.file_label || "Lesson notes"}</b><br /><span className="muted small">Opens in a new tab</span></span><ExternalLink size={16} />
                </a>
              )}
              {e.status !== "cancelled" && (
                <nav className="lx-nav" aria-label="Lesson navigation">
                  <button className="btn btn-ghost btn-sm" disabled={idx <= 0} onClick={() => go(d.lessons[idx - 1].id)}><ChevronLeft /> Previous</button>
                  {isDone ? (
                    <span className="row" style={{ ["--gap" as string]: "14px" }}>
                      <span className="small" style={{ color: "var(--ok)", fontWeight: 700 }}><CheckCircle2 size={16} style={{ verticalAlign: -3 }} /> Completed</span>
                      {step < 3 && <button className="link small" disabled={busy} onClick={() => mark(false)}>Undo</button>}
                    </span>
                  ) : (
                    <button className="btn btn-sm" disabled={busy} onClick={() => mark(true)}><CheckCircle2 /> {idx < total - 1 ? "Complete and continue" : "Complete lesson"}</button>
                  )}
                  <button className="btn btn-ghost btn-sm" disabled={idx >= total - 1} onClick={() => go(d.lessons[idx + 1].id)}>Next <ChevronRight /></button>
                </nav>
              )}
            </article>
          ) : <p className="muted">Lessons for this course are being prepared.</p>}

          {e.status === "active" && (
            <section className={`lx-card-step ${allDone ? "hl" : ""}`}>
              <div className="row" style={{ ["--gap" as string]: "10px" }}><ListChecks size={22} className="accent" /><h3>{allDone ? "You are ready for the final test" : "Final test"}</h3></div>
              <p>{d.test.questions} questions, pass mark {d.test.pass_mark}%{d.test.time_limit ? `, ${d.test.time_limit} minutes` : ""}. The test is free and you have {Math.max(0, d.test.attempts_allowed - d.test.attempts_used)} of {d.test.attempts_allowed} tries left.</p>
              {d.attempts.length > 0 && <p className="small">Your scores so far: {d.attempts.map((a) => `${a.score}%`).join(", ")}</p>}
              {d.test.can_start ? <div><Link className="btn" href={`/learn/course/${id}/test`}>Start the test</Link></div> : <p className="note">{d.test.reason}</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
