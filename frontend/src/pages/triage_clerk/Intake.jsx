import { useState } from "react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Card, ErrorNote } from "../../components/UI.jsx";
import Header from "../../layouts/Header.jsx";
import { UserPlus, ArrowRight } from "lucide-react";

const BLANK = {
  case_id: "", first_name: "", last_name: "", age_months: "", sex: "male",
  birth_order: "1", birth_interval: "24", mother_educ: "0",
  wealth: "3", urban: "0", diarrhea: "0", fever: "0", region: "1",
  birth_weight: "", size_at_birth: "",
};

// region codes from RDHS v024 (1..5). Labels approximate; adjust to your mapping.
// v024 codes per RDHS 2019-20 (verified against the survey MAP file):
// 1=Kigali, 2=South, 3=West (Ngororero is here), 4=North, 5=East
const REGIONS = [
  ["1", "Kigali City"], ["2", "Southern Province"], ["3", "Western Province"],
  ["4", "Northern Province"], ["5", "Eastern Province"],
];
const EDUC = [["0", "None"], ["1", "Primary"], ["2", "Secondary"], ["3", "Higher"]];
// DHS m18 coding: 1 = very large .. 5 = very small
const BIRTH_SIZE = [
  ["", "Unknown"], ["1", "Very large"], ["2", "Larger than average"],
  ["3", "Average"], ["4", "Smaller than average"], ["5", "Very small"],
];

export default function Intake() {
  const { user } = useAuth();
  const [form, setForm] = useState(BLANK);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setError(""); setBusy(true); setResult(null);
    try {
      const payload = {
        case_id: form.case_id,
        first_name: form.first_name || null,
        last_name: form.last_name || null,
        age_months: Number(form.age_months),
        sex: form.sex,
        birth_order: Number(form.birth_order),
        birth_interval: Number(form.birth_interval),
        mother_educ: Number(form.mother_educ),
        wealth: Number(form.wealth),
        urban: Number(form.urban),
        diarrhea: Number(form.diarrhea),
        fever: Number(form.fever),
        region: Number(form.region),
        birth_weight: form.birth_weight ? Number(form.birth_weight) : null,
        size_at_birth: form.size_at_birth ? Number(form.size_at_birth) : null,
      };
      const { data } = await api.post("/triage/intake", payload);
      setResult(data);
      setForm(BLANK);
    } catch (err) {
      setError(err.response?.data?.error || "Intake failed. Check the values.");
    } finally {
      setBusy(false);
    }
  }

  const RISK_STYLE = {
    high: "bg-clay-100 text-clay-700",
    medium: "bg-amber-100 text-amber-800",
    low: "bg-teal-100 text-teal-700",
  };

  return (
    <div>
      <Header
        title="Intake"
        subtitle={user.facility_name
          ? `${user.facility_name} · Register an arriving child for risk scoring`
          : "Register an arriving child. The risk model scores and prioritises them for screening."}
      />

      <Card className="mb-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-sm text-teal-700/80 block mb-1">Case ID</label>
            <input className="field" value={form.case_id} onChange={(e) => set("case_id", e.target.value)} placeholder="2026-NGR-0119" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">First name</label>
            <input className="field" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} placeholder="Amara" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Last name <span className="text-teal-700/40">optional</span></label>
            <input className="field" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Age (months)</label>
            <input className="field" type="number" value={form.age_months} onChange={(e) => set("age_months", e.target.value)} placeholder="0–59" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Sex</label>
            <select className="field" value={form.sex} onChange={(e) => set("sex", e.target.value)}>
              <option value="male">Male</option><option value="female">Female</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Birth order</label>
            <input className="field" type="number" value={form.birth_order} onChange={(e) => set("birth_order", e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Months since previous birth</label>
            <input className="field" type="number" value={form.birth_interval} onChange={(e) => set("birth_interval", e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Mother's education</label>
            <select className="field" value={form.mother_educ} onChange={(e) => set("mother_educ", e.target.value)}>
              {EDUC.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Wealth quintile (1 poorest – 5 richest)</label>
            <input className="field" type="number" min="1" max="5" value={form.wealth} onChange={(e) => set("wealth", e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Residence</label>
            <select className="field" value={form.urban} onChange={(e) => set("urban", e.target.value)}>
              <option value="0">Rural</option><option value="1">Urban</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Region</label>
            <select className="field" value={form.region} onChange={(e) => set("region", e.target.value)}>
              {REGIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Recent diarrhoea</label>
            <select className="field" value={form.diarrhea} onChange={(e) => set("diarrhea", e.target.value)}>
              <option value="0">No</option><option value="1">Yes</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Recent fever</label>
            <select className="field" value={form.fever} onChange={(e) => set("fever", e.target.value)}>
              <option value="0">No</option><option value="1">Yes</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Birth weight (grams) <span className="text-teal-700/40">from health card, if known</span></label>
            <input className="field" type="number" min="500" max="6000" value={form.birth_weight} onChange={(e) => set("birth_weight", e.target.value)} placeholder="e.g. 3200" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Size at birth <span className="text-teal-700/40">caregiver recall</span></label>
            <select className="field" value={form.size_at_birth} onChange={(e) => set("size_at_birth", e.target.value)}>
              {BIRTH_SIZE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>
        <ErrorNote message={error} />
        <button className="btn-primary mt-4 flex items-center gap-2" onClick={submit} disabled={busy}>
          {busy ? "Scoring…" : "Register & score"} <ArrowRight size={16} />
        </button>
      </Card>

      {result && (
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-teal-700/60">
                Case {result.case_id}
                {[result.first_name, result.last_name].filter(Boolean).join(" ") &&
                  ` · ${[result.first_name, result.last_name].filter(Boolean).join(" ")}`}
              </p>
              <p className="font-display text-xl text-teal-800">Risk assessed</p>
            </div>
            <div className="text-right">
              <span className={`px-2.5 py-1 rounded-md text-sm font-medium ${RISK_STYLE[result.priority_level]}`}>
                {result.priority_level.toUpperCase()} priority
              </span>
              <p className="text-sm text-teal-700/60 mt-1">Risk score {result.risk_score}</p>
            </div>
          </div>
          <p className="text-sm text-teal-700/70 mt-3">Added to the priority queue. The health worker will see this child ordered by risk.</p>
        </Card>
      )}
    </div>
  );
}
