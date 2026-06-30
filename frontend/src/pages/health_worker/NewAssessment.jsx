import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import Header from "../../layouts/Header.jsx";
import { Card, ErrorNote, ClassBadge, Spinner } from "../../components/UI.jsx";
import { ZScoreCard } from "../../components/ZScoreCard.jsx";
import { Sparkles, ArrowRight, UserCircle2, Ruler, ShieldCheck, ListChecks, Syringe, CalendarCheck2, HeartPulse, CheckCircle2 } from "lucide-react";

const BLANK = { case_id: "", first_name: "", last_name: "", age_months: "", sex: "male", weight: "", height: "", muac: "", oedema: false };

const PATHWAY_STEPS = [
  { key: "immediate_action", title: "Immediate action", icon: ShieldCheck },
  { key: "therapeutic_feeding", title: "Therapeutic feeding", icon: Syringe },
  { key: "referral", title: "Referral", icon: ListChecks },
  { key: "followup_guidance", title: "Follow-up", icon: CalendarCheck2 },
];

export default function NewAssessment() {
  const [form, setForm] = useState(BLANK);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fromQueue, setFromQueue] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const pre = location.state?.prefill;
    if (pre) {
      setForm((f) => ({ ...f, ...pre }));
      setFromQueue(true);
    }
  }, [location.state]);

  async function confirmRecovery() {
    setConfirming(true); setError("");
    try {
      await api.patch(`/assessments/${result.assessment_id}/outcome`, { outcome: "recovered" });
      setRecovered(true);
    } catch (err) {
      setError(err.response?.data?.error || "Could not confirm recovery.");
    } finally {
      setConfirming(false);
    }
  }

  async function submit() {
    setError(""); setBusy(true); setResult(null); setRecovered(false);
    try {
      const payload = {
        case_id: form.case_id,
        first_name: form.first_name || null,
        last_name: form.last_name || null,
        age_months: Number(form.age_months),
        sex: form.sex,
        weight: Number(form.weight),
        height: Number(form.height),
        muac: form.muac ? Number(form.muac) : null,
        oedema: form.oedema,
      };
      const { data } = await api.post("/assessments", payload);
      setResult({ ...data, first_name: form.first_name, last_name: form.last_name });
    } catch (err) {
      setError(err.response?.data?.error || "Assessment failed. Check the values and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Header
        title="Nutritional assessment"
        subtitle="Complete the screening for malnutrition. Anthropometric data drives the Z-score calculation."
        right={
          <span className="text-xs font-medium text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-3 py-1.5">
            Reference: WHO Child Growth Standards
          </span>
        }
      />

      {fromQueue && (
        <div className="mb-4 text-sm bg-teal-50 border border-teal-100 text-teal-700 rounded-lg px-3 py-2">
          Assessing a child from the priority queue. Identity pre-filled — enter measurements below.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <UserCircle2 size={18} className="text-teal-700" />
            <p className="font-medium text-teal-800">Child identification</p>
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Case ID</label>
              <input className="field" value={form.case_id} onChange={(e) => set("case_id", e.target.value)} placeholder="2026-NGR-0118" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">First name</label>
                <input className="field" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} placeholder="Amara" />
              </div>
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Last name <span className="text-teal-700/40">optional</span></label>
                <input className="field" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Age (months)</label>
                <input className="field" type="number" value={form.age_months} onChange={(e) => set("age_months", e.target.value)} placeholder="0–59" />
              </div>
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Sex</label>
                <select className="field" value={form.sex} onChange={(e) => set("sex", e.target.value)}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">MUAC (mm) <span className="text-teal-700/40">optional</span></label>
              <input className="field" type="number" value={form.muac} onChange={(e) => set("muac", e.target.value)} placeholder="Mid-upper arm circumference, 60–250" />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Ruler size={18} className="text-teal-700" />
            <p className="font-medium text-teal-800">Anthropometry</p>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Weight (kg)</label>
                <input className="field" type="number" step="0.1" value={form.weight} onChange={(e) => set("weight", e.target.value)} placeholder="0.0" />
              </div>
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Height / length (cm)</label>
                <input className="field" type="number" step="0.1" value={form.height} onChange={(e) => set("height", e.target.value)} placeholder="0.0" />
              </div>
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-2">Bilateral pitting oedema</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => set("oedema", false)}
                  className={`text-sm rounded-lg border px-3 py-2.5 transition ${!form.oedema ? "border-teal-700 bg-teal-50 text-teal-800 font-medium" : "border-teal-100 text-teal-700/60"}`}
                >
                  Absent
                </button>
                <button
                  type="button"
                  onClick={() => set("oedema", true)}
                  className={`text-sm rounded-lg border px-3 py-2.5 transition ${form.oedema ? "border-clay-600 bg-clay-50 text-clay-700 font-medium" : "border-teal-100 text-teal-700/60"}`}
                >
                  Present
                </button>
              </div>
              <p className="text-xs text-teal-700/50 mt-1.5">Oedema present automatically classifies as Severe Acute Malnutrition.</p>
            </div>
          </div>
        </Card>
      </div>

      <ErrorNote message={error} />
      <button className="btn-primary flex items-center gap-2 mb-6" onClick={submit} disabled={busy}>
        {busy ? "Assessing…" : "Assess child"} <ArrowRight size={16} />
      </button>

      {busy && <Spinner label="Computing z-scores and generating care pathway" />}

      {result && (
        <Card>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <p className="text-sm text-teal-700/60">Case ID: {result.case_id}</p>
              <p className="font-display text-2xl text-teal-800">
                {[result.first_name, result.last_name].filter(Boolean).join(" ") || "Result"}
              </p>
            </div>
            <div className="text-right">
              <ClassBadge value={result.classification} />
              {result.classification === "SAM" && (
                <p className="text-xs text-clay-700 mt-1">Immediate intervention required</p>
              )}
            </div>
          </div>

          {result.recovery_suggested && (
            recovered ? (
              <div className="flex items-center gap-3 bg-teal-50 border border-teal-100 rounded-lg px-4 py-3 mb-5">
                <CheckCircle2 size={18} className="text-teal-700 shrink-0" />
                <p className="text-sm text-teal-800">
                  Recovery confirmed — case closed as <span className="font-medium">Recovered</span>.
                </p>
              </div>
            ) : (
              <div className="flex items-start gap-3 bg-teal-50 border border-teal-100 rounded-lg px-4 py-3 mb-5">
                <HeartPulse size={18} className="text-teal-700 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-teal-800">This child appears to have recovered</p>
                  <p className="text-xs text-teal-700/70 mt-0.5">
                    Now classifies Normal after earlier malnutrition. Confirm to close the case as recovered.
                  </p>
                </div>
                <button onClick={confirmRecovery} disabled={confirming} className="btn-primary !py-1.5 !px-3 text-xs shrink-0">
                  {confirming ? "Saving…" : "Confirm recovery"}
                </button>
              </div>
            )
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
            <ZScoreCard label="WHZ" fullName="Weight-for-height" value={result.whz} />
            <ZScoreCard label="HAZ" fullName="Height-for-age" value={result.haz} />
            <ZScoreCard label="WAZ" fullName="Weight-for-age" value={result.waz} />
          </div>

          <div className="bg-teal-800 rounded-xl p-5 text-teal-50">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={16} />
              <span className="font-medium">AI care pathway</span>
            </div>
            <p className="text-xs text-teal-200 mb-4">
              {result.recommendation.source === "LLM" ? "AI-generated · review with clinical judgement" : "Protocol template (fallback)"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PATHWAY_STEPS.map(({ key, title, icon: Icon }, i) => (
                <div key={key} className="bg-teal-700/50 rounded-lg p-3.5">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-800 text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                    <Icon size={14} className="text-teal-100" />
                  </div>
                  <p className="text-xs font-medium mb-1">{title}</p>
                  <p className="text-xs text-teal-100/90 leading-relaxed">{result.recommendation[key]}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-teal-700/50 mt-3 text-center">
            Care pathway is AI-generated where available and must be validated by a clinical professional.
          </p>

          {result.follow_up_date && (
            <p className="text-sm text-teal-700/70 mt-3">Next follow-up: <span className="font-medium">{result.follow_up_date}</span></p>
          )}
        </Card>
      )}
    </div>
  );
}
