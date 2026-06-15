# FlowTrip Forecast & Prediction System — Complete Guide

## Overview

The FlowTrip application uses **three different forecasting models** to predict tourism arrivals (guest numbers) for Ukrainian regions:

1. **HOLT_WINTERS** — Exponential smoothing ensemble with multiple decomposition methods (default)
2. **MLR** — Multiple Linear Regression with engineered features (macro/weather/trends)
3. **PROPHET_XGBOOST** — External Python service using advanced ML techniques

All forecasts are generated for a specified **horizon** (1–60 months) and include confidence intervals (80% and 95%).

---

## 1. Data Pipeline & Preparation

### 1.1 Raw Data Collection

The system collects tourism data from the database:
- **Tourism metrics**: Monthly arrivals, nights stayed, foreigners
- **Exogenous features**: Weather, macroeconomic indicators, Google Trends, public holidays
- **Geographic scope**: Multiple Ukrainian regions (oblasts)
- **Time range**: Training data from 2015–2024 (9 years)
- **Data gap**: Martial law period (2022–2024) handled with interpolation

**Data structure** (`TimeSeriesPoint`):
```typescript
{
  year: number
  month: number
  value: number | null        // Arrivals/nights count
  isMartialLawGap: boolean
}
```

### 1.2 Gap Interpolation — Handling Martial Law Period

**File**: [backend/src/timeseries/interpolation.service.ts](backend/src/timeseries/interpolation.service.ts)

The martial law period (2022–2024) has missing/unreliable data. The system uses **seasonal interpolation** to fill gaps intelligently.

#### Problem Setup

**Example scenario**:
```
2021-12 (Dec): 45,000 arrivals ← last valid data
2022-01 to 2024-12: GAP (36 months of missing data due to martial law)
2025-01 (Jan): 48,000 arrivals ← first valid data after gap
```

**Seasonal indices** (multiplicative factors):
```
[0.74, 0.78, 0.88, 0.96, 1.10, 1.27, 1.45, 1.42, 1.16, 1.02, 0.90, 0.82]
↑     ↑     ↑     ↑     ↑     ↑     ↑     ↑     ↑     ↑     ↑     ↑
Jan   Feb   Mar   Apr   May   Jun   Jul   Aug   Sep   Oct   Nov   Dec
```
These factors represent seasonal patterns in tourism (summer peaks, winter troughs).

#### Algorithm: Multiplicative Seasonal Interpolation

```
Input: 
  - series: TimeSeriesPoint[] with gaps marked as null or isMartialLawGap=true
  - seasonalIndices: [0.74, 0.78, ..., 0.82]  (12 monthly factors)

Process:
1. Identify gap boundaries
   - preAnchorIndex: Last valid data point before gap (2021-12, index=119)
   - postAnchorIndex: First valid data point after gap (2025-01, index=156)
   - gapIndices: All indices between [120, 121, ..., 155] (36 months)

2. Extract anchor values
   - preValue = series[119].value = 45,000
   - postValue = series[156].value = 48,000
   - totalSteps = 156 - 119 = 37

3. Compute seasonal baseline
   - seasonalAverage = mean([0.74, 0.78, ..., 0.82]) ≈ 1.00
   - safeSeasonal = 1.00

4. For each gap month at index i:
   - progress = (i - 119) / 37
   - linearTrend = 45,000 + (48,000 - 45,000) × progress
   - seasonal = seasonalIndices[(month - 1) % 12]
   - multiplier = seasonal / seasonalAverage
   - interpolated = max(0, linearTrend × multiplier)
   
Example for 2022-06 (June, index=125, progress=0.162):
   ├─ linearTrend = 45,000 + 3,000 × 0.162 = 45,486
   ├─ seasonal = seasonalIndices[5] = 1.27 (June is high season)
   ├─ multiplier = 1.27 / 1.00 = 1.27
   └─ result = 45,486 × 1.27 = 57,767  (summer peak maintained!)

5. Return filled array with no gaps
```

#### Mathematical Formulation

For gap month at index `i` with month `m`:

$$\text{filled}[i] = \max(0, \text{linear}_i \times \frac{s_m}{\bar{s}})$$

where:
- $\text{linear}_i = v_{pre} + (v_{post} - v_{pre}) \times \frac{i - i_{pre}}{i_{post} - i_{pre}}$
- $s_m$ = seasonal factor for month m
- $\bar{s}$ = mean seasonal factor

**Key insight**: The linear trend component captures the overall direction (45K→48K), while the seasonal component rescales monthly values to maintain historical seasonal patterns.

#### Why Multiplicative (not Additive)?

- **Additive**: `value = trend + seasonal` (errors grow with trend level)
- **Multiplicative**: `value = trend × seasonal` (errors scale proportionally)

Tourism is multiplicative because:
- High-season increases are larger in absolute terms (20K more arrivals in summer)
- Relative seasonal patterns are stable (summer is always ~1.27× average)
- Low-magnitude seasons don't require as much variation

#### Validation

- **No negative values**: `max(0, ...)`  
- **Plausible range**: ~45K (pre) to ~48K (post), scaled by seasonal factors
- **Seasonal preservation**: Each month maintains its expected seasonal character

### 1.3 Data Normalization (for MLR)

**File**: [backend/src/timeseries/feature.service.ts](backend/src/timeseries/feature.service.ts)

Features are **min-max normalized** (also called feature scaling) per column to ensure comparable scales:

#### Why Normalization?

Without normalization, features with different scales dominate the model:

```
Feature Matrix (14 features per row):
┌─────────┬─────────┬────────┬────────────┬──────────┐
│ lag1    │ lag3    │ ... │  uahUsd  │  trendsIdx │
├─────────┼─────────┼────────┼────────────┼──────────┤
│ 42,000  │ 51,000  │ ... │  28.5    │  1,250     │
│ 45,300  │ 48,200  │ ... │  29.1    │  1,320     │
│ 38,900  │ 52,100  │ ... │  27.8    │  1,100     │
│ ...     │ ...     │ ... │  ...     │  ...       │
└─────────┴─────────┴────────┴────────────┴──────────┘

Problem: lag1 scale is 40,000–50,000 while uahUsd scale is 25–35
         → Normal equations become numerically unstable
         → uahUsd coefficient becomes artificially large/small
```

#### Min-Max Scaling Formula

For each feature column j:

$$\text{normalized}_{ij} = \frac{x_{ij} - \min_j}{\max_j - \min_j}$$

**Example** for uahUsd column with min=25.5, max=31.2:

```
Original: [28.5, 29.1, 27.8, ...]
          
Normalized:
├─ 28.5 → (28.5 - 25.5) / (31.2 - 25.5) = 3.0 / 5.7 = 0.526
├─ 29.1 → (29.1 - 25.5) / 5.7 = 3.6 / 5.7 = 0.632
├─ 27.8 → (27.8 - 25.5) / 5.7 = 2.3 / 5.7 = 0.404
└─ ...

Result: [0.526, 0.632, 0.404, ...] (all in [0, 1])
```

#### After Normalization

```
Normalized Feature Matrix:
┌──────────┬──────────┬────────┬──────────┬──────────┐
│ lag1_n   │ lag3_n   │ ... │  uahUsd_n │ trends_n │
├──────────┼──────────┼────────┼──────────┼──────────┤
│ 0.847    │ 0.923    │ ... │  0.526   │  0.512   │
│ 0.910    │ 0.869    │ ... │  0.632   │  0.541   │
│ 0.778    │ 0.941    │ ... │  0.404   │  0.451   │
│ ...      │ ...      │ ... │  ...     │  ...     │
└──────────┴──────────┴────────┴──────────┴──────────┘

Now all features are on comparable scale [0, 1]!
```

#### Benefits

1. **Numerical stability**: Avoids overflow/underflow in matrix inversion
2. **Fair coefficient comparison**: $\beta_j$ magnitude reflects actual importance
3. **Faster convergence**: Optimization algorithms converge faster on normalized data
4. **Interpretability**: Coefficients are on comparable scale

#### Implementation in Code

```typescript
normalizeColumns(rows: number[][]): number[][] {
  // 1. Find min/max for each column
  const mins = [40000, 48000, ..., 25.5, 1050]    // per feature
  const maxes = [52000, 55000, ..., 31.2, 1450]   // per feature
  
  // 2. Apply formula to each element
  return rows.map(row =>
    row.map((value, columnIndex) => {
      const range = maxes[columnIndex] - mins[columnIndex]
      return range === 0 ? 0 : (value - mins[columnIndex]) / range
    })
  )
}
```

