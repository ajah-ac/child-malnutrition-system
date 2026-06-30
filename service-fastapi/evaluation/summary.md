# WHO Classification Accuracy of the IMAM Engine — Section 4.10.5

## Method

A stratified sample of **100** under-five records was evaluated: **89** drawn from the RDHS 2019-20 Kids Recode (validly-measured children, `hw13==0`) and **11** synthetic profiles added so every class reaches ≥10 records. Synthetic profiles cover the override / rare classes RDHS cannot supply: oedema-positive SAM, MUAC-driven SAM (<115 mm), and extreme overweight (WHZ > +3). The draw uses `random_state=42` for full reproducibility.

**Ground truth (WHO Anthro reference).** For real records the ground truth uses the WHO-macro z-scores DHS ships in the recode (`hw70`=HAZ, `hw71`=WAZ, `hw72`=WHZ), which DHS computes with the official WHO Anthro/igrowup software from age in days. Installing the `pyanthro`/igrowup package was therefore unnecessary. An independent interpolated-LMS reference (`who_reference.py`) was implemented and **validated** against those DHS values, then used to build and score the synthetic profiles:

- WHZ: mean |Δ| = 0.0015 SD, 99.2% within 0.1 SD, max |Δ| = 0.180 SD
- HAZ: mean |Δ| = 0.1804 SD, 51.3% within 0.1 SD, max |Δ| = 2.360 SD
- WAZ: mean |Δ| = 0.1131 SD, 73.0% within 0.1 SD, max |Δ| = 1.910 SD

WHZ — the driver of acute (SAM/MAM) classification — reproduces DHS almost exactly. HAZ/WAZ differ more because DHS uses age in **days** whereas only age in completed **months** (`hw1`) is available to both the reference and the engine; the DHS official z-scores are used as truth for real records to remove this as a confound. The ground-truth label applies the documented IMAM hierarchy to these z-scores.

## Engine correction applied

On inspection the engine (`classify.py`) computed HAZ but never used it: its **“Mild”** class was assigned on mild *wasting* (WHZ ∈ [−2,−1)), whereas the documented thesis rule defines **Mild = stunting (HAZ < −2)**. The engine was corrected to implement the documented six-step hierarchy exactly (oedema → SAM; WHZ<−3 or MUAC<115 → SAM; WHZ<−2 or 115≤MUAC<125 → MAM; HAZ<−2 → Mild; WHZ>+2 → Overweight; else Normal). For transparency, on the same sample the **pre-correction** engine scored **76.0%** accuracy versus **98.0%** after correction.

## Results

**Overall accuracy: 98.0%** (98/100).

Per-class performance:

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| SAM | 1.00 | 1.00 | 1.00 | 15 |
| MAM | 1.00 | 1.00 | 1.00 | 15 |
| Mild | 1.00 | 0.92 | 0.96 | 25 |
| Normal | 0.97 | 1.00 | 0.98 | 30 |
| Overweight | 0.94 | 1.00 | 0.97 | 15 |

Confusion matrix (rows = WHO Anthro truth, columns = engine):

| true \ pred | SAM | MAM | Mild | Normal | Overweight |
|---|---|---|---|---|---|
| SAM | 15 | 0 | 0 | 0 | 0 |
| MAM | 0 | 15 | 0 | 0 | 0 |
| Mild | 0 | 0 | 23 | 1 | 1 |
| Normal | 0 | 0 | 0 | 30 | 0 |
| Overweight | 0 | 0 | 0 | 0 | 15 |

## Disagreement analysis

There were **2** disagreements out of 100. Because the corrected engine and the ground truth apply the *same* IMAM rule, every disagreement is a **z-score-computation** difference, not a rule difference (2/2 confirmed by re-applying the rule to each side's z-scores). **No acute case (SAM/MAM) was misclassified** (0 acute disagreements) — consistent with the validation showing WHZ reproduces the WHO reference to ≈0.002 SD.

All **2** disagreements fall in the **Mild (stunting)** class and are driven by **height-for-age** (2/2 flip the HAZ < −2 test): the reference HAZ is computed by DHS from age in **days**, whereas the engine receives only age in completed **months** (`age_months`) and so evaluates HAZ at a coarser age, with gaps up to 2.15 SD here. This is largest in early infancy (one case is a newborn at age 0 months) and near the −2 cut-off. Only **0/2** sit within 0.1 SD / 2 mm of a WHZ/MUAC threshold, so these are an age-granularity effect on stunting rather than WHZ/MUAC boundary rounding.


| case_id | age (mo) | WHO HAZ | engine HAZ | WHO label | engine label |
|---|---|---|---|---|---|
| RDHS-1735 | 0 | -2.87 | -0.72 | Mild | Overweight |
| RDHS-3690 | 19 | -2.16 | -1.87 | Mild | Normal |

Per-case detail (all inputs and both implementations' z-scores) is in `disagreements.csv`.


## Reproducibility

`python evaluation/evaluate.py` — deterministic, `random_state=42`, no network or LLM calls.
