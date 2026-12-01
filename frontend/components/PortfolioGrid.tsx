"use client";
import Link from "next/link";
import { useState } from "react";
import type { Project } from "@/lib/content";
import { ProjectPreview } from "@/components/ProjectPreview";

/** Portfolio cards with a category filter. */
export function PortfolioGrid({ projects, categories }: { projects: Project[]; categories: string[] }) {
  const cats = ["All", ...categories.filter((c) => projects.some((p) => p.category === c))];
  const [cat, setCat] = useState("All");
  const shown = cat === "All" ? projects : projects.filter((p) => p.category === cat);
  return (
    <>
      {cats.length > 2 && (
        <div className="pf-filter" role="group" aria-label="Filter projects">
          {cats.map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}<small>{c === "All" ? projects.length : projects.filter((p) => p.category === c).length}</small>
            </button>
          ))}
        </div>
      )}
      <div className="grid" style={{ ["--min" as string]: "340px", ["--gap" as string]: "44px 32px" }}>
        {shown.map((p) => <ProjectCard key={p.slug} p={p} />)}
      </div>
    </>
  );
}

export function ProjectCard({ p }: { p: Project }) {
  return (
    <Link href={`/portfolio/${p.slug}`} className="pf-card">
      <ProjectPreview p={p} />
      <div className="stack" style={{ ["--gap" as string]: "8px" }}>
        <div className="pf-meta">
          <span className="eyebrow" style={{ fontSize: 12 }}>{p.category}</span>
          {p.url ? <span className="pf-live">Live</span> : p.sample ? <span className="pill">Sample</span> : <span className="pill">{p.kind === "app" ? "Software" : "Delivered"}</span>}
        </div>
        <h3>{p.title}</h3>
        <p className="muted small">{p.summary}</p>
        <span className="accent" style={{ fontWeight: 700, fontSize: 14 }}>View case study →</span>
      </div>
    </Link>
  );
}
