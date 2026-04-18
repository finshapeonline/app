# SideSpeak - Political Debate Chat Platform PRD

## Original Problem Statement
Anonymous random video chat platform matching opposing political views. WebRTC for p2p video/audio, text chat, skip. Apple-like design (blue=left, red=right).

## Architecture
- **Frontend**: React 19 + Tailwind + Framer Motion
- **Backend**: FastAPI + Socket.IO + JWT (bcrypt, httpOnly cookies)
- **Database**: MongoDB
- **Real-time**: WebRTC p2p + Socket.IO signaling
- **AI**: Claude Sonnet 4.5 via Emergent Universal LLM Key (debate summaries)
- **Payments**: Stripe Checkout ($5 verification)
- **Email**: Resend (verification emails)

## Feature Summary

### Core Chat (v1)
- Continent → Country → Stance → Chat flow, WebRTC video/audio, mute/camera/skip/report

### Accounts & Payments (v2)
- Email/password JWT auth, $5 Stripe verification, leaderboard, spectate mode, admin dashboard

### Matchmaking Quality (v3)
- Topics (8 categories), intensity (casual/serious), skill (beginner/experienced), debate prompts, post-chat ratings, reputation (0-100), 6 auto-awarded badges

### Trust & Safety (v4)
- Email verification via Resend (soft flow - can't rate without verified email)
- Public profile pages (`/profile/:userId`)

### Gamification & Rules (v5)
- 30-min unlock gating for Serious + Experienced modes with celebration animation
- Level system (1 per 10 min, max 100) with progress bar
- Daily streak tracking (consecutive days)
- Match history page (`/history`)
- Community rules page (`/rules`) with 12 rules

### AI + Moderation (v6 — latest)
- **AI debate summaries** after every chat (Claude Sonnet 4.5): main_topics, disagreements, tone (calm/heated/respectful/mixed), one-line summary
- **Chat log capture** on every report for admin review
- **Admin ban/warn system** with report-linked actions
- **Banned user login block** (with auto-unban for expired temp bans)
- **New sole admin**: `finshaw09@yahoo.com` / `admin123` (old admin@sidespeak.com auto-demoted to user)
- **Fixed leaderboard UI**: now fully responsive, no scrambled text
- **Rebuilt admin dashboard** with report review modal showing full chat transcripts + Warn/Ban/Dismiss buttons + user search

## Test Coverage
- Backend: **110/110 tests passed (100%)** as of iteration 5
- All frontend flows verified via screenshots

## Configuration
- Stripe: `sk_test_emergent` (test mode)
- Resend: `re_bC9Rar9Q_3ZN27RBF9jyVWXvqK9AthDCK` (test mode - only delivers to your registered Resend email)
- Emergent LLM Key: configured
- Admin: `finshaw09@yahoo.com` / `admin123`

## Next Action Items
- **Verify a domain at resend.com/domains** so verification emails reach all users (you need to do this — I can't access your Resend dashboard)
- TURN server for WebRTC NAT traversal (production)
- Rate limiting on register/login/report endpoints
- Push notifications for new reports (admin)
- Change admin password from `admin123` to something stronger
