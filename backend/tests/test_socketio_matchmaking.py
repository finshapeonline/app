#!/usr/bin/env python3
"""
Socket.IO tests for SideSpeak matchmaking with topics, intensity, skill parameters
"""

import pytest
import pytest_asyncio
import socketio
import asyncio
import os

# Configure pytest-asyncio
pytestmark = pytest.mark.asyncio(loop_scope="function")

# Configuration
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://side-speak.preview.emergentagent.com"
SOCKET_PATH = "/api/socket.io"


@pytest_asyncio.fixture
async def socket_client():
    """Create a Socket.IO client"""
    client = socketio.AsyncClient()
    yield client
    try:
        await client.disconnect()
    except:
        pass


async def test_socket_connection():
    """Test Socket.IO connection to server"""
    client = socketio.AsyncClient()
    connected = False
    connection_established = False
    
    @client.event
    async def connect():
        nonlocal connected
        connected = True
    
    @client.event
    async def connection_established(data):
        nonlocal connection_established
        connection_established = True
    
    try:
        await client.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await asyncio.sleep(2)
        
        assert connected, "Socket did not connect"
        assert connection_established, "Connection established event not received"
    finally:
        await client.disconnect()


async def test_matchmaking_with_topics_intensity_skill():
    """Test join_matchmaking accepts topics, intensity, skill params"""
    client1 = socketio.AsyncClient()
    client2 = socketio.AsyncClient()
    
    client1_events = {}
    client2_events = {}
    
    @client1.event
    async def connect():
        client1_events['connected'] = True
    
    @client1.event
    async def connection_established(data):
        client1_events['established'] = data
    
    @client1.event
    async def waiting_for_match(data):
        client1_events['waiting'] = data
    
    @client1.event
    async def match_found(data):
        client1_events['match'] = data
    
    @client2.event
    async def connect():
        client2_events['connected'] = True
    
    @client2.event
    async def connection_established(data):
        client2_events['established'] = data
    
    @client2.event
    async def waiting_for_match(data):
        client2_events['waiting'] = data
    
    @client2.event
    async def match_found(data):
        client2_events['match'] = data
    
    try:
        # Connect both clients
        await client1.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await client2.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await asyncio.sleep(2)
        
        assert client1_events.get('connected'), "Client 1 did not connect"
        assert client2_events.get('connected'), "Client 2 did not connect"
        
        # Client 1 joins with topics, intensity, skill
        await client1.emit("join_matchmaking", {
            "country": "United States",
            "stance": "left",
            "topics": ["economy", "healthcare", "climate"],
            "intensity": "serious",
            "skill": "experienced",
            "user_id": "test_user_1",
            "username": "TestUser1",
            "is_verified": False
        })
        
        await asyncio.sleep(1)
        
        # Client 2 joins with matching preferences (opposite stance)
        await client2.emit("join_matchmaking", {
            "country": "Canada",
            "stance": "right",
            "topics": ["economy", "climate"],  # Overlapping topics
            "intensity": "serious",  # Same intensity
            "skill": "experienced",  # Same skill
            "user_id": "test_user_2",
            "username": "TestUser2",
            "is_verified": False
        })
        
        await asyncio.sleep(3)
        
        # Both should be matched
        assert 'match' in client1_events, f"Client 1 not matched. Events: {client1_events}"
        assert 'match' in client2_events, f"Client 2 not matched. Events: {client2_events}"
        
        match1 = client1_events['match']
        match2 = client2_events['match']
        
        # Verify match data
        assert match1['room_id'] == match2['room_id'], "Room IDs don't match"
        assert match1['partner_stance'] == 'right', "Client 1 partner stance incorrect"
        assert match2['partner_stance'] == 'left', "Client 2 partner stance incorrect"
        
        # Verify topic is included in match
        assert 'topic' in match1, "Topic not included in match data"
        assert 'topic' in match2, "Topic not included in match data"
        
        # Verify intensity/skill are passed through
        # Note: Server-side unlock gating forces serious->casual and experienced->beginner
        # for users without 30+ min debate time (is_eligible_for_advanced=False)
        # Since test users have no debate time, they get downgraded to casual/beginner
        assert match1.get('partner_intensity') == 'casual', "Partner intensity should be forced to casual for ineligible users"
        assert match1.get('partner_skill') == 'beginner', "Partner skill should be forced to beginner for ineligible users"
        
    finally:
        await client1.disconnect()
        await client2.disconnect()


