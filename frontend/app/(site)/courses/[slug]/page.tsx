import "../../../learn.css";
import type { Metadata } from "next";
import type { CourseDetail } from "@/components/learn/shared";
import { publicGet, SITE } from "@/lib/serverApi";
import CourseClient from "./CourseClient";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await publicGet<CourseDetail>(`public/courses/${slug}`);
  if (!c) return { title: "Course" };
  const description = `${c.summary} Free online course with ${c.lessons} lessons and a free final test. Certificate ${Number(c.certificate_fee) > 0 ? `Rs ${Number(c.certificate_fee).toLocaleString("en-PK")}` : "free"} after you pass.`;
  return {
    title: `${c.title}: Free Online Course`,
    description,
    alternates: { canonical: `/courses/${slug}` },
    openGraph: { title: c.title, description, url: `${SITE}/courses/${slug}`, images: c.image_url ? [{ url: c.image_url }] : undefined, type: "website" },
  };
}

export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const c = await publicGet<CourseDetail>(`public/courses/${slug}`);
  const ld = c && {
    "@context": "https://schema.org", "@type": "Course", name: c.title, description: c.summary || c.description,
    url: `${SITE}/courses/${slug}`, image: c.image_url || undefined, inLanguage: "en", educationalLevel: c.level, isAccessibleForFree: true,
    provider: { "@type": "Organization", name: "Xeon Net", sameAs: SITE },
    offers: { "@type": "Offer", category: "Free", price: 0, priceCurrency: "PKR" },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: c.minutes ? `PT${c.minutes}M` : undefined },
  };
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <CourseClient slug={slug} />
    </>
  );
}
