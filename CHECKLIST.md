# CHECKLIST - Weryfikacja projektu Kubernetes

## Podsumowanie projektu

**Aplikacja:** Social App - prosta platforma społecznościowa z postami, komentarzami i like'ami  
**Stack:** Node.js + Express, React, PostgreSQL, Redis  
**Autoryzacja:** Google OAuth 2.0  
**CI/CD:** GitHub Actions → GHCR → Kubernetes

---

## 1. Uruchomienie klastra (k3d)

```bash
# 1. Upewnij się że Docker jest uruchomiony!
docker info

# 2. Utwórz plik secret (NIE COMMITUJ DO REPO!)
cp k8s/secret.yaml.example k8s/secret.yaml
# Edytuj k8s/secret.yaml z prawdziwymi wartościami (Google OAuth, hasła)

# 3. Uruchom skrypt setup (rekomendowane)
./scripts/local-setup.sh

# LUB ręcznie:
k3d cluster create social-app --port "8080:80@loadbalancer"
docker build -t social-app/backend:local ./backend
docker build -t social-app/frontend:local ./frontend
k3d image import social-app/backend:local social-app/frontend:local -c social-app
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml
kubectl wait --for=condition=ready pod -l app=postgres -n social-app --timeout=120s
kubectl apply -f k8s/backend.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/network-policy.yaml
kubectl apply -f k8s/pdb.yaml

# 4. Sprawdź status
kubectl get all -n social-app
# Oczekiwane: wszystkie pody Running, backend 2/2, frontend 1/1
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
- `secret.yaml.example` - Secret (template)
- `postgres.yaml` - StatefulSet + PVC + Service
- `redis.yaml` - Deployment + Service
- `backend.yaml` - Deployment + Service
- `frontend.yaml` - Deployment + Service
- `ingress.yaml` - Ingress
- `network-policy.yaml` - NetworkPolicy
- `pdb.yaml` - PodDisruptionBudget

---

### 2.2 Backend 2 repliki + rolling update (4 pkt)

```bash
# Sprawdź liczbę replik
kubectl get deploy backend -n social-app -o wide
# Oczekiwane: READY 2/2

# Sprawdź strategię aktualizacji
kubectl describe deploy backend -n social-app | grep -A5 "RollingUpdateStrategy"
# Oczekiwane: RollingUpdateStrategy z maxUnavailable i maxSurge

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

### 2.7 SecurityContext + initContainer (3.2 pkt)

```bash
# Sprawdź SecurityContext
kubectl describe pod -l app=backend -n social-app | grep -A3 "Security Context"
# Oczekiwane: runAsNonRoot: true, runAsUser: 1001

# Sprawdź initContainers (wait-for-postgres, wait-for-redis)
kubectl describe pod -l app=backend -n social-app | grep -A5 "Init Containers"
# Oczekiwane: wait-for-postgres, wait-for-redis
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
7. ✅ Create Secret from GitHub Secrets
8. ✅ kubectl apply manifests
9. ✅ kubectl rollout status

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
```

---

### 3.4 Metryki /metrics (1 pkt)

```bash
# Endpoint metryki (przez port-forward)
kubectl port-forward svc/backend-svc 3000:3000 -n social-app &
curl http://localhost:3000/api/metrics
# Oczekiwane: metryki w formacie Prometheus (http_requests_total, process_cpu_seconds_total, etc.)
pkill -f "port-forward"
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

# Sprawdź logi backend - połączenie z Redis
kubectl logs -l app=backend -n social-app | grep -i redis
# Oczekiwane: "Connected to Redis"

# Redis przechowuje:
# - Sesje użytkowników (connect-redis)
# - Licznik wyświetleń postów (incr post:ID:views)
```

---

## 5. Wymagania OAuth 2.0 / Security (drugi przedmiot)

### 5.1 Backend zabezpieczony OAuth 2.0

```bash
# Sprawdź konfigurację OAuth
curl http://localhost:8080/api/auth/oauth-info
# Oczekiwane:
# {
#   "provider": "Google OAuth 2.0",
#   "flow": "Authorization Code with PKCE",
#   "pkce_enabled": true,
#   ...
# }
```

---

### 5.2 Endpoint z kontrolą ról (min. 1)

```bash
# Admin endpoints - wymaga roli admin:
curl http://localhost:8080/api/admin/users \
  -H "Cookie: connect.sid=YOUR_SESSION_COOKIE"
# Dla usera: 403 Forbidden
# Dla admina: lista użytkowników

# Zmiana roli użytkownika (tylko admin):
curl -X PATCH http://localhost:8080/api/admin/users/1/role \
  -H "Content-Type: application/json" \
  -H "Cookie: connect.sid=ADMIN_SESSION_COOKIE" \
  -d '{"role":"admin"}'
```

**Jak nadać sobie rolę admina (do testów):**
```bash
# Połącz się z bazą
kubectl exec -it postgres-0 -n social-app -- psql -U postgres -d socialapp

# Ustaw rolę admin dla użytkownika
UPDATE users SET role='admin' WHERE email='twoj@email.com';
\q
```

---

### 5.3 Zabezpieczone endpointy (min. 4)

