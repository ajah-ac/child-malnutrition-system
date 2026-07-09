import { useEffect, useState } from "react";
import api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import Header from "../layouts/Header.jsx";
import { Card, Button, ErrorNote, SuccessNote, Spinner } from "../components/UI.jsx";

const ROLE_LABEL = {
  health_worker: "Clinical Health Worker",
  triage_clerk: "Triage Clerk",
  supervisor: "Supervisor",
  admin: "Administrator",
};

export default function Settings() {
  const { updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState(null);

  // Profile form
  const [profile, setProfile] = useState({ name: "", email: "", phone: "" });
  const [profileErr, setProfileErr] = useState("");
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwErr, setPwErr] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/auth/me");
        setMe(data);
        setProfile({ name: data.name || "", email: data.email || "", phone: data.phone || "" });
      } catch {
        setProfileErr("Could not load your profile.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function saveProfile() {
    setProfileErr(""); setProfileMsg(""); setSavingProfile(true);
    try {
      const { data } = await api.patch("/auth/me", profile);
      setProfileMsg("Profile updated.");
      setMe((m) => ({ ...m, ...data }));
      setProfile({ name: data.name || "", email: data.email || "", phone: data.phone || "" });
      updateUser({ name: data.name });   // keep the sidebar name in sync
    } catch (err) {
      setProfileErr(err.response?.data?.error || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword() {
    setPwErr(""); setPwMsg("");
    if (pw.new_password !== pw.confirm) { setPwErr("New passwords do not match."); return; }
    setSavingPw(true);
    try {
      await api.post("/auth/me/password", {
        current_password: pw.current_password,
        new_password: pw.new_password,
      });
      setPwMsg("Password changed.");
      setPw({ current_password: "", new_password: "", confirm: "" });
    } catch (err) {
      setPwErr(err.response?.data?.error || "Could not change password.");
    } finally {
      setSavingPw(false);
    }
  }

  if (loading) return <Spinner label="Loading your profile" />;

  const isField = me?.role === "health_worker" || me?.role === "triage_clerk";
  const scope = me?.facility_name || (me?.district_name && `${me.district_name} District`);

  return (
    <div>
      <Header title="Settings" subtitle="Manage your personal details" />

      <div className="max-w-xl space-y-6">
        {/* Personal details */}
        <Card>
          <h2 className="font-display text-xl text-teal-800 mb-1">Personal details</h2>
          <p className="text-sm text-teal-700/60 mb-4">
            {ROLE_LABEL[me?.role] || me?.role}{scope ? ` · ${scope}` : ""}
          </p>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Full name</label>
              <input className="field" value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Email</label>
              <input className="field" type="email" value={profile.email}
                onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} />
            </div>
            {isField && (
              <div>
                <label className="text-sm text-teal-700/80 block mb-1">Phone number</label>
                <input className="field" type="tel" value={profile.phone}
                  onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="0788123456" />
                <p className="text-xs text-teal-700/50 mt-1">Used to identify you for USSD field intake.</p>
              </div>
            )}
            <SuccessNote message={profileMsg} />
            <ErrorNote message={profileErr} />
            <Button onClick={saveProfile} disabled={savingProfile || !profile.name || !profile.email}>
              {savingProfile ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </Card>

        {/* Change password */}
        <Card>
          <h2 className="font-display text-xl text-teal-800 mb-4">Change password</h2>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Current password</label>
              <input className="field" type="password" value={pw.current_password}
                onChange={(e) => setPw((p) => ({ ...p, current_password: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">New password</label>
              <input className="field" type="password" value={pw.new_password}
                onChange={(e) => setPw((p) => ({ ...p, new_password: e.target.value }))}
                placeholder="At least 6 characters" />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Confirm new password</label>
              <input className="field" type="password" value={pw.confirm}
                onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
            </div>
            <SuccessNote message={pwMsg} />
            <ErrorNote message={pwErr} />
            <Button onClick={savePassword}
              disabled={savingPw || !pw.current_password || !pw.new_password || !pw.confirm}>
              {savingPw ? "Saving…" : "Change password"}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
