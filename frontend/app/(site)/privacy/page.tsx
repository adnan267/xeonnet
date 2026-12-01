import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/bits";
import { company } from "@/lib/content";

const UPDATED = "1 December 2026";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${company.name} collects, uses and protects personal data on ${company.domain}, in its software and in its mobile apps.`,
  alternates: { canonical: "/privacy" },
};

const SECTIONS: [string, string][] = [
  ["who", "Who we are"],
  ["scope", "What this policy covers"],
  ["collect", "Information we collect"],
  ["software", "Our software and apps"],
  ["use", "How we use information"],
  ["share", "Who we share it with"],
  ["cookies", "Cookies and local storage"],
  ["keep", "How long we keep it"],
  ["security", "How we protect it"],
  ["rights", "Your choices and rights"],
  ["children", "Children"],
  ["changes", "Changes to this policy"],
  ["contact", "Contact us"],
];

export default function Privacy() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Privacy Policy"
        lead={`How ${company.name} collects, uses and protects your information on our website, in our software and in our apps.`} />
      <section className="section-sm">
        <div className="wrap legal">
          <nav className="legal-toc" aria-label="On this page">
            <b>On this page</b>
            <ol>{SECTIONS.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ol>
          </nav>

          <article className="legal-body">
            <p className="legal-date">Last updated: {UPDATED}</p>

            <h2 id="who">1. Who we are</h2>
            <p>{company.name} (&quot;we&quot;, &quot;us&quot;) is an IT services and software company based in Faisalabad, Pakistan, in business since {company.founded}. We run the website <b>{company.domain}</b> and make software and apps for Windows, the web, Android and iPhone. We are responsible for the personal information described in this policy.</p>
            <p>Address: {company.address}. Email: <a href={`mailto:${company.email}`}>{company.email}</a>. Phone / WhatsApp: {company.phone}.</p>

            <h2 id="scope">2. What this policy covers</h2>
            <p>This policy applies to:</p>
            <ul>
              <li>our website {company.domain}, including the client portal, staff panel, online courses, remote jobs and certificate verification;</li>
              <li>software and apps published by {company.name}, including apps in the Microsoft Store, Google Play and the Apple App Store (together, &quot;our software&quot;);</li>
              <li>messages you send us by email, phone, WhatsApp or our forms.</li>
            </ul>
            <p>Some of our software is made for a business (for example a point-of-sale, distribution or rent-a-car system). When a business uses our software to keep records about its own customers, that business decides what it stores and is responsible for that data. We only handle it on the business&apos;s instructions, for example to give support or keep backups.</p>

            <h2 id="collect">3. Information we collect</h2>
            <h3>Information you give us</h3>
            <ul>
              <li><b>Contact and quote requests:</b> your name, email, phone number, company and the details of your project.</li>
              <li><b>Accounts:</b> name, email, phone number and a password (stored only as a secure hash, never in plain text). This covers client, student, remote worker and staff accounts.</li>
              <li><b>Clients:</b> business details, proposals, invoices, payments and project updates we share with you.</li>
              <li><b>Students:</b> the courses you join, lessons completed, test answers and scores, and the name printed on your certificate.</li>
              <li><b>Payments:</b> when you pay a fee by JazzCash, Easypaisa or bank transfer, the payment method, amount, transaction ID, the name on the account and any screenshot you upload. We do not collect or store card numbers.</li>
              <li><b>Remote workers:</b> the tasks you submit, coins you earn and, for withdrawals, the account name and number you give us to send the money to.</li>
              <li><b>Newsletter:</b> your email address if you subscribe.</li>
            </ul>
            <h3>Information collected automatically</h3>
            <ul>
              <li><b>Technical data:</b> like most websites, our hosting providers record basic technical data such as IP address, browser, device type and the pages requested, so the service works and stays secure.</li>
              <li><b>Sign-in data:</b> a session cookie that keeps you logged in (see section 7).</li>
            </ul>
            <p>We do not use advertising trackers, and we do not sell your personal information.</p>

            <h2 id="software">4. Our software and apps</h2>
            <ul>
              <li><b>Data you enter</b> in our software (for example records, invoices or settings) is stored on your device or in your own database. It is only sent to our servers when you sign in to an online {company.name} account or turn on a feature that needs the internet, such as sync or backup.</li>
              <li><b>Sign-in:</b> if an app asks you to sign in, it sends your email and password to our server over an encrypted connection and keeps a sign-in token on your device.</li>
              <li><b>Fingerprint / Face ID:</b> if you turn on biometric unlock, your device checks your fingerprint or face. We never receive or store biometric data.</li>
              <li><b>Camera:</b> used only when you choose to scan a certificate QR code. Pictures are not saved or uploaded.</li>
              <li><b>Notifications:</b> if you allow notifications, the app gets a push token from Apple or Google (through Expo) so we can send you alerts such as a new invoice or task. You can turn notifications off in your phone settings.</li>
              <li><b>Offline copy:</b> some apps keep the last data you loaded on your device so you can view it without internet. Signing out removes it.</li>
              <li><b>Licence and updates:</b> software that needs a licence may check its licence key and version with our server. This check does not include your business records.</li>
              <li><b>Error reports:</b> if an app offers to send an error report, it is sent only when you agree, and it contains technical details about the error, not your records.</li>
            </ul>
            <p>Apps from the Microsoft Store, Google Play or the App Store are also subject to the store&apos;s own privacy policy for downloads, purchases and updates.</p>

            <h2 id="use">5. How we use information</h2>
            <ul>
              <li>to provide our services, software and support, and to run your account;</li>
              <li>to answer your messages and send proposals, invoices, receipts and reminders;</li>
              <li>to run courses and tests, check payments and issue certificates that anyone can verify online;</li>
              <li>to pay remote workers and keep a record of tasks and coins;</li>
              <li>to send account messages by email, SMS, WhatsApp or app notification;</li>
              <li>to send our newsletter, only if you subscribed;</li>
              <li>to keep our services secure, stop fraud and fix problems;</li>
              <li>to meet legal and accounting duties.</li>
            </ul>
            <p><b>Certificate checks:</b> when you receive a {company.name} certificate, anyone who enters its number or scans its QR code at {company.domain}/verify can see the holder&apos;s name, the course or programme, the dates and the issue date. This is how employers confirm a certificate is real.</p>

            <h2 id="share">6. Who we share it with</h2>
            <p>We share personal information only with service providers who help us run our services, and only what they need:</p>
            <ul>
              <li><b>Hosting and database:</b> Vercel (website and servers) and Supabase (database).</li>
              <li><b>Email and SMS:</b> Resend (email) and Twilio or a local SMS provider (text messages).</li>
              <li><b>App notifications:</b> Expo, Apple and Google.</li>
              <li><b>Payments:</b> your bank or mobile wallet (JazzCash, Easypaisa) when you send or receive money.</li>
            </ul>
            <p>We may also share information if the law requires it, to protect our rights or users&apos; safety, or as part of a sale or merger of our business. Some of these providers store data on servers outside Pakistan. We choose providers that protect data with industry-standard security.</p>

            <h2 id="cookies">7. Cookies and local storage</h2>
            <ul>
              <li><b>Session and security cookies</b> keep you signed in (for up to 14 days) and protect forms from misuse. The website cannot work without them.</li>
              <li><b>Local storage</b> remembers your dark or light theme and where you stopped in a course, on your own device only.</li>
            </ul>
            <p>We do not use advertising cookies. Some pages show videos from YouTube or Vimeo, which may set their own cookies when you play a video.</p>

            <h2 id="keep">8. How long we keep it</h2>
            <ul>
              <li>Account information: while your account is open, and deleted or anonymised after you ask us to close it, unless we must keep it.</li>
              <li>Invoices, payments and accounting records: as long as tax and accounting law requires.</li>
              <li>Certificates: kept so they can still be verified in future. You can ask us to remove one from public verification.</li>
              <li>Messages and quote requests: as long as needed to answer and follow up, then deleted.</li>
            </ul>

            <h2 id="security">9. How we protect it</h2>
            <p>Our website and apps use encrypted connections (HTTPS). Passwords are stored only as secure hashes. Staff accounts are limited to the parts each role needs. No system is perfectly secure, so please use a strong password and keep it private. If we learn of a breach that affects you, we will tell you.</p>

            <h2 id="rights">10. Your choices and rights</h2>
            <p>You can ask us to:</p>
            <ul>
              <li>show you the personal information we hold about you;</li>
              <li>correct it if it is wrong;</li>
              <li>delete your account and personal information, unless we must keep it by law;</li>
              <li>stop sending you the newsletter or marketing messages.</li>
            </ul>
            <p>Email <a href={`mailto:${company.email}`}>{company.email}</a> from the email on your account. We reply within 30 days. You can also update your name, phone and password yourself in your profile.</p>

            <h2 id="children">11. Children</h2>
            <p>Our services are not meant for children under 13, and we do not knowingly collect their information. Students under 18 should use our courses with a parent&apos;s or guardian&apos;s permission. If you believe a child under 13 has given us information, contact us and we will delete it.</p>

            <h2 id="changes">12. Changes to this policy</h2>
            <p>We may update this policy when our services change. We will change the &quot;Last updated&quot; date above, and for important changes we will tell account holders by email or in the app.</p>

            <h2 id="contact">13. Contact us</h2>
            <p>For any question about privacy or your data:</p>
            <p>
              <b>{company.name}</b><br />
              {company.address}<br />
              Email: <a href={`mailto:${company.email}`}>{company.email}</a><br />
              Phone / WhatsApp: <a href={`tel:${company.phone_raw}`}>{company.phone}</a>
            </p>
            <p className="muted small">See also: <Link href="/contact">Contact page</Link>.</p>
          </article>
        </div>
      </section>
    </>
  );
}