#### Special Cases

- **Constant feature** (min = max): Returns 0 for all values (feature has no variance)
- **Out-of-range values** during prediction: Values below min → negative, above max → > 1
  - Models learn patterns within training range; extrapolation uses learned coefficients

---

## 2. Forecasting Models

### 2.1 HOLT_WINTERS — Exponential Smoothing Ensemble

**File**: [backend/src/timeseries/deterministic-forecast.service.ts](backend/src/timeseries/deterministic-forecast.service.ts)

**Purpose**: Capture trend and seasonality in tourism data using three complementary time series methods.

### 2.1 HOLT_WINTERS — Exponential Smoothing Ensemble

**File**: [backend/src/timeseries/deterministic-forecast.service.ts](backend/src/timeseries/deterministic-forecast.service.ts)

**Purpose**: Capture trend and seasonality in tourism data using three complementary time series methods combined into an ensemble.

---

#### Algorithm Overview

The system implements a **deterministic forecast engine (version 2.0)** that combines three independent models:

1. **Model A: OLS Regression with Fourier Components**
2. **Model B: Damped Holt-Winters Exponential Smoothing**
3. **Model C: Robust STL (Seasonal-Trend decomposition)**

These three models are fitted independently, their forecasts are combined via ensemble (equal weights or median), and the result includes confidence intervals from rolling-origin validation.

---

#### MODEL A: OLS + Fourier Regression

**Purpose**: Capture trend and seasonal patterns using linear regression with harmonic components.

##### Fourier Series for Seasonality

Seasonal patterns are modeled using sine and cosine functions (Fourier components):

$$y_t = \beta_0 + \beta_1 t + \sum_{k=1}^{K} \left[ \beta_{2k} \sin\left(\frac{2\pi k t}{12}\right) + \beta_{2k+1} \cos\left(\frac{2\pi k t}{12}\right) \right] + \epsilon_t$$

where:
- $t$ = time index (1, 2, 3, ..., 120)
- $K$ = number of Fourier pairs (selected automatically, typically 2-4)
- Period = 12 (monthly seasonality)
- $\beta$ coefficients = regression parameters

##### Example: 2 Fourier Pairs (K=2)

For month t=6 (June):

```
φ₁(t) = sin(2π × 1 × 6 / 12) = sin(π) = 0
ψ₁(t) = cos(2π × 1 × 6 / 12) = cos(π) = -1

φ₂(t) = sin(2π × 2 × 6 / 12) = sin(2π) = 0
ψ₂(t) = cos(2π × 2 × 6 / 12) = cos(2π) = 1
```

**Interpretation**: 
- First pair: Annual seasonality (1 cycle/year)
- Second pair: Semi-annual seasonality (2 cycles/year)
- As you add more pairs, you capture finer seasonal details

##### Design Matrix Construction

```
X = [1,   t,   sin(2πt/12),  cos(2πt/12),  sin(4πt/12),  cos(4πt/12), ... ]
    [1,   1,   0.000,        1.000,         0.000,        1.000      ]
    [1,   2,   0.500,        0.866,         0.866,        0.500      ]
    [1,   3,   0.866,        0.500,         1.000,        0.000      ]
    [1,   4,   1.000,        0.000,         0.866,       -0.500      ]
    [1,   5,   0.866,       -0.500,         0.500,       -0.866      ]
    [1,   6,   0.500,       -0.866,         0.000,       -1.000      ]
    ... (120 rows for 120-month series)

y = [y₁, y₂, y₃, ..., y₁₂₀]ᵀ  (observed arrivals)
```

##### OLS Solution (Normal Equations)

$$\hat{\beta} = (X^T X)^{-1} X^T y$$

```
Interpretation:
├─ (X^T X)⁻¹: Information matrix inverse (covariance structure)
├─ X^T y: Cross-correlation between features and target
└─ Result: Coefficients that minimize Σ(y - ŷ)²
```

##### Structural Break Detection

The Pettitt test identifies **level shifts** (structural breaks) in the series:

```
Example time series:
year 2015-2020: ~45K arrivals per month (stable)
year 2020-03: COVID → level drops to ~5K (structural break!)
year 2020-04 onwards: ~5K-20K (new level with increased volatility)
```

**Pettitt Test Algorithm**:

1. Compute Mann-Whitney statistic at each time t:
   $$U_t = \sum_{i=1}^{t} \sum_{j=t+1}^{n} \text{sign}(y_j - y_i)$$

2. Find maximum deviation:
   $$t^* = \arg\max_t |U_t|$$

3. If p-value < 0.05, confirmed break point exists

**Intervention Variables** for detected breaks:

```
Additive Outlier (AO):
├─ Shock at specific time point
├─ One-time impact (pulse)
└─ X[t, intervention_col] = 1 if t == break_index else 0

Level Shift (LS):
├─ Permanent change in level
├─ Impact from break_index onwards
└─ X[t, intervention_col] = 1 if t >= break_index else 0

Temporary Change (TC):
├─ Gradual recovery to original level
├─ Decay parameter: δ = 0.7
└─ X[t, intervention_col] = δ^(t - break_index) if t >= break_index else 0
```

##### Model A Forecast

Given fitted OLS model and Fourier basis:

$$\hat{y}_{t+h} = \hat{\beta}_0 + \hat{\beta}_1(t+h) + \sum_{k=1}^{K} \left[ \hat{\beta}_{2k} \sin\left(\frac{2\pi k (t+h)}{12}\right) + ... \right]$$

**Example**: Forecast for next 6 months (h=1 to 6):

```
Fitted model: y = 50,000 - 100t + 5,000sin(2πt/12) - 3,000cos(2πt/12) + ...

Forecast for month 121 (h=1):
├─ Intercept: 50,000
├─ Linear trend: -100 × 121 = -12,100
├─ Seasonal: 5,000 × sin(2π×121/12) ≈ 5,000 × 0.5 ≈ 2,500
├─ Seasonal: -3,000 × cos(2π×121/12) ≈ -3,000 × 0.866 ≈ -2,598
└─ Total: 50,000 - 12,100 + 2,500 - 2,598 ≈ 37,802
```

---

#### MODEL B: Damped Holt-Winters Exponential Smoothing

**Purpose**: Adaptive exponential smoothing that learns time-varying level, trend, and seasonality.

##### State Space Representation

The model maintains three state variables updated each time step:

**Level** $L_t$ (local average):
$$L_t = \alpha y_t + (1-\alpha)(L_{t-1} + \phi T_{t-1})$$

where:
- $\alpha$ ∈ [0.1, 0.9] = level smoothing parameter
- $y_t$ = observed value
- $L_{t-1}$ = previous level
- $\phi T_{t-1}$ = damped trend contribution ($\phi$ ≈ 0.7 dampening)

**Trend** $T_t$ (direction of change):
$$T_t = \beta(L_t - L_{t-1}) + (1-\beta)\phi T_{t-1}$$

where:
- $\beta$ ∈ [0.1, 0.4] = trend smoothing parameter
- $(L_t - L_{t-1})$ = observed change
- $\phi T_{t-1}$ = damped previous trend

**Seasonality** $S_t$ (multiplicative seasonal factors):
$$S_t = \gamma \frac{y_t}{L_t} + (1-\gamma) S_{t-12}$$

where:
- $\gamma$ ∈ [0.1, 0.5] = seasonal smoothing parameter
- $\frac{y_t}{L_t}$ = observed seasonal ratio
- $S_{t-12}$ = seasonal factor from 12 months ago

##### Initialization

For 120-month series:

```
First 12 months are used to initialize seasonal factors:
Season₁ = mean(months 1-12) = S₀

Months 13-24 provide second anchor:
Season₂ = mean(months 13-24) = S₁

Level initialization:
L₁₂ = (Season₁ + Season₂) / 2 ≈ average of first two years

Trend initialization:
T₁₂ = (Season₂ - Season₁) / 12 ≈ slope between first two years
```

##### Recursive Forecasting

One-step ahead forecast:
$$\hat{y}_{t|t-1} = (L_{t-1} + \phi T_{t-1}) \times S_{t-12}$$

Multi-step ahead forecast (h=1 to H):
$$\hat{y}_{t+h|t} = (L_t + h \times \phi^h \times T_t) \times S_{t+h-12}$$

where $\phi^h$ (dampening raised to power h) causes trend to flatten for distant horizons.

**Example**: 6-month forecast from trained state:

