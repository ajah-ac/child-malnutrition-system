"""Stunting-risk prediction. Loads the trained model and scores a child
from background features only (no measurements). Used for triage prioritisation.
"""
import os, joblib, pandas as pd

_MODEL = None
def _load():
    global _MODEL
    if _MODEL is None:
        path = os.path.join(os.path.dirname(__file__), "model", "stunting_model.joblib")
        _MODEL = joblib.load(path)
    return _MODEL

def predict_risk(features: dict):
    bundle = _load()
    model, feat_names, thresh = bundle["model"], bundle["features"], bundle["threshold"]
    # birth_weight / size_at_birth may be unknown at intake: fall back to the
    # training median stored in the bundle. Other features are required.
    fill = bundle.get("fill", {})
    vals = [features[f] if features.get(f) is not None else fill[f] for f in feat_names]
    # order features exactly as trained
    row = pd.DataFrame([vals], columns=feat_names)
    prob = float(model.predict_proba(row)[0][1])
    if prob >= thresh:
        level = "high"
    elif prob >= thresh * 0.6:
        level = "medium"
    else:
        level = "low"
    return {"risk_score": round(prob, 3), "priority_level": level,
            "model_version": bundle["version"]}
