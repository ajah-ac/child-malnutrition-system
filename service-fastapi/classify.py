"""IMAM classification hierarchy, derived from WHO/UNICEF IMAM guidelines.
Order matters: oedema overrides everything, then the most severe of WHZ/MUAC wins.
"""
from lms import weight_for_age, height_for_age, weight_for_height

def classify(weight, height, age_months, sex, muac=None, oedema=False):
    # Compute all three z-scores
    whz = weight_for_height(weight, height, age_months, sex)
    haz = height_for_age(height, age_months, sex)
    waz = weight_for_age(weight, age_months, sex)

    # --- IMAM decision hierarchy ---
    # 1. Bilateral pitting oedema => SAM regardless of z-scores
    if oedema:
        classification = "SAM"
        reason = "Bilateral pitting oedema present"
    else:
        # Evaluate WHZ-based and MUAC-based severity, take the more severe
        whz_class = _whz_class(whz)
        muac_class = _muac_class(muac) if muac is not None else None
        classification = _most_severe(whz_class, muac_class)
        reason = _reason(whz, muac, classification)

    return {
        "classification": classification,
        "whz": whz, "haz": haz, "waz": waz,
        "reason": reason,
    }

SEVERITY = {"SAM": 4, "MAM": 3, "Mild": 2, "Normal": 1, "Overweight": 1}

def _whz_class(whz):
    if whz < -3: return "SAM"
    if whz < -2: return "MAM"
    if whz < -1: return "Mild"
    if whz <= 2: return "Normal"
    return "Overweight"

def _muac_class(muac):
    if muac < 115: return "SAM"
    if muac < 125: return "MAM"
    return "Normal"

def _most_severe(a, b):
    if b is None: return a
    return a if SEVERITY[a] >= SEVERITY[b] else b

def _reason(whz, muac, cls):
    parts = [f"WHZ={whz}"]
    if muac is not None: parts.append(f"MUAC={muac}mm")
    return f"{cls} based on " + ", ".join(parts)
