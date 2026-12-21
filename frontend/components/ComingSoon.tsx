import Link from "next/link";

/** Shown in place of the parts of the site that are still being moved to the new backend. */
export default function ComingSoon({ title = "Coming soon", home = "/", homeLabel = "Go home" }: { title?: string; home?: string; homeLabel?: string }) {
  return (
    <main className="section center">
      <div className="wrap stack" style={{ alignItems: "center", ["--gap" as string]: "18px" }}>
        <span className="eyebrow">Coming soon</span>
        <h1 className="h1">{title}</h1>
        <p className="lead">We are moving this part of the website to a new, faster system. It will be back shortly.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link href={home} className="btn">{homeLabel}</Link>
          <Link href="/contact" className="btn btn-ghost">Contact us</Link>
        </div>
      </div>
    </main>
  );
}
