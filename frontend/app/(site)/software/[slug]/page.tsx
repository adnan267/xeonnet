import { Download, MessageCircle, ShieldAlert, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { CtaBand } from "@/components/bits";
import { company } from "@/lib/content";
import { getSoftware, software } from "@/lib/software";

const SITE = "https://xeonnet.site";

export function generateStaticParams() {
  return software.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = getSoftware((await params).slug);
  if (!s) return {};
  return {
    title: `${s.name}: ${s.tagline}`,
    description: s.summary,
    alternates: { canonical: `/software/${s.slug}` },
    openGraph: { title: s.name, description: s.summary, images: [{ url: s.screens[0].src }] },
  };
}

export default async function SoftwarePage({ params }: { params: Promise<{ slug: string }> }) {
  const s = getSoftware((await params).slug);
  if (!s) notFound();
  const r = s.release;
  const wa = `https://wa.me/${company.whatsapp}?text=${encodeURIComponent(`Hello Xeon Net, I want a license key for ${s.name}.`)}`;
  const date = new Date(r.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const ld = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: s.name, description: s.summary,
    applicationCategory: "BusinessApplication", operatingSystem: s.platform, softwareVersion: r.version,
    downloadUrl: r.file.startsWith("http") ? r.file : `${SITE}${r.file}`, fileSize: `${r.sizeMb} MB`, screenshot: s.screens.map((x) => `${SITE}${x.src}`),
    publisher: { "@type": "Organization", name: company.name, url: SITE },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <section className="sw-hero">
        <div className="wrap sw-hero-grid">
          <div className="stack" style={{ ["--gap" as string]: "20px" }}>
            <nav className="muted small"><Link href="/software" className="link">Software</Link> / {s.name}</nav>
            <h1 className="h1">{s.name}</h1>
            <p className="lead">{s.tagline}. {s.summary}</p>
            <div className="row">
              {s.storeUrl && <a className="btn" href={s.storeUrl} target="_blank" rel="noopener noreferrer"><Store /> Get it from Microsoft Store</a>}
              <a className={s.storeUrl ? "btn btn-ghost" : "btn"} href={r.file} download><Download /> Direct installer</a>
              <a className="btn btn-ghost" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle /> Get a license key</a>
            </div>
            <p className="muted small">Version {r.version} · {r.sizeMb} MB · {s.platform} · Free demo available</p>
            {s.storeUrl && <p className="muted small">The Microsoft Store version updates itself and shows no Windows warning. Use the direct installer only if the Store is not available on your PC.</p>}
          </div>
          <figure className="sw-window">
            <div className="sw-window-bar" aria-hidden="true"><i /><i /><i /><span>{s.name}</span></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.screens[0].src} alt={s.screens[0].alt} width={1600} height={937} />
          </figure>
        </div>
      </section>

      <section className="section">
        <div className="wrap stack" style={{ ["--gap" as string]: "32px" }}>
          <div className="sec-head"><h2>Everything a shop counter needs</h2><p className="muted">Made with Smokify, our first client, around how a real shop counter works.</p></div>
          <div className="sw-features">
            {s.features.map((f) => <div key={f.title} className="sw-feature"><h3>{f.title}</h3><p className="muted">{f.text}</p></div>)}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap stack" style={{ ["--gap" as string]: "28px" }}>
          <div className="sec-head"><h2>See the screens</h2></div>
          <div className="sw-shots">
            {s.screens.slice(1).map((x) => (
              <figure key={x.src} className="sw-shot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.src} alt={x.alt} loading="lazy" width={1600} height={937} />
                <figcaption>{x.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap hero-grid" style={{ alignItems: "start" }}>
          <div className="stack" style={{ ["--gap" as string]: "20px" }}>
            <h2 className="h2">Start in four steps</h2>
            <ol className="sw-steps">{s.steps.map((x) => <li key={x.title}><b>{x.title}</b><span className="muted">{x.text}</span></li>)}</ol>
          </div>
          <div className="stack" style={{ ["--gap" as string]: "20px" }}>
            <h2 className="h2">Plans</h2>
            <div className="sw-plans">{s.plans.map((p) => <div key={p.name} className="card card-pad"><b>{p.name}</b><p className="muted small">{p.text}</p></div>)}</div>
            <p className="muted small">Prices depend on the number of computers. Pay by bank transfer, JazzCash or Easypaisa. Card payment is coming soon.</p>
            <div className="row"><a className="btn btn-sm" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle /> Ask for prices on WhatsApp</a><Link className="btn btn-ghost btn-sm" href="/contact">Contact us</Link></div>
          </div>
        </div>
      </section>

      <section className="section section-alt" id="download">
        <div className="wrap hero-grid" style={{ alignItems: "start" }}>
          <div className="card card-pad stack" style={{ ["--gap" as string]: "14px" }}>
            <h2 className="h3">Download {s.name} {r.version}</h2>
            <dl className="sw-dl">
              <dt>Released</dt><dd>{date}</dd>
              <dt>File</dt><dd>XeonNet-POS-Setup-{r.version}.exe ({r.sizeMb} MB)</dd>
              <dt>Works on</dt><dd>{s.platform}</dd>
              {r.sha256 && <><dt>SHA-256</dt><dd className="mono">{r.sha256}</dd></>}
            </dl>
            <div><a className={s.storeUrl ? "btn btn-ghost" : "btn"} href={r.file} download><Download /> Download direct installer</a></div>
            {!r.signed && (
              <p className="sw-note"><ShieldAlert size={18} /> <span>The installer is not code-signed yet, so Windows may show "Windows protected your PC". Click <b>More info</b>, then <b>Run anyway</b>.</span></p>
            )}
            {s.storeUrl && <div><a className="btn" href={s.storeUrl} target="_blank" rel="noopener noreferrer"><Store /> Get it from Microsoft Store</a></div>}
            <div>
              <b className="small">New in {r.version}</b>
              <ul className="sw-notes">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          </div>
          <div className="stack" style={{ ["--gap" as string]: "14px" }}>
            <h2 className="h3">System requirements</h2>
            <dl className="sw-dl">{s.requirements.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap" style={{ maxWidth: 860 }}>
          <h2 className="h2" style={{ marginBottom: 12 }}>Questions</h2>
          <div className="faq">{s.faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
          <p className="muted small" style={{ marginTop: 20 }}>See how we handle data in our <Link className="link" href="/privacy">privacy policy</Link>.</p>
        </div>
      </section>

      <CtaBand title={`Try ${s.name} in your shop.`} text="Call or WhatsApp 0300 6666 190 for a free demo and setup help." />
    </>
  );
}
