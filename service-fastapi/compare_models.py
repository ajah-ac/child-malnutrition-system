"""Compare the stunting-risk screening model under two classifiers:
Logistic Regression (the deployed model) vs Random Forest.

Both are trained on the IDENTICAL train/test split (same seed, stratify) and
the same leakage-safe background features. We score the held-out test set and
render side-by-side confusion matrices plus a metrics table, so the choice of
classifier can be judged on equal footing.

Run: python compare_models.py            (expects RWKR81FL.DTA alongside)
Outputs: model_comparison.png
"""
import sys, numpy as np, pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.metrics import (confusion_matrix, recall_score, precision_score,
                             f1_score, roc_auc_score, accuracy_score)
from train_model import build  # reuse the exact feature/label construction

DTA = sys.argv[1] if len(sys.argv) > 1 else "RWKR81FL.DTA"
OUT = "model_comparison.png"
THRESH = 0.35  # same screening-sensitivity threshold used in train_model.py


def evaluate(model, Xte, yte):
    proba = model.predict_proba(Xte)[:, 1]
    pred = (proba >= THRESH).astype(int)
    cm = confusion_matrix(yte, pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()
    return {
        "cm": cm,
        "sens": recall_score(yte, pred),
        "spec": tn / (tn + fp),
        "prec": precision_score(yte, pred),
        "f1": f1_score(yte, pred),
        "auc": roc_auc_score(yte, proba),
        "acc": accuracy_score(yte, pred),
    }


def draw_cm(ax, cm, title):
    labels = ["Not stunted", "Stunted"]
    roles = [["TN", "FP"], ["FN", "TP"]]
    total = cm.sum()
    im = ax.imshow(cm, cmap="Blues")
    ax.set_xticks([0, 1], labels=labels)
    ax.set_yticks([0, 1], labels=labels)
    ax.set_xlabel("Predicted", fontweight="bold")
    ax.set_ylabel("True", fontweight="bold")
    ax.set_title(title, fontsize=11, fontweight="bold")
    thr = cm.max() / 2.0
    for i in range(2):
        for j in range(2):
            val = cm[i, j]
            color = "white" if val > thr else "black"
            ax.text(j, i, f"{val:,}\n{100*val/total:.1f}%", ha="center",
                    va="center", color=color, fontsize=14, fontweight="bold")
            ax.text(j, i + 0.32, roles[i][j], ha="center", va="center",
                    color=color, fontsize=8)
    return im


def main():
    df = pd.read_stata(DTA, convert_categoricals=False)
    X, y = build(df)
    Xtr, Xte, ytr, yte = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42)

    lr = Pipeline([("scaler", StandardScaler()),
                   ("clf", LogisticRegression(max_iter=1000, class_weight="balanced"))])
    rf = RandomForestClassifier(n_estimators=300, max_depth=8, min_samples_leaf=20,
                                class_weight="balanced", random_state=42, n_jobs=-1)
    lr.fit(Xtr, ytr)
    rf.fit(Xtr, ytr)

    res = {"Logistic Regression": evaluate(lr, Xte, yte),
           "Random Forest": evaluate(rf, Xte, yte)}

    # ---- console summary ----
    print(f"n(test)={len(yte)}  threshold={THRESH}\n")
    hdr = f"{'Model':<22}{'Sens':>7}{'Spec':>7}{'Prec':>7}{'F1':>7}{'AUC':>7}{'Acc':>7}"
    print(hdr); print("-" * len(hdr))
    for name, r in res.items():
        print(f"{name:<22}{r['sens']:>7.3f}{r['spec']:>7.3f}{r['prec']:>7.3f}"
              f"{r['f1']:>7.3f}{r['auc']:>7.3f}{r['acc']:>7.3f}")

    # ---- figure: two confusion matrices + metrics table ----
    fig = plt.figure(figsize=(12, 6.2))
    gs = fig.add_gridspec(2, 2, height_ratios=[4, 1.4], hspace=0.45, wspace=0.3)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[0, 1])
    draw_cm(ax1, res["Logistic Regression"]["cm"], "Logistic Regression")
    im = draw_cm(ax2, res["Random Forest"]["cm"], "Random Forest")
    fig.suptitle(f"Stunting-Risk Screening — Classifier Comparison "
                 f"(test n={len(yte)}, threshold={THRESH})",
                 fontsize=13, fontweight="bold")

    ax_tbl = fig.add_subplot(gs[1, :]); ax_tbl.axis("off")
    cols = ["Sensitivity", "Specificity", "Precision", "F1", "AUC", "Accuracy"]
    cell = [[f"{res[m]['sens']:.3f}", f"{res[m]['spec']:.3f}", f"{res[m]['prec']:.3f}",
             f"{res[m]['f1']:.3f}", f"{res[m]['auc']:.3f}", f"{res[m]['acc']:.3f}"]
            for m in res]
    tbl = ax_tbl.table(cellText=cell, rowLabels=list(res.keys()), colLabels=cols,
                       cellLoc="center", loc="center")
    tbl.auto_set_font_size(False); tbl.set_fontsize(10); tbl.scale(1, 1.5)

    fig.savefig(OUT, dpi=150, bbox_inches="tight")
    print(f"\nSaved {OUT}")


if __name__ == "__main__":
    main()
