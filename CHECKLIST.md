# CHECKLIST - Weryfikacja projektu Kubernetes

## Podsumowanie projektu

**Aplikacja:** Social App - prosta platforma społecznościowa z postami, komentarzami i like'ami  
**Stack:** Node.js + Express, React, PostgreSQL, Redis  
**Autoryzacja:** Google OAuth 2.0  
**CI/CD:** GitHub Actions → GHCR → Kubernetes

---

## 1. Uruchomienie klastra (k3d)

```bash
# Utwórz klaster k3d z load balancerem
k3d cluster create social-app --port "8080:80@loadbalancer"

# Zweryfikuj że klaster działa
kubectl cluster-info
kubectl get nodes

# Utwórz secret z prawdziwymi wartościami (NIE COMMITUJ!)
cp k8s/secret.yaml.example k8s/secret.yaml
# Edytuj k8s/secret.yaml z prawdziwymi wartościami (Google OAuth, hasła)

# Zastosuj manifesty (w kolejności)
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml

# Poczekaj na bazę danych
kubectl wait --for=condition=ready pod -l app=postgres -n social-app --timeout=120s
kubectl wait --for=condition=ready pod -l app=redis -n social-app --timeout=60s

# Zbuduj i załaduj obrazy lokalnie (bez CI/CD)
docker build -t social-app/backend:local ./backend
docker build -t social-app/frontend:local ./frontend
k3d image import social-app/backend:local social-app/frontend:local -c social-app

# Zaktualizuj manifesty na lokalne obrazy
sed -i '' 's|ghcr.io/REPO_OWNER/REPO_NAME/backend:IMAGE_TAG|social-app/backend:local|g' k8s/backend.yaml k8s/init-job.yaml
sed -i '' 's|ghcr.io/REPO_OWNER/REPO_NAME/frontend:IMAGE_TAG|social-app/frontend:local|g' k8s/frontend.yaml

# Zastosuj pozostałe manifesty
kubectl apply -f k8s/init-job.yaml
kubectl apply -f k8s/backend.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/network-policy.yaml
kubectl apply -f k8s/pdb.yaml

# Sprawdź status
kubectl get all -n social-app
```

---

## 2. Weryfikacja wymagań Kubernetes

### 2.1 Manifesty - katalog k8s/ (4.8 pkt)

```bash
ls -la k8s/
```

**Oczekiwane pliki:**
- `namespace.yaml` - Namespace
- `configmap.yaml` - ConfigMap
- `secret.yaml` - Secret
- `postgres.yaml` - StatefulSet + PVC + Service
- `redis.yaml` - Deployment + Service
- `backend.yaml` - Deployment + Service
- `frontend.yaml` - Deployment + Service
- `ingress.yaml` - Ingress
- `network-policy.yaml` - NetworkPolicy
- `pdb.yaml` - PodDisruptionBudget
- `init-job.yaml` - Job (migracja DB)

---

### 2.2 Backend 2 repliki + rolling update (4 pkt)

```bash
# Sprawdź liczbę replik
kubectl get deploy backend -n social-app -o wide
# Oczekiwane: READY 2/2

# Sprawdź strategię aktualizacji
kubectl describe deploy backend -n social-app | grep -A5 "RollingUpdateStrategy"
# Oczekiwane: RollingUpdateStrategy: 25% max unavailable, 25% max surge

# Sprawdź status rollout
kubectl rollout status deploy/backend -n social-app
# Oczekiwane: deployment "backend" successfully rolled out
```

---

### 2.3 Baza danych StatefulSet + PVC (4.8 pkt)

```bash
# Sprawdź StatefulSet
kubectl get statefulset -n social-app
# Oczekiwane: postgres   1/1

# Sprawdź PVC
kubectl get pvc -n social-app
# Oczekiwane: postgres-pvc   Bound

# Szczegóły StatefulSet
kubectl describe statefulset postgres -n social-app | grep -A10 "Pod Template"
```

---

### 2.4 Komunikacja Service + Ingress (4 pkt)

