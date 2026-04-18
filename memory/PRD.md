# SideSpeak - Political Debate Chat Platform PRD

## Original Problem Statement
Build a random chat platform focused on matching users based on political views. Features include live webcam/microphone functionality (WebRTC), text chat, political side selection (left=blue, right=red), automatic matching with opposing views, skip button, and anonymous fast communication. Political sides from top 5 major countries of each continent. Moderation/reporting features required. Design: Modern, minimal, Apple-like.

## User Personas
1. **Political Enthusiast** - Wants to debate and understand opposing views
2. **Curious Observer** - Interested in hearing different perspectives anonymously
3. **Global Citizen** - Wants to discuss politics with people from different countries

## Core Requirements (Static)
- [x] Anonymous video/audio chat via WebRTC
- [x] Text chat alongside video
- [x] Political stance selection (Left/Right)
- [x] Continent and country selection (6 continents, 5 countries each)
- [x] Automatic matchmaking with opposing views
- [x] Skip/Next button to find new partner
- [x] Report user functionality
- [x] Blue theme for Left, Red theme for Right
- [x] Modern, minimal Apple-like design

## Architecture
- **Frontend**: React 19 + Tailwind CSS + Framer Motion
- **Backend**: FastAPI + Socket.IO (python-socketio)
- **Database**: MongoDB
- **Real-time**: WebRTC (peer-to-peer) + Socket.IO (signaling)

## What's Been Implemented (January 2026)
1. **Landing Page** - Beautiful blue/red split background, Get Started CTA, queue status display
2. **Selection Flow** - 3-step wizard: Continent → Country → Political Stance
3. **Chat Room** - Dual video feed layout, glassmorphism control bar
4. **WebRTC Integration** - Full peer-to-peer video/audio with ICE candidates
5. **Socket.IO Signaling** - Real-time matchmaking, room management, chat messages
6. **Skip Functionality** - Disconnect and auto-rematch with new opponent
7. **Report System** - 6 report reasons with optional details, stored in MongoDB
8. **Responsive Design** - Works on desktop and mobile

## Prioritized Backlog

### P0 (Critical)
- All P0 features implemented ✓

### P1 (Important)
- Add user feedback on report submission
- Implement rate limiting on matchmaking
- Add connection quality indicator

### P2 (Nice to Have)
- Add topic suggestions for debates
- Implement debate timer/rounds
- Add emoji reactions during chat
- Dark/light theme toggle
- Language preference matching

## Next Tasks
1. Test with actual users for real WebRTC connections
2. Add TURN server for NAT traversal (required for production)
3. Implement admin dashboard for viewing reports
4. Add analytics for match durations and user engagement
