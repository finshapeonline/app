import socketio
from fastapi import FastAPI, HTTPException
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Socket.IO server
sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')
fastapi_app = FastAPI()

# Matchmaking queues - store users waiting to be matched
# Key: political_stance (left/right), Value: list of {sid, country, stance}
matchmaking_queues: Dict[str, List[dict]] = {
    "left": [],
    "right": []
}

# Active sessions - track who is connected to whom
# Key: sid, Value: {partner_sid, room_id, user_info}
active_sessions: Dict[str, dict] = {}

# Political views data by continent and country
POLITICAL_DATA = {
    "africa": {
        "name": "Africa",
        "countries": [
            {"id": "ng", "name": "Nigeria", "stances": ["left", "right"]},
            {"id": "za", "name": "South Africa", "stances": ["left", "right"]},
            {"id": "eg", "name": "Egypt", "stances": ["left", "right"]},
            {"id": "ke", "name": "Kenya", "stances": ["left", "right"]},
            {"id": "et", "name": "Ethiopia", "stances": ["left", "right"]}
        ]
    },
    "asia": {
        "name": "Asia",
        "countries": [
            {"id": "cn", "name": "China", "stances": ["left", "right"]},
            {"id": "in", "name": "India", "stances": ["left", "right"]},
            {"id": "jp", "name": "Japan", "stances": ["left", "right"]},
            {"id": "kr", "name": "South Korea", "stances": ["left", "right"]},
            {"id": "id", "name": "Indonesia", "stances": ["left", "right"]}
        ]
    },
    "europe": {
        "name": "Europe",
        "countries": [
            {"id": "de", "name": "Germany", "stances": ["left", "right"]},
            {"id": "gb", "name": "United Kingdom", "stances": ["left", "right"]},
            {"id": "fr", "name": "France", "stances": ["left", "right"]},
            {"id": "it", "name": "Italy", "stances": ["left", "right"]},
            {"id": "es", "name": "Spain", "stances": ["left", "right"]}
        ]
    },
    "north_america": {
        "name": "North America",
        "countries": [
            {"id": "us", "name": "United States", "stances": ["left", "right"]},
            {"id": "ca", "name": "Canada", "stances": ["left", "right"]},
            {"id": "mx", "name": "Mexico", "stances": ["left", "right"]},
            {"id": "cu", "name": "Cuba", "stances": ["left", "right"]},
            {"id": "gt", "name": "Guatemala", "stances": ["left", "right"]}
        ]
    },
    "south_america": {
        "name": "South America",
        "countries": [
            {"id": "br", "name": "Brazil", "stances": ["left", "right"]},
            {"id": "ar", "name": "Argentina", "stances": ["left", "right"]},
            {"id": "co", "name": "Colombia", "stances": ["left", "right"]},
            {"id": "cl", "name": "Chile", "stances": ["left", "right"]},
            {"id": "pe", "name": "Peru", "stances": ["left", "right"]}
        ]
    },
    "oceania": {
        "name": "Oceania",
        "countries": [
            {"id": "au", "name": "Australia", "stances": ["left", "right"]},
            {"id": "nz", "name": "New Zealand", "stances": ["left", "right"]},
            {"id": "pg", "name": "Papua New Guinea", "stances": ["left", "right"]},
            {"id": "fj", "name": "Fiji", "stances": ["left", "right"]},
            {"id": "sb", "name": "Solomon Islands", "stances": ["left", "right"]}
        ]
    }
}

# Pydantic Models
class ReportCreate(BaseModel):
    reported_session_id: str
    reason: str
    details: Optional[str] = None