| Endpoint | Zabezpieczenie | Rola |
|----------|---------------|------|
| `POST /api/posts` | `requireAuth` | user, admin |
| `POST /api/posts/:id/like` | `requireAuth` | user, admin |
| `POST /api/posts/:id/comments` | `requireAuth` | user, admin |
| `DELETE /api/posts/:id` | `requireAuth` | owner lub admin |
| `DELETE /api/posts/:postId/comments/:commentId` | `requireAuth` | owner lub admin |
| `GET /api/admin/users` | `requireRole('admin')` | admin only |
| `PATCH /api/admin/users/:id/role` | `requireRole('admin')` | admin only |

```bash
# Test bez autoryzacji - zwraca 401
curl -X POST http://localhost:8080/api/posts \
  -H "Content-Type: application/json" \
  -d '{"content":"test"}'
# Oczekiwane: {"error":"Unauthorized"}

# Test usunięcia cudzego posta jako user - zwraca 403
# (tylko właściciel lub admin może usunąć)
```

---

### 5.4 Niezabezpieczone endpointy (min. 1)

| Endpoint | Opis |
|----------|------|
| `GET /api/health` | Health check |
| `GET /api/ready` | Readiness check |
| `GET /api/metrics` | Prometheus metrics |
| `GET /api/posts` | Lista postów (publiczna) |
| `GET /api/posts/:id` | Szczegóły posta (publiczne) |
| `GET /api/auth/oauth-info` | Info o OAuth |

```bash
# Sprawdź bez autoryzacji
curl http://localhost:8080/api/health
# Oczekiwane: {"status":"ok",...}
```

---

### 5.5 PKCE (Proof Key for Code Exchange)

**Włączone w konfiguracji:**
```javascript
// backend/src/middleware/auth.js
passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL,
  pkce: true,    // ← PKCE włączone
  state: true    // ← CSRF protection
}, ...));
```

**Jak działa PKCE:**
1. **Klient generuje `code_verifier`** - losowy ciąg 43-128 znaków
2. **Klient oblicza `code_challenge`** = Base64URL(SHA256(code_verifier))
3. **Klient wysyła `code_challenge`** w żądaniu autoryzacji do Google
4. **Google zwraca `authorization_code`** po zalogowaniu
5. **Klient wysyła `code_verifier`** wraz z kodem do tokenu
6. **Google weryfikuje** - oblicza SHA256(code_verifier) i porównuje z code_challenge

**Po co PKCE?**
- Chroni przed przechwyceniem authorization code (code interception attack)
- Nawet jeśli atakujący przechwyci kod, nie może go wymienić na token bez code_verifier
- Wymagane dla public clients (SPA, mobile), zalecane dla wszystkich

```bash
# Sprawdź info o OAuth
curl http://localhost:8080/api/auth/oauth-info | jq
# Oczekiwane: pkce_enabled: true, pkce_method: "S256"
```

---

### 5.6 Podsumowanie wymagań OAuth

| Wymaganie | Status | Gdzie |
|-----------|--------|-------|
| Backend OAuth 2.0 | ✅ | Google OAuth via Passport.js |
| Min. 1 endpoint z rolą | ✅ | GET /api/admin/users (admin only) |
| Min. 4 zabezpieczone endpointy | ✅ | POST posts, like, comments, DELETE posts, admin/* |
| Min. 1 niezabezpieczony endpoint | ✅ | /health, /ready, /metrics, GET /posts |
| Frontend + Backend + DB | ✅ | React + Express + PostgreSQL |
| Authorization server (nie Keycloak) | ✅ | Google OAuth 2.0 |
| PKCE włączone | ✅ | pkce: true w GoogleStrategy |
| Docker/k8s | ✅ | Docker + Kubernetes |
| CI/CD | ✅ | GitHub Actions |
| Rozbudowana logika biznesowa | ✅ | Posty, komentarze, lajki, role |

---

## 6. Podsumowanie punktacji (Kubernetes)

| Kategoria | Wymaganie | Punkty |
|-----------|-----------|--------|
| **Wymagania architektoniczne** | | |
| | Katalog k8s/ z manifestami | 4.8 |
| | Backend 2+ repliki + rolling update | 4.0 |
| | Baza StatefulSet + PVC | 4.8 |
| | Komunikacja Service + Ingress | 4.0 |
| | ConfigMap + Secret | 3.2 |
| | Probes + Resources | 4.0 |
| | SecurityContext + initContainer | 3.2 |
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
| **RAZEM Kubernetes** | | **40/40** |

---

## 7. Podsumowanie wymagań (OAuth Security)

| Wymaganie | Ocena | Status |
|-----------|-------|--------|
| Backend OAuth 2.0 | 3.0 | ✅ |
| Min. 1 endpoint z rolą | 3.0 | ✅ |
| Min. 4 zabezpieczone endpointy | 3.0 | ✅ |
| Min. 1 niezabezpieczony endpoint | 3.0 | ✅ |
| Frontend + Backend + DB | 3.0 | ✅ |
| Authorization server skonfigurowany | 3.0 | ✅ |
| PKCE włączone | 3.0 | ✅ |
| Docker lub k8s | 4.0+ | ✅ |
| Rozbudowana logika biznesowa | 4.0+ | ✅ |
| Nie-Keycloak auth server | 4.0+ | ✅ (Google) |
| CI/CD | 4.0+ | ✅ |

---

## 8. Czyszczenie

```bash
# Usuń klaster k3d
k3d cluster delete social-app

# Lub tylko namespace
kubectl delete namespace social-app
```
