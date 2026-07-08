"""Compare the stunting-risk screening model across candidate classifiers:
Logistic Regression (deployed), Decision Tree, Random Forest, Gradient
Boosting, Naive Bayes, and SVM (RBF).

All are trained on the IDENTICAL train/test split (same seed, stratify) and
the same leakage-safe features (background + birth_weight/size_at_birth). We
score the held-out test set at the deployed decision threshold and render a
grid of confusion matrices plus a metrics table, so the choice of classifier
can be judged on equal footing.

Run: python compare_models.py            (expects RWKR81FL.DTA alongside)
Outputs: model_comparison.png, model_comparison_metrics.csv
"""
import sys, numpy as np, pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.svm import SVC
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.metrics import (confusion_matrix, recall_score, precision_score,
                             f1_score, roc_auc_score, accuracy_score)
from train_model import build  # reuse the exact feature/label construction

DTA = sys.argv[1] if len(sys.argv) > 1 else "RWKR81FL.DTA"
OUT = "model_comparison.png"
OUT_CSV = "model_comparison_metrics.csv"
THRESH = 0.45  # deployed screening threshold (train_model.py)
SEED = 42

scaled = lambda clf: Pipeline([("scaler", StandardScaler()), ("clf", clf)])
MODELS = {
    "Logistic Regression*": scaled(
        LogisticRegression(max_iter=1000, class_weight="balanced")),
    "Decision Tree": DecisionTreeClassifier(
        max_depth=6, min_samples_leaf=30, class_weight="balanced", random_state=SEED),
    "Random Forest": RandomForestClassifier(
        n_estimators=300, max_depth=8, min_samples_leaf=20,
        class_weight="balanced", random_state=SEED, n_jobs=-1),
    "Gradient Boosting": HistGradientBoostingClassifier(
        max_depth=4, learning_rate=0.06, max_iter=400, min_samples_leaf=30,
        class_weight="balanced", random_state=SEED),
    "Naive Bayes": GaussianNB(),
    "SVM (RBF)": scaled(
        SVC(kernel="rbf", C=1.0, probability=True, class_weight="balanced",
            random_state=SEED)),
}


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
        "fp": int(fp), "fn": int(fn),
    }


def draw_cm(ax, cm, title):
    labels = ["Not stunted", "Stunted"]
    roles = [["TN", "FP"], ["FN", "TP"]]
    total = cm.sum()
    im = ax.imshow(cm, cmap="Blues")
    ax.set_xticks([0, 1], labels=labels, fontsize=8)
    ax.set_yticks([0, 1], labels=labels, fontsize=8)
    ax.set_xlabel("Predicted", fontsize=9, fontweight="bold")
    ax.set_ylabel("True", fontsize=9, fontweight="bold")
    ax.set_title(title, fontsize=10, fontweight="bold")
    thr = cm.max() / 2.0
    for i in range(2):
        for j in range(2):
            val = cm[i, j]
            color = "white" if val > thr else "black"
            ax.text(j, i, f"{val:,}\n{100*val/total:.1f}%", ha="center",
                    va="center", color=color, fontsize=11, fontweight="bold")
            ax.text(j, i + 0.34, roles[i][j], ha="center", va="center",
                    color=color, fontsize=7)
    return im


def main():
    df = pd.read_stata(DTA, convert_categoricals=False)
    X, y = build(df)
    Xtr, Xte, ytr, yte = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=SEED)

    res = {}
    for name, m in MODELS.items():
        m.fit(Xtr, ytr)
        res[name] = evaluate(m, Xte, yte)

    # ---- console summary ----
    print(f"n(test)={len(yte)}  threshold={THRESH}  (* = deployed model)\n")
    hdr = (f"{'Model':<22}{'Acc':>7}{'Sens':>7}{'Spec':>7}{'Prec':>7}"
           f"{'F1':>7}{'AUC':>7}{'FP':>6}{'FN':>6}")
    print(hdr); print("-" * len(hdr))
    for name, r in res.items():
        print(f"{name:<22}{r['acc']:>7.3f}{r['sens']:>7.3f}{r['spec']:>7.3f}"
              f"{r['prec']:>7.3f}{r['f1']:>7.3f}{r['auc']:>7.3f}"
              f"{r['fp']:>6d}{r['fn']:>6d}")

    # ---- metrics CSV (thesis table) ----
    pd.DataFrame([
        {"model": name, "accuracy": round(r["acc"], 3),
         "sensitivity": round(r["sens"], 3), "specificity": round(r["spec"], 3),
         "precision": round(r["prec"], 3), "f1": round(r["f1"], 3),
         "auc": round(r["auc"], 3), "false_positives": r["fp"],
         "false_negatives": r["fn"]}
        for name, r in res.items()
    ]).to_csv(OUT_CSV, index=False)

    # ---- figure: 2x3 confusion matrices + metrics table ----
    fig = plt.figure(figsize=(13.5, 11))
    gs = fig.add_gridspec(3, 3, height_ratios=[3, 3, 1.5], hspace=0.5, wspace=0.35)
    for k, (name, r) in enumerate(res.items()):
        ax = fig.add_subplot(gs[k // 3, k % 3])
        draw_cm(ax, r["cm"], name)
    fig.suptitle(f"Stunting-Risk Screening — Classifier Comparison "
                 f"(test n={len(yte)}, threshold={THRESH})",
                 fontsize=13, fontweight="bold")

    ax_tbl = fig.add_subplot(gs[2, :]); ax_tbl.axis("off")
    cols = ["Accuracy", "Sensitivity", "Specificity", "Precision", "F1", "AUC", "FP", "FN"]
    cell = [[f"{r['acc']:.3f}", f"{r['sens']:.3f}", f"{r['spec']:.3f}",
             f"{r['prec']:.3f}", f"{r['f1']:.3f}", f"{r['auc']:.3f}",
             str(r["fp"]), str(r["fn"])] for r in res.values()]
    tbl = ax_tbl.table(cellText=cell, rowLabels=list(res.keys()), colLabels=cols,
                       cellLoc="center", loc="center")
    tbl.auto_set_font_size(False); tbl.set_fontsize(9); tbl.scale(1, 1.4)

    fig.savefig(OUT, dpi=150, bbox_inches="tight")
    print(f"\nSaved {OUT} and {OUT_CSV}")


if __name__ == "__main__":
    main()
