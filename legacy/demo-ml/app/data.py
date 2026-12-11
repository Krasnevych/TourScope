"""
Synthetic data generation that mirrors the NestJS `RegionsService` seed logic.

All formulas are kept byte-for-byte equivalent to the TypeScript counterparts so
that the Python service operates on the same data distribution as the NestJS backend.
"""

import math
from typing import Optional

import numpy as np
import pandas as pd

from app.config import REGION_PROFILES, UKRAINIAN_HOLIDAY_MONTHS, RegionProfile


# ---------------------------------------------------------------------------
# Seasonality helpers (mirrors NestJS tourismProfile / syntheticTourismValue)
# ---------------------------------------------------------------------------

_BASE_SEASONAL = [0.74, 0.78, 0.88, 0.96, 1.1, 1.27, 1.45, 1.42, 1.16, 1.02, 0.9, 0.82]


def _shaped_seasonal(profile: RegionProfile) -> list[float]:
    """Compute and normalise the 12-month seasonal multipliers for a region."""
    raw: list[float] = []
    idx = profile.index
    for m_idx, base_val in enumerate(_BASE_SEASONAL):
        month = m_idx + 1
        v = base_val
        if profile.is_coastal:
            if month in (6, 7, 8, 9):
                v *= 1.16
            elif month in (1, 2, 11, 12):
                v *= 0.90
            else:
                v *= 0.98
        if profile.is_carpathian:
            if month in (1, 2, 12):
                v *= 1.18
            elif month in (7, 8):
                v *= 1.08
            else:
                v *= 0.98
        if profile.is_urban_business:
            v = 1.0 + (v - 1.0) * 0.62
            if month in (3, 4, 10, 11):
                v *= 1.06
        if profile.is_front_line:
            if month in (6, 7, 8):
                v *= 0.92
            elif month in (4, 5, 9):
                v *= 1.04
        local_texture = 1.0 + math.sin((idx + 2) * (month + 1) * 1.137) * 0.045
        raw.append(v * local_texture)
    mean = sum(raw) / len(raw)
    return [v / mean for v in raw]


def _region_base(profile: RegionProfile) -> float:
    base = 7800.0 + (profile.index + 1) * 570.0
    if profile.id == 'lviv':
        base += 8000.0
    if profile.id == 'kyiv-city':
        base += 10000.0
    return base


def _trend_rate(profile: RegionProfile) -> float:
    rate = 0.038 + (profile.index % 5) * 0.004
    if profile.is_western_recovery:
        rate += 0.010
    if profile.is_front_line:
        rate -= 0.012
    return rate


def _is_martial_law_gap(year: int) -> bool:
    return year in (2022, 2023, 2024)


def _arrivals(profile: RegionProfile, seasonal: list[float], year: int, month: int) -> Optional[float]:
    if _is_martial_law_gap(year):
        return None

    base = _region_base(profile)
    years_since_2015 = year - 2015
    long_run_trend = 1.0 + years_since_2015 * _trend_rate(profile)

    if year >= 2023:
        post_war_base = (
            0.58 if profile.is_front_line else
            0.88 if profile.is_western_recovery else 0.76
        )
        post_war_recovery = (
            0.045 if profile.is_front_line else
            0.075 if profile.is_western_recovery else 0.06
        )
        post_war_adj = post_war_base + min(0.28, (year - 2023) * post_war_recovery)
    else:
        post_war_adj = 1.0

    local_cycle = 1.0 + math.sin(years_since_2015 * 0.87 + profile.index * 0.61) * 0.025
    return round(base * seasonal[month - 1] * long_run_trend * post_war_adj * local_cycle)


# ---------------------------------------------------------------------------
# Exogenous features
# ---------------------------------------------------------------------------

def uah_usd(year: int, month: int) -> float:
    months_since_2015 = (year - 2015) * 12 + month - 1
    return round(22.0 + months_since_2015 * 0.13 + (8.0 if year >= 2022 else 0.0), 2)


