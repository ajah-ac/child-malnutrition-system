"""NutriCare FastAPI service.
Layer 2: deterministic WHO z-score classification.
Layer 4: care pathway recommendation (Claude + deterministic fallback).
Run: uvicorn main:app --reload --port 8000
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from classify import classify
from recommend import get_recommendation, fallback_recommendation
from predict import predict_risk

app = FastAPI(title="NutriCare ML/Classification Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class AssessmentInput(BaseModel):
    weight: float = Field(..., gt=1.0, lt=50.0)
    height: float = Field(..., gt=30.0, lt=130.0)
    age_months: int = Field(..., ge=0, le=59)
    sex: str = Field(..., pattern="^(male|female)$")
    muac: Optional[int] = Field(None, ge=60, le=250)
    oedema: bool = False
    # USSD sets this to skip the LLM: a USSD session can't wait on Claude's
    # latency and can't fit its output, so it always uses the fast template.
    prefer_fallback: bool = False

@app.get("/health")
def health():
    return {"status": "ok", "service": "classification+recommendation"}

@app.post("/classify")
def do_classify(data: AssessmentInput):
    return classify(data.weight, data.height, data.age_months, data.sex, data.muac, data.oedema)

@app.post("/recommend")
def do_recommend(data: AssessmentInput):
    # Step 1: classify (Layer 2)
    result = classify(data.weight, data.height, data.age_months, data.sex, data.muac, data.oedema)
    # Step 2: build the case object for the recommender
    case = {**data.model_dump(), **result}
    # Step 3: get recommendation. USSD forces the deterministic template;
    # the web path tries Claude first and falls back on any failure.
    rec = fallback_recommendation(result["classification"]) if data.prefer_fallback \
        else get_recommendation(case)
    # Step 4: return everything together
    return {**result, "recommendation": rec}

class RiskInput(BaseModel):
    age_months: int = Field(..., ge=0, le=59)
    sex: int = Field(..., ge=0, le=1, description="1=male, 0=female")
    birth_order: int = Field(..., ge=1, le=20)
    birth_interval: float = Field(..., ge=0, le=300, description="months since previous birth")
    mother_educ: int = Field(..., ge=0, le=3, description="0 none..3 higher")
    wealth: int = Field(..., ge=1, le=5, description="1 poorest..5 richest")
    urban: int = Field(..., ge=0, le=1)
    diarrhea: int = Field(..., ge=0, le=1)
    fever: int = Field(..., ge=0, le=1)
    region: int = Field(..., ge=1, le=5)
    # optional: median-filled by the model when unknown at intake
    birth_weight: Optional[float] = Field(None, ge=500, le=6000, description="birth weight in grams")
    size_at_birth: Optional[int] = Field(None, ge=1, le=5, description="1 very large .. 5 very small")

@app.post("/predict")
def do_predict(data: RiskInput):
    return predict_risk(data.model_dump())

