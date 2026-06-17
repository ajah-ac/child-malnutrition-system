import { Card } from "../components/UI.jsx";
import { Construction } from "lucide-react";

// Honest placeholder for screens whose backend isn't built yet.
// Not fake data — a clear "this is coming" state.
export default function Placeholder({ title, note }) {
  return (
    <div>
      <h1 className="font-display text-3xl text-teal-800 mb-1">{title}</h1>
      <p className="text-teal-700/60 mb-6">This screen is part of the system and will connect once its backend layer is built.</p>
      <Card>
        <div className="text-center py-10 text-teal-700/70">
          <Construction className="mx-auto mb-3" size={28} />
          <p className="font-medium">{title} — coming next</p>
          {note && <p className="text-sm mt-2 max-w-md mx-auto">{note}</p>}
        </div>
      </Card>
    </div>
  );
}
