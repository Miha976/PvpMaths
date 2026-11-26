# --- 1. Interface web (React + PWA) ---------------------------------------
FROM node:22-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- 2. Serveur Flask, qui sert aussi l'interface --------------------------
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PVPMATHS_FRONTEND=/app/frontend/dist \
    PVPMATHS_DISCOVERY=0
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /build/dist /app/frontend/dist
RUN useradd --create-home pvpmaths && chown -R pvpmaths /app
USER pvpmaths
# Render fournit $PORT ; 5000 en local
CMD ["sh", "-c", "exec gunicorn -w 1 --threads 64 --timeout 120 -b 0.0.0.0:${PORT:-5000} wsgi:app"]