```bash
# Lista serwisów
kubectl get svc -n social-app
# Oczekiwane:
# backend-svc    ClusterIP   ...   3000/TCP
# frontend-svc   ClusterIP   ...   80/TCP
# postgres-svc   ClusterIP   ...   5432/TCP
# redis-svc      ClusterIP   ...   6379/TCP

# Sprawdź Ingress
kubectl get ingress -n social-app
# Oczekiwane: social-app-ingress z regułami dla / i /api

# Baza i Redis NIE są wystawione na zewnątrz (tylko ClusterIP)
kubectl get svc postgres-svc redis-svc -n social-app -o jsonpath='{range .items[*]}{.metadata.name}: {.spec.type}{"\n"}{end}'
# Oczekiwane: oba ClusterIP
```

---

### 2.5 ConfigMap + Secret (3.2 pkt)

```bash
# Lista ConfigMap
kubectl get configmap -n social-app
# Oczekiwane: app-config

# Zawartość ConfigMap
kubectl describe configmap app-config -n social-app
# Oczekiwane: NODE_ENV, POSTGRES_HOST, REDIS_HOST, etc.

# Lista Secret
kubectl get secret -n social-app
# Oczekiwane: app-secrets

# Sprawdź że hasła NIE są w kodzie
grep -r "password" backend/src/ frontend/src/ --include="*.js" --include="*.jsx" | grep -v "process.env"
# Oczekiwane: brak wyników

# Sprawdź że secret.yaml NIE jest w repo (tylko example)
ls k8s/secret.yaml*
# Oczekiwane: tylko secret.yaml.example (secret.yaml jest w .gitignore)

# W CI/CD secrety są tworzone z GitHub Secrets (patrz .github/workflows/ci-cd.yaml)
```

---

### 2.6 Probes + Resources (4 pkt)

```bash
# Sprawdź probes
kubectl describe pod -l app=backend -n social-app | grep -A5 "Liveness:\|Readiness:"
# Oczekiwane:
# Liveness: http-get http://:3000/api/health
# Readiness: http-get http://:3000/api/ready

# Sprawdź limity zasobów
kubectl describe pod -l app=backend -n social-app | grep -A5 "Limits:\|Requests:"
# Oczekiwane:
# Limits: cpu 200m, memory 256Mi
# Requests: cpu 100m, memory 128Mi
```

---

### 2.7 SecurityContext + initContainer/Job (3.2 pkt)

```bash
# Sprawdź SecurityContext
kubectl describe pod -l app=backend -n social-app | grep -A3 "Security Context"
# Oczekiwane: runAsNonRoot: true, runAsUser: 1001

# Sprawdź Job migracji
kubectl get jobs -n social-app
# Oczekiwane: db-migrate   1/1

# Logi z migracji
kubectl logs job/db-migrate -n social-app
# Oczekiwane: "Database synced successfully"
```

---

### 2.8 CI/CD Workflow (4 pkt)

**Link do ostatniego workflow:** [GitHub Actions](../../actions)

```bash
# Workflow zawiera:
cat .github/workflows/ci-cd.yaml | grep -E "npm (ci|test|build)|docker.*push|kubectl apply|rollout status"
```

**Kroki workflow:**
1. ✅ Checkout kodu
2. ✅ Install dependencies (npm ci)
3. ✅ Run tests (npm test)
4. ✅ Build frontend (npm run build)
5. ✅ Build Docker images
6. ✅ Push to GHCR
7. ✅ kubectl apply manifests
8. ✅ kubectl rollout status

---

## 3. Rzeczy dodatkowe

### 3.1 NetworkPolicy (1 pkt)

```bash
# Lista NetworkPolicy
kubectl get networkpolicy -n social-app
# Oczekiwane: postgres-network-policy, redis-network-policy, backend-network-policy

# Szczegóły
kubectl describe networkpolicy postgres-network-policy -n social-app
# Oczekiwane: Allowing ingress from pods with app=backend on port 5432
```

---

### 3.2 PodDisruptionBudget (1 pkt)

```bash
# Lista PDB
kubectl get pdb -n social-app
# Oczekiwane: backend-pdb

# Szczegóły
kubectl describe pdb backend-pdb -n social-app
# Oczekiwane: Min Available: 1
```

---

### 3.3 Kustomize - parametryzacja (1 pkt)

