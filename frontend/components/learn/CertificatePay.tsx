"use client";
import { Award, Clock, ImageUp, Send } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { company } from "@/lib/content";
import { fdatetime } from "@/lib/format";
import { rs } from "./shared";
import type { StudentCourse } from "./types";

/** Shrinks a screenshot so it uploads quickly (max 1400 px, JPEG). */
function readProof(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src); resolve(cv.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => reject(new Error("That file is not an image. Choose a JPG or PNG screenshot."));
    img.src = URL.createObjectURL(file);
  });
}

const METHODS = [["jazzcash", "JazzCash"], ["easypaisa", "Easypaisa"], ["bank", "Bank transfer"]] as const;

/** Certificate fee: shown after the student passes. */
export default function CertificatePay({ data, reload }: { data: StudentCourse; reload: () => void }) {
  const e = data.enrollment;
  const [f, setF] = useState({ method: "jazzcash", reference: "", payer_name: "", proof: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const certPays = data.payments.filter((p) => p.kind === "certificate");
  const pending = certPays.find((p) => p.status === "pending");
  const lastRejected = certPays.find((p) => p.status === "rejected");

  async function send(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true); setErr("");
    try { await api(`learn/courses/${e.id}/pay`, { body: f }); reload(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }

  if (pending || e.status === "review") {
    return (
      <div className="lx-card-step hl">
        <div className="row" style={{ ["--gap" as string]: "10px" }}><Clock size={20} className="accent" /><h3>We are checking your payment</h3></div>
        {pending && <p>{pending.method_label}, {rs(pending.amount)}{pending.reference ? `, transaction ID ${pending.reference}` : ""}, sent {fdatetime(pending.created_at)}.</p>}
        <p>Your certificate is issued as soon as the payment is confirmed. We will email you and it will appear under Certificates.</p>
      </div>
    );
  }

  const info = data.payment;
  return (
    <section className="lx-pay" aria-labelledby="pay-title">
      <div>
        <Award size={28} className="accent" />
        <h3 id="pay-title">Get your certificate</h3>
        <span className="lx-pay-amt">{rs(e.fee)}</span>
        <p className="muted small">One payment. Your certificate is issued in your name after we confirm it.</p>
        <ol>
          <li>Send {rs(e.fee)} to one of the accounts below.</li>
          <li>Write the transaction ID, or add a screenshot.</li>
          <li>Press Send payment details.</li>
        </ol>
        {info.instructions && <p className="small" style={{ whiteSpace: "pre-line" }}>{info.instructions}</p>}
        {info.bank.length > 0 && <dl>{info.bank.map((b) => <div key={b.label}><dt>{b.label}</dt><dd>{b.value}</dd></div>)}</dl>}
        {!info.instructions && !info.bank.length && <p className="small">Message us on WhatsApp at {company.phone} for the account details.</p>}
      </div>
      <form onSubmit={send}>
        {lastRejected && <p className="alert alert-err">Your last payment could not be confirmed: {lastRejected.staff_note}</p>}
        <div className="field">Paid by
          <div className="lx-methods" role="group" aria-label="Payment method">
            {METHODS.map(([k, v]) => <button type="button" key={k} aria-pressed={f.method === k} onClick={() => setF({ ...f, method: k })}>{v}</button>)}
          </div>
        </div>
        <label className="field">Transaction ID<input value={f.reference} onChange={(x) => setF({ ...f, reference: x.target.value })} placeholder="e.g. 017245698123" /></label>
        <label className="field">Name on the account <small>(optional)</small><input value={f.payer_name} onChange={(x) => setF({ ...f, payer_name: x.target.value })} /></label>
        <label className="lx-drop">
          <input type="file" accept="image/*" onChange={async (x) => { const file = x.target.files?.[0]; if (file) try { setF({ ...f, proof: await readProof(file) }); } catch (y) { setErr((y as Error).message); } }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.proof ? <img src={f.proof} alt="Payment screenshot" /> : <ImageUp size={26} />}
          <span>{f.proof ? "Screenshot added. Tap to change it." : "Add a screenshot of the payment (optional if you wrote the ID)"}</span>
        </label>
        {err && <p className="note err">{err}</p>}
        <div><button className="btn" disabled={busy || (!f.reference.trim() && !f.proof)}><Send /> {busy ? "Sending…" : "Send payment details"}</button></div>
      </form>
    </section>
  );
}
