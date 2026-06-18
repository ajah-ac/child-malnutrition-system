import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import api from "../../api/client.js";
import { Card, ErrorNote, ClassBadge, Spinner } from "../../components/UI.jsx";
import { Sparkles, ArrowRight } from "lucide-react";

const BLANK = { case_id: "", age_months: "", sex: "male", weight: "", height: "", muac: "", oedema: false };

export default function NewAssessment() {
  const [form, setForm] = useState(BLANK);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fromQueue, setFromQueue] = useState(false);
  const location = useLocation();

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // If arriving from the priority queue, pre-fill the child's identity
  useEffect(() => {
    const pre = location.state?.prefill;
    if (pre) {
      setForm((f) => ({ ...f, ...pre }));
      setFromQueue(true);
    }
  }, [location.state]);

  async function submit() {
    setError(""); setBusy(true); setResult(null);
    try {
      const payload = {
        case_id: form.case_id,
        age_months: Number(form.age_months),
        sex: form.sex,
        weight: Number(form.weight),
        height: Number(form.height),
        muac: form.muac ? Number(form.muac) : null,
        oedema: form.oedema,
      };
      const { data } = await api.post("/assessments", payload);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.error || "Assessment failed. Check the values and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-3xl text-teal-800 mb-1">New assessment</h1>
      <p className="text-teal-700/60 mb-6">Enter the child's measurements to classify and get a care pathway.</p>
      {fromQueue && (
        <div className="mb-4 text-sm bg-teal-50 border border-teal-100 text-teal-700 rounded-lg px-3 py-2">
          Assessing a child from the priority queue. Identity pre-filled — enter measurements below.
        </div>
      )}

      <Card className="mb-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-sm text-teal-700/80 block mb-1">Case ID</label>
            <input className="field" value={form.case_id} onChange={(e) => set("case_id", e.target.value)} placeholder="2026-NGR-0118" />
          </div>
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
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Weight (kg)</label>
            <input className="field" type="number" step="0.1" value={form.weight} onChange={(e) => set("weight", e.target.value)} placeholder="1.0–50.0" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Height / length (cm)</label>
            <input className="field" type="number" step="0.1" value={form.height} onChange={(e) => set("height", e.target.value)} placeholder="30–130" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">MUAC (mm) <span className="text-teal-700/40">optional</span></label>
            <input className="field" type="number" value={form.muac} onChange={(e) => set("muac", e.target.value)} placeholder="60–250" />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-teal-700/80">
              <input type="checkbox" checked={form.oedema} onChange={(e) => set("oedema", e.target.checked)} />
              Bilateral pitting oedema
            </label>
          </div>
        </div>
        <ErrorNote message={error} />
        <button className="btn-primary mt-4 flex items-center gap-2" onClick={submit} disabled={busy}>
          {busy ? "Assessing…" : "Assess child"} <ArrowRight size={16} />
        </button>
      </Card>

      {busy && <Spinner label="Computing z-scores and generating care pathway" />}

      {result && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-teal-700/60">Case {result.case_id}</p>
              <p className="font-display text-xl text-teal-800">Result</p>
            </div>
            <ClassBadge value={result.classification} />
          </div>

          <div className="grid grid-cols-3 gap-3 mb-5">
            {[["WHZ", result.whz], ["HAZ", result.haz], ["WAZ", result.waz]].map(([k, v]) => (
              <div key={k} className="bg-sand rounded-lg p-3">
                <p className="text-xs text-teal-700/60">{k}</p>
                <p className="text-xl font-semibold text-teal-800">{v}</p>
              </div>
            ))}
          </div>

          <div className="bg-teal-50 border border-teal-100 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-teal-700" />
              <span className="text-sm font-medium text-teal-800">Care pathway</span>
              <span className="text-xs text-teal-700/60 bg-white px-2 py-0.5 rounded">
                {result.recommendation.source === "LLM" ? "AI-generated · review with clinical judgement" : "Protocol template"}
              </span>
            </div>
            <div className="space-y-2.5 text-sm text-teal-900">
              <p><span className="font-medium">Immediate action.</span> {result.recommendation.immediate_action}</p>
              <p><span className="font-medium">Therapeutic feeding.</span> {result.recommendation.therapeutic_feeding}</p>
              <p><span className="font-medium">Referral.</span> {result.recommendation.referral}</p>
              <p><span className="font-medium">Follow-up.</span> {result.recommendation.followup_guidance}</p>
            </div>
          </div>
          {result.follow_up_date && (
            <p className="text-sm text-teal-700/70 mt-3">Next follow-up: <span className="font-medium">{result.follow_up_date}</span></p>
          )}
        </Card>
      )}
    </div>
  );
}
