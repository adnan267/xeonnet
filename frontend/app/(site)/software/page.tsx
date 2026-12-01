import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHero } from "@/components/bits";
import { company } from "@/lib/content";
import { software } from "@/lib/software";

export const metadata: Metadata = {
  title: "Software",
  description: `Business software made by ${company.name}: XeonNet POS for shops, with barcode stickers, stock, returns and reports. Download for Windows.`,
  alternates: { canonical: "/software" },
};

export default function SoftwareList() {
  return (
    <>
      <PageHero eyebrow="Our software" title="Software made by Xeon Net"
        lead="Ready-to-use software for shops and businesses, built from the systems we make for our clients. Download, try it with a free trial key, and get support from our team." />
      <section className="section">
        <div className="wrap stack" style={{ ["--gap" as string]: "28px" }}>
          {software.map((s) => (
            <Link key={s.slug} href={`/software/${s.slug}`} className="sw-card card">
              <div className="sw-card-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.screens[0].src} alt={s.screens[0].alt} loading="lazy" />
              </div>
              <div className="stack" style={{ ["--gap" as string]: "12px" }}>
                <span className="muted small">{s.platform} · Version {s.release.version}</span>
                <h2 className="h3">{s.name}</h2>
                <p className="muted">{s.summary}</p>
                <div className="row"><span className="btn btn-sm">See features and download</span></div>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <CtaBand title="Need software made for your business?" text="We also build custom POS, ERP, inventory and accounts systems around how you work." />
    </>
  );
}
