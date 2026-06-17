"""Care pathway recommendation.
Tries Claude first; falls back to deterministic protocol templates if the
API key is missing, the call fails, or it times out. Source is reported so
the system (and the UI) always knows whether guidance was LLM- or rule-derived.
"""
import os

# ---- Deterministic fallback templates (IMAM-derived, protocol-safe) ----
# These run with zero dependency on any API. They are intentionally generic
# but protocol-aligned. The LLM version personalises by weight/age/MUAC.
FALLBACK = {
    "SAM": {
        "immediate_action": "Refer urgently. Perform appetite test and check for medical complications (poor appetite, fever, lethargy, oedema). If any complication is present, refer to inpatient stabilisation care today.",
        "therapeutic_feeding": "If no complications and appetite test passed, enrol in outpatient therapeutic programme with RUTF per national IMAM dosing (by weight). Continue breastfeeding.",
        "referral": "Refer to inpatient stabilisation centre if any complication, oedema, or failed appetite test. Otherwise manage in outpatient therapeutic programme.",
        "followup_guidance": "Weekly follow-up. Re-measure weight, MUAC, and oedema each visit. Reassess classification at every visit.",
    },
    "MAM": {
        "immediate_action": "Enrol in supplementary feeding programme. Counsel caregiver on feeding practices and hygiene.",
        "therapeutic_feeding": "Provide supplementary food ration per national protocol. Continue breastfeeding for children under two.",
        "referral": "Refer to SAM pathway if condition deteriorates (WHZ < -3, MUAC < 115 mm, or oedema appears).",
        "followup_guidance": "Follow-up every two weeks until recovery to Normal sustained over two visits.",
    },
    "Mild": {
        "immediate_action": "Provide nutrition counselling to the caregiver. No therapeutic feeding required.",
        "therapeutic_feeding": "Promote optimal feeding: continued breastfeeding, diverse complementary foods.",
        "referral": "No referral needed unless status worsens.",
        "followup_guidance": "Monthly growth monitoring. Watch for downward trend.",
    },
    "Normal": {
        "immediate_action": "No action required. Reassure caregiver.",
        "therapeutic_feeding": "Continue current feeding. Promote breastfeeding and balanced diet.",
        "referral": "None.",
        "followup_guidance": "Routine growth monitoring per national schedule.",
    },
    "Overweight": {
        "immediate_action": "Counsel caregiver on feeding practices. Avoid restrictive dieting in young children.",
        "therapeutic_feeding": "Promote balanced diet and active play. Limit sugary foods and drinks.",
        "referral": "Refer for paediatric assessment if rapidly rising weight trajectory.",
        "followup_guidance": "Follow-up monthly.",
    },
}

def fallback_recommendation(classification):
    rec = FALLBACK.get(classification, FALLBACK["Normal"])
    return {**rec, "source": "fallback"}

def claude_recommendation(case):
    """Call Claude. Raises on any failure so caller can fall back."""
    import anthropic  # imported lazily so the service runs even without the package
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    system_msg = (
       "You are a clinical decision support assistant for Rwandan community "
        "health workers managing acute malnutrition, following WHO/UNICEF IMAM "
        "and Rwanda's national IMAM protocol. "
        "Write for a non-physician health worker: plain language, short sentences. "
        "Keep EACH of the four sections to 2-3 short sentences maximum. "
        "Do NOT prescribe specific drug names or doses (no antibiotics, vitamin A, "
        "folic acid, deworming doses). Refer the worker to the protocol or prescriber "
        "for medication. Focus on: classify-level action, whether to refer, RUTF in "
        "general terms, and follow-up timing. "
        "Respond ONLY with a JSON object with exactly these keys: immediate_action, "
        "therapeutic_feeding, referral, followup_guidance. No preamble, no markdown."
    )
    user_msg = (
        f"Classification: {case['classification']}\n"
        f"Age (months): {case['age_months']}\n"
        f"Sex: {case['sex']}\n"
        f"Weight (kg): {case['weight']}\n"
        f"Height (cm): {case['height']}\n"
        f"MUAC (mm): {case.get('muac')}\n"
        f"WHZ: {case['whz']}\n"
        f"Oedema: {case['oedema']}\n"
        "Produce the four-part care pathway."
    )

    resp = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=2000,
        temperature=0.3,
        system=system_msg,
        messages=[{"role": "user", "content": user_msg}],
    )
    text = "".join(block.text for block in resp.content if block.type == "text")
    import json
    text = text.strip().replace("```json", "").replace("```", "").strip()
    data = json.loads(text)
    # ensure all four keys exist
    for k in ("immediate_action", "therapeutic_feeding", "referral", "followup_guidance"):
        if k not in data:
            raise ValueError(f"Missing key {k} in Claude response")
    return {**data, "source": "LLM"}

def get_recommendation(case):
    """Try Claude, fall back to deterministic template on any problem."""
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return fallback_recommendation(case["classification"])
    try:
        return claude_recommendation(case)
    except Exception as e:
        print(f"[recommend] Claude failed ({e}); using fallback")
        return fallback_recommendation(case["classification"])
