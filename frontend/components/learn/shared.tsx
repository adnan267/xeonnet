"use client";
import "@/app/certificate.css";
import { Award, BookOpen, Check, FileText, ListChecks, PlayCircle, Type, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Certificate from "@/components/Certificate";

export type CourseCard = { id: number; title: string; slug: string; category: string; level: string; summary: string; image_url: string; certificate_fee: string; duration: string; lessons: number; minutes: number };
export type Lesson = { id: number; section: string; title: string; minutes: number | null; is_preview: boolean; kind: "video" | "text" | "file"; video_url?: string; body?: string; file_url?: string; file_label?: string };
export type CourseDetail = CourseCard & { description: string; outcomes: string; pass_mark: number; max_attempts: number; time_limit: number | null; questions: number; questions_per_test: number | null; certificate_title?: string; syllabus: Lesson[] };
export type PayInfo = { instructions: string; bank: { label: string; value: string }[]; enroll_open: boolean; gateway: boolean };

export const rs = (v: string | number) => (Number(v) > 0 ? `Rs ${Number(v).toLocaleString("en-PK", { maximumFractionDigits: 0 })}` : "Free");
export const certFee = (v: string | number) => (Number(v) > 0 ? rs(v) : "Free");
export const LEVEL: Record<string, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
export const hours = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} hours` : `${m} min`);
export const testSize = (c: { questions: number; questions_per_test: number | null }) => (c.questions_per_test ? Math.min(c.questions_per_test, c.questions) : c.questions);

export function KindIcon({ k, size = 16 }: { k: string; size?: number }) {
  return k === "video" ? <PlayCircle size={size} /> : k === "file" ? <FileText size={size} /> : <Type size={size} />;
}
export const KIND: Record<string, string> = { video: "Video", text: "Reading", file: "Notes" };

/** YouTube / Vimeo link → embeddable player URL (null if not recognised). */
export function embedUrl(url?: string) {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

export function Video({ url, title }: { url: string; title: string }) {
  const src = embedUrl(url);
  if (!src) return <a className="btn btn-ghost btn-sm" href={url} target="_blank" rel="noopener noreferrer">Watch the video</a>;
  return (
    <div className="lx-video">
      <iframe src={src} title={title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
    </div>
  );
}

/** Lesson text: blank lines split paragraphs, "•" / "1." lines become lists, "Practice:" gets its own box. */
export function LessonBody({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
  return (
    <div className="lx-prose">
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter((l) => l.trim());
        if (/^practice\s*:/i.test(lines[0] ?? "")) return <div key={i} className="lx-practice"><b>Practice</b><p>{b.replace(/^practice\s*:\s*/i, "")}</p></div>;
        const bullets = lines.filter((l) => /^\s*[•\-–]\s+/.test(l));
        const steps = lines.filter((l) => /^\s*\d+[.)]\s+/.test(l));
        if (bullets.length >= 2 || steps.length >= 2) {
          const lead = lines.filter((l) => !/^\s*([•\-–]|\d+[.)])\s+/.test(l));
          const items = lines.filter((l) => /^\s*([•\-–]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^\s*([•\-–]|\d+[.)])\s+/, ""));
          const List = steps.length >= bullets.length ? "ol" : "ul";
          return <div key={i}>{lead.map((l, j) => <p key={j}>{l}</p>)}<List>{items.map((l, j) => <li key={j}>{l}</li>)}</List></div>;
        }
        return <p key={i}>{lines.join("\n")}</p>;
      })}
    </div>
  );
}

/** Lessons grouped by their section heading. */
export function groupLessons<T extends { section: string }>(lessons: T[]) {
  const groups: { section: string; items: T[] }[] = [];
  for (const l of lessons) {
    const g = groups[groups.length - 1];
    if (g && g.section === l.section) g.items.push(l); else groups.push({ section: l.section, items: [l] });
  }
  return groups;
}

/** Enrolment status → colour class used by <Status>. */
export const ST: Record<string, string> = { active: "active", passed: "pending", review: "pending", completed: "approved", cancelled: "cancelled" };
export const ST_LABEL: Record<string, string> = { active: "Studying", passed: "Passed", review: "Fee being checked", completed: "Certified", cancelled: "Cancelled" };

/**
 * The four steps from enrolling to the certificate. `at` = the step the student is on (0-3), or -1 before enrolling.
 * Shown on the course list, the course page and inside the course.
 */
export function CertPath({ fee, at = -1, compact, feeText }: { fee: string | number; at?: number; compact?: boolean; feeText?: string }) {
  const steps = [
    { icon: UserPlus, title: "Enroll free", text: "Create your student account" },
    { icon: BookOpen, title: "Learn", text: "Video lessons and guides, at your pace" },
    { icon: ListChecks, title: "Pass the test", text: "Free, marked straight away" },
    { icon: Award, title: "Get certified", text: feeText ?? (Number(fee) > 0 ? `${rs(fee)} after you pass` : "Free certificate") },
  ];
  return (
    <ol className={`lx-path ${compact ? "compact" : ""}`}>
      {steps.map((s, i) => (
        <li key={s.title} className={i < at ? "done" : i === at ? "now" : ""}>
          <span className="lx-path-dot" aria-hidden="true">{i < at ? <Check size={15} /> : <s.icon size={16} />}</span>
          <span className="lx-path-text"><b>{s.title}</b>{!compact && <small>{s.text}</small>}</span>
          {i === 3 && !feeText && <span className={`lx-path-fee ${Number(fee) > 0 ? "" : "free"}`}>{certFee(fee)}</span>}
        </li>
      ))}
    </ol>
  );
}

/** A sample certificate for a course, scaled to fit its box. */
export function CertificatePreview({ title, duration, name = "Your Name" }: { title: string; duration: string; name?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.4);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setK(el.clientWidth / 1122.5);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const year = new Date().getFullYear();
  return (
    <div className="lx-cert" ref={box} style={{ height: 793.7 * k }} aria-label={`Sample certificate for ${title}`} role="img">
      <div style={{ transform: `scale(${k})`, transformOrigin: "top left", width: 1122.5 }}>
        <Certificate c={{ code: `XN-CRS-${year}-0000`, holder_name: name, doc_type: "Course Certificate", title, duration, start_date: null, end_date: null,
          period: "The dates you studied are printed here", issued_on: new Date().toISOString().slice(0, 10), qr_off: true }} />
      </div>
      <span className="lx-cert-tag">Sample</span>
    </div>
  );
}
