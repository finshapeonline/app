# SideSpeak - Political Debate Chat Platform PRD

## Original Problem Statement
Anonymous random video chat platform matching users by opposing political views. WebRTC for peer-to-peer video/audio, text chat, skip button. Design: Apple-like modern minimal with blue (left) / red (right) accents.

## Architecture
- **Frontend**: React 19 + Tailwind + Framer Motion
- **Backend**: FastAPI + Socket.IO + JWT (bcrypt, httpOnly cookies)
- **Database**: MongoDB
- **Real-time**: WebRTC peer-to-peer + Socket.IO signaling
- **Payments**: Stripe Checkout (emergentintegrations)
- **Email**: Resend

## Features Implemented

### Core (v1)
- Continent → Country → Stance → Chat flow
- WebRTC video/audio, text chat, skip, report, mute, camera toggle
- Matchmaking that pairs opposite stances
- Modern Apple-style UI with red/blue theme

### Accounts + Payments (v2)
- Email/password JWT auth with httpOnly cookies
- $5 Stripe Checkout for "Verified" badge (idempotent with webhook + polling)
- Leaderboard (verified users only)
- Spectate mode with spectator count indicator (eyeball on webcam)
- Admin dashboard (stats, reports, users)

### Matchmaking Quality (v3)
- Topic categories (8): Economy, Immigration, Healthcare, Climate, Technology, Social, Defense, Rights
- Intensity: Casual / Serious debate
- Skill level: Beginner / Experienced
- Scored matching (intensity + skill + topic overlap)
- Debate topic prompts injected into chat banner
- Post-chat rating (Respectful / Good Arguments / Would Debate Again)
- Reputation score (0-100) + 6 auto-awarded badges

### Trust & Safety (v4 — latest)
- **Email verification via Resend** (soft flow: can debate immediately, can't rate without verified email)
- Verification token with 24h expiry, single-use
- Resend verification endpoint
- Email banner prompt on unverified accounts
- **Public profile page** (`/profile/:userId`) with reputation ring, badges grid, stats cards, rating breakdown bars
- Leaderboard rows + partner name in chat link to profile pages

## Configuration
- Stripe: `sk_test_emergent` (test key, mock success via Stripe test cards)
- Resend: `re_bC9Rar9Q_3ZN27RBF9jyVWXvqK9AthDCK` (test mode → emails only go to registered Resend account email)
- Sender: `onboarding@resend.dev`
- Admin: admin@sidespeak.com / admin123

## Test Coverage
- Backend: 51/51 tests passed (100%)
- Frontend: all core flows verified via screenshots and manual testing

## Next Action Items
- Add TURN server for production (NAT traversal)
- Verify a domain on resend.com for production (so emails reach all users, not just Resend account holder)
- Add rate limiting on registration/login/rating endpoints
- Add notification when a new badge is unlocked
- Optional: show badges inline next to username in chat (currently only verified checkmark)
