# SideSpeak - Political Debate Chat Platform PRD

## Original Problem Statement
Build a random chat platform focused on matching users based on political views. Features include live webcam/microphone functionality (WebRTC), text chat, political side selection (left=blue, right=red), automatic matching with opposing views, skip button, and anonymous fast communication. Political sides from top 5 major countries of each continent. Moderation/reporting features required. Design: Modern, minimal, Apple-like.

## Extensions Added (v2 - Feb 2026)
- Admin dashboard for reviewing reports
- Verified accounts via $5 Stripe payment
- Leaderboard for verified users (time online, debates count, reputation, badges)
- Spectate mode for live debates with eyeball indicator and spectator count
- Match preferences: match with verified-only
- Debate topics / prompts for discussion

## Extensions Added (v3 - Feb 2026)
- **Topic selection** (8 categories: economy, immigration, healthcare, climate, technology, social, defense, rights)
- **Intensity level** (casual or serious debate)
- **Skill level** (beginner or experienced)
- **Post-chat ratings**: Respectful / Good Arguments / Would Debate Again
- **Reputation score** (0-100) computed from ratings
- **Badges**: Calm Debater, Fact-Based, Popular, Veteran, Marathon, Early Adopter
- **Stripe integration** (replacing mock payment) with checkout + webhook + polling

## Architecture
- **Frontend**: React 19 + Tailwind CSS + Framer Motion
- **Backend**: FastAPI + Socket.IO + JWT auth + bcrypt
- **Database**: MongoDB
- **Real-time**: WebRTC (peer-to-peer) + Socket.IO (signaling, matchmaking, spectating)
- **Payments**: Stripe Checkout (via emergentintegrations library)

## What's Been Implemented
- Complete landing → continent → country → stance → topics → intensity/skill flow
- WebRTC video/audio with controls (mute, camera, skip, report, chat)
- Socket.IO matchmaking with scoring (intensity + skill + topic overlap)
- Spectate mode with live debate list and live chat view
- Leaderboard with reputation, badges, debates, and time online
- Admin dashboard (stats, reports, users)
- Email/password auth with JWT in httpOnly cookies
- Stripe payment for $5 verification with success/cancel pages + status polling
- Post-chat rating dialog (only for authenticated users rating other authenticated users)
- Auto-computed reputation (avg of 3 rating percentages) and badges

## Next Tasks
- TURN server for production WebRTC NAT traversal
- Real-time notification of new badge unlocks
- User profile page (public view with badges & stats)
- Email verification
- Rate limiting

## Notes
- Stripe is using test key `sk_test_emergent`
- Admin credentials: admin@sidespeak.com / admin123
- Anonymous users can still use the platform; ratings only exist between authenticated users
