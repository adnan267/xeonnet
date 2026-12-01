import type { Project } from "@/lib/content";

/** Readable text colour (dark or light) for a brand colour. */
function inkFor(hex: string) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#14110b" : "#ffffff";
}

const initials = (s: string) => s.split(/[\s—-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/**
 * A screenshot-style preview of a project, drawn in CSS with the client's brand colour.
 * When real screenshots are added to the project's `images`, the first one is shown inside the frame instead.
 */
export function ProjectPreview({ p, size = "md" }: { p: Project; size?: "md" | "lg" }) {
  const color = p.color || "#F08A24";
  const ink = inkFor(color);
  const name = p.client || p.title;
  const style = { ["--pc" as string]: color, ["--pi" as string]: ink } as React.CSSProperties;
  const isApp = p.kind === "app";
  return (
    <div className={`pv pv-${size} ${isApp ? "pv-app" : ""}`} style={style} aria-hidden="true">
      <div className="pv-bar">
        <i /><i /><i />
        <span className="pv-url">{isApp ? `${name} — ${p.domain || "Desktop app"}` : p.domain || p.url.replace(/^https?:\/\//, "")}</span>
      </div>
      {p.images?.[0] ? (
        <div className="pv-shot"><img src={p.images[0]} alt="" loading="lazy" decoding="async" /></div>
      ) : isApp ? (
        <div className="pv-body pv-appbody">
          <div className="pv-side">
            <b className="pv-logo">{initials(name)}</b>
            {Array.from({ length: 6 }).map((_, i) => <span key={i} className={i === 1 ? "on" : ""} />)}
          </div>
          <div className="pv-main">
            <div className="pv-kpis">{["Sales", "Stock", "Due"].map((k) => <div key={k}><small>{k}</small><b /></div>)}</div>
            <div className="pv-table">{Array.from({ length: 5 }).map((_, i) => <div key={i}><span /><span /><span /></div>)}</div>
          </div>
        </div>
      ) : (
        <div className="pv-body">
          <div className="pv-nav"><b className="pv-logo">{initials(name)}</b><span /><span /><span /><em /></div>
          <div className="pv-hero">
            <strong>{p.headline || p.title}</strong>
            <div className="pv-lines"><span /><span /></div>
            <div className="pv-btns"><em /><span /></div>
          </div>
          <div className="pv-cards"><span /><span /><span /></div>
        </div>
      )}
    </div>
  );
}
