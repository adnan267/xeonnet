"use client";
import { Award, BadgeCheck, BookOpen, Clock, MessageCircle, QrCode, Search, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LEARN_FAQ } from "@/components/learn/faq";
import { CertificatePreview, CertPath, certFee, hours, LEVEL, type CourseCard } from "@/components/learn/shared";
import { api } from "@/lib/api";
import { company, photo } from "@/lib/content";

const SORTS: Record<string, string> = { popular: "Recommended", short: "Shortest first", long: "Longest first", az: "A to Z", free: "Free certificate first" };

export function CourseTile({ c }: { c: CourseCard }) {
  return (
    <Link href={`/courses/${c.slug}`} className="lx-card">
      <div className="lx-card-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.image_url || photo("software", 800)} alt="" loading="lazy" decoding="async" />
        <span className="lx-badge">{LEVEL[c.level]}</span>
      </div>
      <div className="lx-card-body">
        {c.category && <span className="lx-card-cat">{c.category}</span>}
        <h3>{c.title}</h3>
        <p>{c.summary}</p>
        <div className="lx-meta">
          <span><BookOpen />{c.lessons} lessons</span>
          {c.minutes > 0 && <span><Clock />{hours(c.minutes)}</span>}
          {c.duration && <span>{c.duration}</span>}
        </div>
        <div className="lx-card-foot">
          <span className="lx-free">Free course</span>
          <span className="lx-certfee"><Award />Certificate <b>{certFee(c.certificate_fee)}</b></span>
        </div>
      </div>
    </Link>
  );
}

