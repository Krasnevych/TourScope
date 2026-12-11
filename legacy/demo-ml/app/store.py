"""
Thread-safe in-memory registry of trained ProphetXGBoostEnsemble models.

One model per region (keyed by Ukrainian region name).  The store is shared
across request handlers and the background training thread.
"""

import logging
import threading
from typing import Optional

import pandas as pd

from app.model import ProphetXGBoostEnsemble

log = logging.getLogger(__name__)


class ModelStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._models: dict[str, ProphetXGBoostEnsemble] = {}

    # ------------------------------------------------------------------
    # Read
    # ------------------------------------------------------------------

    def get(self, region: str) -> Optional[ProphetXGBoostEnsemble]:
        with self._lock:
            return self._models.get(region)

    def is_trained(self, region: str) -> bool:
        with self._lock:
            m = self._models.get(region)
            return m is not None and m.trained is not None

    def all_trained_regions(self) -> list[str]:
        with self._lock:
            return [r for r, m in self._models.items() if m.trained is not None]

    # ------------------------------------------------------------------
    # Write
    # ------------------------------------------------------------------

    def train(self, region: str, df: pd.DataFrame) -> None:
        """
        Fit a new model for `region` on `df`.

        This call is **blocking** and CPU-intensive; callers should run it
        inside a ThreadPoolExecutor so the async event loop is not blocked.
        """
        model = ProphetXGBoostEnsemble(region)
        model.fit(df)
        with self._lock:
            self._models[region] = model
        log.info('[store] Model stored for "%s"', region)

    def clear(self) -> None:
        """Remove all cached models (e.g. before a full retrain)."""
        with self._lock:
            self._models.clear()
        log.info('[store] Model cache cleared')
