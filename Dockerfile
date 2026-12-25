# Serveur Flask seul (API + temps réel) : l'interface est hébergée par Vercel (voir PVPMATHS_WEB_URL)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PVPMATHS_DISCOVERY=0
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
RUN useradd --create-home pvpmaths && chown -R pvpmaths /app
USER pvpmaths
# Render fournit $PORT ; 5000 en local
CMD ["sh", "-c", "exec gunicorn -w 1 --threads 64 --timeout 120 -b 0.0.0.0:${PORT:-5000} wsgi:app"]
