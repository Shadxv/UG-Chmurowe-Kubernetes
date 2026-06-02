# Kamil Sadowski (300829)
# Social App - Kubernetes Multi-Service Application

Projekt na technologie chmurowe - aplikacja wieloserwisowa uruchamiana w Kubernetes z CI/CD w GitHub Actions.

## Architektura

```
                    ┌─────────────┐
                    │   Ingress   │
                    │  (Traefik)  │
                    └──────┬──────┘
                           │
          ┌────────────────┼────────────────┐
          │                │                │
          ▼                ▼                ▼
    ┌───────────┐   ┌───────────┐    ┌───────────┐
    │  Frontend │   │  Backend  │    │  Backend  │
    │  (React)  │   │ (replica) │    │ (replica) │
    └───────────┘   └─────┬─────┘    └─────┬─────┘
                          │                │
                          └───────┬────────┘
                                  │
                    ┌─────────────┼─────────────┐
                    │             │             │
                    ▼             ▼             │
              ┌──────────┐ ┌───────────┐        │
              │PostgreSQL│ │   Redis   │◄───────┘
              │StatefulSet│ │ (Cache)   │
              └──────────┘ └───────────┘
```

## Stack technologiczny

- **Backend:** Node.js + Express
- **Frontend:** React
- **Baza danych:** PostgreSQL (StatefulSet + PVC)
- **Cache/Sesje:** Redis
- **Autoryzacja:** Google OAuth 2.0
- **CI/CD:** GitHub Actions
- **Container Registry:** GitHub Container Registry (GHCR)

## Funkcjonalność

Po zalogowaniu przez Google OAuth użytkownik może:
- Przeglądać posty
- Tworzyć nowe posty
- Komentować posty
- Dawać like'i
- Widzieć liczbę wyświetleń (zliczane w Redis)

## Szybki start (k3d)

### 1. Wymagania

- Docker (uruchomiony!)
- k3d
- kubectl
- Node.js 20+

### 2. Konfiguracja Google OAuth

1. Przejdź do [Google Cloud Console](https://console.cloud.google.com/)
2. Utwórz nowy projekt lub wybierz istniejący
3. Przejdź do **APIs & Services → Credentials**
4. Kliknij **Create Credentials → OAuth 2.0 Client ID**
5. Wybierz **Application type: Web application**
6. Dodaj **Authorized redirect URIs:**
   ```
   http://localhost:8080/api/auth/google/callback
   ```
7. Skopiuj **Client ID** i **Client Secret**

### 3. Utwórz plik secrets

```bash
cp k8s/secret.yaml.example k8s/secret.yaml
```

Edytuj `k8s/secret.yaml` i wpisz:
- `GOOGLE_CLIENT_ID` - z Google Console
- `GOOGLE_CLIENT_SECRET` - z Google Console
- `POSTGRES_PASSWORD` - wymyśl hasło
- `SESSION_SECRET` - wymyśl długi random string

### 4. Uruchom aplikację

**Opcja A - Skrypt automatyczny:**
```bash
./scripts/local-setup.sh
```

**Opcja B - Ręcznie:**
```bash
# Utwórz klaster
k3d cluster create social-app --port "8080:80@loadbalancer"

# Zbuduj obrazy
docker build -t social-app/backend:local ./backend
docker build -t social-app/frontend:local ./frontend

# Załaduj obrazy do k3d
k3d image import social-app/backend:local social-app/frontend:local -c social-app

# Zastosuj manifesty
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml

# Poczekaj na bazę
kubectl wait --for=condition=ready pod -l app=postgres -n social-app --timeout=120s

# Zastosuj resztę
kubectl apply -f k8s/backend.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/network-policy.yaml
kubectl apply -f k8s/pdb.yaml

# Sprawdź status
kubectl get all -n social-app
```

### 5. Dostęp do aplikacji

Otwórz http://localhost:8080

## Struktura projektu

```
/
├── backend/                 # Node.js + Express API
│   ├── src/
│   │   ├── config/         # Konfiguracja DB i Redis
│   │   ├── middleware/     # Auth middleware
│   │   ├── models/         # Sequelize models
│   │   ├── routes/         # Express routes
│   │   └── index.js        # Entry point
│   ├── Dockerfile
│   └── package.json
│
├── frontend/               # React SPA
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── api.js          # API client
│   │   └── App.jsx         # Main component
│   ├── nginx.conf          # Nginx config
│   ├── Dockerfile
│   └── package.json
│
├── k8s/                    # Kubernetes manifests
│   ├── namespace.yaml
│   ├── configmap.yaml
│   ├── secret.yaml.example # TEMPLATE - skopiuj do secret.yaml
│   ├── postgres.yaml       # StatefulSet + PVC + Service
│   ├── redis.yaml          # Deployment + Service
│   ├── backend.yaml        # Deployment + Service
│   ├── frontend.yaml       # Deployment + Service
│   ├── ingress.yaml
│   ├── network-policy.yaml
│   ├── pdb.yaml
│   └── base/               # Kustomize base
│   └── overlays/           # Kustomize overlays (dev/prod)
│
├── scripts/
│   └── local-setup.sh      # Skrypt do lokalnego uruchomienia
│
├── .github/
│   └── workflows/
│       └── ci-cd.yaml      # GitHub Actions pipeline
│
├── CHECKLIST.md            # Instrukcja weryfikacji
└── README.md
```

## CI/CD Pipeline

Pipeline w GitHub Actions wykonuje:

1. **Build & Test**
   - Checkout kodu
   - Install dependencies (`npm ci`)
   - Run tests (`npm test`)
   - Build frontend (`npm run build`)
   - Build Docker images
   - Push to GHCR

2. **Deploy** (tylko main branch)
   - Tworzy Secret z GitHub Secrets
   - Update image tags w manifestach
   - `kubectl apply` wszystkich manifestów
   - `kubectl rollout status` - weryfikacja deployment

### Konfiguracja CI/CD

Aby pipeline mógł deployować, dodaj następujące secrety w repozytorium:

1. Settings → Secrets and variables → Actions → New repository secret
2. Dodaj secrety:

| Secret Name | Opis |
|-------------|------|
| `KUBECONFIG` | base64-encoded kubeconfig do klastra |
| `POSTGRES_PASSWORD` | Hasło do PostgreSQL |
| `SESSION_SECRET` | Secret do sesji Express |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret |

**Uwaga:** Plik `k8s/secret.yaml` jest w `.gitignore` - nie commituj prawdziwych secretów do repo!

## API Endpoints

| Endpoint | Method | Opis | Auth |
|----------|--------|------|------|
| `/api/health` | GET | Health check | - |
| `/api/ready` | GET | Readiness check (DB + Redis) | - |
| `/api/metrics` | GET | Prometheus metrics | - |
| `/api/auth/google` | GET | Start Google OAuth | - |
| `/api/auth/google/callback` | GET | OAuth callback | - |
| `/api/auth/me` | GET | Current user | - |
| `/api/auth/logout` | POST | Logout | Yes |
| `/api/posts` | GET | Lista postów | - |
| `/api/posts` | POST | Nowy post | Yes |
| `/api/posts/:id` | GET | Szczegóły posta | - |
| `/api/posts/:id/like` | POST | Toggle like | Yes |
| `/api/posts/:id/comments` | POST | Dodaj komentarz | Yes |

## Weryfikacja

Szczegółowa instrukcja weryfikacji wszystkich wymagań znajduje się w [CHECKLIST.md](./CHECKLIST.md).

## Czyszczenie

```bash
# Usuń klaster
k3d cluster delete social-app
```

## Licencja

MIT
