
"""NutriCare FastAPI service.
Layer 2: deterministic WHO z-score classification.
Layer 4: care pathway recommendation (Claude + deterministic fallback).
Run: uvicorn main:app --reload --port 8000
"""
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from classify import classify
from recommend import get_recommendation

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
    # Step 3: get recommendation (Claude, or fallback)
    rec = get_recommendation(case)
    # Step 4: return everything together
    return {**result, "recommendation": rec}