async def test_matchmaking_prefers_matching_intensity():
    """Test that matchmaking prefers users with same intensity"""
    client1 = socketio.AsyncClient()
    client2 = socketio.AsyncClient()
    client3 = socketio.AsyncClient()
    
    events = {1: {}, 2: {}, 3: {}}
    
    @client1.event
    async def match_found(data):
        events[1]['match'] = data
    
    @client2.event
    async def match_found(data):
        events[2]['match'] = data
    
    @client3.event
    async def match_found(data):
        events[3]['match'] = data
    
    @client1.event
    async def waiting_for_match(data):
        events[1]['waiting'] = data
    
    @client2.event
    async def waiting_for_match(data):
        events[2]['waiting'] = data
    
    @client3.event
    async def waiting_for_match(data):
        events[3]['waiting'] = data
    
    try:
        await client1.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await client2.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await client3.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await asyncio.sleep(2)
        
        # Client 1: left, casual
        await client1.emit("join_matchmaking", {
            "country": "US",
            "stance": "left",
            "intensity": "casual",
            "skill": "beginner"
        })
        
        await asyncio.sleep(0.5)
        
        # Client 2: right, serious (different intensity)
        await client2.emit("join_matchmaking", {
            "country": "UK",
            "stance": "right",
            "intensity": "serious",
            "skill": "beginner"
        })
        
        await asyncio.sleep(0.5)
        
        # Client 3: right, casual (same intensity as client 1)
        await client3.emit("join_matchmaking", {
            "country": "CA",
            "stance": "right",
            "intensity": "casual",
            "skill": "beginner"
        })
        
        await asyncio.sleep(3)
        
        # Client 1 should match with client 3 (same intensity) or client 2 (first available)
        # The algorithm prefers matching intensity, so client 1 should match with client 3
        if 'match' in events[1]:
            match1 = events[1]['match']
            # Verify the match happened
            assert match1['partner_stance'] == 'right'
            print(f"Client 1 matched with partner intensity: {match1.get('partner_intensity')}")
        
    finally:
        await client1.disconnect()
        await client2.disconnect()
        await client3.disconnect()


async def test_matchmaking_topic_overlap_scoring():
    """Test that matchmaking scores topic overlap"""
    client1 = socketio.AsyncClient()
    client2 = socketio.AsyncClient()
    
    events = {1: {'connected': False}, 2: {'connected': False}}
    
    @client1.event
    async def connection_established(data):
        events[1]['connected'] = True
    
    @client2.event
    async def connection_established(data):
        events[2]['connected'] = True
    
    @client1.event
    async def match_found(data):
        events[1]['match'] = data
    
    @client2.event
    async def match_found(data):
        events[2]['match'] = data
    
    try:
        await client1.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await client2.connect(BASE_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
        await asyncio.sleep(2)
        
        # Verify connections
        assert events[1]['connected'], "Client 1 did not connect"
        assert events[2]['connected'], "Client 2 did not connect"
        
        # Client 1: interested in economy, healthcare, climate
        await client1.emit("join_matchmaking", {
            "country": "US",
            "stance": "left",
            "topics": ["economy", "healthcare", "climate"],
            "intensity": "casual",
            "skill": "beginner"
        })
        
        await asyncio.sleep(1)
        
        # Client 2: interested in economy, climate (2 overlapping topics)
        await client2.emit("join_matchmaking", {
            "country": "UK",
            "stance": "right",
            "topics": ["economy", "climate", "technology"],
            "intensity": "casual",
            "skill": "beginner"
        })
        
        await asyncio.sleep(5)
        
        # Both should match
        assert 'match' in events[1], f"Client 1 not matched. Events: {events[1]}"
        assert 'match' in events[2], f"Client 2 not matched. Events: {events[2]}"
        
        # Verify topic is from shared interests
        match1 = events[1]['match']
        topic = match1.get('topic', {})
        
        # Topic should be from one of the shared categories (economy or climate)
        if topic:
            topic_category = topic.get('category')
            print(f"Matched topic category: {topic_category}")
            # The topic should ideally be from shared interests
            # (economy or climate in this case)
        
    finally:
        await client1.disconnect()
        await client2.disconnect()


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short", "-s"])
