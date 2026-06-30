"""Independent WHO Child Growth Standards z-score reference.

This is a *separate* implementation from the production engine's lms.py. Where
lms.py snaps the measurement to the nearest tabulated reference point (0.5 cm for
weight-for-height, 1 month for age-based indicators), this module performs the
LMS interpolation that the WHO Anthro / igrowup macro uses. It therefore serves
as the WHO-Anthro ground-truth oracle for the classification evaluation.

It is validated against the DHS-provided WHO z-scores (hw70/hw71/hw72) in
evaluate.py before being used, since DHS computes those with the official WHO
macro.

LMS formula (WHO Child Growth Standards):
    Z = ((X/M)^L - 1) / (L*S)   (L != 0)
    Z = ln(X/M) / S             (L == 0)
with the WHO tail correction for |Z| > 3.
"""
import csv, math, os, bisect

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "who_data")


def _load(filename):
    rows = []
    with open(os.path.join(DATA_DIR, filename)) as f:
        for r in csv.DictReader(f):
            rows.append((float(r["key"]), float(r["L"]), float(r["M"]), float(r["S"])))
    rows.sort()
    return rows


TABLES = {
    ("wfa", "male"): _load("wfa_boys.csv"),   ("wfa", "female"): _load("wfa_girls.csv"),
    ("hfa", "male"): _load("hfa_boys.csv"),   ("hfa", "female"): _load("hfa_girls.csv"),
    ("wfl", "male"): _load("wfl_boys.csv"),   ("wfl", "female"): _load("wfl_girls.csv"),
    ("wfh", "male"): _load("wfh_boys.csv"),   ("wfh", "female"): _load("wfh_girls.csv"),
}


def _lookup(rows, x):
    """Linearly interpolate (L, M, S) at x; clamp at the table ends."""
    keys = [r[0] for r in rows]
    if x <= keys[0]:
        return rows[0][1:]
    if x >= keys[-1]:
        return rows[-1][1:]
    i = bisect.bisect_right(keys, x)
    x0, L0, M0, S0 = rows[i - 1]
    x1, L1, M1, S1 = rows[i]
    f = (x - x0) / (x1 - x0)
    return (L0 + f * (L1 - L0), M0 + f * (M1 - M0), S0 + f * (S1 - S0))


def _z(x, L, M, S):
    z = math.log(x / M) / S if L == 0 else (((x / M) ** L) - 1) / (L * S)
    if z > 3:
        sd3 = M * (1 + L * S * 3) ** (1 / L)
        sd23 = sd3 - M * (1 + L * S * 2) ** (1 / L)
        return 3 + (x - sd3) / sd23
    if z < -3:
        sd3 = M * (1 + L * S * -3) ** (1 / L)
        sd23 = M * (1 + L * S * -2) ** (1 / L) - sd3
        return -3 + (x - sd3) / sd23
    return z


def _inv(z, L, M, S):
    """Inverse LMS: the measurement X that yields z-score z (with tail support)."""
    if z > 3:
        sd3 = M * (1 + L * S * 3) ** (1 / L)
        sd23 = sd3 - M * (1 + L * S * 2) ** (1 / L)
        return sd3 + (z - 3) * sd23
    if z < -3:
        sd3 = M * (1 + L * S * -3) ** (1 / L)
        sd23 = M * (1 + L * S * -2) ** (1 / L) - sd3
        return sd3 + (z + 3) * sd23
    return M * (z * L * S + 1) ** (1 / L) if L != 0 else M * math.exp(z * S)


def whz(weight, height, age_months, sex):
    rows = TABLES[("wfl" if age_months < 24 else "wfh", sex)]
    L, M, S = _lookup(rows, height)
    return round(_z(weight, L, M, S), 2)


def haz(height, age_months, sex):
    L, M, S = _lookup(TABLES[("hfa", sex)], age_months)
    return round(_z(height, L, M, S), 2)


def waz(weight, age_months, sex):
    L, M, S = _lookup(TABLES[("wfa", sex)], age_months)
    return round(_z(weight, L, M, S), 2)


def weight_for_target_whz(z_target, height, age_months, sex):
    """Back-solve the weight (kg) that produces a target WHZ — for synthetic cases."""
    rows = TABLES[("wfl" if age_months < 24 else "wfh", sex)]
    L, M, S = _lookup(rows, height)
    return round(_inv(z_target, L, M, S), 1)


def height_for_target_haz(z_target, age_months, sex):
    """Back-solve the height (cm) that produces a target HAZ — for synthetic cases."""
    L, M, S = _lookup(TABLES[("hfa", sex)], age_months)
    return round(_inv(z_target, L, M, S), 1)
