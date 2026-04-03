# Kubernetes Secret Demo (Kind Friendly)

This project demonstrates two ways of using Kubernetes Secrets:

* **Environment Variables (❌ stale after update)**
* **Mounted Volumes (✅ auto-refresh after update)**

---

## 📁 Project Structure

```
k8s-secret-demo/
├── app/
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
└── k8s/
    ├── secret.yaml
    ├── deployment-env.yaml
    ├── deployment-volume.yaml
    └── service.yaml
```

---

## 🚀 1. Node.js App

### `app/index.js`

```javascript
const express = require("express");
const { Resend } = require("resend");
const fs = require("fs");

const app = express();
app.use(express.json());

const SECRET_MODE = process.env.SECRET_MODE || "env";
const VOLUME_PATH = "/etc/secrets/RESEND_API_KEY";
const TO_EMAIL = process.env.TO_EMAIL || "test@example.com";

function getApiKey() {
  if (SECRET_MODE === "volume") {
    try {
      return fs.readFileSync(VOLUME_PATH, "utf8").trim();
    } catch {
      return null;
    }
  }
  return process.env.RESEND_API_KEY || null;
}

app.get("/health", (req, res) => {
  const key = getApiKey();
  res.json({
    mode: SECRET_MODE,
    apiKeyLoaded: !!key,
    preview: key ? key.slice(0, 6) + "..." : "NOT LOADED",
  });
});

app.post("/send-email", async (req, res) => {
  const key = getApiKey();
  if (!key) return res.status(500).json({ error: "No API key" });

  const resend = new Resend(key);

  try {
    const { data, error } = await resend.emails.send({
      from: "onboarding@resend.dev",
      to: TO_EMAIL,
      subject: `[${SECRET_MODE}] Demo`,
      html: `<p>Mode: ${SECRET_MODE}</p>`
    });

    if (error) return res.status(422).json(error);

    res.json({ success: true, id: data.id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(3000, () =>
  console.log(`Running in ${SECRET_MODE} mode`)
);
```

---

### `app/package.json`

```json
{
  "name": "k8s-secret-demo",
  "version": "1.0.0",
  "dependencies": {
    "express": "^4.18.2",
    "resend": "^3.2.0"
  }
}
```

---

## 🐳 2. Dockerfile

```dockerfile
FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY index.js .

EXPOSE 3000
CMD ["node", "index.js"]
```

---

## ☸️ 3. Kubernetes Manifests

### `k8s/secret.yaml`

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: resend-secret
type: Opaque
stringData:
  RESEND_API_KEY: "re_FAKE_KEY"
```

---

### `k8s/deployment-env.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: secret-demo-env
spec:
  replicas: 1
  selector:
    matchLabels:
      app: env
  template:
    metadata:
      labels:
        app: env
    spec:
      containers:
        - name: app
          image: k8s-secret-demo:latest
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          env:
            - name: SECRET_MODE
              value: "env"
            - name: TO_EMAIL
              value: "your-email@example.com"
            - name: RESEND_API_KEY
              valueFrom:
                secretKeyRef:
                  name: resend-secret
                  key: RESEND_API_KEY
```

---

### `k8s/deployment-volume.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: secret-demo-volume
spec:
  replicas: 1
  selector:
    matchLabels:
      app: volume
  template:
    metadata:
      labels:
        app: volume
    spec:
      containers:
        - name: app
          image: k8s-secret-demo:latest
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          env:
            - name: SECRET_MODE
              value: "volume"
            - name: TO_EMAIL
              value: "your-email@example.com"
          volumeMounts:
            - name: secret-vol
              mountPath: /etc/secrets
      volumes:
        - name: secret-vol
          secret:
            secretName: resend-secret
```

---

### `k8s/service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: env-svc
spec:
  selector:
    app: env
  ports:
    - port: 80
      targetPort: 3000
---
apiVersion: v1
kind: Service
metadata:
  name: volume-svc
spec:
  selector:
    app: volume
  ports:
    - port: 80
      targetPort: 3000
```

---

## ⚙️ 4. Run on Kind

### Step 1 — Build image

```bash
docker build -t k8s-secret-demo:latest ./app
```

### Step 2 — Load into Kind

```bash
kind load docker-image k8s-secret-demo:latest # this will not work here
kind load docker-image k8s-secret-demo:latest --name cka-cluster1
```

### Step 3 — Apply manifests

```bash
kubectl apply -f k8s/
```

---

## 🔌 5. Access services

```bash
kubectl port-forward svc/env-svc 3001:80
kubectl port-forward svc/volume-svc 3002:80
```

---

## 🧪 6. Test

```bash
curl -X POST http://localhost:3001/send-email
curl -X POST http://localhost:3002/send-email
```

Both fail (fake key).

---

## 🔑 7. Update Secret

```bash
kubectl create secret generic resend-secret \
  --from-literal=RESEND_API_KEY="re_REAL_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

  #or

  kubectl apply -f k8s-2/
```

---

## 🎯 8. Observe Behavior

| Mode   | Result                |
| ------ | --------------------- |
| Volume | ✅ Works after ~30–60s |
| Env    | ❌ Still broken        |

---

## 🔄 9. Fix Env Version

```bash
kubectl rollout restart deployment secret-demo-env
```

---

## 💡 Key Takeaway

* Env vars = **frozen in time**
* Volume mounts = **eventually consistent magic**

---

## 🔐 Getting Resend API Key

1. Go to https://resend.com
2. Login / Signup
3. Open **API Keys**
4. Click **Create API Key**
5. Copy it (shown only once)

---

## ⚠️ Warning

* Never commit API keys
* Use Kubernetes Secrets (like this demo)
* Or enjoy explaining breaches in meetings

---

