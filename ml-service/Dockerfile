FROM python:3.11-slim

WORKDIR /app

# System dependencies needed to compile Prophet's Stan model
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc g++ make \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-compile the Stan model so the first forecast request isn't slow
RUN python -c "from prophet import Prophet; Prophet().fit(__import__('pandas').DataFrame({'ds': __import__('pandas').date_range('2020-01-01', periods=24, freq='MS'), 'y': range(24)}))" 2>/dev/null || true

COPY . .

EXPOSE 8001

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "1"]
