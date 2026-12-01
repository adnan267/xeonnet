"use client";
import Link from "next/link";
import { useMe, useTitle } from "@/components/panel/AppShell";
import { Progress, Status, useLoad } from "@/components/panel/ui";
import { rs, ST, ST_LABEL } from "@/components/learn/shared";
import type { Home } from "@/components/learn/types";
import { photo } from "@/lib/content";

function next(e: Home["enrollments"][number]) {
  if (e.status === "completed") return { label: "View certificate", href: `/learn/certificates/${e.certificate}`, text: `Certificate ${e.certificate}` };
  if (e.status === "review") return { label: "Open course", href: `/learn/course/${e.id}`, text: "We are checking your certificate payment." };
  if (e.status === "passed") return { label: `Get certificate, ${rs(e.fee)}`, href: `/learn/course/${e.id}#certificate`, text: `You passed${e.best_score != null ? ` with ${e.best_score}%` : ""}. Your certificate is ready to get.` };
  if (e.progress >= 100) return { label: "Take the test", href: `/learn/course/${e.id}/test`, text: "All lessons done. The final test is next." };
  return { label: e.progress > 0 ? "Continue" : "Start learning", href: `/learn/course/${e.id}`, text: `${e.progress}% of lessons done` };
}

export default function MyCourses() {
  const { me } = useMe();
  useTitle("My courses");
  const [h, , err] = useLoad<Home>("learn/home");
  if (err) return <p className="alert alert-err">{err}</p>;
  if (!h) return <p className="muted">Loading…</p>;
  return (
    <div className="stack" style={{ ["--gap" as string]: "22px" }}>
      <div><h2 className="h3">Hi {me.first_name || me.name}</h2><p className="muted small">Pick up where you left off.</p></div>
      {!h.enrollments.length && (
        <div className="lx-card-step" style={{ maxWidth: 620 }}>
          <h3>Start your first course</h3>
          <p>Every course and test is free. Choose one and enroll in a click.</p>
          <div><Link className="btn" href="/courses">Browse free courses</Link></div>
        </div>
      )}
      <div className="lx-mine">
        {h.enrollments.map((e) => {
          const n = next(e);
          return (
            <Link key={e.id} href={n.href} className="lx-mine-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.course_detail.image_url || photo("software", 600)} alt="" />
              <div className="stack">
                <div className="row" style={{ ["--gap" as string]: "10px" }}><Status s={ST[e.status]} label={ST_LABEL[e.status] ?? e.status_label} /></div>
                <h3>{e.course_title}</h3>
                {(e.status === "active") && <div style={{ maxWidth: 360 }}><Progress value={e.progress} /></div>}
                <span className="muted small">{n.text}</span>
              </div>
              <span className="btn btn-sm">{n.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