export default function CoursesClient() {
  const [rows, setRows] = useState<CourseCard[] | null>(null);
  const [err, setErr] = useState("");
  const [cat, setCat] = useState("All");
  const [level, setLevel] = useState("all");
  const [sort, setSort] = useState("popular");
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => { api<CourseCard[]>("public/courses").then(setRows).catch((e) => setErr(e.message)); }, []);

  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of rows ?? []) if (c.category) m.set(c.category, (m.get(c.category) ?? 0) + 1);
    return [["All", rows?.length ?? 0] as const, ...Array.from(m.entries())];
  }, [rows]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = (rows ?? []).filter((c) => (cat === "All" || c.category === cat) && (level === "all" || c.level === level)
      && (!t || `${c.title} ${c.summary} ${c.category}`.toLowerCase().includes(t)));
    const by: Record<string, (a: CourseCard, b: CourseCard) => number> = {
      short: (a, b) => a.minutes - b.minutes, long: (a, b) => b.minutes - a.minutes, az: (a, b) => a.title.localeCompare(b.title),
      free: (a, b) => Number(a.certificate_fee) - Number(b.certificate_fee),
    };
    return by[sort] ? [...list].sort(by[sort]) : list;
  }, [rows, cat, level, sort, q]);
  const totalMin = (rows ?? []).reduce((a, c) => a + c.minutes, 0);

  function find(e: React.FormEvent) {
    e.preventDefault();
    setQ(typed); setCat("All");
    document.getElementById("all-courses")?.scrollIntoView({ behavior: "smooth" });
  }
  function reset() { setQ(""); setTyped(""); setCat("All"); setLevel("all"); }

  return (
    <>
      <section className="lx-hero">
        <div className="wrap">
          <div>
            <h1>Learn IT and digital skills for free</h1>
            <p className="lead">Every course, lesson and final test is free. When you pass, you can get a Xeon Net certificate with its own number and QR code that employers can check.</p>
            <form className="lx-search" onSubmit={find} role="search">
              <Search size={19} />
              <input type="search" placeholder="What do you want to learn?" aria-label="Search courses" value={typed} onChange={(e) => { setTyped(e.target.value); if (!e.target.value) setQ(""); }} />
              <button className="btn btn-sm">Search</button>
            </form>
            {cats.length > 2 && (
              <div className="lx-quick"><span>Popular:</span>{cats.slice(1, 5).map(([c]) => <button key={c} type="button" onClick={() => { setCat(c); setQ(""); setTyped(""); document.getElementById("all-courses")?.scrollIntoView({ behavior: "smooth" }); }}>{c}</button>)}</div>
            )}
          </div>
          <div className="lx-hero-card">
            <h2>How it works</h2>
            <CertPath fee={0} feeText="Pay only after you pass. The fee is shown on each course." />
            {rows && rows.length > 0 && <p className="muted small" style={{ marginTop: 22 }}>{rows.length} courses, {rows.reduce((a, c) => a + c.lessons, 0)} lessons{totalMin ? `, about ${Math.round(totalMin / 60)} hours of learning` : ""}. Some courses have a free certificate.</p>}
          </div>
        </div>
      </section>

      {rows && rows.length > 0 && (
        <div className="lx-bar">
          <div className="wrap">
            <div className="lx-tabs-cat" role="group" aria-label="Category">
              {cats.map(([c, n]) => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}<small>{n}</small></button>)}
            </div>
            <div className="lx-filters">
              <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="all">All levels</option>{Object.entries(LEVEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
        </div>
      )}

      <section className="section-sm" id="all-courses" style={{ scrollMarginTop: 140 }}>
        <div className="wrap">
          {err && <p className="alert alert-err">Courses could not load: {err}</p>}
          {!rows && !err && <p className="muted">Loading courses…</p>}
          {rows && !rows.length && <p className="muted">New courses are coming soon. <Link className="link" href="/contact">Contact us</Link> to hear first.</p>}
          {rows && rows.length > 0 && (
            <div className="row between" style={{ marginBottom: 22 }}>
              <span className="lx-count">{shown.length} {shown.length === 1 ? "course" : "courses"}{q ? ` for “${q}”` : ""}{cat !== "All" ? ` in ${cat}` : ""}</span>
              {(q || cat !== "All" || level !== "all") && <button className="link small" onClick={reset}>Clear filters</button>}
            </div>
          )}
          {rows && rows.length > 0 && !shown.length && (
            <div className="lx-card-step" style={{ maxWidth: 560 }}><h3>No course matches</h3><p>Try a shorter word, or clear the filters to see every course.</p><div><button className="btn btn-sm" onClick={reset}>Show all courses</button></div></div>
          )}
          <div className="lx-grid">{shown.map((c) => <CourseTile key={c.id} c={c} />)}</div>
        </div>
      </section>

      <section className="section section-alt lx-certband">
        <div className="wrap">
          <div className="stack" style={{ ["--gap" as string]: "18px" }}>
            <h2>A certificate employers can check</h2>
            <p className="muted" style={{ maxWidth: "52ch" }}>Pass the final test, pay the certificate fee shown on the course, and your certificate is issued in your name. You only pay after you pass.</p>
            <ul className="lx-ticks">
              <li><BadgeCheck />A unique number, like XN-CRS-2026-0001</li>
              <li><QrCode />A QR code that opens the online check at xeonnet.site/verify</li>
              <li><Award />Signed by the Xeon Net CEO and HR department</li>
              <li><Smartphone />Download it as a PDF or share the link</li>
            </ul>
            <div className="row"><Link className="btn" href="/verify">Check a certificate</Link></div>
          </div>
          <CertificatePreview title={rows?.[1]?.title ?? "Social Media Marketing"} duration={rows?.[1]?.duration ?? "3 Weeks"} />
        </div>
      </section>

      <section className="section">
        <div className="wrap lx-split" style={{ alignItems: "start", gap: 56 }}>
          <div className="stack" style={{ ["--gap" as string]: "16px" }}>
            <h2 className="h2">Questions about learning with us</h2>
            <p className="muted">Lessons are written by the Xeon Net team from real client work since 2007. Still have a question?</p>
            <div className="row"><a className="btn btn-ghost" href={`https://wa.me/${company.whatsapp}?text=${encodeURIComponent("Hello Xeon Net, I have a question about your online courses.")}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Ask on WhatsApp</a></div>
          </div>
          <div className="faq">{LEARN_FAQ.map(([qq, a]) => <details key={qq}><summary>{qq}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>
    </>
  );
}
