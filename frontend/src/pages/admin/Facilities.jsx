import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Card, Spinner, EmptyState, ErrorNote, SuccessNote } from "../../components/UI.jsx";
import { Plus, RefreshCw, Pencil, Check, X } from "lucide-react";

export default function Facilities() {
  const [facilities, setFacilities] = useState(null);
  const [districts, setDistricts] = useState([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [fac, setFac] = useState({ name: "", district_id: "" });
  const [distName, setDistName] = useState("");
  const [editFacId, setEditFacId] = useState(null);
  const [editFac, setEditFac] = useState({ name: "", district_id: "" });

  async function load() {
    setError("");
    try {
      const [f, d] = await Promise.all([api.get("/admin/facilities"), api.get("/admin/districts")]);
      setFacilities(f.data); setDistricts(d.data);
      if (d.data[0] && !fac.district_id) setFac((x)=>({ ...x, district_id: String(d.data[0].id) }));
    } catch (err) { setError(err.response?.data?.error || "Failed to load."); setFacilities([]); }
  }
  useEffect(() => { load(); }, []);

  async function addDistrict() {
    setError(""); setMsg("");
    if (!distName) return;
    try { await api.post("/admin/districts", { name: distName }); setMsg(`District "${distName}" added.`); setDistName(""); load(); }
    catch (err) { setError(err.response?.data?.error || "Failed to add district."); }
  }
  async function addFacility() {
    setError(""); setMsg("");
    if (!fac.name || !fac.district_id) return;
    try { await api.post("/admin/facilities", { name: fac.name, district_id: Number(fac.district_id) }); setMsg(`Facility "${fac.name}" added.`); setFac({ name: "", district_id: fac.district_id }); load(); }
    catch (err) { setError(err.response?.data?.error || "Failed to add facility."); }
  }
  function startEditFac(f) { setEditFacId(f.id); setEditFac({ name: f.name, district_id: String(f.district_id) }); }
  async function saveFac(id) {
    setError(""); setMsg("");
    try {
      await api.patch(`/admin/facilities/${id}`, { name: editFac.name, district_id: Number(editFac.district_id) });
      setMsg("Facility updated."); setEditFacId(null); load();
    } catch (err) { setError(err.response?.data?.error || "Failed to update facility."); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="font-display text-3xl text-teal-800">Facilities & districts</h1>
        <button onClick={load} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-800"><RefreshCw size={15}/> Refresh</button>
      </div>
      <p className="text-teal-700/60 mb-6">Manage the districts and facilities the system operates in.</p>

      <ErrorNote message={error} /> <SuccessNote message={msg} />

      <div className="grid grid-cols-2 gap-4 mb-6">
        <Card>
          <p className="font-medium text-teal-800 mb-3">Add district</p>
          <div className="flex gap-2">
            <input className="field" placeholder="District name" value={distName} onChange={(e)=>setDistName(e.target.value)} />
            <button className="btn-primary flex items-center gap-1 whitespace-nowrap" onClick={addDistrict}><Plus size={15}/> Add</button>
          </div>
        </Card>
        <Card>
          <p className="font-medium text-teal-800 mb-3">Add facility</p>
          <div className="space-y-2">
            <input className="field" placeholder="Facility name" value={fac.name} onChange={(e)=>setFac((x)=>({...x,name:e.target.value}))} />
            <div className="flex gap-2">
              <select className="field" value={fac.district_id} onChange={(e)=>setFac((x)=>({...x,district_id:e.target.value}))}>
                {districts.map((d)=> <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button className="btn-primary flex items-center gap-1 whitespace-nowrap" onClick={addFacility}><Plus size={15}/> Add</button>
            </div>
          </div>
        </Card>
      </div>

      {facilities === null && <Spinner label="Loading facilities" />}
      {facilities && facilities.length === 0 && <EmptyState title="No facilities yet" hint="Add a district, then a facility within it." />}
      {facilities && facilities.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-[2fr_1.5fr_auto] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Facility</span><span>District</span><span></span>
          </div>
          {facilities.map((f)=> editFacId === f.id ? (
            <div key={f.id} className="grid grid-cols-[2fr_1.5fr_auto] gap-2 px-5 py-3 border-t border-teal-50 text-sm items-center bg-teal-50/40">
              <input className="field !py-1" value={editFac.name} onChange={(e)=>setEditFac((x)=>({...x,name:e.target.value}))} />
              <select className="field !py-1" value={editFac.district_id} onChange={(e)=>setEditFac((x)=>({...x,district_id:e.target.value}))}>
                {districts.map((d)=> <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <span className="flex items-center gap-2">
                <button onClick={()=>saveFac(f.id)} className="text-teal-700 hover:text-teal-900"><Check size={16}/></button>
                <button onClick={()=>setEditFacId(null)} className="text-teal-700/50 hover:text-clay-600"><X size={16}/></button>
              </span>
            </div>
          ) : (
            <div key={f.id} className="grid grid-cols-[2fr_1.5fr_auto] px-5 py-3 border-t border-teal-50 text-sm items-center">
              <span className="font-medium text-teal-800">{f.name}</span>
              <span className="text-teal-700/70">{f.district_name}</span>
              <button onClick={()=>startEditFac(f)} className="text-teal-700/60 hover:text-teal-800"><Pencil size={14}/></button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
