import { useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, CheckCircle2, HeartPulse } from "lucide-react";

// Public landing page (root URL, shown to logged-out visitors).
// Drop a photo at public/hero.jpg to replace the gradient placeholder in the hero.
export default function Landing() {
  const [imgOk, setImgOk] = useState(true);

  return (
    <div className="min-h-screen bg-sand text-teal-900">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 bg-sand/80 backdrop-blur border-b border-teal-100">
        <nav className="max-w-6xl mx-auto flex items-center justify-between px-5 sm:px-8 h-16">
          <Link to="/" className="flex items-center gap-2 font-display text-xl text-teal-700">
            <HeartPulse size={22} className="text-teal-600" />
            NutriCare
          </Link>

          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-teal-700 hover:text-teal-600 transition-colors px-2">
              Sign in
            </Link>
            <Link to="/signup" className="btn-primary rounded-full text-sm">Get Started</Link>
          </div>
        </nav>
      </header>

      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left: copy */}
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600/10 text-teal-700 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide">
              <Sparkles size={13} />
              AI-Powered Humanitarian Health
            </span>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.05] text-teal-800 mt-6">
              Empowering Frontline Health Workers with AI-Assisted Nutrition Care.
            </h1>

            <p className="text-teal-800/70 mt-6 max-w-md leading-relaxed">
              <span className="text-clay-600 font-medium">AI risk triage</span>, WHO-standard{" "}
              <span className="text-clay-600 font-medium">Z-score screening</span>, and clinical{" "}
              <span className="text-clay-600 font-medium">care pathways</span> for every child. Reducing
              clinical error in high-pressure humanitarian settings.
            </p>

            <div className="flex flex-wrap gap-3 mt-8">
              <Link to="/signup" className="btn-primary">Get Started</Link>
              <Link to="/login" className="btn-secondary">Sign in</Link>
            </div>
          </div>

          {/* Right: image + validation card */}
          <div className="relative">
            <div className="relative rounded-2xl overflow-hidden shadow-xl aspect-[4/3] bg-gradient-to-br from-teal-600 via-teal-700 to-teal-900">
              {imgOk && (
                <img
                  src="/hero.jpg"
                  alt="Health worker using NutriCare with a mother and child"
                  className="absolute inset-0 w-full h-full object-cover"
                  onError={() => setImgOk(false)}
                />
              )}

              {/* WHO validation overlay */}
              <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3 rounded-xl bg-white/90 backdrop-blur px-4 py-3 shadow-lg">
                <CheckCircle2 className="text-teal-600 shrink-0" size={24} />
                <div>
                  <p className="text-sm font-semibold text-teal-800">WHO Standard Validation</p>
                  <p className="text-xs text-teal-700/70">Real-time Z-Score verification active</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
