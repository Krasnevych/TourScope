# User steering — multifactor analysis and prediction

After correcting the baseline eligibility bug, implement multifactor analysis and prediction. The owner accepts accommodation arrivals or taxable accommodation days as primary targets and requests a unified analytical graph that accounts for available factors.

Keep arrivals and taxable days separate. Integrate only traceable factors, document units and geographic/temporal resolution, preserve actual availability/vintage limitations, prevent future information leakage, and evaluate competing models against appropriate baselines on identical release-aware windows. Distinguish association from causation and observed factors from assumed future inputs. Never force multifactor usage if it loses validation.

Implementation mapping: B-012 (economic/weather sources), C-001/C-003 (provenance and quality), E-003/E-005/E-006 (multifactor model, backtesting, intervals), E-007 (nowcast eligibility), H-003/H-006 (unified graph and factor disclosure), K-001/K-002 (authoritative contracts/service), L-001/M-series (reports and verification).

Owner clarification: “Основний показник це прибуття або оподатковувані доби, але краще створити супер граф на основі багатофакторного аналізу щоб врахувати все”. Use the closest validated available target and a unified factor/demand visualization; this does not authorize mixing metrics, claiming unavailable factors were fitted, or creating a weighted synthetic tourist index.