class Report(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reporter_session_id: str
    reported_session_id: str
    reason: str
    details: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ChatMessage(BaseModel):
    room_id: str
    sender_sid: str
    message: str
    timestamp: str

# Socket.IO Events
@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")
    await sio.emit('connection_established', {'sid': sid}, room=sid)

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")
    await handle_user_disconnect(sid)

async def handle_user_disconnect(sid):
    # Remove from matchmaking queues
    for stance in matchmaking_queues:
        matchmaking_queues[stance] = [u for u in matchmaking_queues[stance] if u['sid'] != sid]
    
    # Handle active session cleanup
    if sid in active_sessions:
        session = active_sessions[sid]
        partner_sid = session.get('partner_sid')
        room_id = session.get('room_id')
        
        if partner_sid and partner_sid in active_sessions:
            # Notify partner that user disconnected
            await sio.emit('partner_disconnected', {'room_id': room_id}, room=partner_sid)
            del active_sessions[partner_sid]
        
        del active_sessions[sid]

@sio.event
async def join_matchmaking(sid, data):
    """User joins the matchmaking queue"""
    country = data.get('country')
    stance = data.get('stance')  # 'left' or 'right'
    
    if not country or not stance:
        await sio.emit('error', {'message': 'Missing country or stance'}, room=sid)
        return
    
    # Remove from any existing queue first
    for s in matchmaking_queues:
        matchmaking_queues[s] = [u for u in matchmaking_queues[s] if u['sid'] != sid]
    
    user_info = {
        'sid': sid,
        'country': country,
        'stance': stance,
        'joined_at': datetime.now(timezone.utc).isoformat()
    }
    
    # Look for an opponent (opposite stance)
    opposite_stance = 'right' if stance == 'left' else 'left'
    
    if matchmaking_queues[opposite_stance]:
        # Found a match!
        partner = matchmaking_queues[opposite_stance].pop(0)
        room_id = str(uuid.uuid4())
        
        # Create session for both users
        active_sessions[sid] = {
            'partner_sid': partner['sid'],
            'room_id': room_id,
            'user_info': user_info
        }
        active_sessions[partner['sid']] = {
            'partner_sid': sid,
            'room_id': room_id,
            'user_info': partner
        }
        
        # Join both to the room
        await sio.enter_room(sid, room_id)
        await sio.enter_room(partner['sid'], room_id)
        
        # Notify both users of the match
        await sio.emit('match_found', {
            'room_id': room_id,
            'partner_stance': partner['stance'],
            'partner_country': partner['country'],
            'is_initiator': True  # This user will create the WebRTC offer
        }, room=sid)
        
        await sio.emit('match_found', {
            'room_id': room_id,
            'partner_stance': user_info['stance'],
            'partner_country': user_info['country'],
            'is_initiator': False  # This user will answer the WebRTC offer
        }, room=partner['sid'])
        
        logger.info(f"Match created: {sid} ({stance}) <-> {partner['sid']} ({opposite_stance})")
    else:
        # No match available, add to queue
        matchmaking_queues[stance].append(user_info)
        await sio.emit('waiting_for_match', {'position': len(matchmaking_queues[stance])}, room=sid)
        logger.info(f"User {sid} ({stance}) added to queue")

@sio.event
async def leave_matchmaking(sid, data):
    """User leaves the matchmaking queue"""
    for stance in matchmaking_queues:
        matchmaking_queues[stance] = [u for u in matchmaking_queues[stance] if u['sid'] != sid]
    await sio.emit('left_queue', {}, room=sid)

@sio.event
async def skip_partner(sid, data):
    """User wants to skip current partner and find a new one"""
    if sid not in active_sessions:
        return
    
    session = active_sessions[sid]
    partner_sid = session.get('partner_sid')
    room_id = session.get('room_id')
    user_info = session.get('user_info')
    
    # Notify partner they were skipped
    if partner_sid:
        await sio.emit('partner_skipped', {'room_id': room_id}, room=partner_sid)
        if partner_sid in active_sessions:
            del active_sessions[partner_sid]
        await sio.leave_room(partner_sid, room_id)
    
    # Clean up current session
    del active_sessions[sid]
    await sio.leave_room(sid, room_id)
    
    # Re-join matchmaking with same info
    if user_info:
        await join_matchmaking(sid, {
            'country': user_info['country'],
            'stance': user_info['stance']
        })

# WebRTC Signaling Events
@sio.event
async def webrtc_offer(sid, data):
    """Forward WebRTC offer to partner"""
    if sid in active_sessions:
        partner_sid = active_sessions[sid].get('partner_sid')
        if partner_sid:
            await sio.emit('webrtc_offer', {
                'offer': data.get('offer'),
                'room_id': data.get('room_id')
            }, room=partner_sid)

@sio.event
async def webrtc_answer(sid, data):
    """Forward WebRTC answer to partner"""
    if sid in active_sessions:
        partner_sid = active_sessions[sid].get('partner_sid')
        if partner_sid:
            await sio.emit('webrtc_answer', {
                'answer': data.get('answer'),
                'room_id': data.get('room_id')
            }, room=partner_sid)

@sio.event
async def webrtc_ice_candidate(sid, data):
    """Forward ICE candidate to partner"""
    if sid in active_sessions:
        partner_sid = active_sessions[sid].get('partner_sid')
        if partner_sid:
            await sio.emit('webrtc_ice_candidate', {
                'candidate': data.get('candidate'),
                'room_id': data.get('room_id')
            }, room=partner_sid)

# Chat Events
@sio.event
async def send_chat_message(sid, data):
    """Send a chat message to the room"""
    if sid not in active_sessions:
        return
    
    room_id = active_sessions[sid].get('room_id')
    message = data.get('message', '').strip()
    
    if not message or not room_id:
        return
    
    chat_data = {
        'sender_sid': sid,
        'message': message,
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'room_id': room_id
    }
    
    # Broadcast to room (including sender for confirmation)
    await sio.emit('chat_message', chat_data, room=room_id)

# REST API Endpoints
@fastapi_app.get("/api/")
async def root():
    return {"message": "SideSpeak API - Political Debate Chat Platform"}

@fastapi_app.get("/api/political-data")
async def get_political_data():
    """Get all political data organized by continent"""
    return POLITICAL_DATA

@fastapi_app.get("/api/queue-status")
async def get_queue_status():
    """Get current matchmaking queue sizes"""
    return {
        "left_queue": len(matchmaking_queues["left"]),
        "right_queue": len(matchmaking_queues["right"])
    }

@fastapi_app.post("/api/report", response_model=Report)
async def create_report(report_data: ReportCreate):
    """Submit a report for a user"""
    report = Report(
        reporter_session_id="anonymous",  # Anonymous reporting
        reported_session_id=report_data.reported_session_id,
        reason=report_data.reason,
        details=report_data.details
    )
    
    doc = report.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    await db.reports.insert_one(doc)
    return report

@fastapi_app.get("/api/reports", response_model=List[Report])
async def get_reports():
    """Get all reports (admin endpoint)"""
    reports = await db.reports.find({}, {"_id": 0}).to_list(1000)
    for r in reports:
        if isinstance(r['timestamp'], str):
            r['timestamp'] = datetime.fromisoformat(r['timestamp'])
    return reports

# CORS middleware
from starlette.middleware.cors import CORSMiddleware
fastapi_app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@fastapi_app.on_event("startup")
async def startup():
    logger.info("SideSpeak server starting")

@fastapi_app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Wrap FastAPI with Socket.IO
socket_app = socketio.ASGIApp(sio, other_asgi_app=fastapi_app, socketio_path='/api/socket.io')
app = socket_app
