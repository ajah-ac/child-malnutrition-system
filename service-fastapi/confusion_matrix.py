"""Generate a confusion matrix for the stunting-risk screening model.
Reproduces the exact train/test split from train_model.py (same seed, stratify),
scores the held-out test set at the stored decision threshold, and renders a
labelled confusion-matrix figure.

Run: python confusion_matrix.py            (expects RWKR81FL.DTA alongside)
Outputs: confusion_matrix.png
"""
import sys, joblib, numpy as np, pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.metrics import (confusion_matrix, recall_score, precision_score,
                             f1_score, roc_auc_score, accuracy_score)
from train_model import build  # reuse the exact feature/label construction

DTA = sys.argv[1] if len(sys.argv) > 1 else "RWKR81FL.DTA"
OUT = "confusion_matrix.png"

def main():
    bundle = joblib.load("model/stunting_model.joblib")
    model, thresh = bundle["model"], bundle["threshold"]

    df = pd.read_stata(DTA, convert_categoricals=False)
    X, y = build(df)

    # Identical split to training: same test_size, stratify, random_state.
    _, Xte, _, yte = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)

    proba = model.predict_proba(Xte)[:, 1]
    pred = (proba >= thresh).astype(int)

    cm = confusion_matrix(yte, pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()

    sens = recall_score(yte, pred)
    spec = tn / (tn + fp)
    prec = precision_score(yte, pred)
    f1 = f1_score(yte, pred)
    auc = roc_auc_score(yte, proba)
    acc = accuracy_score(yte, pred)

    print(f"n(test)={len(yte)}  TN={tn} FP={fp} FN={fn} TP={tp}")
    print(f"Sensitivity={sens:.3f} Specificity={spec:.3f} Precision={prec:.3f} "
          f"F1={f1:.3f} AUC={auc:.3f} Accuracy={acc:.3f} (thresh={thresh})")

    # ---- Figure ----
    labels = ["Not stunted", "Stunted"]
    fig, ax = plt.subplots(figsize=(6.2, 5.6))
    im = ax.imshow(cm, cmap="Blues")

    ax.set_xticks([0, 1], labels=labels)
    ax.set_yticks([0, 1], labels=labels)
    ax.set_xlabel("Predicted label", fontweight="bold")
    ax.set_ylabel("True label", fontweight="bold")
    ax.set_title("Stunting-Risk Screening Model — Confusion Matrix\n"
                 f"Held-out test set (n={len(yte)}, threshold={thresh})",
                 fontsize=11)

    # Cell annotations: count, % of total, and the cell role.
    roles = [["True Negative", "False Positive"],
             ["False Negative", "True Positive"]]
    total = cm.sum()
    thr = cm.max() / 2.0
    for i in range(2):
        for j in range(2):
            val = cm[i, j]
            color = "white" if val > thr else "black"
            ax.text(j, i, f"{val:,}\n{100*val/total:.1f}%",
                    ha="center", va="center", color=color,
                    fontsize=15, fontweight="bold")
            ax.text(j, i + 0.30, roles[i][j], ha="center", va="center",
                    color=color, fontsize=8)

    cbar = fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    cbar.set_label("Number of children")

    metrics = (f"Sensitivity (recall) = {sens:.2f}    Specificity = {spec:.2f}\n"
               f"Precision = {prec:.2f}    F1 = {f1:.2f}    AUC = {auc:.2f}")
    fig.text(0.5, -0.02, metrics, ha="center", va="top", fontsize=9)

    fig.tight_layout()
    fig.savefig(OUT, dpi=150, bbox_inches="tight")
    print(f"Saved {OUT}")

if __name__ == "__main__":
    main()