```
State at t=120:
├─ L₁₂₀ = 48,500 (current level)
├─ T₁₂₀ = 200 (slight uptrend)
├─ S₁₀₉ = 1.10, S₁₁₀ = 1.27, ..., S₁₂₀ = 0.82 (seasonal factors)
├─ α = 0.3, β = 0.15, γ = 0.3, φ = 0.7

Month 121 (h=1, Jan):
├─ Damped trend: 0.7¹ × 200 = 140
├─ Level effect: L₁₂₀ + φ¹T₁₂₀ = 48,500 + 140 = 48,640
├─ Seasonal: S₁₀₉ = 1.10 (January seasonal)
└─ Forecast: 48,640 × 1.10 = 53,504

Month 122 (h=2, Feb):
├─ Damped trend: 0.7² × 200 = 98
├─ Level effect: 48,500 + 2×98 = 48,696
├─ Seasonal: S₁₁₀ = 1.27 (February seasonal)
└─ Forecast: 48,696 × 1.27 = 61,844

Month 125 (h=5, May):
├─ Damped trend: 0.7⁵ × 200 = 33
├─ Level effect: 48,500 + 5×33 = 48,665
├─ Seasonal: S₁₁₃ = 0.96
└─ Forecast: 48,665 × 0.96 = 46,718
```

##### Parameter Optimization

Grid search over parameter space:
```
Best combination minimizes RMSE on holdout (last 12 months):

Try all combinations:
  for α in [0.1, 0.2, ..., 0.9]:        (9 values)
    for β in [0.1, 0.2, 0.3, 0.4]:      (4 values)
      for γ in [0.1, 0.2, ..., 0.5]:    (5 values)
        params = {α, β, γ, φ=0.7}
        forecast = fit_and_forecast(train, params, horizon=12)
        rmse = sqrt(mean((holdout - forecast)²))
        if rmse < best_rmse:
          best_params = params
          best_rmse = rmse

Total: 9 × 4 × 5 = 180 combinations tested
Best combination selected based on validation RMSE
```

---

#### MODEL C: Robust STL Decomposition

**Purpose**: Decompose series into trend, seasonality, and residuals using robust loess smoothing.

##### STL Algorithm

**STL** = Seasonal-Trend decomposition using Loess

Step 1: **Centered Moving Average (CMA)**

Compute trend as 12-month centered average:

$$T_t = \frac{1}{12} \sum_{j=-6}^{5} y_{t+j} \text{ (for odd periods)}$$

For even periods (12 months), use weighted average:
$$T_t = \frac{1}{2}\left[ \frac{1}{12}\sum_{j=-5}^{6} y_{t+j} + \frac{1}{12}\sum_{j=-6}^{5} y_{t+j} \right]$$

**Example** for month 13 (center between months 7-18):

```
T₁₃ = (y₇ + y₈ + ... + y₁₈) / 12
    = (y₇ + y₈ + y₉ + y₁₀ + y₁₁ + y₁₂ + y₁₃ + y₁₄ + y₁₅ + y₁₆ + y₁₇ + y₁₈) / 12
```

Months 1-6 and 115-120 cannot be centered → trend = null

Step 2: **Seasonal Component**

For each month m (1 to 12), detrend and average across years:

$$\text{detrended}_t = y_t - T_t$$

$$S_m = \text{mean}(\text{detrended}_t \text{ for all } t \text{ where } (t \bmod 12) = m)$$

**Centering**:
$$S'_m = S_m - \text{mean}(S_1, ..., S_{12})$$

**Example** for January (month 1):

```
Detrended values for January: [y₁ - T₁, y₁₃ - T₁₃, y₂₅ - T₂₅, ..., y₁₀₉ - T₁₀₉]
                             = [NA, 2500, 2300, 2100, ..., 2400]  (T₁ is NA)
Seasonal[Jan] = mean(2500, 2300, 2100, ..., 2400) = 2,250

After centering:
S'[Jan] = 2,250 - mean_all_months
        = 2,250 - 1,000 = 1,250  (positive = above average)
```

Step 3: **Remainder (Residuals)**

$$R_t = y_t - T_t - S'_t$$

**Example**:

```
Month 13 (Jan, second year):
├─ Observed: y₁₃ = 52,000
├─ Trend: T₁₃ = 48,000
├─ Seasonal: S'[Jan] = 1,250
├─ Remainder: 52,000 - 48,000 - 1,250 = 2,750
└─ Interpretation: Trend is 48K, seasonal boost is 1.25K, unexplained 2.75K
```

##### Robust STL Extensions

To handle outliers, robust STL uses **iterative weighted loess**:

1. Fit initial STL
2. Compute residuals $R_t$
3. Compute weights based on residual size:
   - Large residuals → low weight (outliers downweighted)
   - Small residuals → high weight
4. Re-fit STL using weights
5. Repeat until convergence

##### Forecasting from STL

**Trend Extrapolation** (Theil-Sen robust slope):

Last 24 months of trend: $T_{97}, T_{98}, ..., T_{120}$

Robust slope estimation (median of pairwise slopes):
$$\hat{\text{slope}} = \text{median}\left( \frac{T_j - T_i}{j - i} \text{ for all } i < j \right)$$

This gives a robust trend direction that ignores extreme changes.

**Seasonal Recycling**:

For horizon h:
$$\hat{S}_{t+h} = S_{(t+h-1 \bmod 12) + 1}$$

(Reuse 12-month seasonal pattern)

**Forecast Combination**:

$$\hat{y}_{t+h} = \hat{T}_{t+h} + \hat{S}_{t+h}$$

---

#### Ensemble Combination Strategy

After three models are fitted independently, their forecasts are combined:

##### Equal Weights (Simple Average)

$$\hat{y}_{\text{ensemble}} = \frac{\hat{y}_{\text{OLS}} + \hat{y}_{\text{HW}} + \hat{y}_{\text{STL}}}{3}$$

**Advantage**: Simple, robust to individual model failures

##### Median Guard (Robust Combination)

$$\hat{y}_{\text{ensemble}} = \text{median}(\hat{y}_{\text{OLS}}, \hat{y}_{\text{HW}}, \hat{y}_{\text{STL}})$$

**Advantage**: If one model is wildly off, median ignores it

**Example**:

```
Month 121 forecasts:
├─ OLS: 48,000
├─ HW: 51,500
├─ STL: 49,200
└─ Median: 49,200

If OLS model breaks:
├─ OLS: 5,000 (outlier!)
├─ HW: 51,500
├─ STL: 49,200
└─ Median: 49,200 (ignores outlier)
```

##### Selection Logic

System chooses between equal weights and median guard based on forecast spread.
If models disagree significantly → use median (more robust).
If models agree closely → equal weights are fine.

---

#### Log Transform Option

**When to use**: Series has exponential growth or high variability

$$z_t = \log_1p(y_t) = \log(1 + y_t)$$

**Fitting**: All three models fit on log scale (stabilized variance)

**Forecasting**: Convert back via inverse:

$$\hat{y}_{t+h} = e^{\hat{z}_{t+h}} - 1$$

**Advantage**: 
- Exponential growth is linear on log scale
- Seasonal patterns multiplicative (natural for tourism)
- Confidence intervals more symmetric

### 2.2 MLR — Multiple Linear Regression with Features

**Files**: 
- [backend/src/timeseries/mlr.service.ts](backend/src/timeseries/mlr.service.ts)
- [backend/src/timeseries/feature.service.ts](backend/src/timeseries/feature.service.ts)

**Purpose**: Predict arrivals using interpretable exogenous features (macro/weather/holidays) based on linear relationships.

---

#### Feature Engineering (14 Features)

Each month requires 14 carefully engineered features that capture temporal patterns, external factors, and seasonality:

##### 1. **Temporal Autoregressive Features** (4 features)

These capture momentum and seasonality from historical arrivals:

| Feature | Definition | Intuition |
|---------|-----------|-----------|
| `lag1` | $y_{t-1}$ | Previous month's arrivals (immediate momentum) |
| `lag3` | $y_{t-3}$ | Arrivals 3 months ago (quarterly pattern) |
| `lag6` | $y_{t-6}$ | Arrivals 6 months ago (half-yearly) |
| `lag12` | $y_{t-12}$ | Arrivals 12 months ago (year-over-year, captures annual seasonality) |

**Example** for month t=14 (February of year 2):

