"""Train the stunting-risk screening model on RDHS 2020 Kids Recode.
Run once: python train_model.py   (expects RWKR81FL.DTA path below)
Produces model/stunting_model.joblib used by predict.py.

Variable mapping (RDHS DHS-8, verified against published 33% stunting):
  hw70 = Height/Age z-score (HAZ)  -> stunting label (HAZ < -2)
  hw13 = measurement result (0 = validly measured)
  m19  = birth weight in grams (health-card / recall)
  m18  = size at birth, 1 very large .. 5 very small (caregiver recall)
Leakage rule: NO weight, height, MUAC, or any z-score is used as a feature.
birth_weight/size_at_birth are pre-current-measurement facts, so they are safe;
they may be unknown at intake, so their training medians are stored in the
bundle and used as fill values at prediction time.
"""
import sys, pandas as pd, numpy as np, joblib
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.metrics import roc_auc_score, recall_score, precision_score, f1_score

DTA = sys.argv[1] if len(sys.argv) > 1 else "RWKR81FL.DTA"
FEATURES = ["age_months","sex","birth_order","birth_interval",
            "mother_educ","wealth","urban","diarrhea","fever","region",
            "birth_weight","size_at_birth"]
# features that may be unknown at intake -> median-filled (train and predict)
OPTIONAL = ["birth_weight","size_at_birth"]

def build(df):
    d = df[df["hw13"]==0].copy()
    d["haz"] = d["hw70"].where(d["hw70"]<9000)/100.0
    d = d[d["haz"].notna()].copy()
    d["stunted"] = (d["haz"]<-2).astype(int)
    f = pd.DataFrame({
        "age_months": d["hw1"],
        "sex": (d["b4"]==1).astype(int),
        "birth_order": d["bord"],
        "birth_interval": d["b11"].fillna(d["b11"].median()),
        "mother_educ": d["v106"],
        "wealth": d["v190"],
        "urban": (d["v025"]==1).astype(int),
        "diarrhea": (d["h11"]==2).astype(int),
        "fever": (d["h22"]==1).astype(int),
        "region": d["v024"],
    })
    m = f.notna().all(axis=1)
    bw = d["m19"].where(d["m19"]<9000)   # 9996/9998 = not weighed / don't know
    sz = d["m18"].where(d["m18"]<8)      # 8/9 = don't know / missing
    f["birth_weight"] = bw.fillna(bw.median())
    f["size_at_birth"] = sz.fillna(sz.median())
    return f[m], d["stunted"].values[m.values]

def main():
    df = pd.read_stata(DTA, convert_categoricals=False)
    X, y = build(df)
    print(f"Rows: {len(X)} | stunting prevalence: {100*y.mean():.1f}%")
    Xtr,Xte,ytr,yte = train_test_split(X,y,test_size=0.2,stratify=y,random_state=42)
    model = Pipeline([("scaler",StandardScaler()),
                      ("clf",LogisticRegression(max_iter=1000,class_weight="balanced"))])
    model.fit(Xtr,ytr)
    p = model.predict_proba(Xte)[:,1]
    # 0.45 balances FP load on the queue against sensitivity (0.35 flagged 73%
    # of all children as high-risk; see model_comparison.png / thesis eval).
    THRESH = 0.45
    pred = (p>=THRESH).astype(int)
    print(f"AUC={roc_auc_score(yte,p):.3f}  Sensitivity={recall_score(yte,pred):.2f}  "
          f"Precision={precision_score(yte,pred):.2f}  F1={f1_score(yte,pred):.2f}  (thresh={THRESH})")
    fill = {c: float(X[c].median()) for c in OPTIONAL}
    joblib.dump({"model":model,"features":FEATURES,"threshold":THRESH,"fill":fill,
                 "version":"rdhs2020-lr-v2"}, "model/stunting_model.joblib")
    print("Saved model/stunting_model.joblib")

if __name__ == "__main__":
    main()
