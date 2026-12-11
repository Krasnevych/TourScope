from dataclasses import dataclass
from typing import Dict


@dataclass(frozen=True)
class RegionProfile:
    id: str
    name_uk: str
    name_en: str
    index: int          # 0-based position in the OBLASTS array (mirrors NestJS constants)
    latitude: float
    longitude: float
    is_coastal: bool
    is_carpathian: bool
    is_urban_business: bool
    is_front_line: bool
    is_western_recovery: bool


# Maps the Ukrainian name sent by the NestJS client → profile.
# Both kyiv-oblast and kyiv-city map to 'Київська' in NestJS; we use the kyiv-city
# profile (index 24) because it has a larger base and is more touristically significant.
REGION_PROFILES: Dict[str, RegionProfile] = {
    'Львівська': RegionProfile(
        id='lviv', name_uk='Львівська', name_en='Lviv Oblast',
        index=11, latitude=49.842, longitude=24.031,
        is_coastal=False, is_carpathian=True,
        is_urban_business=False, is_front_line=False, is_western_recovery=True,
    ),
    'Одеська': RegionProfile(
        id='odesa', name_uk='Одеська', name_en='Odesa Oblast',
        index=13, latitude=46.469, longitude=30.74,
        is_coastal=True, is_carpathian=False,
        is_urban_business=False, is_front_line=False, is_western_recovery=False,
    ),
    'Київська': RegionProfile(
        id='kyiv-city', name_uk='Київська', name_en='Kyiv City',
        index=24, latitude=50.45, longitude=30.523,
        is_coastal=False, is_carpathian=False,
        is_urban_business=True, is_front_line=False, is_western_recovery=False,
    ),
    'Закарпатська': RegionProfile(
        id='zakarpattia', name_uk='Закарпатська', name_en='Zakarpattia Oblast',
        index=5, latitude=48.621, longitude=22.288,
        is_coastal=False, is_carpathian=True,
        is_urban_business=False, is_front_line=False, is_western_recovery=True,
    ),
    'Івано-Франківська': RegionProfile(
        id='ivano-frankivsk', name_uk='Івано-Франківська', name_en='Ivano-Frankivsk Oblast',
        index=7, latitude=48.922, longitude=24.711,
        is_coastal=False, is_carpathian=True,
        is_urban_business=False, is_front_line=False, is_western_recovery=True,
    ),
    'Чернівецька': RegionProfile(
        id='chernivtsi', name_uk='Чернівецька', name_en='Chernivtsi Oblast',
        index=22, latitude=48.292, longitude=25.935,
        is_coastal=False, is_carpathian=True,
        is_urban_business=False, is_front_line=False, is_western_recovery=True,
    ),
    'Херсонська': RegionProfile(
        id='kherson', name_uk='Херсонська', name_en='Kherson Oblast',
        index=19, latitude=46.636, longitude=32.617,
        is_coastal=True, is_carpathian=False,
        is_urban_business=False, is_front_line=True, is_western_recovery=False,
    ),
}

# Months that contain at least one Ukrainian public holiday.
# Source: NestJS fallback in RegionsService.isHolidayMonth()
UKRAINIAN_HOLIDAY_MONTHS = frozenset([1, 3, 4, 5, 6, 8, 12])