```
Arrivals: [y₁, y₂, y₃, ..., y₁₂, y₁₃, y₁₄, ...]
Indices:  [1,  2,  3,  ..., 12,  13,  14,  ...]

lag1[14]  = y₁₃ = arrivals in January year 2
lag3[14]  = y₁₁ = arrivals in November year 1
lag6[14]  = y₈  = arrivals in August year 1
lag12[14] = y₂  = arrivals in February year 1
```

##### 2. **Temporal Smoothing Features** (2 features)

These reduce noise and capture medium-term trends:

| Feature | Formula | Intuition |
|---------|---------|-----------|
| `rolling3Avg` | $(y_{t-1} + y_{t-2} + y_{t-3}) / 3$ | 3-month trend smoothing |
| `rolling6Avg` | $(y_{t-1} + ... + y_{t-6}) / 6$ | 6-month trend smoothing |

**Mathematical role**: Removes noise, improves stability when combined with lags

**Example**:

```
Arrivals:      [45000, 43000, 47000, 46000, 48000, 52000, 50000, ...]
rolling3Avg[8] = (48000 + 46000 + 47000) / 3 = 47000
rolling6Avg[8] = (48000 + 46000 + 47000 + 43000 + 45000 + 52000) / 6 = 47833
```

##### 3. **Macroeconomic Features** (2 features)

These capture the relationship between economic conditions and tourism:

| Feature | Source | Range | Intuition |
|---------|--------|-------|-----------|
| `uahUsd` | Exchange rate snapshot | 25–32 UAH per USD | Stronger UAH (lower rate) → more arrivals (cheaper trips) |
| `cpiIndex` | Consumer Price Index | 1000–1500 | Higher CPI → less discretionary spending on tourism |

**Interpretation of coefficients**:
- Negative $\beta_{\text{uahUsd}}$: If UAH strengthens, arrivals decrease (exports become less competitive)
- Negative $\beta_{\text{cpi}}$: Higher inflation → fewer tourists

**Example data**:

```
Month: 2024-06  2024-07  2024-08
uahUsd: 27.5    28.1     29.3
cpiIdx: 1240    1245     1250
arrivals: 62000 60000    58000  (inverse correlation with CPI)
```

##### 4. **Trends Feature** (1 feature)

| Feature | Source | Range | Intuition |
|---------|--------|-------|-----------|
| `trendsIndex` | Google Trends weekly data | 1000–1500 | Search volume for "visit Ukraine" / "tourism" |

**Aggregation**: Weekly trends averaged to monthly level

```
Week 1 of June: 1230
Week 2 of June: 1250
Week 3 of June: 1240
Week 4 of June: 1270

trendsIndex[June] = (1230 + 1250 + 1240 + 1270) / 4 = 1247
```

**Interpretation**: Lagged indicator of future arrivals (people search before booking)

##### 5. **Weather Features** (2 features)

| Feature | Source | Range | Intuition |
|---------|--------|-------|-----------|
| `avgTempC` | Weather station average | 5–25°C | Warm weather drives tourism |
| `precipMm` | Monthly precipitation | 20–100 mm | Heavy rain discourages arrivals |

**Example impact**:
- Summer (Jun-Aug): 20–25°C, 30–50 mm → High arrivals (40K–60K)
- Winter (Dec-Feb): 0–5°C, 40–80 mm → Low arrivals (10K–20K)

##### 6. **Seasonal Indicators** (3 features)

These capture the annual seasonal cycle using trigonometric encoding:

| Feature | Formula | Interpretation |
|---------|---------|-----------------|
| `monthSin` | $\sin(2\pi m / 12)$ where m ∈ [1,12] | Captures annual seasonality (sine component) |
| `monthCos` | $\cos(2\pi m / 12)$ | Captures annual seasonality (cosine component) |
| `isHolidayMonth` | 1 if public holidays exist, 0 otherwise | Holiday boost indicator |

**Why sine and cosine?**

These provide a **circular encoding** of the month that respects periodicity:

```
Month  Sin        Cos        Interpretation
1(Jan) 0.259      0.966      Winter start
2(Feb) 0.500      0.866
3(Mar) 0.707      0.707
4(Apr) 0.866      0.500
5(May) 0.966      0.259
6(Jun) 1.000      0.000      Summer peak (sin=max, cos=neutral)
7(Jul) 0.966     -0.259
8(Aug) 0.866     -0.500
9(Sep) 0.707     -0.707
10(Oct) 0.500    -0.866
11(Nov) 0.259    -0.966
12(Dec) 0.000    -1.000      Winter trough (sin=min, cos=max neg)
```

**Advantage over one-hot encoding**:
- Only 2 features (not 12), more efficient
- Continuous representation (December→January is smooth)
- Models naturally capture that Jan and Dec are adjacent

**Holiday example**:

```
June 2024: Contains Constitution Day (June 28) → isHolidayMonth = 1
May 2024: No major public holidays → isHolidayMonth = 0
```

---

#### Feature Matrix Construction

The 14 features are organized into a **design matrix** X where:
- Rows = months (one row per month starting from month 13, since lag12 requires 12 prior months)
- Columns = 14 features
- Target = arrivals at that month

**Complete Example**: 3-month snippet for Kyiv region

```
Month    lag1   lag3   lag6   lag12  roll3  roll6   uah  cpi   trnd  temp prec  sinM  cosM  hol
2023-01  48000  52000  45000  42000  48667  48333   28.5 1240  1210  2.5  45    0.26  0.97  1
2023-02  45000  48000  48000  45000  47667  47833   28.1 1245  1220  3.2  50    0.50  0.87  0
2023-03  43000  43000  52000  48000  45333  47000   28.3 1250  1215  8.1  40    0.71  0.71  0
2023-04  48000  45000  43000  52000  45333  47167   28.0 1255  1230  15.0 35    0.87  0.50  0
2023-05  52000  48000  45000  43000  47667  47167   27.8 1260  1250  20.1 25    0.97  0.26  0
2023-06  50000  52000  48000  45000  51333  47667   27.5 1265  1300  23.5 20    1.00  0.00  1
...
```

**Target vector y**:
```
y = [arrivals of month 2023-01, 2023-02, ..., 2024-12]
  = [48000, 45000, 43000, 48000, 52000, 50000, ..., 51000]
```

---

#### OLS Fitting (Normal Equations)

Multiple Linear Regression model:

$$y = X \beta + \epsilon$$

where:
- $X$ = 108×15 feature matrix (108 months, 15 including bias column)
- $\beta$ = [bias, $\beta_1$, $\beta_2$, ..., $\beta_{14}$] coefficients (15 parameters)
- $y$ = [arrivals₁, arrivals₂, ..., arrivals₁₀₈] targets
- $\epsilon$ = residuals (errors)

##### Least Squares Solution

Minimize sum of squared residuals:

$$\min_{\beta} \|\mathbf{y} - X\beta\|^2 = \min_{\beta} \sum_{i=1}^{108} (y_i - \hat{y}_i)^2$$

**First-order conditions** (gradient = 0):

$$\frac{\partial}{\partial \beta} \|y - X\beta\|^2 = -2X^T(y - X\beta) = 0$$

**Normal equations**:

$$X^T X \beta = X^T y$$

**Solution**:

$$\hat{\beta} = (X^T X)^{-1} X^T y$$

**Interpretation**:
- $(X^T X)$: Feature covariance matrix (15×15)
- $(X^T X)^{-1}$: Inverse (information matrix)
- $X^T y$: Cross-correlations between features and target
- $\hat{\beta}$: Coefficients that minimize prediction error

##### Numerical Implementation

```typescript
// Step 1: Add bias column
X_biased = [[1, 45000, 52000, ..., 0.26],   // Month 1
            [1, 48000, 43000, ..., 0.50],   // Month 2
            ...
            [1, 52000, 48000, ..., 1.00]]   // Month 108

// Step 2: Compute XTX
XTX = X_biased.transpose() @ X_biased    // 15×15 matrix

// Step 3: Add ridge regularization for numerical stability
XTX_ridge = XTX + λ × I    // λ = small constant, I = identity

// Step 4: Invert
XTX_inv = invert(XTX_ridge)

// Step 5: Compute XTy
XTy = X_biased.transpose() @ y_arrivals   // 15×1 vector

// Step 6: Solve
beta = XTX_inv @ XTy   // 15×1 vector of coefficients
```

##### Estimated Coefficients (Example)

