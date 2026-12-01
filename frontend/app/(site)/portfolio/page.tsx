import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/bits";
import { PortfolioGrid } from "@/components/PortfolioGrid";
import { portfolio, portfolioCategories, years } from "@/lib/content";

export const metadata: Metadata = {
  title: "Portfolio — Websites, E-commerce & Software",
  description: "Real projects by Xeon Net: LN PAK, Adee Foods, Redtronix Automation, 360 Consultancy, ZHA Riders, HYXC Interiors, mobile apps and business software.",
  alternates: { canonical: "/portfolio" },
};

export default function Portfolio() {
  const live = portfolio.filter((p) => p.url).length;
  return (
    <>
      <PageHero eyebrow="Portfolio" title={<>Work we&apos;re <span className="accent">proud of</span></>} lead="Websites, online stores and business software we have designed, built and launched for clients in Pakistan, Oman, Saudi Arabia and the UAE.">
        <div className="pf-stats">
          <div><b>{portfolio.length}+</b><span>Projects delivered</span></div>
          <div><b>{live}</b><span>Live websites</span></div>
          <div><b>{portfolio.filter((p) => p.kind === "app").length}</b><span>Apps &amp; software</span></div>
          <div><b>{years}+</b><span>Years in IT</span></div>
        </div>
      </PageHero>
      <section className="section">
        <div className="wrap"><PortfolioGrid projects={portfolio} categories={portfolioCategories} /></div>
      </section>
      <CtaBand title="Your project could be next." />
    </>
  );
}
