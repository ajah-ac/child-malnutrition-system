import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Card, SkeletonTable, EmptyState, ErrorNote, SuccessNote } from "../../components/UI.jsx";
import { UserPlus, RefreshCw, Pencil, X, Check } from "lucide-react";

const ROLE_LABEL = { health_worker: "Health Worker", triage_clerk: "Triage Clerk", supervisor: "Supervisor", admin: "Admin" };
const STATUS_STYLE = { active: "text-teal-700", pending: "text-amber-700", deactivated: "text-clay-700", rejected: "text-clay-700" };

export default function Users() {
  const [users, setUsers] = useState(null);
  const [districts, setDistricts] = useState([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "supervisor", district_id: "" });
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function load() {
    setError("");
    try {
      const [u, d] = await Promise.all([api.get("/admin/users"), api.get("/admin/districts")]);
      setUsers(u.data); setDistricts(d.data);
      if (d.data[0] && !form.district_id) set("district_id", String(d.data[0].id));
    } catch (err) { setError(err.response?.data?.error || "Failed to load."); setUsers([]); }
  }
  useEffect(() => { load(); }, []);

  async function createUser() {
    setError(""); setMsg("");
    try {
      const payload = { ...form, district_id: form.role === "supervisor" ? Number(form.district_id) : null };
      await api.post("/admin/users", payload);
      setMsg(`Created ${form.name}.`);
      setForm({ name: "", email: "", password: "", role: "supervisor", district_id: districts[0] ? String(districts[0].id) : "" });
      setShowForm(false); load();
    } catch (err) { setError(err.response?.data?.error || "Failed to create user."); }
  }

  async function toggleStatus(u) {
    const next = u.status === "active" ? "deactivated" : "active";
    try { await api.patch(`/admin/users/${u.id}/status`, { status: next }); load(); }
    catch (err) { setError(err.response?.data?.error || "Failed to update."); }
  }

  function startEdit(u) {
    setEditId(u.id);
    setEditForm({ name: u.name, email: u.email, role: u.role,
      district_id: u.district_id ?? "", facility_id: u.facility_id ?? "" });
  }
  async function saveEdit(id) {
    setError(""); setMsg("");
    try {
      await api.patch(`/admin/users/${id}`, {
        ...editForm,
        district_id: editForm.district_id || null,
        facility_id: editForm.facility_id || null,
      });
      setMsg("User updated."); setEditId(null); load();
    } catch (err) { setError(err.response?.data?.error || "Failed to update user."); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="font-display text-3xl text-teal-800">Users</h1>
        <div className="flex gap-3">
          <button onClick={load} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-800"><RefreshCw size={15}/> Refresh</button>
          <button onClick={() => setShowForm((s)=>!s)} className="flex items-center gap-2 text-sm btn-primary !py-1.5 !px-3"><UserPlus size={15}/> New supervisor/admin</button>
        </div>
      </div>
      <p className="text-teal-700/60 mb-6">All accounts. Edit details, or deactivate an account (records are always preserved).</p>

      <ErrorNote message={error} /> <SuccessNote message={msg} />

      {showForm && (
        <Card className="mb-6">
          <p className="font-medium text-teal-800 mb-3">Create supervisor or admin</p>
          <div className="grid grid-cols-2 gap-3">
            <input className="field" placeholder="Full name" value={form.name} onChange={(e)=>set("name",e.target.value)} />
            <input className="field" placeholder="Email" value={form.email} onChange={(e)=>set("email",e.target.value)} />
            <input className="field" type="password" placeholder="Temporary password" value={form.password} onChange={(e)=>set("password",e.target.value)} />
            <select className="field" value={form.role} onChange={(e)=>set("role",e.target.value)}>
              <option value="supervisor">Supervisor</option><option value="admin">Admin</option>
            </select>
            {form.role === "supervisor" && (
              <select className="field col-span-2" value={form.district_id} onChange={(e)=>set("district_id",e.target.value)}>
                {districts.map((d)=> <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            )}
          </div>
          <button className="btn-primary mt-3" onClick={createUser}>Create account</button>
        </Card>
      )}

      {users === null && <SkeletonTable rows={6} cols={5} />}
      {users && users.length === 0 && <EmptyState title="No users" />}
      {users && users.length > 0 && (
        <Card className="p-0 overflow-x-auto">
          <div className="min-w-[640px]">
          <div className="grid grid-cols-[1.3fr_1.6fr_1fr_1fr_1fr] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Name</span><span>Email</span><span>Role</span><span>Scope</span><span className="text-right">Status / Edit</span>
          </div>
          {users.map((u)=> editId === u.id ? (
            <div key={u.id} className="grid grid-cols-[1.3fr_1.6fr_1fr_1fr_1fr] gap-2 px-5 py-3 border-t border-teal-50 text-sm items-center bg-teal-50/40">
              <input className="field !py-1" value={editForm.name} onChange={(e)=>setEditForm((f)=>({...f,name:e.target.value}))} />
              <input className="field !py-1" value={editForm.email} onChange={(e)=>setEditForm((f)=>({...f,email:e.target.value}))} />
              <select className="field !py-1" value={editForm.role} onChange={(e)=>setEditForm((f)=>({...f,role:e.target.value}))}>
                {Object.keys(ROLE_LABEL).map((r)=> <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
              <select className="field !py-1" value={editForm.district_id} onChange={(e)=>setEditForm((f)=>({...f,district_id:e.target.value}))}>
                <option value="">—</option>
                {districts.map((d)=> <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <span className="text-right flex items-center justify-end gap-2">
                <button onClick={()=>saveEdit(u.id)} aria-label="Save changes" className="text-teal-700 hover:text-teal-900"><Check size={16}/></button>
                <button onClick={()=>setEditId(null)} aria-label="Cancel editing" className="text-teal-700/50 hover:text-clay-600"><X size={16}/></button>
              </span>
            </div>
          ) : (
            <div key={u.id} className="grid grid-cols-[1.3fr_1.6fr_1fr_1fr_1fr] px-5 py-3 border-t border-teal-50 text-sm items-center">
              <span className="font-medium text-teal-800">{u.name}</span>
              <span className="text-teal-700/70 truncate">{u.email}</span>
              <span>{ROLE_LABEL[u.role]||u.role}</span>
              <span className="text-teal-700/70 text-xs">{u.facility_name || u.district_name || "—"}</span>
              <span className="text-right flex items-center justify-end gap-3">
                <button onClick={()=>startEdit(u)} aria-label={`Edit ${u.name}`} className="text-teal-700/60 hover:text-teal-800"><Pencil size={14}/></button>
                <button onClick={()=>toggleStatus(u)} className={`text-xs font-medium ${STATUS_STYLE[u.status]||""} hover:underline`}>{u.status}</button>
              </span>
            </div>
          ))}
          </div>
        </Card>
      )}
    </div>
  );
}
