# WebSocket Testing Guide for SideSpeak

## Backend Testing with python-socketio

### Test Suite Implementation

1. **Connection Lifecycle Testing**
   - Test successful connection to `/api/socket.io`
   - Test connection failure with wrong path
   - Test disconnect event fires correctly
   - Verify resource cleanup on disconnect

2. **Matchmaking Testing**
   - Test `join_matchmaking` with valid country/stance
   - Test `join_matchmaking` with missing data
   - Test matching opposite stances (left matches right)
   - Test queue position updates

3. **Room Management**
   - Test `match_found` event received by both users
   - Test room isolation
   - Test leaving room on disconnect

4. **WebRTC Signaling Testing**
   - Test `webrtc_offer` forwarding
   - Test `webrtc_answer` forwarding  
   - Test `webrtc_ice_candidate` forwarding

5. **Chat Testing**
   - Test `send_chat_message` event
   - Test `chat_message` broadcast to room
   - Test messages NOT received by users in different rooms

6. **Skip Partner Testing**
   - Test `skip_partner` disconnects current match
   - Test user rejoins matchmaking queue after skip
   - Test partner receives `partner_skipped` event

7. **Error Handling**
   - Test malformed data handling
   - Test rapid connect/disconnect cycles
   - Test behavior when emitting without room

## Playwright Frontend Testing

1. **Landing Page Flow**
   - Test continent selection
   - Test country selection
   - Test stance selection (left/right)
   - Test "Get Started" navigation

2. **Chat Room UI**
   - Test video elements render
   - Test control buttons (mute, video, chat, skip, report)
   - Test chat panel open/close
   - Test status indicators

3. **Report Dialog**
   - Test dialog opens
   - Test reason selection
   - Test form submission