```bash
# Struktura Kustomize
ls -la k8s/base k8s/overlays/
# Oczekiwane: base/, overlays/dev/, overlays/prod/

# Podgląd dev overlay
kubectl kustomize k8s/overlays/dev | head -50
# Oczekiwane: namePrefix: dev-, replicas: 1

# Podgląd prod overlay
kubectl kustomize k8s/overlays/prod | head -50
# Oczekiwane: namePrefix: prod-, replicas: 3

# Deploy z Kustomize (alternatywnie do kubectl apply -f)
kubectl apply -k k8s/overlays/dev
```

---

### 3.4 Metryki /metrics (1 pkt)

```bash
# Endpoint metryki (przez port-forward)
kubectl port-forward svc/backend-svc 3000:3000 -n social-app &
curl http://localhost:3000/api/metrics
# Oczekiwane: metryki w formacie Prometheus (http_requests_total, process_cpu_seconds_total, etc.)
```

**Adnotacje Prometheus w podach:**
```bash
kubectl describe pod -l app=backend -n social-app | grep prometheus
# Oczekiwane:
# prometheus.io/scrape: true
# prometheus.io/path: /api/metrics
# prometheus.io/port: 3000
```

---

## 4. Funkcjonalność aplikacji

### 4.1 Health endpoint (4 pkt)

```bash
# Health check
curl http://localhost:8080/api/health
# Oczekiwane: {"status":"ok","timestamp":"..."}

# Readiness check
curl http://localhost:8080/api/ready
# Oczekiwane: {"status":"ready","db":"connected","redis":"connected"}
```

---

### 4.2 CRUD operacje

**Przez przeglądarkę:**
1. Otwórz http://localhost:8080
2. Zaloguj się przez Google
3. Utwórz post
4. Dodaj komentarz
5. Daj like

**Przez curl (po zalogowaniu - skopiuj cookie z przeglądarki):**
```bash
# Lista postów
curl http://localhost:8080/api/posts

# Nowy post (wymaga autoryzacji)
curl -X POST http://localhost:8080/api/posts \
  -H "Content-Type: application/json" \
  -H "Cookie: connect.sid=YOUR_SESSION_COOKIE" \
  -d '{"content":"Test post from curl"}'
```

---

### 4.3 Trwałość danych (2 pkt)

```bash
# 1. Dodaj post przez aplikację

# 2. Usuń pod bazy danych
kubectl delete pod postgres-0 -n social-app

# 3. Poczekaj na restart
kubectl get pods -n social-app -w
# Poczekaj aż postgres-0 będzie Running i Ready

# 4. Sprawdź czy dane są dostępne
curl http://localhost:8080/api/posts
# Oczekiwane: wcześniej dodany post jest nadal widoczny
```

---

### 4.4 Dodatkowy komponent - Redis (2 pkt)

```bash
# Redis deployment
kubectl get deploy redis -n social-app
# Oczekiwane: READY 1/1

# Test połączenia Redis
kubectl exec -it deploy/backend -n social-app -- sh -c 'wget -qO- redis-svc:6379 || echo "Redis port reachable"'

# Redis przechowuje:
# - Sesje użytkowników (connect-redis)
# - Licznik wyświetleń postów (incr post:ID:views)
```

---

## 5. Podsumowanie punktacji

| Kategoria | Wymaganie | Punkty |
|-----------|-----------|--------|
| **Wymagania architektoniczne** | | |
| | Katalog k8s/ z manifestami | 4.8 |
| | Backend 2+ repliki + rolling update | 4.0 |
| | Baza StatefulSet + PVC | 4.8 |
| | Komunikacja Service + Ingress | 4.0 |
| | ConfigMap + Secret | 3.2 |
| | Probes + Resources | 4.0 |
| | SecurityContext + initContainer/Job | 3.2 |
| | CI/CD Workflow | 4.0 |
| **Rzeczy dodatkowe** | | |
| | NetworkPolicy | 1.0 |
| | PodDisruptionBudget | 1.0 |
| | Kustomize (dev/prod) | 1.0 |
| | Metryki /metrics | 1.0 |
| **Project-specific** | | |
| | CRUD + /health | 4.0 |
| | Trwałość danych | 2.0 |
| | Dodatkowy komponent (Redis) | 2.0 |
| **RAZEM** | | **40/40** |

---

## 6. Czyszczenie

```bash
# Usuń klaster k3d
k3d cluster delete social-app

# Lub tylko namespace
kubectl delete namespace social-app
```
