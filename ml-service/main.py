"""Internal numerical service. NestJS supplies provenance-bearing observations."""
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal, Any
from engine import forecast, VERSION
from pooled import enrich
from projection import project
app=FastAPI(title='TourScope verified-data forecasting',version=VERSION)
class Observation(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id:str;regionId:str;metric:str;unit:str;periodStart:str;periodEnd:str
    granularity:Literal['annual','quarterly','monthly'];value:float|None
    status:Literal['OBSERVED','MISSING','SUPPRESSED','NOT_APPLICABLE']
    sourceId:str;sourceUrl:str;publicationDate:str|None;ingestedAt:str;coverage:str
    methodologicalVersion:str;notes:str;rawFile:str;rawRow:int
    upstreamLineage:str|None=None
    isCumulative:bool=False
    qualityFlags:list[str]=Field(default_factory=list)
class Request(BaseModel):
    model_config=ConfigDict(extra='forbid')
    metric:Literal['overnight_stays','arrivals','establishments','bed_places','rooms','tourism_tax','taxable_accommodation_nights','tourism_index']
    granularity:Literal['annual','quarterly','monthly']
    horizon:int=Field(ge=1,le=12)
    mode:Literal['historical','forecast','nowcast','scenarios','projection']='forecast'
    asOf:str
    observations:list[Observation]=Field(max_length=5000)
    scenarioAssumptions:dict[str,Any]|None=None
    supportingObservations:list[Observation]=Field(default_factory=list,max_length=5000)
    supportingFactors:list[dict[str,Any]]=Field(default_factory=list,max_length=5000)
    factorVersion:str|None=None
@app.get('/health')
def health():return {'status':'ok','engineVersion':VERSION,'syntheticData':False,'multifactorVersion':'multifactor-1.0.0'}
@app.post('/forecast')
def run(request:Request):
    try:
        payload=request.model_dump()
        return enrich(payload,project(payload) if request.mode=='projection' else forecast(payload))
    except (ValueError,TypeError,KeyError) as e:raise HTTPException(422,str(e)) from e

class MultifactorRequest(BaseModel):
    model_config=ConfigDict(extra='forbid')
    regionId:str
    asOf:str
    factorVersion:str
    observations:list[Observation]=Field(max_length=5000)
    factors:list[dict[str,Any]]=Field(max_length=5000)

@app.post('/multifactor')
def multifactor_run(request:MultifactorRequest):
    from multifactor import run
    try:return run(request.model_dump())
    except (ValueError,TypeError,KeyError) as e:raise HTTPException(422,str(e)) from e
