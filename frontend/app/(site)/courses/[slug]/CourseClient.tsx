"use client";
import { Award, BadgeCheck, BarChart3, BookOpen, CheckCircle2, ChevronDown, ChevronRight, Clock, Globe2, Infinity as Forever, ListChecks, Lock, MessageCircle, PlayCircle, QrCode, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LEARN_FAQ } from "@/components/learn/faq";
import { CertificatePreview, CertPath, certFee, groupLessons, hours, KindIcon, LessonBody, LEVEL, testSize, Video, type CourseCard, type CourseDetail, type Lesson, type PayInfo } from "@/components/learn/shared";
import { Modal } from "@/components/panel/ui";
import { CourseTile } from "../CoursesClient";
import { api, ApiError } from "@/lib/api";
import { company, photo } from "@/lib/content";

type Detail = CourseDetail & { previews: Lesson[]; payment: PayInfo; my_enrollment?: { id: number; status: string } | null };
type Me = { is_student?: boolean; name: string } | null;

const SECTIONS = [["overview", "Overview"], ["curriculum", "Lessons"], ["certificate", "Certificate"], ["instructor", "Instructor"], ["faq", "FAQ"]] as const;

export default function CourseClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [c, setC] = useState<Detail | null>(null);
  const [me, setMe] = useState<Me>(null);
  const [err, setErr] = useState("");
  const [preview, setPreview] = useState<Lesson | null>(null);
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [others, setOthers] = useState<CourseCard[]>([]);
  const [openAll, setOpenAll] = useState<boolean | null>(null);
  const [active, setActive] = useState("overview");
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<CourseCard[]>("public/courses").then((all) => setOthers(all.filter((x) => x.slug !== slug))).catch(() => {});
    api<Detail>(`public/courses/${slug}`).then(setC).catch((e) => setErr(e.status === 404 ? "This course was not found. It may have been removed." : e.message));
    api<Me>("auth/me").then(setMe).catch(() => setMe(null));
  }, [slug]);

  // highlight the section in view
  useEffect(() => {
    if (!c) return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(e.target.id); }, { rootMargin: "-160px 0px -60% 0px" });
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [c]);

  async function enroll(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setErrors({}); setErr("");
    try {
      const r = await api<{ enrollment: number }>(`public/courses/${slug}/enroll`, { body: me ? {} : f });
      router.push(`/learn/course/${r.enrollment}`);
    } catch (x) {
      if (x instanceof ApiError && x.data && typeof x.data === "object" && !("detail" in (x.data as object)))
        setErrors(Object.fromEntries(Object.entries(x.data as Record<string, unknown>).map(([k, v]) => [k, Array.isArray(v) ? String(v[0]) : String(v)])));
      else setErr((x as Error).message);
      setBusy(false);
    }
  }

  if (err && !c) return <section className="section"><div className="wrap stack"><p className="alert alert-err">{err}</p><Link className="link" href="/courses">See all courses</Link></div></section>;
  if (!c) return <section className="section"><div className="wrap"><p className="muted">Loading the course…</p></div></section>;

  const E = ({ k }: { k: string }) => (errors[k] ? <small className="err-text">{errors[k]}</small> : null);
  const enrolled = c.my_enrollment;
  const groups = groupLessons(c.syllabus);
  const paidCert = Number(c.certificate_fee) > 0;
  const outcomes = c.outcomes.split("\n").map((o) => o.trim()).filter(Boolean);
  const firstPreview = c.previews[0];
  const related = [...others.filter((o) => o.category === c.category), ...others.filter((o) => o.category !== c.category)].slice(0, 3);
  const goEnroll = () => { formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); formRef.current?.querySelector("input")?.focus(); };

  const cta = enrolled ? (
    <Link className="btn" href={`/learn/course/${enrolled.id}`}>Go to my course</Link>
  ) : !c.payment.enroll_open ? <p className="alert alert-err">Enrolling is closed right now. Please check back soon.</p> : me && !me.is_student ? (
    <p className="alert alert-err">You are logged in with a staff, client or worker account. Log out, then enroll with your own email.</p>
  ) : me ? (
    <button className="btn" disabled={busy} onClick={() => enroll()}>{busy ? "Enrolling…" : "Enroll for free"}</button>
  ) : (
    <form onSubmit={enroll} className="stack" style={{ ["--gap" as string]: "10px" }}>
      <label className="field">Full name <small>(printed on your certificate)</small><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /><E k="name" /></label>
      <label className="field">Email<input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /><E k="email" /></label>
      <label className="field">Mobile / WhatsApp<input required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" inputMode="tel" placeholder="03xx xxxxxxx" /><E k="phone" /></label>
      <label className="field">Password<input required type="password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /><E k="password" /></label>
      <button className="btn" disabled={busy}>{busy ? "Creating your account…" : "Enroll for free"}</button>
      <span className="muted small">Already a student? <Link className="link" href={`/login?next=/courses/${slug}`}>Log in</Link></span>
    </form>
  );

  return (
    <div className="lx-has-mcta">
      <section className="lx-dhero">
        <div className="wrap">
          <div className="lx-hero-inner">
            <nav className="lx-crumbs" aria-label="Breadcrumb"><Link href="/courses">Courses</Link>{c.category && <><ChevronRight />{c.category}</>}</nav>
            <h1>{c.title}</h1>
            <p className="lead">{c.summary}</p>
            <div className="lx-facts">
              <span><BarChart3 />{LEVEL[c.level]}</span>
              <span><BookOpen />{c.lessons} lessons</span>
              {c.minutes > 0 && <span><Clock />{hours(c.minutes)}</span>}
              {c.duration && <span><Forever />{c.duration} suggested</span>}
              <span><Globe2 />English</span>
            </div>
            <p className="lx-by">Created by <b>the Xeon Net team</b>, led by CEO {company.ceo}</p>
          </div>
        </div>
      </section>

      <div className="wrap lx-layout" style={{ paddingTop: 0 }}>
        <div className="lx-left">
          <div className="lx-secnav">
            <nav aria-label="Course sections">{SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className={active === id ? "on" : ""}>{label}</a>)}</nav>
          </div>

          <section id="overview" className="lx-block">
            {outcomes.length > 0 && (
              <div className="lx-learn" style={{ marginBottom: 32 }}>
                <h2 className="h3" style={{ marginBottom: 18 }}>What you will learn</h2>
                <ul>{outcomes.map((o) => <li key={o}><CheckCircle2 />{o}</li>)}</ul>
              </div>
            )}
            {c.description && <><h2 className="h3" style={{ marginBottom: 12 }}>About this course</h2><p className="lx-about">{c.description}</p></>}
          </section>

          <section id="curriculum" className="lx-block">
            <h2>Lessons</h2>
            <div className="lx-curr-head">
              <span>{groups.length > 1 ? `${groups.length} sections, ` : ""}{c.lessons} lessons{c.minutes ? `, ${hours(c.minutes)} in total` : ""}</span>
              {groups.length > 1 && <button onClick={() => setOpenAll(!(openAll ?? false))}>{openAll ? "Close all sections" : "Open all sections"}</button>}
            </div>
            <div className="lx-curr">
              {groups.map((g, i) => {
                const mins = g.items.reduce((a, l) => a + (l.minutes || 0), 0);
                return (
                  <details key={`${g.section}-${i}`} className="lx-sec" open={openAll ?? i === 0}>
                    <summary><ChevronDown size={18} className="chev" /><span className="grow">{g.section || "Lessons"}</span><small>{g.items.length} lessons{mins ? `, ${mins} min` : ""}</small></summary>
                    {g.items.map((l) => {
                      const p = c.previews.find((x) => x.id === l.id);
                      return p ? (
                        <button key={l.id} className="lx-li" onClick={() => setPreview(p)}><KindIcon k={l.kind} /><span className="grow">{l.title}</span><span className="lx-prev">Preview</span>{l.minutes ? <small>{l.minutes} min</small> : null}</button>
                      ) : (
                        <div key={l.id} className="lx-li"><KindIcon k={l.kind} /><span className="grow">{l.title}</span>{l.minutes ? <small>{l.minutes} min</small> : null}<Lock size={14} aria-label="Opens after you enroll" /></div>
                      );
                    })}
                  </details>
                );
              })}
              {c.questions > 0 && (
                <div className="lx-sec"><div className="lx-li" style={{ background: "var(--surface-2)" }}><ListChecks size={18} /><span className="grow"><b>Final test</b></span><small>{testSize(c)} questions{c.time_limit ? `, ${c.time_limit} min` : ""}</small></div></div>
              )}
            </div>
            {c.questions > 0 && (
              <div className="lx-facts-grid" style={{ marginTop: 20 }}>
                <div><b>{testSize(c)}</b><span>multiple-choice questions</span></div>
                <div><b>{c.pass_mark}%</b><span>needed to pass</span></div>
                <div><b>{c.max_attempts}</b><span>free tries</span></div>
                <div><b>{c.time_limit ? `${c.time_limit} min` : "No limit"}</b><span>time for the test</span></div>
              </div>
            )}
          </section>

          <section id="certificate" className="lx-block">
            <h2>Your certificate</h2>
            <div className="lx-split">
              <CertificatePreview title={c.certificate_title || c.title} duration={c.duration} />
              <div className="stack" style={{ ["--gap" as string]: "14px" }}>
                <p className="muted">{paidCert
                  ? <>The course and the test are free. After you pass, you can get this certificate for <b style={{ color: "var(--text)" }}>{certFee(c.certificate_fee)}</b>, paid by JazzCash, Easypaisa or bank transfer.</>
                  : <>This course has a free certificate. It is issued in your name as soon as you pass the test.</>}</p>
                <CertPath fee={c.certificate_fee} />
                <ul className="lx-ticks" style={{ marginTop: 6 }}>
                  <li><BadgeCheck />Your own certificate number</li>
                  <li><QrCode />A QR code anyone can scan to check it</li>
                  <li><Award />Signed by the CEO and HR department</li>
                </ul>
              </div>
            </div>
          </section>

          <section id="instructor" className="lx-block">
            <h2>Instructor</h2>
            <div className="lx-team">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/logo-mark.png" alt="" />
              <div>
                <h3>The Xeon Net team</h3>
                <p>Lessons are written by the developers, designers and marketers who work on Xeon Net client projects, led by CEO {company.ceo}. Xeon Net has delivered IT work since {company.founded}.</p>
                <a className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} href={`https://wa.me/${company.whatsapp}?text=${encodeURIComponent(`Hello Xeon Net, I have a question about the course: ${c.title}`)}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Ask a question on WhatsApp</a>
              </div>
            </div>
          </section>

          <section id="faq" className="lx-block">
            <h2>Frequently asked questions</h2>
            <div className="faq">{LEARN_FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
          </section>
        </div>

        <aside className="lx-buy" aria-label="Enroll">
          <div className="lx-buy-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.image_url || photo("software", 800)} alt="" />
            {firstPreview && <button onClick={() => setPreview(firstPreview)}><span><PlayCircle />Preview this course</span></button>}
          </div>
          <div className="lx-buy-body" ref={formRef}>
            <div className="lx-price"><b>Free</b><span>course, lessons and test</span></div>
            <div className="lx-buy-cert"><Award /><span>Certificate: <b>{certFee(c.certificate_fee)}</b>{paidCert ? ", paid only after you pass" : ""}</span></div>
            {cta}
            {err && <p className="note err">{err}</p>}
            <hr />
            <ul className="includes">
              <li><BookOpen size={17} />{c.lessons} lessons{c.minutes > 0 ? `, ${hours(c.minutes)}` : ""}</li>
              <li><ListChecks size={17} />Final test, marked straight away</li>
              <li><Forever size={17} />No time limit to finish</li>
              <li><Smartphone size={17} />Phone, tablet or computer</li>
            </ul>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="section-sm section-alt">
          <div className="wrap">
            <h2 className="h3" style={{ fontSize: 26, marginBottom: 24 }}>More free courses</h2>
            <div className="lx-grid">{related.map((o) => <CourseTile key={o.slug} c={o} />)}</div>
          </div>
        </section>
      )}

      <div className="lx-mcta">
        <div><b>Free</b><small>Certificate {certFee(c.certificate_fee)}{paidCert ? " after you pass" : ""}</small></div>
        {enrolled ? <Link className="btn btn-sm" href={`/learn/course/${enrolled.id}`}>Go to my course</Link>
          : me?.is_student ? <button className="btn btn-sm" disabled={busy} onClick={() => enroll()}>Enroll for free</button>
          : <button className="btn btn-sm" onClick={goEnroll}>Enroll for free</button>}
      </div>

      {preview && (
        <Modal title={preview.title} onClose={() => setPreview(null)} wide>
          <div className="stack" style={{ ["--gap" as string]: "18px" }}>
            {preview.video_url && <Video url={preview.video_url} title={preview.title} />}
            {preview.body && <LessonBody text={preview.body} />}
            {!enrolled && <div className="row"><button className="btn btn-sm" onClick={() => { setPreview(null); if (me?.is_student) enroll(); else setTimeout(goEnroll, 50); }}>Enroll for free to see every lesson</button></div>}
          </div>
        </Modal>
      )}
    </div>
  );
}
