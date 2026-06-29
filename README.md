# Interior Design AI

A Next.js app for interior designers and clients. Upload a room photo or enter dimensions, describe your design vision, and get AI-generated interior concepts with follow-up editing.

Powered by **Google Gemini** (`gemini-2.5-flash-image`). Image generation requires a paid API tier (~$0.04 / ~₹4 per image).

## Features

- **Photo mode** — upload a room photo and get a redesigned visualization
- **Dimensions mode** — enter room size and type for a generated render
- **Design notes** — AI explains furniture, colors, and layout choices
- **Follow-up chat** — request changes; each edit sends only the current image (~$0.04)
- **Past designs gallery** — all projects saved to Supabase (when configured)
- **Iteration history** — browse and download every version of a design

## Setup

### 1. Gemini API key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey)
2. Create an API key and **enable billing** (required for image generation)

### 2. Supabase (saved history)

1. Create a project at [supabase.com](https://supabase.com)
2. Run [`supabase/schema.sql`](supabase/schema.sql) in **SQL Editor**
3. Create a **Storage** bucket named `design-images` (set **Public bucket: ON** for single-user MVP)
4. Copy **Project URL** and **service_role** key (Settings → API)

### 3. Environment variables

```bash
cp .env.local.example .env.local
```

```env
GEMINI_API_KEY=...
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...   # server only — never expose to browser
```

Without Supabase vars, the app still works locally using sessionStorage (no saved history).

### 4. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Railway

1. Push repo to GitHub and connect to [Railway](https://railway.app)
2. Add environment variables:
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Railway auto-detects Next.js — deploy with `npm run build` / `npm start`

## Cost

| Item | Approx. cost |
|------|----------------|
| Gemini image (generate or edit) | ~$0.04 (~₹4 at ₹94/$) |
| Supabase free tier | $0 to start |
| Railway | ~$5+/month |

## Tech stack

- Next.js 15 · TypeScript · Tailwind · shadcn/ui
- Google Gemini (`gemini-2.5-flash-image`)
- Supabase Postgres + Storage (single user, service role on server)
- Railway hosting

## Project structure

```
app/api/design/generate   # Create project + first image
app/api/design/refine       # Edit current image, save new iteration
app/api/projects            # List saved designs
app/api/projects/[id]       # Load a saved design
components/project-gallery  # Past designs UI
lib/supabase/               # DB + storage helpers
supabase/schema.sql         # Run once in Supabase SQL editor
```
