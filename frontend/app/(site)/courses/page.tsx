import "../../learn.css";
import type { Metadata } from "next";
import { company } from "@/lib/content";
import CoursesClient from "./CoursesClient";

export const metadata: Metadata = {
  title: "Free Online Courses with Certificate",
  description: `Free online IT and digital skills courses from ${company.name}: video lessons, guides and a free final test. Pass and get a certificate anyone can verify online.`,
  alternates: { canonical: "/courses" },
};

export default function Courses() {
  return <CoursesClient />;
}
