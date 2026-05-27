# SkyCast API 🌤

> Real-time weather dashboard with a full 7-stage Jenkins CI/CD pipeline — built as a portfolio DevOps project.

![Pipeline](https://img.shields.io/badge/Jenkins-CI%2FCD-D24939?logo=jenkins&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Containerised-2496ED?logo=docker&logoColor=white)
![SonarQube](https://img.shields.io/badge/SonarQube-Quality%20Gate-4E9BCD?logo=sonarqube&logoColor=white)
![Trivy](https://img.shields.io/badge/Trivy-Security%20Scan-1904DA?logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Monitoring-E6522C?logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Dashboards-F46800?logo=grafana&logoColor=white)

## Overview

SkyCast is a Node.js/Express REST API that delivers real-time weather data from OpenWeatherMap, backed by an intelligent caching layer and exposed Prometheus metrics. The project is purpose-built to demonstrate a complete, production-grade DevOps pipeline using Jenkins.

**The CI/CD pipeline covers all 7 stages:**

| # | Stage | Tool | What it does |
|---|-------|------|-------------|
| 1 | **Build** | Docker | Multi-stage image build, tagged with build number |
| 2 | **Test** | Jest + Supertest | 25+ unit & integration tests with coverage |
| 3 | **Code Quality** | SonarQube | Duplication, complexity, coverage quality gate |
| 4 | **Security** | Trivy | CVE scan — fails pipeline on CRITICAL vulns |
| 5 | **Deploy** | Docker Compose | Auto-deploy to staging container on port 3001 |
| 6 | **Release** | Docker + Git tags | Promote to production, tag release `v1.0.{build}` |
| 7 | **Monitoring** | Prometheus + Grafana | Live dashboards, request rate, latency, memory |

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/weather/current/:city` | Current weather for a city |
| `GET` | `/api/weather/forecast/:city` | 5-day forecast |
| `GET` | `/api/weather/coords?lat=&lon=` | Weather by coordinates |
| `GET` | `/api/weather/search?q=` | City autocomplete search |
| `GET` | `/api/weather/cache/stats` | Cache hit/miss statistics |
| `GET` | `/health` | App health check |
| `GET` | `/health/ready` | Readiness probe |
| `GET` | `/metrics` | Prometheus metrics endpoint |

Query param: `?units=metric` (default) | `imperial` | `standard`

---

## Quick Start

### Prerequisites
- Docker Desktop for Windows
- Jenkins (via Docker — see setup below)
- Free OpenWeatherMap API key → [openweathermap.org/api](https://openweathermap.org/api)

### 1. Clone & configure
```bash
git clone https://github.com/YOUR_USERNAME/skycast-api.git
cd skycast-api
copy .env.example .env
# Edit .env and add your OPENWEATHER_API_KEY
```

### 2. Run locally
```bash
npm install
npm start
# → http://localhost:3000
```

### 3. Run tests
```bash
npm test
```

### 4. Build & run with Docker
```bash
docker build -t skycast-api:latest .
docker run -p 3000:3000 --env-file .env skycast-api:latest
```

### 5. Run the full monitoring stack
```bash
docker-compose -f docker-compose.prod.yml up -d
docker-compose -f docker-compose.monitoring.yml up -d
# App:        http://localhost:3000
# Prometheus: http://localhost:9090
# Grafana:    http://localhost:3002  (admin / admin)
```

---

## Jenkins Pipeline Setup

### Step 1 — Run Jenkins in Docker
```bash
docker run -d \
  --name jenkins \
  -p 8080:8080 \
  -p 50000:50000 \
  -v jenkins_home:/var/jenkins_home \
  -v /var/run/docker.sock:/var/run/docker.sock \
  jenkins/jenkins:lts
```

Get the initial admin password:
```bash
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

### Step 2 — Install Jenkins plugins
In Jenkins → Manage Jenkins → Plugins, install:
- Pipeline
- Git
- Docker Pipeline
- SonarQube Scanner
- Blue Ocean (optional, nice UI)

### Step 3 — Configure SonarQube
```bash
docker run -d \
  --name sonarqube \
  -p 9000:9000 \
  sonarqube:community
```
- Open http://localhost:9000 (admin/admin)
- Create project → `skycast-api`
- Generate token → add to Jenkins credentials as `SONAR_TOKEN`

### Step 4 — Create the pipeline
1. Jenkins → New Item → Pipeline
2. Source: Git → your repo URL
3. Script: `Jenkinsfile` (from SCM)
4. Add credentials: `OPENWEATHER_API_KEY`, `SONAR_TOKEN`
5. Build Now ▶️

---

## Project Structure

```
skycast-api/
├── src/
│   ├── app.js                    # Express app + middleware
│   ├── server.js                 # Entry point
│   ├── routes/
│   │   ├── weather.js            # Weather API routes
│   │   ├── health.js             # Health checks
│   │   └── metrics.js            # Prometheus metrics
│   ├── controllers/
│   │   └── weatherController.js  # Request handlers
│   ├── services/
│   │   └── weatherService.js     # Business logic + caching
│   └── middleware/
│       └── metrics.js            # Prometheus instrumentation
├── tests/
│   └── weather.test.js           # 25+ Jest tests
├── public/
│   └── index.html                # Weather dashboard UI
├── monitoring/
│   ├── prometheus.yml            # Scrape config
│   └── grafana/
│       └── provisioning/         # Auto-provisioned dashboards
├── Dockerfile                    # Multi-stage build
├── Jenkinsfile                   # 7-stage pipeline
├── docker-compose.staging.yml
├── docker-compose.prod.yml
├── docker-compose.monitoring.yml
└── sonar-project.properties
```

---

## Technologies Used

**Backend:** Node.js 20, Express 4, Axios, NodeCache, prom-client  
**Testing:** Jest, Supertest  
**Security:** Helmet, express-rate-limit  
**Build:** Docker (multi-stage), Docker Compose  
**CI/CD:** Jenkins (declarative pipeline)  
**Code Quality:** SonarQube  
**Security Scanning:** Trivy (Aqua Security)  
**Monitoring:** Prometheus, Grafana  
**API:** OpenWeatherMap v2.5

---

## Monitoring Metrics

SkyCast exposes the following custom Prometheus metrics:

| Metric | Type | Description |
|--------|------|-------------|
| `skycast_http_requests_total` | Counter | Total HTTP requests by method/route/status |
| `skycast_http_request_duration_seconds` | Histogram | Request latency distribution |
| `skycast_weather_requests_total` | Counter | Weather API calls by type and status |
| `skycast_active_connections` | Gauge | Live connection count |
| `skycast_nodejs_*` | Various | Node.js runtime metrics (heap, GC, event loop) |

---

## License

MIT — free to use, fork, and build on.