def cpi_index(year: int, month: int) -> float:
    months_since_2015 = (year - 2015) * 12 + month - 1
    return round(100.0 + months_since_2015 * 0.35 + (12.0 if year >= 2022 else 0.0), 2)


def avg_temp_c(profile: RegionProfile, year: int, month: int) -> float:
    seasonal_temp = [-3, -1, 4, 11, 17, 21, 24, 23, 18, 11, 5, 0][month - 1]
    longitude_effect = (profile.longitude - 30.0) * 0.08
    return round(seasonal_temp - longitude_effect + (year - 2015) * 0.03, 1)


def precip_mm(profile: RegionProfile, month: int) -> float:
    seasonal = [38, 34, 42, 50, 67, 82, 74, 62, 51, 45, 43, 41][month - 1]
    return round(seasonal * (1.0 + ((profile.latitude % 3) - 1.0) * 0.04), 1)


def trends_index(profile: RegionProfile, seasonal: list[float], year: int, month: int) -> float:
    trend_interest_base = 34.0 + (profile.index % 7) * 4.0 + (8.0 if profile.is_western_recovery else 0.0)
    base = trend_interest_base + (year - 2015) * 0.45
    weekly = [
        max(0.0, min(100.0, base * (0.72 + seasonal[month - 1] * 0.36) + w * 1.5))
        for w in range(4)
    ]
    return round(sum(weekly) / 4, 2)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def build_training_dataframe(profile: RegionProfile) -> pd.DataFrame:
    """
    Return a DataFrame covering 2015-01 to 2025-12 (132 rows).

    Columns
    -------
    ds              : month-start Timestamp
    y               : arrivals (float or NaN for martial-law gap months 2022-2024)
    uah_usd         : UAH/USD exchange rate
    cpi_index       : Consumer Price Index (2015 base = 100)
    trends_index    : Google Trends-style monthly interest (0-100)
    avg_temp_c      : Average temperature °C
    precip_mm       : Monthly precipitation mm
    is_holiday_month: 1 if month contains a Ukrainian public holiday else 0
    month_sin       : sin(2π·month/12)
    month_cos       : cos(2π·month/12)
    """
    seasonal = _shaped_seasonal(profile)
    records = []
    for year in range(2015, 2026):
        for month in range(1, 13):
            records.append({
                'ds': pd.Timestamp(year, month, 1),
                'y': _arrivals(profile, seasonal, year, month),
                'uah_usd': uah_usd(year, month),
                'cpi_index': cpi_index(year, month),
                'trends_index': trends_index(profile, seasonal, year, month),
                'avg_temp_c': avg_temp_c(profile, year, month),
                'precip_mm': precip_mm(profile, month),
                'is_holiday_month': int(month in UKRAINIAN_HOLIDAY_MONTHS),
                'month_sin': math.sin(2.0 * math.pi * month / 12.0),
                'month_cos': math.cos(2.0 * math.pi * month / 12.0),
            })
    df = pd.DataFrame(records)
    df['y'] = pd.to_numeric(df['y'], errors='coerce')
    return df


def build_future_row(profile: RegionProfile, year: int, month: int, seasonal: list[float]) -> dict:
    """
    Build the exogenous feature dict for a single future month.
    `seasonal` must be the normalised seasonal multipliers for `profile`.
    """
    return {
        'uah_usd': uah_usd(year, month),
        'cpi_index': cpi_index(year, month),
        'trends_index': trends_index(profile, seasonal, year, month),
        'avg_temp_c': avg_temp_c(profile, year, month),
        'precip_mm': precip_mm(profile, month),
        'is_holiday_month': int(month in UKRAINIAN_HOLIDAY_MONTHS),
        'month_sin': math.sin(2.0 * math.pi * month / 12.0),
        'month_cos': math.cos(2.0 * math.pi * month / 12.0),
    }


def get_seasonal(profile: RegionProfile) -> list[float]:
    return _shaped_seasonal(profile)
