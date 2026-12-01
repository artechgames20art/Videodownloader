# Vercel par 2 minute mein live karein

Yeh folder **poora project** hai — `npm install` zaroort nahi, Vercel khud karega.

## Tariga 1: Drag & Drop (sabse aasan)

1. [vercel.com/new](https://vercel.com/new) kholein
2. Neeche **"Deploy without Git"** / drag-drop area mein **is folder ki files** drag karein
   (zip ko *extract* karein pehle — Vercel folder chahta hai, zip nahi)
3. Framework khud **Next.js** detect ho jayega → **Deploy**
4. 1-2 minute mein link milega: `https://<project-name>.vercel.app`

## Tariga 2: GitHub se (recommended — future updates asaan)

1. Is folder ko apni GitHub repo mein push karein
   ```bash
   git init && git add . && git commit -m "VidGrab"
   git branch -M main
   git remote add origin https://github.com/<aapka-username>/<repo>.git
   git push -u origin main
   ```
2. [vercel.com/new](https://vercel.com/new) → repo import karein → **Deploy**

## ZAROORI: Deployment Protection band karein

Nahi to site sirf aapko dikhegi, duniya ko "Log in to Vercel" aayega:

> Project → **Settings** → **Deployment Protection** → **Vercel Authentication** → **Disabled** → **Save**

## Vercel par kya kaam karega, kya nahi

| Feature | Vercel par |
|---|---|
| Site khulna, design, mobile | ✅ Poora kaam karega |
| Link paste karke qualities/file size dekhna | ✅ Kaam karega |
| Data par **storage nahi** (history nahi bachegi) | ⚠️ History off rehti hai |
| **4K/MP3 file actually download karna** | ❌ Nahi — `yt-dlp` + `ffmpeg` Vercel par nahi chal sakte |

Vercel par app khud **"Metadata mode"** dikha dega — *Save* button band hoga aur wajah likhi hogi. Kuch toota hua nahi lagega.

**Asli downloads ke liye** `Dockerfile` Railway / Render / Fly.io par chalayein (~5 min, `DEPLOY.md` dekhein). Wahan 4K bhi chalega.

## Optional: history on karni ho

Vercel → **Storage** → **Postgres/Neon** add karein. `DATABASE_URL` khud set ho jayega aur table app khud bana lega.