```
β = [
  bias:       50000,      (baseline arrivals)
  lag1:       0.45,       (45% of previous month)
  lag3:       0.15,       (15% from 3 months ago)
  lag6:       0.10,       (10% from 6 months ago)
  lag12:      0.25,       (25% from year-ago)
  rolling3:   0.05,
  rolling6:   0.03,
  uahUsd:    -1500,       (weaker UAH = fewer arrivals)
  cpiIndex:  -20,         (higher CPI = fewer arrivals)
  trendsIdx:   0.05,      (higher trends = more arrivals)
  avgTempC:   2000,       (warmer = more arrivals)
  precipMm:   -100,       (more rain = fewer arrivals)
  monthSin:   3000,       (sine component for seasonality)
  monthCos:   -2000,      (cosine component for seasonality)
  isHoliday:   5000       (holiday boost)
]
```

**Interpretation example**:
```
Forecast for January 2025:

ŷ = 50000
    + 0.45 × y_dec          (45% of December)
    + 0.15 × y_oct          (15% of October)
    + 0.10 × y_july         (10% of July)
    + 0.25 × y_jan_2024     (25% of previous January)
    + ... (other features)
    + 2000 × sin(2π×1/12)   (sin component ≈ +517)
    + -2000 × cos(2π×1/12)  (cos component ≈ -1932)
    + 5000 × 1              (holiday boost)
    
= 50000 + [...] + 517 - 1932 + 5000
= 53585 arrivals (estimated)
```

---

#### Prediction with Confidence Intervals

For a new feature vector $x_{\text{forecast}}$ (14 features):

##### Point Forecast

$$\hat{y} = [1, x_1, x_2, ..., x_{14}] \cdot \beta = x_0^T \beta$$

##### Standard Error of Prediction

Residual sum of squares:
$$\text{RSS} = \sum_{i=1}^{n} (y_i - \hat{y}_i)^2$$

Residual variance (with degrees of freedom correction):
$$s^2 = \frac{\text{RSS}}{n - k - 1}$$

where:
- $n$ = 108 (number of training months)
- $k$ = 14 (number of features)
- $n - k - 1$ = 93 (degrees of freedom)

Prediction variance:
$$\text{Var}(\hat{y}_{\text{new}}) = s^2 \left(1 + x_0^T (X^T X)^{-1} x_0\right)$$

where:
- $1$ = uncertainty in unexplained variance
- $x_0^T (X^T X)^{-1} x_0$ = uncertainty due to parameter estimation

Standard error:
$$\text{SE}(\hat{y}) = \sqrt{\text{Var}(\hat{y}_{\text{new}})}$$

##### Confidence Intervals

**80% CI** (for planning horizons):
$$\text{CI}_{80} = [\hat{y} - 1.282 \times \text{SE}, \hat{y} + 1.282 \times \text{SE}]$$

**95% CI** (for risk assessment):
$$\text{CI}_{95} = [\hat{y} - 1.96 \times \text{SE}, \hat{y} + 1.96 \times \text{SE}]$$

**Example**:

```
Forecast: ŷ = 53,585 arrivals
SE(ŷ) = 2,500

CI80: [53,585 - 1.282×2,500, 53,585 + 1.282×2,500]
    = [53,585 - 3,205, 53,585 + 3,205]
    = [50,380, 56,790]

CI95: [53,585 - 1.96×2,500, 53,585 + 1.96×2,500]
    = [53,585 - 4,900, 53,585 + 4,900]
    = [48,685, 58,485]

Interpretation: 
├─ Most likely: 53,585 arrivals
├─ 80% confident: between 50,380 and 56,790
└─ 95% confident: between 48,685 and 58,485
```

---

#### Feature Contributions (Factor Analysis)

After prediction, determine which features contributed most:

$$\text{contribution}_i = \beta_i \times x_i$$

**Example** for January 2025 forecast:

```
Feature          β      x_i       Contribution   |Contrib|  Pct
bias             50000  1.00      50000          50000     35.7%
lag12            0.25   51000     12750          12750     9.1%
isHoliday        5000   1.00      5000           5000      3.6%
monthSin         3000   0.259     777            777       0.6%
avgTempC         2000   2.5       5000           5000      3.6%
trendsIdx        0.05   1250      62.5           62.5      0.0%
... (others)

Sum of |Contrib| = 139,879
(Many coefficients are small or cancel out)
```

**Ranking** (sorted by absolute contribution):

```
1. bias:         50,000 (35.7%)  ← Baseline arrivals
2. lag12:        12,750 (9.1%)   ← Year-ago arrivals (strong)
3. cpiIndex:    -10,000 (7.2%)   ← Economic drag
4. uahUsd:       -8,000 (5.7%)   ← Exchange rate effect
5. avgTempC:      5,000 (3.6%)   ← Warm weather boost
6. isHoliday:     5,000 (3.6%)   ← Holiday effect
... (smaller contributions)
```

**Interpretation**: For this forecast, historical seasonality (lag12) and economics (CPI, exchange) are the dominant drivers.

---

#### Scenario Analysis

Users can simulate "what-if" scenarios by overriding features:

**Base scenario** (actual values):

```
uahUsd = 28.5
cpiIndex = 1265
trendsIdx = 1300
avgTempC = 23.5
isHolidayMonth = 1

Forecast: 53,585 arrivals
```

**Scenario 1**: "Strong currency month"

```
Override: uahUsd = 26.0  (stronger UAH, cheaper foreign travel)

β_uahUsd = -1500  (negative → stronger currency hurts tourism)

Contribution change: -1500 × (28.5 - 26.0) = -1500 × 2.5 = -3,750

New forecast: 53,585 - 3,750 = 49,835 arrivals
(Economic theory: stronger home currency makes outbound travel cheaper, reduces inbound)
```

**Scenario 2**: "Economic recovery"

```
Override: cpiIndex = 1150  (deflation / economic recovery)

β_cpi = -20

Contribution change: -20 × (1265 - 1150) = -20 × 115 = -2,300

New forecast: 53,585 - 2,300 = 51,285 arrivals
```

**Scenario 3**: "Cold winter tourism event"

```
Override: avgTempC = 5.0  (winter festival weather)
Override: isHolidayMonth = 1  (New Year holidays)

Temperature change: β_temp = 2000
2000 × (5.0 - 23.5) = 2000 × (-18.5) = -37,000

But with holiday boost: +5,000

Net: 53,585 - 37,000 + 5,000 = 21,585 arrivals
(Reasonable: winter tourism is much lower than summer)
```

This demonstrates how MLR enables **what-if planning**: adjust macro/weather/holiday factors to simulate different conditions.

### 2.3 PROPHET_XGBOOST — External Python Service

**File**: [backend/src/forecast/ml-forecast.client.ts](backend/src/forecast/ml-forecast.client.ts)

