"""WHO LMS z-score computation, implemented directly from the LMS formula.
Formula (from WHO Child Growth Standards):
    Z = ((X/M)^L - 1) / (L * S)      when L != 0
    Z = ln(X/M) / S                  when L == 0
For |Z| > 3, WHO applies a tail adjustment so extreme values stay on a
consistent scale. We implement that adjustment too.
"""
import csv, math, os

DATA_DIR = os.path.join(os.path.dirname(__file__), "who_data")

def _load(filename):
    table = {}
    with open(os.path.join(DATA_DIR, filename)) as f:
        for row in csv.DictReader(f):
            # key is age-in-months (int) or length/height in cm (float)
            table[row["key"]] = {
                "L": float(row["L"]),
                "M": float(row["M"]),
                "S": float(row["S"]),
            }
    return table

# Load all reference tables once at import
TABLES = {
    ("wfa", "male"):   _load("wfa_boys.csv"),
    ("wfa", "female"): _load("wfa_girls.csv"),
    ("hfa", "male"):   _load("hfa_boys.csv"),
    ("hfa", "female"): _load("hfa_girls.csv"),
    ("wfl", "male"):   _load("wfl_boys.csv"),   # length, 0-2 yrs (<24 mo)
    ("wfl", "female"): _load("wfl_girls.csv"),
    ("wfh", "male"):   _load("wfh_boys.csv"),   # height, 2-5 yrs (>=24 mo)
    ("wfh", "female"): _load("wfh_girls.csv"),
}

def _raw_z(X, L, M, S):
    if L == 0:
        return math.log(X / M) / S
    return (((X / M) ** L) - 1) / (L * S)

def _adjusted_z(X, L, M, S):
    """WHO tail adjustment for |z| > 3."""
    z = _raw_z(X, L, M, S)
    if z > 3:
        sd3pos = M * (1 + L * S * 3) ** (1 / L)
        sd23pos = sd3pos - M * (1 + L * S * 2) ** (1 / L)
        return 3 + (X - sd3pos) / sd23pos
    if z < -3:
        sd3neg = M * (1 + L * S * -3) ** (1 / L)
        sd23neg = M * (1 + L * S * -2) ** (1 / L) - sd3neg
        return -3 + (X - sd3neg) / sd23neg
    return z

def _nearest_key(table, value):
    """Find the closest reference key (handles half-cm steps and integer months)."""
    keys = sorted(table.keys(), key=lambda k: float(k))
    target = float(value)
    best = min(keys, key=lambda k: abs(float(k) - target))
    return best

def weight_for_age(weight, age_months, sex):
    t = TABLES[("wfa", sex)]
    p = t[_nearest_key(t, age_months)]
    return round(_adjusted_z(weight, p["L"], p["M"], p["S"]), 2)

def height_for_age(height, age_months, sex):
    t = TABLES[("hfa", sex)]
    p = t[_nearest_key(t, age_months)]
    return round(_adjusted_z(height, p["L"], p["M"], p["S"]), 2)

def weight_for_height(weight, height, age_months, sex):
    # WHO uses weight-for-LENGTH under 24 months, weight-for-HEIGHT from 24 months
    indicator = "wfl" if age_months < 24 else "wfh"
    t = TABLES[(indicator, sex)]
    p = t[_nearest_key(t, height)]
    return round(_adjusted_z(weight, p["L"], p["M"], p["S"]), 2)
