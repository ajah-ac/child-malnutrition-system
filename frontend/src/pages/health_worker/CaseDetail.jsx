import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Card, Spinner, ErrorNote } from "../../components/UI.jsx";
import { ZScoreCard } from "../../components/ZScoreCard.jsx";
import { formatDate } from "../../utils/date.js";
import { EXIT_OUTCOMES, isClosed, isOpen, statusLabel, statusBadgeClass } from "../../constants/caseStatus.js";
import { ArrowLeft, Sparkles, ShieldCheck, Syringe, ListChecks, CalendarCheck2, HeartPulse, RotateCcw, History } from "lucide-react";

const PATHWAY_STEPS = [
  { key: "immediate_action", title: "Immediate action", icon: ShieldCheck },
  { key: "therapeutic_feeding", title: "Therapeutic feeding", icon: Syringe },
  { key: "referral", title: "Referral", icon: ListChecks },
  { key: "followup_guidance", title: "Follow-up", icon: CalendarCheck2 },
];

export default function CaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [c, setC] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const { data } = await api.get(`/assessments/${id}`);
      setC(data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load case.");
    }
  }
  useEffect(() => { load(); }, [id]);

  async function setOutcome(outcome) {
    setBusy(true); setError("");
    try {
      const { data } = await api.patch(`/assessments/${id}/outcome`, { outcome });
      // The returned status is the case's current state — reflect it directly.
      setC((prev) => ({ ...prev, case_status: data.case_status, recovery_suggested: false }));
    } catch (err) {
      setError(err.response?.data?.error || "Could not update the case outcome.");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div><BackBtn nav={navigate} /><ErrorNote message={error} /></div>;
  if (!c) return <div><BackBtn nav={navigate} /><Spinner label="Loading case" /></div>;

  const fullName = [c.first_name, c.last_name].filter(Boolean).join(" ");
  const isHealthWorker = user.role === "health_worker";
  const SEVERITY_NOTE = {
    SAM: "Immediate intervention required",
    MAM: "Enrol in supplementary feeding",
    Mild: "Monitor and counsel",
    Normal: "No action required",
    Overweight: "Counsel on feeding practices",
  };

  return (
    <div>
      <BackBtn nav={navigate} />

      <Card className="mb-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-xs text-teal-700/60">CASE ID: {c.case_id}</p>
            <h1 className="font-display text-2xl text-teal-800">{fullName || "Unnamed case"}</h1>
            <p className="text-teal-700/70 text-sm mt-0.5">Age: {c.age_months} months · Sex: {c.sex === "male" ? "Male" : "Female"}</p>
          </div>
          <div className="bg-clay-50 border border-clay-100 rounded-lg px-4 py-2 text-right">
            <p className="text-xs text-clay-600 uppercase tracking-wide">Classification</p>
            <p className="font-display text-2xl text-clay-700 leading-tight">{c.classification}</p>
            <p className="text-xs text-clay-600">{SEVERITY_NOTE[c.classification]}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <ZScoreCard label="WHZ" fullName="Weight-for-height" value={c.whz} />
        <ZScoreCard label="HAZ" fullName="Height-for-age" value={c.haz} />
        <ZScoreCard label="WAZ" fullName="Weight-for-age" value={c.waz} />
      </div>

      <Card className="mb-4">
        <p className="text-sm font-medium text-teal-800 mb-3">Measurements</p>
        <div className="grid grid-cols-3 gap-3">
          {[["Weight", `${c.weight} kg`], ["Height", `${c.height} cm`], ["MUAC", c.muac ? `${c.muac} mm` : "—"]].map(([k,v])=>(
            <div key={k} className="bg-sand rounded-lg p-3">
              <p className="text-xs text-teal-700/60">{k}</p>
              <p className="text-lg font-semibold text-teal-800">{v}</p>
            </div>
          ))}
        </div>
        {!!c.oedema && <p className="text-sm text-clay-700 mt-3">Bilateral pitting oedema present</p>}
      </Card>

      {c.immediate_action && (
        <div className="bg-teal-800 rounded-xl p-5 text-teal-50 mb-4">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles size={16} />
            <span className="font-medium">AI care pathway</span>
          </div>
          <p className="text-xs text-teal-200 mb-4">
            {c.source === "LLM" ? "AI-generated · review with clinical judgement" : "Protocol template (fallback)"}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PATHWAY_STEPS.map(({ key, title, icon: Icon }, i) => (
              <div key={key} className="bg-teal-700/50 rounded-lg p-3.5">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-800 text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                  <Icon size={14} className="text-teal-100" />
                </div>
                <p className="text-xs font-medium mb-1">{title}</p>
                <p className="text-xs text-teal-100/90 leading-relaxed">{c[key]}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-4">
        <button
          onClick={() => navigate(`/children/${encodeURIComponent(c.case_id)}/history`)}
          className="btn-secondary flex items-center gap-2"
        >
          <History size={16} /> View child history
        </button>
      </div>

      <Card>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div><p className="text-xs text-teal-700/60">Assessed</p><p className="text-teal-800">{new Date(c.assessed_at).toLocaleDateString()}</p></div>
          <div><p className="text-xs text-teal-700/60">Follow-up</p><p className="text-teal-800">{formatDate(c.follow_up_date)}</p></div>
          <div>
            <p className="text-xs text-teal-700/60">Status</p>
            <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-xs font-medium ${statusBadgeClass(c.case_status)}`}>
              {statusLabel(c.case_status)}
            </span>
          </div>
        </div>

        {isHealthWorker && (
          <div className="border-t border-teal-50 mt-4 pt-4">
            {c.recovery_suggested && isOpen(c.case_status) && (
              <div className="flex items-start gap-3 bg-teal-50 border border-teal-100 rounded-lg px-4 py-3 mb-3">
                <HeartPulse size={18} className="text-teal-700 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-teal-800">This child appears to have recovered</p>
                  <p className="text-xs text-teal-700/70 mt-0.5">
                    Now classifies Normal after earlier malnutrition. Confirm to close the case as recovered.
                  </p>
                </div>
                <button onClick={() => setOutcome("recovered")} disabled={busy} className="btn-primary !py-1.5 !px-3 text-xs shrink-0">
                  Confirm recovery
                </button>
              </div>
            )}

            {isClosed(c.case_status) ? (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-sm text-teal-700/70">
                  Case closed as <span className="font-medium text-teal-800">{statusLabel(c.case_status)}</span>.
                </p>
                <button onClick={() => setOutcome("in_treatment")} disabled={busy} className="btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5">
                  <RotateCcw size={13} /> Reopen case
                </button>
              </div>
            ) : (
              <div>
                <p className="text-xs text-teal-700/60 mb-2">Record case outcome</p>
                <div className="flex flex-wrap gap-2">
                  {EXIT_OUTCOMES.map((o) => (
                    <button key={o.value} onClick={() => setOutcome(o.value)} disabled={busy}
                      className="btn-secondary !py-1.5 !px-3 text-xs">
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

function BackBtn({ nav }) {
  return (
    <button onClick={() => nav(-1)} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-900 mb-4">
      <ArrowLeft size={16} /> Back
    </button>
  );
}