**Purpose**: Advanced ML using Prophet (Facebook's forecasting library) + XGBoost ensemble.

#### Architecture

- **External Python service**: HTTP endpoint listening on configurable port
- **Regional models**: Separate trained models per region (if available)
- **Request**: `POST /forecast` with `{region, horizon_months}`
- **Response**: Point forecast + confidence intervals

#### Model Training

- **Prophet**: Handles trend, seasonality, holidays automatically
- **XGBoost**: Learns residual patterns from engineered features
- **Ensemble**: Combines both for robust predictions

**Training endpoint**: `POST /ml/train` (admin/analyst only)
- Retrains models for all regions
- Clears in-memory cache after training

#### Health Check

`GET /ml/health` — Verifies Python service is running.

---

## 3. Time Series Decomposition

**File**: [backend/src/timeseries/decomposition.service.ts](backend/src/timeseries/decomposition.service.ts)

Decomposes historical data into three components:

```
y[t] = Trend[t] + Seasonal[t] + Remainder[t]
```

### Decomposition Algorithm

```
1. Compute centered moving average (CMA) with 12-month window
   - Trend ≈ smoothed 12-month average
   
2. Detrend the series
   detrended = y - Trend
   
3. Extract seasonal pattern
   For each month (1-12):
     seasonal[month] = mean(detrended[month, month+12, month+24, ...])
   
4. Center seasonal
   seasonal_centered = seasonal - mean(seasonal)
   
5. Compute residuals
   residual = y - Trend - seasonal_centered
```

### Output Structure

```typescript
{
  trend: (number | null)[],        // 12-month moving average
  seasonal: number[],              // Indices for 12 months
  residual: (number | null)[]      // Unexplained variation
}
```

---

## 4. Model Training & Evaluation — Detailed

### 4.1 Training Data Windows

The models use different time windows based on feature requirements:

- **HOLT_WINTERS**: Full 2015-01 to 2024-12 (120 months)
  - No feature dependencies
  - Uses all available history
  
- **MLR**: 2016-01 to 2024-12 (108 months)
  - Lag12 feature requires 12 months of prior data
  - First 12 months used only for creating lag12 values
  - Training matrix starts at month 13
  
- **PROPHET_XGBOOST**: 2015-01 to 2024-12 (120 months, external service)

### 4.2 Rolling-Origin Validation Strategy

**Purpose**: Estimate out-of-sample forecast accuracy and generate empirical confidence intervals

#### Why Time-Series Cross-Validation?

Standard k-fold cross-validation violates temporal ordering (trains on future data):

```
Standard k-fold (❌ Wrong):
├─ Fold 1: Train on months [1-30, 61-90], Test on [31-60]
│  └─ Problem: Used month 61+ to predict month 30-60 (future on past)
├─ Fold 2: Train on months [1-60], Test on [61-90]
│  └─ Problem: Different distribution (trained on different data split)
└─ Results: Overly optimistic accuracy

Rolling-origin (✓ Correct):
├─ t=95: Train [1-95], Forecast [96-108] (12-step)
├─ t=96: Train [1-96], Forecast [97-108] (11-step)
├─ t=97: Train [1-97], Forecast [98-108] (10-step)
├─ ...
└─ Always respect: Train ≤ Test (past predicts future)
```

#### Algorithm Implementation

For each horizon h ∈ {1, 2, ..., 12}:

```typescript
residuals_h = []
forecasts_h = []
actuals_h = []

// Training set: months 1-95 (95 months)
// Holdout window: months 96-108 (13 months)

for (let origin = 95; origin < 108; origin++) {
  
  // Train on data up to 'origin'
  const trainingSeries = history.slice(0, origin)
  const model = fitModel(trainingSeries)
  
  // Forecast h steps ahead from origin
  const forecast = model.predict(h)
  
  // Actual value at time origin + h
  const actual = history[origin + h - 1]
  
  // Record for aggregation
  residuals_h.push(actual - forecast)
  forecasts_h.push(forecast)
  actuals_h.push(actual)
}
```

#### Concrete Timeline Example

Training series: [y₁, y₂, ..., y₉₅] (months 2015-01 to 2022-11, 95 months)
Holdout series: [y₉₆, y₉₇, ..., y₁₀₈] (months 2022-12 to 2024-12, 13 months)

**For h=1 (1-step ahead)**:

```
Origin 95 (2022-11):
├─ Train on: [y₁, y₂, ..., y₉₅]
├─ Forecast: ŷ₉₆ (1 step ahead)
├─ Actual: y₉₆ = 48,500
└─ Error₁: 48,500 - ŷ₉₆

Origin 96 (2022-12):
├─ Train on: [y₁, y₂, ..., y₉₆]
├─ Forecast: ŷ₉₇
├─ Actual: y₉₇ = 45,000
└─ Error₂: 45,000 - ŷ₉₇

... continues until origin 107

Total h=1 residuals: [Error₁, Error₂, ..., Error₁₃] (13 values)
```

**For h=2 (2-step ahead)**:

```
Origin 95 (2022-11):
├─ Train on: [y₁, y₂, ..., y₉₅]
├─ Forecast: ŷ₉₇ (2 steps ahead)
├─ Actual: y₉₇ = 45,000
└─ Error₁: 45,000 - ŷ₉₇

Origin 96 (2022-12):
├─ Train on: [y₁, y₂, ..., y₉₆]
├─ Forecast: ŷ₉₈
├─ Actual: y₉₈ = 43,000
└─ Error₂: 43,000 - ŷ₉₈

... continues until origin 106

Total h=2 residuals: [Error₁, Error₂, ..., Error₁₂] (12 values)
```

**Aggregate across all horizons**:

```
h=1: 13 residuals
h=2: 12 residuals
...
h=12: 2 residuals
─────────────────
Total: 13+12+...+2 = 104 residuals
```

### 4.3 Empirical Confidence Interval Construction

After rolling-origin validation, use residuals to build intervals.

#### Step 1: Residual Collection and Sorting

```
All residuals from validation: [-8000, -6500, -5000, ..., 500, 2000, 4500, 6000, 7500]

Sorted (ascending): [-8000, -7500, -7000, ..., 0, ..., 7000, 7500, 8000]
                     ↑                       ↑              ↑
                    p2.5                  median          p97.5
```

#### Step 2: Percentile Calculation

```
Total residuals: N = 104

80% CI (10th to 90th percentile):
├─ i_10 = ceil(0.10 × 104) = 11
├─ i_90 = ceil(0.90 × 104) = 94
├─ p10 = sorted_residuals[11] = -5200
├─ p90 = sorted_residuals[94] = +5800
└─ CI80_width = 11,000

95% CI (2.5th to 97.5th percentile):
├─ i_2.5 = ceil(0.025 × 104) = 3
├─ i_97.5 = ceil(0.975 × 104) = 102
├─ p2.5 = sorted_residuals[3] = -7900
├─ p97.5 = sorted_residuals[102] = +7600
└─ CI95_width = 15,500
```

#### Step 3: Apply to New Forecasts

For any future forecast with point estimate ŷ:

```
80% Confidence Interval:
├─ Lower: ŷ - 5,200
├─ Upper: ŷ + 5,800
└─ Interpretation: 80% likely to be within this range

95% Confidence Interval:
├─ Lower: ŷ - 7,900
├─ Upper: ŷ + 7,600
└─ Interpretation: 95% likely to be within this range
```

**Example**: If ensemble forecast ŷ = 52,000:

```
80% CI: [52,000 - 5,200, 52,000 + 5,800] = [46,800, 57,800]
95% CI: [52,000 - 7,900, 52,000 + 7,600] = [44,100, 59,600]
```

#### Step 4: Ensure Non-Negativity

```typescript
// Arrivals cannot be negative
ci80Lo = Math.max(0, ci80Lo)
ci95Lo = Math.max(0, ci95Lo)

// After adjustment:
if point > ci80Hi:
  ci80Lo = Math.max(0, ci80Lo)
  ci80Hi = Math.max(point, ci80Hi)
```

#### Step 5: Interval Coverage Assessment

After generating all forecasts and actuals:

```
Coverage80 = (# actuals within [ci80Lo, ci80Hi]) / (total forecasts) × 100

Example:
├─ Total validation forecasts: 104
├─ Actuals within 80% CI: 83
├─ Coverage: 83/104 = 79.8%
├─ Target: 80%
└─ Assessment: ✓ Good (within acceptable range)

Coverage95 = (# actuals within [ci95Lo, ci95Hi]) / (total forecasts) × 100

Example:
├─ Actuals within 95% CI: 99
├─ Coverage: 99/104 = 95.2%
├─ Target: 95%
└─ Assessment: ✓ Excellent
```

**Interpretation**: 
- Coverage = 80% means roughly 80% of historical forecasts contained the actual value
- Lower coverage (e.g., 70%) → Intervals too narrow (overconfident)
- Higher coverage (e.g., 90%) → Intervals too wide (underconfident)

### 4.4 Validation Metrics (Detailed)

#### MASE — Mean Absolute Scaled Error

**Formula**:

$$\text{MASE} = \frac{\text{MAE}_{\text{forecast}}}{\text{MAE}_{\text{naive seasonal}}}$$

where:

$$\text{MAE}_{\text{naive seasonal}} = \frac{1}{n-m} \sum_{t=m+1}^{n} |y_t - y_{t-m}|$$

m = 12 (seasonal period)

**Interpretation**:
- MASE < 1: Better than naive seasonal forecast ✓
- MASE = 1: Equivalent to naive seasonal
- MASE > 1: Worse than naive seasonal ✗

**Example Calculation**:

```
Naive seasonal baseline (use last year's value):
├─ Forecast Jan 2025 = Actual Jan 2024 = 48,500
├─ Forecast Feb 2025 = Actual Feb 2024 = 45,500
├─ Forecast Mar 2025 = Actual Mar 2024 = 43,200
│  └─ Naive error Mar = |Actual_Mar_2025 - 43,200|
├─ ... (13 forecasts for months 96-108)

MAE_naive = mean(|actual - naive_forecast|) = 3,500

Our model:
├─ Forecast Jan 2025 = 50,200
├─ Forecast Feb 2025 = 46,800
│  └─ Error: |45,000 - 46,800| = 1,800
├─ Forecast Mar 2025 = 44,100
│  └─ Error: |44,500 - 44,100| = 400
├─ ... (13 forecasts)

MAE_model = mean(forecast errors) = 2,500

MASE = 2,500 / 3,500 = 0.714
Interpretation: Our model is 28.6% better than naive seasonal!
```

#### sMAPE — Symmetric Mean Absolute Percentage Error

**Formula**:

$$\text{sMAPE} = \frac{100\%}{n} \sum_{t=1}^{n} \frac{2|y_t - \hat{y}_t|}{|y_t| + |\hat{y}_t|}$$

**Advantages**:
- Symmetric: Treats over- and under-forecasting equally
- Bounded: Range [0%, 200%]
- Interpretable: Percentage error
- Handles zero values better than MAPE

**Example**:

```
Three forecasts:
├─ Forecast 1: ŷ=50K, Actual y=48K
│  ├─ |Error| = 2K
│  ├─ sMAPE = (2 × 2K) / (48K + 50K) × 100% = 4K / 98K × 100% = 4.08%
│
├─ Forecast 2: ŷ=46K, Actual y=45K
│  ├─ |Error| = 1K
│  ├─ sMAPE = 2K / 91K × 100% = 2.20%
│
└─ Forecast 3: ŷ=44K, Actual y=44.5K
   ├─ |Error| = 0.5K
   └─ sMAPE = 1K / 88.5K × 100% = 1.13%

Average sMAPE = (4.08% + 2.20% + 1.13%) / 3 = 2.47%
```

#### MAE, RMSE, MAPE, R²

**MAE — Mean Absolute Error**:
$$\text{MAE} = \frac{1}{n} \sum_{t=1}^{n} |y_t - \hat{y}_t|$$

Units: Same as y (e.g., arrivals)

```
Example: MAE = 1,800 arrivals
Interpretation: On average, forecast is off by 1,800 arrivals
```

**RMSE — Root Mean Squared Error**:
$$\text{RMSE} = \sqrt{\frac{1}{n} \sum_{t=1}^{n} (y_t - \hat{y}_t)^2}$$

Units: Same as y

```
Example: RMSE = 2,200 arrivals
Interpretation: Penalizes large errors more than small ones
                (quadratic penalty vs. linear in MAE)

Comparison: MAE=1,800, RMSE=2,200
└─ RMSE > MAE suggests some large forecast errors
```

**MAPE — Mean Absolute Percentage Error**:
$$\text{MAPE} = \frac{100\%}{n} \sum_{t=1}^{n} \left| \frac{y_t - \hat{y}_t}{y_t} \right|$$

Units: Percentage

```
Example: MAPE = 3.5%
Interpretation: On average, forecast is 3.5% off relative to actuals

Note: ⚠️ Undefined when y_t = 0, inflated by small values
```

**R² — Coefficient of Determination**:
$$R^2 = 1 - \frac{\sum_{t=1}^{n} (y_t - \hat{y}_t)^2}{\sum_{t=1}^{n} (y_t - \bar{y})^2} = 1 - \frac{\text{SS}_{\text{residual}}}{\text{SS}_{\text{total}}}$$

Units: Dimensionless, range [−∞, 1]

```
Example: R² = 0.92
Interpretation: Model explains 92% of variance in arrivals

Benchmarks:
├─ R² = 1.0: Perfect fit (all residuals = 0)
├─ R² = 0.9: Excellent (90% variance explained)
├─ R² = 0.7: Good (70% variance explained)
├─ R² = 0.5: Moderate (50% variance explained)
├─ R² = 0: Baseline (model = mean(y))
└─ R² < 0: Worse than baseline (model has negative predictive power)
```

### 4.5 Model Comparison Example

For a given region, metrics across three models:

```
REGION: Kyiv (Training: 2015-01 to 2024-12, Validation: last 13 months)

╔═════════════════╦═════════╦═════════╦════════╦═══════╦═════════╦════════╗
║ Model           ║ MAE     ║ RMSE    ║ MAPE   ║  R²   ║ cvMASE  ║ sMAPE  ║
╠═════════════════╬═════════╬═════════╬════════╬═══════╬═════════╬════════╣
║ HOLT_WINTERS    ║ 1,650   ║ 2,100   ║ 3.2%   ║ 0.945 ║ 0.72    ║ 3.1%   ║
║ MLR             ║ 1,800   ║ 2,200   ║ 3.5%   ║ 0.920 ║ 0.75    ║ 3.4%   ║
║ PROPHET_XGBOOST ║ 1,550   ║ 2,050   ║ 3.1%   ║ 0.951 ║ 0.70    ║ 3.0%   ║
╚═════════════════╩═════════╩═════════╩════════╩═══════╩═════════╩════════╝

Interpretation:
├─ PROPHET_XGBOOST: Best overall (lowest MAE, RMSE, MAPE, highest R²)
├─ HOLT_WINTERS: Close second, 28% better than naive (MASE=0.72)
├─ MLR: Interpretable but slightly less accurate
│
└─ Recommendation:
   - Default API response uses HOLT_WINTERS (faster, more stable)
   - Users can query other models via ?model= parameter
   - Ensemble average provides robustness
```

---

## 5. API Endpoints & Usage

### 5.1 Get Forecast

**Endpoint**: `GET /forecasts/{regionId}`

**Query Parameters**:
- `horizon` (default: 6) — forecast periods (1–60 months)
- `model` (default: HOLT_WINTERS) — 'HOLT_WINTERS', 'MLR', or 'PROPHET_XGBOOST'

**Response**:
```typescript
{
  regionId: string
  modelType: 'HOLT_WINTERS' | 'MLR' | 'PROPHET_XGBOOST'
  generatedAt: ISO timestamp
  dataGapWarning: boolean
  gapNote: string | null
  points: [
    {
      year: number
      month: number
      point: number              // Point forecast
      ci80Lo: number, ci80Hi: number
      ci95Lo: number, ci95Hi: number
    },
    ...
  ]
  decomposition?: ForecastDecomposition  // HOLT_WINTERS only
  modelForecasts?: {                     // HOLT_WINTERS only
    olsFourier: number[]
    dampedHW: number[]
    robustSTL: number[]
  }
  breakPoints?: DetectedBreakPoint[]    // HOLT_WINTERS only
  cvMASE?: number, cvsMAPE?: number     // HOLT_WINTERS only
}
```

### 5.1 Get Forecast

**Endpoint**: `GET /forecasts/{regionId}`

**Query Parameters**:
- `horizon` (default: 6) — forecast periods (1–60 months)
- `model` (default: HOLT_WINTERS) — 'HOLT_WINTERS', 'MLR', or 'PROPHET_XGBOOST'

**Response**:
```typescript
{
  regionId: string
  modelType: 'HOLT_WINTERS' | 'MLR' | 'PROPHET_XGBOOST'
  generatedAt: ISO timestamp
  dataGapWarning: boolean
  gapNote: string | null
  points: [
    {
      year: number
      month: number
      point: number              // Point forecast
      ci80Lo: number, ci80Hi: number
      ci95Lo: number, ci95Hi: number
    },
    ...
  ]
  decomposition?: ForecastDecomposition  // HOLT_WINTERS only
  modelForecasts?: {                     // HOLT_WINTERS only
    olsFourier: number[]
    dampedHW: number[]
    robustSTL: number[]
  }
  breakPoints?: DetectedBreakPoint[]    // HOLT_WINTERS only
  cvMASE?: number, cvsMAPE?: number     // HOLT_WINTERS only
}
```

### 5.2 Get Decomposition

**Endpoint**: `GET /forecasts/{regionId}/decomposition`

**Response**:
```typescript
{
  trend: (number | null)[]
  seasonal: number[]              // 12 seasonal indices
  residual: (number | null)[]
}
```

### 5.3 Get Factor Contributions

**Endpoint**: `GET /forecasts/{regionId}/factors`

**Response**:
```typescript
{
  regionId: string
  factors: [
    {
      feature: string            // Feature name
      contribution: number       // β_i × x_i
      pctOfTotal: number        // % contribution (sorted descending)
    },
    ...
  ]
}
```

### 5.4 Get Model Metrics

**Endpoint**: `GET /forecasts/{regionId}/metrics`

**Response**:
```typescript
[
  {
    regionId: string
    modelType: 'HOLT_WINTERS' | 'MLR'
    trainedAt: ISO timestamp
    windowDesc: string            // Training window description
    mae: number, rmse: number, mape: number, r2: number
  },
  ...
]
```

### 5.5 Compare Multiple Regions

**Endpoint**: `GET /forecasts/compare?ids=regionId1,regionId2,...&horizon=6`

**Response**: Dictionary mapping regionId → ForecastResponse

### 5.6 Scenario Analysis

**Endpoint**: `POST /scenarios`

**Request Body**:
```typescript
{
  regionId: string
  horizonMonths: number
  overrides: {
    uahUsd?: number        // Exchange rate override
    trendsIndex?: number   // Trends override
    avgTempC?: number      // Temperature override
    isHolidayMonth?: number // Holiday flag override (0 or 1)
  }
}
```

**Response**: ForecastResponse with scenario-adjusted predictions

### 5.7 ML Model Management

**Train**: `POST /ml/train` (Admin/Analyst only)
- Retrains Prophet/XGBoost models
- Clears cache

**Health**: `GET /ml/health`
- Checks Python service availability

---

## 6. Caching & Performance

**File**: [backend/src/forecast/forecast.service.ts](backend/src/forecast/forecast.service.ts)

All forecasts are cached for **24 hours** by key:

```
cacheKey = "{regionId}:{modelType}:{horizon}"
expiryTime = now + 24 * 60 * 60 * 1000 ms
```

Cache is **cleared** after:
- ML model retraining
- Scenario requests (not cached)

---

## 7. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    ForecastController                        │
│  GET /forecasts/{regionId}                                  │
│  GET /forecasts/{regionId}/factors                          │
│  GET /forecasts/{regionId}/metrics                          │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│                    ForecastService                           │
│  ├─ getForecast()      → Routes to model engines           │
│  ├─ getFactors()       → Factor analysis (MLR)             │
│  ├─ getMetrics()       → Metrics for models                │
│  ├─ scenario()         → Scenario forecasting (MLR)        │
│  └─ compare()          → Multi-region comparison           │
└──┬──────────────┬──────────────┬────────────────────────────┘
   │              │              │
   ├─ HOLT_WINTERS Ensemble:     │              │
   │  ├─ DeterministicForecastService (OLS+Fourier, Damped HW, STL)
   │  ├─ HoltWintersService (Exp. smoothing)    │
   │  ├─ DecompositionService (Trend+Seasonal)  │
   │  └─ MetricsService (Validation metrics)    │
   │                              │
   ├─ MLR with Features:          │
   │  ├─ FeatureService (14 features from macro/weather/trends)
   │  ├─ MLRService (OLS fitting)               │
   │  ├─ RegionsService (Historical data)       │
   │  └─ InterpolationService (Gap filling)     │
   │                              │
   └─ PROPHET_XGBOOST:            │
      └─ MlForecastClient (HTTP to Python service)

┌────────────────────────────────────────────────────────────┐
│                  RegionsService                             │
│  ├─ getRawTrainingSeries()     → TimeSeriesPoint[]        │
│  ├─ buildFeatureInputs()       → Weather, macro, trends   │
│  ├─ findOne(), findAll()       → Region metadata          │
│  └─ nextMonthAfterTraining()   → Forecast start date      │
└────────────────────────────────────────────────────────────┘
```

---

## 8. Data Flow Example: HOLT_WINTERS Forecast

### Step 1: Load Training Data
```
regionId = 'kyiv'
horizon = 6
model = 'HOLT_WINTERS'

trainingSeries = regionsService.getRawTrainingSeries('kyiv')
// Returns: TimeSeriesPoint[120] (2015-01 to 2024-12)
```

### Step 2: Fill Gaps
```
filled = interpolationService.interpolateGap(trainingSeries, multiplicativeSeasonal)
// Returns: number[120] with martial law gap filled
// E.g., [45000, 52000, ..., NaN → 38000, ...]
```

### Step 3: Forecast Core
```
deterministic = deterministicForecastService.forecast(filled, 6)

Inside forecast():
├─ imputeMissing() — Handle any remaining NaN
├─ shouldUseLogTransform() — Check if log scale improves
├─ detectBreakIndices() — Pettitt test for structural breaks
├─ fitOlsModel() — OLS + Fourier + interventions
├─ fitHoltWinters() — Exp. smoothing with optimized params
├─ forecastSTL() — STL trend+seasonal
├─ Combine three models (equal weights or median)
├─ rollingOriginResiduals() — Validate & compute intervals
└─ Return: 6 forecast points with CI80 & CI95
```

### Step 4: Enrich with Metadata
```
response = withMetadata(regionId, 'HOLT_WINTERS', dateForecastPoints)

dateForecastPoints transforms:
├─ Adds year/month (2025-01 to 2025-06)
├─ Floors point forecast at 0
└─ Clamps confidence intervals

withMetadata adds:
├─ generatedAt timestamp
├─ dataGapWarning flag
├─ gapNote if applicable
└─ decomposition, modelForecasts, breakPoints
```

### Step 5: Cache & Return
```
cache[kyiv:HOLT_WINTERS:6] = {
  response: ForecastResponse,
  expiresAt: now + 24 hours
}
return response
```

---

## 9. Key Decisions & Trade-offs

### Why Three Models?

| Model | Strength | Limitation |
|-------|----------|-----------|
| **HOLT_WINTERS** | Fast, seasonal, interpretable decomposition | Less robust to structural changes |
| **MLR** | Interpretable features, scenario simulation | Linear assumptions, needs exogenous data |
| **PROPHET_XGBOOST** | Advanced, learns complex patterns | Black-box, external service dependency |

### Why Ensemble for HOLT_WINTERS?

- **OLS+Fourier**: Captures long-term trends + seasonal patterns
- **Damped HW**: Flexible exponential smoothing
- **STL**: Robust decomposition with loess smoothing
- **Combination**: Reduce model risk via diversity

### Why Min-Max Normalization for MLR?

- Prevents high-magnitude features (e.g., exchange rates 20–40) from dominating
- Ensures convergence in normal equations
- Makes coefficients comparable (β_i reflects relative importance)

### Why Multiplicative Seasonality for Gap Filling?

- Tourism is seasonal (high in summer, low in winter)
- Multiplicative model: `value = trend × seasonal_factor` (not additive)
- Seasonal factors provided externally: [0.74, 0.78, ..., 0.82]
- Preserves seasonal patterns during interpolation

---

## 10. Troubleshooting & Validation

### If forecast looks unrealistic:

1. **Check data gap warning** — Large gap → less reliable forecast
2. **Compare models** — Use `/forecasts/compare` endpoint
3. **Inspect decomposition** — `/forecasts/{regionId}/decomposition` shows trend vs. seasonal
4. **Review factors** — `/forecasts/{regionId}/factors` shows feature importance
5. **Check metrics** — Low R² or high MAPE may indicate poor fit

### If external ML service fails:

- Fallback to HOLT_WINTERS (default)
- Check `/ml/health` endpoint
- Verify Python service is running on configured port
- Logs show connection errors

### If features have missing values:

- MLR: Uses 0 for missing macro/weather/trends
- Historical lags: Computed from available data
- If < 12 months historical: Cannot use lag12 feature

---

## 11. Summary: Data Transformation Pipeline

```
Raw Tourism Data (arrivals by month)
         ↓
   Identify Gaps (2022-2024)
         ↓
   Interpolate Gaps (seasonal adjustment)
         ↓
   ┌─────────────────┬─────────────────┬──────────────────┐
   ↓                 ↓                 ↓                  ↓
HOLT_WINTERS     MLR + Features   PROPHET_XGBOOST   Decomposition
├─ Detect breaks ├─ Lag features  ├─ External       ├─ Trend
├─ OLS+Fourier   ├─ Weather       │  Python service  ├─ Seasonal
├─ Exp smoothing ├─ Macro         └─ Neural network  └─ Remainder
├─ STL decompose ├─ Trends
├─ Ensemble      ├─ Holidays
└─ Validate      ├─ Normalize
                 ├─ OLS fit
                 ├─ Validate
                 └─ Scenario sim
   ↓                 ↓                  ↓                  ↓
Point Forecast + Confidence Intervals (80%, 95%)

Cached 24 hours → API Response
```

---

## References

- **File**: [backend/src/forecast/forecast.service.ts](backend/src/forecast/forecast.service.ts)
- **Types**: [backend/src/timeseries/timeseries.types.ts](backend/src/timeseries/timeseries.types.ts)
- **Controllers**: [backend/src/forecast/forecast.controller.ts](backend/src/forecast/forecast.controller.ts)
- **Tests**: [backend/src/timeseries/deterministic-forecast.service.spec.ts](backend/src/timeseries/deterministic-forecast.service.spec.ts)
