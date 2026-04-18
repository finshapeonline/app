import socketio
from fastapi import FastAPI, HTTPException, Request, Response, Depends
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import secrets
import asyncio
import resend
import json as json_lib
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionResponse, CheckoutStatusResponse, CheckoutSessionRequest
)
from emergentintegrations.llm.chat import LlmChat, UserMessage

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

# JWT Configuration
JWT_ALGORITHM = "HS256"

def get_jwt_secret() -> str:
    return os.environ.get("JWT_SECRET", "default-secret-change-in-production-" + secrets.token_hex(32))

# Password helpers
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
    return hashed.decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))

# Email helpers
FRONTEND_BASE_URL = os.environ.get("FRONTEND_URL", "https://side-speak.preview.emergentagent.com")

def get_resend_api_key() -> Optional[str]:
    return os.environ.get("RESEND_API_KEY")

def get_sender_email() -> str:
    return os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")

async def send_verification_email(to_email: str, username: str, token: str, origin_url: Optional[str] = None):
    """Send a verification email using Resend. Non-blocking."""
    api_key = get_resend_api_key()
    if not api_key:
        logger.warning(f"Resend not configured - verify link would be: /verify-email?token={token}")
        return False
    
    base = (origin_url or FRONTEND_BASE_URL).rstrip('/')
    verify_link = f"{base}/verify-email?token={token}"
    
    html = f"""
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background-color:#000;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#000;padding:40px 20px;">
          <tr>
            <td align="center">
              <table width="560" cellpadding="0" cellspacing="0" style="background-color:#0A0A0A;border:1px solid rgba(255,255,255,0.1);border-radius:24px;padding:40px;">
                <tr>
                  <td style="color:#ffffff;">
                    <h1 style="margin:0 0 8px 0;font-size:28px;font-weight:500;letter-spacing:-0.5px;">SideSpeak</h1>
                    <p style="margin:0 0 32px 0;color:#A1A1AA;font-size:14px;">Verify your email address</p>
                    <p style="margin:0 0 16px 0;color:#ffffff;font-size:16px;line-height:1.6;">Hey {username},</p>
                    <p style="margin:0 0 24px 0;color:#A1A1AA;font-size:15px;line-height:1.6;">Tap the button below to confirm your email. This link is valid for 24 hours.</p>
                    <table cellpadding="0" cellspacing="0" style="margin:0 0 32px 0;">
                      <tr>
                        <td style="background-color:#ffffff;border-radius:9999px;">
                          <a href="{verify_link}" style="display:inline-block;padding:14px 32px;color:#000000;text-decoration:none;font-weight:500;font-size:15px;">Verify Email</a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:0 0 8px 0;color:#71717A;font-size:13px;">Or copy this link:</p>
                    <p style="margin:0 0 32px 0;color:#0A84FF;font-size:13px;word-break:break-all;">{verify_link}</p>
                    <p style="margin:0;color:#71717A;font-size:12px;">If you didn't sign up for SideSpeak, you can safely ignore this email.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
    """
    
    resend.api_key = api_key
    params = {
        "from": get_sender_email(),
        "to": [to_email],
        "subject": "Verify your SideSpeak email",
        "html": html
    }
    
    try:
        result = await asyncio.to_thread(resend.Emails.send, params)
        logger.info(f"Verification email sent to {to_email}: {result.get('id')}")
        return True
    except Exception as e:
        logger.error(f"Failed to send verification email to {to_email}: {e}")
        return False

# JWT helpers
def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=60),
        "type": "access"
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "refresh"
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

# Auth dependency
async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["id"] = str(user["_id"])
        del user["_id"]
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_user_optional(request: Request) -> Optional[dict]:
    try:
        return await get_current_user(request)
    except HTTPException:
        return None

async def get_admin_user(request: Request) -> dict:
    user = await get_current_user(request)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# Socket.IO server
sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')
fastapi_app = FastAPI()

# Matchmaking queues
matchmaking_queues: Dict[str, List[dict]] = {"left": [], "right": []}

# Active sessions - track who is connected to whom
active_sessions: Dict[str, dict] = {}

# Spectators tracking - room_id -> list of spectator sids
spectators: Dict[str, List[str]] = {}

# Chat logs per active room - room_id -> list of {sender_sid, sender_user_id, sender_username, message, timestamp}
chat_logs: Dict[str, List[dict]] = {}

# User SID to user_id mapping for verified users
sid_to_user: Dict[str, str] = {}

# Topic categories
TOPIC_CATEGORIES = [
    {"id": "economy", "name": "Economy", "icon": "TrendingUp"},
    {"id": "immigration", "name": "Immigration", "icon": "Globe"},
    {"id": "healthcare", "name": "Healthcare", "icon": "Heart"},
    {"id": "climate", "name": "Climate", "icon": "Leaf"},
    {"id": "technology", "name": "Technology", "icon": "Cpu"},
    {"id": "social", "name": "Social Issues", "icon": "Users"},
    {"id": "defense", "name": "Defense", "icon": "Shield"},
    {"id": "rights", "name": "Rights", "icon": "Scale"},
]

# Debate topics (prompts tied to categories)
DEBATE_TOPICS = [
    {"id": "climate", "topic": "Should governments prioritize economic growth over climate action?", "category": "climate"},
    {"id": "immigration", "topic": "Should borders be more open or more restricted?", "category": "immigration"},
    {"id": "healthcare", "topic": "Should healthcare be a universal right provided by the government?", "category": "healthcare"},
    {"id": "education", "topic": "Should college education be free for all citizens?", "category": "social"},
    {"id": "taxes", "topic": "Should the wealthy pay significantly higher taxes?", "category": "economy"},
    {"id": "guns", "topic": "Should there be stricter gun control laws?", "category": "rights"},
    {"id": "abortion", "topic": "Should abortion access be protected as a right?", "category": "social"},
    {"id": "drugs", "topic": "Should all drugs be decriminalized?", "category": "social"},
    {"id": "death_penalty", "topic": "Should the death penalty be abolished?", "category": "rights"},
    {"id": "ai", "topic": "Should AI development be heavily regulated by governments?", "category": "technology"},
    {"id": "minimum_wage", "topic": "Should the minimum wage be significantly increased?", "category": "economy"},
    {"id": "military", "topic": "Should military spending be reduced in favor of social programs?", "category": "defense"},
    {"id": "religion", "topic": "Should religion play a role in government policy?", "category": "social"},
    {"id": "censorship", "topic": "Should social media platforms have the right to censor content?", "category": "rights"},
    {"id": "privacy", "topic": "Should governments have access to encrypted communications for security?", "category": "rights"},
    {"id": "trade", "topic": "Should free trade be prioritized over domestic manufacturing?", "category": "economy"},
    {"id": "border", "topic": "How should illegal immigration be handled?", "category": "immigration"},
    {"id": "vaccines", "topic": "Should vaccines be mandatory for public employment?", "category": "healthcare"},
    {"id": "renewable", "topic": "Should fossil fuel subsidies be eliminated?", "category": "climate"},
    {"id": "social_media", "topic": "Should big tech platforms be broken up?", "category": "technology"},
]

# Badge definitions
BADGE_DEFINITIONS = [
    {"id": "calm_debater", "name": "Calm Debater", "description": "90%+ respectful rating over 10+ debates", "icon": "Heart"},
    {"id": "fact_based", "name": "Fact-Based", "description": "90%+ good arguments over 10+ debates", "icon": "BookOpen"},
    {"id": "popular", "name": "Popular", "description": "90%+ would-debate-again over 10+ debates", "icon": "Star"},
    {"id": "veteran", "name": "Veteran", "description": "50+ debates completed", "icon": "Award"},
    {"id": "marathon", "name": "Marathon", "description": "10+ hours total debate time", "icon": "Clock"},
    {"id": "early_adopter", "name": "Early Adopter", "description": "One of the first 100 verified users", "icon": "Sparkles"},
]

# Political data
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
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    username: str
    origin_url: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class ResendVerificationRequest(BaseModel):
    origin_url: Optional[str] = None

class VerifyEmailRequest(BaseModel):
    token: str

class UnlockAcknowledge(BaseModel):
    unlock_id: str  # e.g. "advanced_modes"

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: str
    username: str
    is_verified: bool = False
    role: str = "user"
    total_debate_time: int = 0
    total_debates: int = 0
    created_at: Optional[datetime] = None

class VerificationPurchase(BaseModel):
    payment_confirmed: bool = True  # Mock payment (legacy)

class CheckoutRequest(BaseModel):
    origin_url: str

class RatingSubmit(BaseModel):
    rated_user_id: str
    room_id: str
    respectful: bool = False
    good_arguments: bool = False
    would_debate_again: bool = False

class ReportCreate(BaseModel):
    reported_session_id: str
    reason: str
    details: Optional[str] = None
    room_id: Optional[str] = None  # Active room ID for chat log capture

class Report(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reporter_session_id: str
    reported_session_id: str
    reason: str
    details: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = "pending"

class ReportUpdate(BaseModel):
    status: str  # pending, reviewed, resolved, dismissed

class UserAction(BaseModel):
    user_id: str
    reason: str
    duration_days: Optional[int] = None  # For temp ban. None = permanent
    report_id: Optional[str] = None

def compute_level(total_debate_time: int) -> int:
    """Level system: 1 level per 10 minutes of debate time, max 100"""
    return min(100, max(1, (total_debate_time // 600) + 1))

def compute_level_progress(total_debate_time: int) -> dict:
    """Get current level + progress to next level"""
    level = compute_level(total_debate_time)
    current_level_start = (level - 1) * 600
    next_level_start = level * 600
    progress = total_debate_time - current_level_start
    needed = next_level_start - current_level_start
    return {
        "level": level,
        "progress_seconds": progress,
        "needed_seconds": needed,
        "progress_pct": min(100, int((progress / needed) * 100)) if needed > 0 else 100
    }

def user_to_dict(user: dict) -> dict:
    """Convert user doc to safe public dict with level/progress"""
    total_time = user.get("total_debate_time", 0)
    level_info = compute_level_progress(total_time)
    # Filter unacknowledged warnings for display
    warnings = user.get("warnings", [])
    unack_warnings = [w for w in warnings if not w.get("acknowledged")]
    return {
        "id": str(user["_id"]) if "_id" in user else user.get("id"),
        "email": user.get("email"),
        "username": user.get("username"),
        "is_verified": user.get("is_verified", False),
        "email_verified": user.get("email_verified", False),
        "role": user.get("role", "user"),
        "total_debate_time": total_time,
        "total_debates": user.get("total_debates", 0),
        "reputation": user.get("reputation", 0),
        "badges": user.get("badges", []),
        "level": level_info["level"],
        "level_progress_pct": level_info["progress_pct"],
        "current_streak": user.get("current_streak", 0),
        "longest_streak": user.get("longest_streak", 0),
        "unlocks_shown": user.get("unlocks_shown", []),
        "is_eligible_for_advanced": total_time >= 1800,
        "banned": user.get("banned", False),
        "unack_warnings": unack_warnings
    }


@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")
    await sio.emit('connection_established', {'sid': sid}, room=sid)

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")
    await handle_user_disconnect(sid)

async def handle_user_disconnect(sid):
    # Update user stats if verified
    if sid in sid_to_user:
        user_id = sid_to_user[sid]
        if sid in active_sessions:
            session = active_sessions[sid]
            start_time = session.get('started_at')
            if start_time:
                duration = (datetime.now(timezone.utc) - datetime.fromisoformat(start_time)).seconds
                if duration >= 60:  # Minimum 1 minute to count
                    await db.users.update_one(
                        {"_id": ObjectId(user_id)},
                        {"$inc": {"total_debate_time": duration, "total_debates": 1}}
                    )
                    # Update streak + log match history
                    await update_streak_and_history(user_id, session, duration)
        del sid_to_user[sid]
    
    # Remove from spectators
    for room_id in list(spectators.keys()):
        if sid in spectators[room_id]:
            spectators[room_id].remove(sid)
            await update_spectator_count(room_id)
    
    # Remove from matchmaking queues
    for stance in matchmaking_queues:
        matchmaking_queues[stance] = [u for u in matchmaking_queues[stance] if u['sid'] != sid]
    
    # Handle active session cleanup
    if sid in active_sessions:
        session = active_sessions[sid]
        partner_sid = session.get('partner_sid')
        room_id = session.get('room_id')
        start_time = session.get('started_at')
        
        # Archive the debate session with chat logs
        if room_id and start_time:
            duration = (datetime.now(timezone.utc) - datetime.fromisoformat(start_time)).seconds
            await archive_debate_session(room_id, session, duration)
        
        if partner_sid and partner_sid in active_sessions:
            await sio.emit('partner_disconnected', {'room_id': room_id}, room=partner_sid)
            del active_sessions[partner_sid]
        
        # Clear spectators for this room
        if room_id in spectators:
            for spec_sid in spectators[room_id]:
                await sio.emit('debate_ended', {'room_id': room_id}, room=spec_sid)
            del spectators[room_id]
        
        # Clear chat logs from memory
        if room_id in chat_logs:
            del chat_logs[room_id]
        
        del active_sessions[sid]

async def update_spectator_count(room_id):
    """Update spectator count for all participants in a room"""
    count = len(spectators.get(room_id, []))
    await sio.emit('spectator_count', {'count': count, 'room_id': room_id}, room=room_id)

async def archive_debate_session(room_id: str, session: dict, duration_seconds: int):
    """Persist debate session with chat logs + trigger async AI summary"""
    if not room_id:
        return
    
    logs = chat_logs.get(room_id, [])
    user_info = session.get('user_info', {})
    partner_sid = session.get('partner_sid')
    partner_info = {}
    if partner_sid and partner_sid in active_sessions:
        partner_info = active_sessions[partner_sid].get('user_info', {})
    
    # Upsert session record
    existing = await db.debate_sessions.find_one({"room_id": room_id})
    if not existing:
        await db.debate_sessions.insert_one({
            "room_id": room_id,
            "started_at": session.get('started_at'),
            "ended_at": datetime.now(timezone.utc).isoformat(),
            "duration_seconds": duration_seconds,
            "topic": session.get('topic'),
            "intensity": session.get('intensity'),
            "participant_1": {
                "user_id": user_info.get('user_id'),
                "username": user_info.get('username'),
                "stance": user_info.get('stance'),
                "country": user_info.get('country')
            },
            "participant_2": {
                "user_id": partner_info.get('user_id'),
                "username": partner_info.get('username'),
                "stance": partner_info.get('stance'),
                "country": partner_info.get('country')
            },
            "chat_logs": logs,
            "summary": None
        })
        
        # Trigger summary generation if there's enough content
        if len(logs) >= 3:
            asyncio.create_task(generate_debate_summary(room_id))

async def generate_debate_summary(room_id: str):
    """Use Claude Sonnet 4.5 via Emergent LLM Key to summarize a debate"""
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        logger.warning("EMERGENT_LLM_KEY not configured - skipping summary generation")
        return
    
    session = await db.debate_sessions.find_one({"room_id": room_id})
    if not session or session.get("summary"):
        return
    
    logs = session.get("chat_logs", [])
    if not logs:
        return
    
    topic = session.get("topic", {})
    p1 = session.get("participant_1", {})
    p2 = session.get("participant_2", {})
    
    # Build chat transcript
    transcript_lines = []
    for msg in logs:
        sender = msg.get("sender_username") or f"User-{msg.get('sender_stance','?')}"
        stance = msg.get("sender_stance", "?").upper()
        transcript_lines.append(f"[{stance}] {sender}: {msg.get('message','')}")
    transcript = "\n".join(transcript_lines)
    
    system_msg = """You are an impartial debate analyst. You analyze political debates between two people with opposing views and produce concise, neutral summaries.

Respond with ONLY a valid JSON object matching this exact schema, no markdown, no extra text:
{
  "main_topics": ["topic1", "topic2", "topic3"],
  "disagreements": ["disagreement1", "disagreement2"],
  "tone": "calm" | "heated" | "respectful" | "mixed",
  "one_line_summary": "single sentence neutral summary"
}

Rules:
- main_topics: 2-5 specific subjects discussed (not generic like "politics")
- disagreements: 1-4 specific points where the two sides clashed
- tone: single value based on language used
- one_line_summary: neutral, 1 sentence, under 25 words
- Be completely neutral - don't take sides"""
    
    user_text = f"""Debate prompt: {topic.get('topic', 'None specified')}
Category: {topic.get('category', 'general')}

Participant 1 ({p1.get('stance','?').upper()} from {p1.get('country','?')}): {p1.get('username') or 'Anonymous'}
Participant 2 ({p2.get('stance','?').upper()} from {p2.get('country','?')}): {p2.get('username') or 'Anonymous'}

--- TRANSCRIPT ---
{transcript}
--- END TRANSCRIPT ---

Analyze and respond with JSON only."""
    
    try:
        chat = LlmChat(
            api_key=api_key,
            session_id=f"debate-summary-{room_id}",
            system_message=system_msg
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        
        response = await chat.send_message(UserMessage(text=user_text))
        
        # Parse JSON (Claude may wrap in markdown)
        cleaned = response.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("```")[1]
            if cleaned.startswith("json"):
                cleaned = cleaned[4:]
            cleaned = cleaned.strip()
        
        summary = json_lib.loads(cleaned)
        
        await db.debate_sessions.update_one(
            {"room_id": room_id},
            {"$set": {"summary": summary, "summary_generated_at": datetime.now(timezone.utc).isoformat()}}
        )
        logger.info(f"Generated summary for debate {room_id}")
    except Exception as e:
        logger.error(f"Failed to generate summary for {room_id}: {e}")
        await db.debate_sessions.update_one(
            {"room_id": room_id},
            {"$set": {"summary_error": str(e)}}
        )

async def update_streak_and_history(user_id: str, session: dict, duration: int):
    """Update user's debate streak and log match history"""
    try:
        oid = ObjectId(user_id)
    except Exception:
        return
    
    user = await db.users.find_one({"_id": oid})
    if not user:
        return
    
    today = datetime.now(timezone.utc).date()
    last_debate_date = user.get("last_debate_date")
    current_streak = user.get("current_streak", 0)
    longest_streak = user.get("longest_streak", 0)
    
    if last_debate_date:
        # Parse stored date if string
        if isinstance(last_debate_date, str):
            last_date = datetime.fromisoformat(last_debate_date).date()
        elif isinstance(last_debate_date, datetime):
            last_date = last_debate_date.date()
        else:
            last_date = today
        
        days_diff = (today - last_date).days
        if days_diff == 0:
            pass  # Same day, keep streak
        elif days_diff == 1:
            current_streak += 1  # Consecutive day
        else:
            current_streak = 1  # Streak broken, restart
    else:
        current_streak = 1
    
    longest_streak = max(longest_streak, current_streak)
    
    await db.users.update_one(
        {"_id": oid},
        {"$set": {
            "last_debate_date": today.isoformat(),
            "current_streak": current_streak,
            "longest_streak": longest_streak
        }}
    )
    
    # Log match history
    partner_info = {}
    room_id = session.get('room_id')
    topic = session.get('topic', {})
    # Try to find partner info from session
    user_info = session.get('user_info', {})
    partner_sid = session.get('partner_sid')
    if partner_sid and partner_sid in active_sessions:
        partner_info = active_sessions[partner_sid].get('user_info', {})
    
    await db.match_history.insert_one({
        "user_id": user_id,
        "room_id": room_id,
        "partner_user_id": partner_info.get('user_id'),
        "partner_username": partner_info.get('username'),
        "partner_stance": partner_info.get('stance'),
        "partner_country": partner_info.get('country'),
        "my_stance": user_info.get('stance'),
        "my_country": user_info.get('country'),
        "topic": topic,
        "duration_seconds": duration,
        "intensity": session.get('intensity'),
        "started_at": session.get('started_at'),
        "ended_at": datetime.now(timezone.utc).isoformat()
    })


    """Update spectator count for all participants in a room"""
    count = len(spectators.get(room_id, []))
    await sio.emit('spectator_count', {'count': count, 'room_id': room_id}, room=room_id)

@sio.event
async def authenticate_socket(sid, data):
    """Associate socket with authenticated user"""
    user_id = data.get('user_id')
    if user_id:
        sid_to_user[sid] = user_id
        logger.info(f"Socket {sid} authenticated as user {user_id}")

@sio.event
async def join_matchmaking(sid, data):
    """User joins the matchmaking queue"""
    country = data.get('country')
    stance = data.get('stance')
    verified_only = data.get('verified_only', False)
    user_id = data.get('user_id')
    username = data.get('username')
    is_verified = data.get('is_verified', False)
    topics = data.get('topics', [])  # List of topic category IDs
    intensity = data.get('intensity', 'casual')  # casual or serious
    skill = data.get('skill', 'beginner')  # beginner or experienced
    
    if not country or not stance:
        await sio.emit('error', {'message': 'Missing country or stance'}, room=sid)
        return
    
    # Server-side unlock gating: Serious/Experienced require 30+ min total debate time (authenticated only)
    UNLOCK_THRESHOLD_SECONDS = 1800  # 30 minutes
    user_total_time = 0
    is_eligible_for_advanced = False
    
    if user_id:
        try:
            user_doc = await db.users.find_one({"_id": ObjectId(user_id)})
            if user_doc:
                user_total_time = user_doc.get("total_debate_time", 0)
                is_eligible_for_advanced = user_total_time >= UNLOCK_THRESHOLD_SECONDS
        except Exception:
            pass
    
    # Force to casual/beginner if not eligible
    if not is_eligible_for_advanced:
        if intensity == "serious":
            intensity = "casual"
        if skill == "experienced":
            skill = "beginner"
    
    # Remove from any existing queue first
    for s in matchmaking_queues:
        matchmaking_queues[s] = [u for u in matchmaking_queues[s] if u['sid'] != sid]
    
    user_info = {
        'sid': sid,
        'country': country,
        'stance': stance,
        'verified_only': verified_only,
        'user_id': user_id,
        'username': username,
        'is_verified': is_verified,
        'topics': topics,
        'intensity': intensity,
        'skill': skill,
        'joined_at': datetime.now(timezone.utc).isoformat()
    }
    
    opposite_stance = 'right' if stance == 'left' else 'left'
    
    # Find a match - prefer exact match on intensity/skill/topics
    match_found = False
    best_match_idx = -1
    best_match_score = -1
    
    for i, partner in enumerate(matchmaking_queues[opposite_stance]):
        # Check verified_only preference
        if verified_only and not partner.get('is_verified'):
            continue
        if partner.get('verified_only') and not is_verified:
            continue
        
        # Calculate match score
        score = 0
        if partner.get('intensity') == intensity:
            score += 10
        if partner.get('skill') == skill:
            score += 5
        # Topic overlap
        partner_topics = set(partner.get('topics', []))
        my_topics = set(topics)
        if partner_topics and my_topics:
            overlap = len(partner_topics & my_topics)
            score += overlap * 3
        elif not partner_topics and not my_topics:
            score += 2  # Both have no preference
        
        if score > best_match_score:
            best_match_score = score
            best_match_idx = i
    
    # If any valid partner exists, match them (score-based preference)
    if best_match_idx >= 0:
        partner = matchmaking_queues[opposite_stance].pop(best_match_idx)
        room_id = str(uuid.uuid4())
        
        # Select a debate topic based on shared preferences
        import random
        shared_topics = set(topics) & set(partner.get('topics', []))
        if shared_topics:
            # Pick from shared topic categories
            relevant_topics = [t for t in DEBATE_TOPICS if t['category'] in shared_topics]
            topic = random.choice(relevant_topics) if relevant_topics else random.choice(DEBATE_TOPICS)
        elif topics:
            relevant_topics = [t for t in DEBATE_TOPICS if t['category'] in topics]
            topic = random.choice(relevant_topics) if relevant_topics else random.choice(DEBATE_TOPICS)
        else:
            topic = random.choice(DEBATE_TOPICS)
        
        now = datetime.now(timezone.utc).isoformat()
        active_sessions[sid] = {
            'partner_sid': partner['sid'],
            'room_id': room_id,
            'user_info': user_info,
            'started_at': now,
            'topic': topic,
            'intensity': intensity
        }
        active_sessions[partner['sid']] = {
            'partner_sid': sid,
            'room_id': room_id,
            'user_info': partner,
            'started_at': now,
            'topic': topic,
            'intensity': partner.get('intensity', 'casual')
        }
        
        spectators[room_id] = []
        
        await sio.enter_room(sid, room_id)
        await sio.enter_room(partner['sid'], room_id)
        
        await sio.emit('match_found', {
            'room_id': room_id,
            'partner_stance': partner['stance'],
            'partner_country': partner['country'],
            'partner_username': partner.get('username'),
            'partner_user_id': partner.get('user_id'),
            'partner_is_verified': partner.get('is_verified', False),
            'partner_intensity': partner.get('intensity'),
            'partner_skill': partner.get('skill'),
            'is_initiator': True,
            'topic': topic
        }, room=sid)
        
        await sio.emit('match_found', {
            'room_id': room_id,
            'partner_stance': user_info['stance'],
            'partner_country': user_info['country'],
            'partner_username': user_info.get('username'),
            'partner_user_id': user_info.get('user_id'),
            'partner_is_verified': user_info.get('is_verified', False),
            'partner_intensity': user_info.get('intensity'),
            'partner_skill': user_info.get('skill'),
            'is_initiator': False,
            'topic': topic
        }, room=partner['sid'])
        
        logger.info(f"Match: {sid} ({stance}/{intensity}) <-> {partner['sid']} (score={best_match_score})")
        match_found = True
    
    if not match_found:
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
    start_time = session.get('started_at')
    
    # Update stats if verified user
    if sid in sid_to_user and start_time:
        user_id = sid_to_user[sid]
        duration = (datetime.now(timezone.utc) - datetime.fromisoformat(start_time)).seconds
        if duration >= 60:
            await db.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$inc": {"total_debate_time": duration, "total_debates": 1}}
            )
            await update_streak_and_history(user_id, session, duration)
    
    # Archive debate session
    if room_id and start_time:
        duration = (datetime.now(timezone.utc) - datetime.fromisoformat(start_time)).seconds
        await archive_debate_session(room_id, session, duration)
    
    # Notify spectators
    if room_id in spectators:
        for spec_sid in spectators[room_id]:
            await sio.emit('debate_ended', {'room_id': room_id}, room=spec_sid)
        del spectators[room_id]
    
    # Clear chat logs from memory
    if room_id in chat_logs:
        del chat_logs[room_id]
    
    # Notify partner they were skipped
    if partner_sid:
        await sio.emit('partner_skipped', {'room_id': room_id}, room=partner_sid)
        if partner_sid in active_sessions:
            del active_sessions[partner_sid]
        await sio.leave_room(partner_sid, room_id)
    
    del active_sessions[sid]
    await sio.leave_room(sid, room_id)
    
    if user_info:
        await join_matchmaking(sid, {
            'country': user_info['country'],
            'stance': user_info['stance'],
            'verified_only': user_info.get('verified_only', False),
            'user_id': user_info.get('user_id'),
            'username': user_info.get('username'),
            'is_verified': user_info.get('is_verified', False),
            'topics': user_info.get('topics', []),
            'intensity': user_info.get('intensity', 'casual'),
            'skill': user_info.get('skill', 'beginner')
        })

# Spectator events
@sio.event
async def join_spectate(sid, data):
    """Join as spectator to watch a live debate"""
    room_id = data.get('room_id')
    if not room_id or room_id not in spectators:
        await sio.emit('error', {'message': 'Debate not found or ended'}, room=sid)
        return
    
    spectators[room_id].append(sid)
    await sio.enter_room(sid, f"spectate_{room_id}")
    
    # Get debate info
    debate_info = None
    for s, session in active_sessions.items():
        if session.get('room_id') == room_id:
            debate_info = {
                'room_id': room_id,
                'topic': session.get('topic'),
                'user1_stance': session.get('user_info', {}).get('stance'),
                'user1_country': session.get('user_info', {}).get('country'),
                'user1_username': session.get('user_info', {}).get('username'),
                'user1_is_verified': session.get('user_info', {}).get('is_verified', False)
            }
            break
    
    await sio.emit('spectate_joined', {'room_id': room_id, 'debate_info': debate_info}, room=sid)
    await update_spectator_count(room_id)
    logger.info(f"Spectator {sid} joined room {room_id}")

@sio.event
async def leave_spectate(sid, data):
    """Leave spectating a debate"""
    room_id = data.get('room_id')
    if room_id and room_id in spectators and sid in spectators[room_id]:
        spectators[room_id].remove(sid)
        await sio.leave_room(sid, f"spectate_{room_id}")
        await update_spectator_count(room_id)

# WebRTC Signaling Events
@sio.event
async def webrtc_offer(sid, data):
    if sid in active_sessions:
        partner_sid = active_sessions[sid].get('partner_sid')
        if partner_sid:
            await sio.emit('webrtc_offer', {
                'offer': data.get('offer'),
                'room_id': data.get('room_id')
            }, room=partner_sid)

@sio.event
async def webrtc_answer(sid, data):
    if sid in active_sessions:
        partner_sid = active_sessions[sid].get('partner_sid')
        if partner_sid:
            await sio.emit('webrtc_answer', {
                'answer': data.get('answer'),
                'room_id': data.get('room_id')
            }, room=partner_sid)

@sio.event
async def webrtc_ice_candidate(sid, data):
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
    if sid not in active_sessions:
        return
    
    session = active_sessions[sid]
    room_id = session.get('room_id')
    message = data.get('message', '').strip()
    
    if not message or not room_id:
        return
    
    user_info = session.get('user_info', {})
    
    chat_data = {
        'sender_sid': sid,
        'sender_user_id': user_info.get('user_id'),
        'sender_username': user_info.get('username'),
        'sender_stance': user_info.get('stance'),
        'message': message,
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'room_id': room_id
    }
    
    # Store in chat log for this room
    if room_id not in chat_logs:
        chat_logs[room_id] = []
    chat_logs[room_id].append({
        'sender_sid': sid,
        'sender_user_id': user_info.get('user_id'),
        'sender_username': user_info.get('username'),
        'sender_stance': user_info.get('stance'),
        'message': message,
        'timestamp': chat_data['timestamp']
    })
    # Keep log bounded (last 500 messages)
    if len(chat_logs[room_id]) > 500:
        chat_logs[room_id] = chat_logs[room_id][-500:]
    
    await sio.emit('chat_message', chat_data, room=room_id)
    if room_id in spectators:
        await sio.emit('chat_message', chat_data, room=f"spectate_{room_id}")

# REST API Endpoints
@fastapi_app.get("/api/")
async def root():
    return {"message": "SideSpeak API - Political Debate Chat Platform"}

# Auth Endpoints
@fastapi_app.post("/api/auth/register")
async def register(user_data: UserRegister, response: Response):
    email = user_data.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Check username uniqueness
    existing_username = await db.users.find_one({"username": user_data.username})
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")
    
    user_doc = {
        "email": email,
        "username": user_data.username,
        "password_hash": hash_password(user_data.password),
        "is_verified": False,
        "email_verified": False,
        "role": "user",
        "total_debate_time": 0,
        "total_debates": 0,
        "created_at": datetime.now(timezone.utc)
    }
    
    result = await db.users.insert_one(user_doc)
    user_id = str(result.inserted_id)
    
    # Create email verification token
    verify_token = secrets.token_urlsafe(32)
    await db.email_verification_tokens.insert_one({
        "token": verify_token,
        "user_id": user_id,
        "email": email,
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(hours=24),
        "used": False
    })
    
    # Send verification email (non-blocking, don't fail registration if email fails)
    asyncio.create_task(send_verification_email(email, user_data.username, verify_token, user_data.origin_url))
    
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    
    return {
        "id": user_id,
        "email": email,
        "username": user_data.username,
        "is_verified": False,
        "email_verified": False,
        "role": "user",
        "total_debate_time": 0,
        "total_debates": 0,
        "reputation": 0,
        "badges": [],
        "level": 1,
        "level_progress_pct": 0,
        "current_streak": 0,
        "longest_streak": 0,
        "unlocks_shown": [],
        "is_eligible_for_advanced": False
    }

@fastapi_app.post("/api/auth/login")
async def login(user_data: UserLogin, response: Response):
    email = user_data.email.lower()
    user = await db.users.find_one({"email": email})
    
    if not user or not verify_password(user_data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    # Check ban status
    if user.get("banned"):
        ban_info = user.get("ban_info", {})
        banned_until = ban_info.get("banned_until")
        is_permanent = ban_info.get("is_permanent", True)
        
        # Auto-unban if temp ban expired
        if banned_until and not is_permanent:
            try:
                expiry = datetime.fromisoformat(banned_until)
                if expiry.tzinfo is None:
                    expiry = expiry.replace(tzinfo=timezone.utc)
                if datetime.now(timezone.utc) >= expiry:
                    await db.users.update_one(
                        {"_id": user["_id"]},
                        {"$set": {"banned": False}, "$unset": {"ban_info": ""}}
                    )
                else:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Account banned until {banned_until[:10]}. Reason: {ban_info.get('reason', 'Rule violation')}"
                    )
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(status_code=403, detail=f"Account banned. Reason: {ban_info.get('reason', 'Rule violation')}")
        else:
            raise HTTPException(status_code=403, detail=f"Account permanently banned. Reason: {ban_info.get('reason', 'Rule violation')}")
    
    user_id = str(user["_id"])
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    
    return user_to_dict(user)

@fastapi_app.post("/api/auth/verify-email")
async def verify_email(req: VerifyEmailRequest):
    """Verify email using token sent via email"""
    token_doc = await db.email_verification_tokens.find_one({"token": req.token})
    if not token_doc:
        raise HTTPException(status_code=400, detail="Invalid verification token")
    
    if token_doc.get("used"):
        raise HTTPException(status_code=400, detail="Token already used")
    
    expires_at = token_doc.get("expires_at")
    if expires_at and isinstance(expires_at, datetime):
        # Convert to UTC aware for comparison
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_at:
            raise HTTPException(status_code=400, detail="Token expired")
    
    user_id = token_doc.get("user_id")
    try:
        await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"email_verified": True, "email_verified_at": datetime.now(timezone.utc)}}
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user")
    
    await db.email_verification_tokens.update_one(
        {"token": req.token},
        {"$set": {"used": True, "used_at": datetime.now(timezone.utc)}}
    )
    
    return {"message": "Email verified successfully"}

@fastapi_app.post("/api/auth/resend-verification")
async def resend_verification(req: ResendVerificationRequest, user: dict = Depends(get_current_user)):
    """Resend verification email to the current user"""
    if user.get("email_verified"):
        raise HTTPException(status_code=400, detail="Email already verified")
    
    # Invalidate old unused tokens
    await db.email_verification_tokens.update_many(
        {"user_id": user["id"], "used": False},
        {"$set": {"used": True}}
    )
    
    # Create new token
    verify_token = secrets.token_urlsafe(32)
    await db.email_verification_tokens.insert_one({
        "token": verify_token,
        "user_id": user["id"],
        "email": user["email"],
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(hours=24),
        "used": False
    })
    
    sent = await send_verification_email(user["email"], user["username"], verify_token, req.origin_url)
    
    return {"message": "Verification email sent" if sent else "Verification email queued (check backend logs for link)"}

@fastapi_app.post("/api/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"message": "Logged out"}

@fastapi_app.get("/api/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    # Refetch user to include level/streak/unlocks
    try:
        full_user = await db.users.find_one({"_id": ObjectId(user["id"])})
        if full_user:
            return user_to_dict(full_user)
    except Exception:
        pass
    return user

# Verification purchase (MOCKED - kept for backwards compatibility)
@fastapi_app.post("/api/verification/purchase")
async def purchase_verification(purchase: VerificationPurchase, user: dict = Depends(get_current_user)):
    """Mock payment for $5 verification - DEPRECATED, use Stripe checkout instead"""
    if user.get("is_verified"):
        raise HTTPException(status_code=400, detail="Already verified")
    
    if not purchase.payment_confirmed:
        raise HTTPException(status_code=400, detail="Payment not confirmed")
    
    await db.users.update_one(
        {"_id": ObjectId(user["id"])},
        {"$set": {"is_verified": True, "verified_at": datetime.now(timezone.utc)}}
    )
    
    return {"message": "Verification successful!", "is_verified": True}

# Stripe verification checkout
VERIFICATION_PRICE = 5.00  # Fixed price - NEVER accept from frontend

@fastapi_app.post("/api/payments/checkout/session")
async def create_checkout_session(request_data: CheckoutRequest, http_request: Request, user: dict = Depends(get_current_user)):
    """Create Stripe checkout session for $5 verification"""
    if user.get("is_verified"):
        raise HTTPException(status_code=400, detail="Already verified")
    
    api_key = os.environ.get("STRIPE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Payment system not configured")
    
    host_url = str(http_request.base_url)
    webhook_url = f"{host_url}api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=api_key, webhook_url=webhook_url)
    
    origin = request_data.origin_url.rstrip('/')
    success_url = f"{origin}/verify/success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}/verify/cancel"
    
    metadata = {
        "user_id": user["id"],
        "email": user["email"],
        "purpose": "verification"
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=VERIFICATION_PRICE,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session = await stripe_checkout.create_checkout_session(checkout_request)
    
    # Store transaction
    await db.payment_transactions.insert_one({
        "session_id": session.session_id,
        "user_id": user["id"],
        "email": user["email"],
        "amount": VERIFICATION_PRICE,
        "currency": "usd",
        "payment_status": "initiated",
        "status": "pending",
        "metadata": metadata,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return {"url": session.url, "session_id": session.session_id}

@fastapi_app.get("/api/payments/checkout/status/{session_id}")
async def get_checkout_status(session_id: str, http_request: Request):
    """Check payment status and grant verification if paid"""
    api_key = os.environ.get("STRIPE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Payment system not configured")
    
    host_url = str(http_request.base_url)
    webhook_url = f"{host_url}api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=api_key, webhook_url=webhook_url)
    
    # Find transaction first
    transaction = await db.payment_transactions.find_one({"session_id": session_id})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Try to get status from Stripe (may fail due to library bug)
    payment_status = transaction.get("payment_status", "pending")
    status_val = transaction.get("status", "pending")
    amount_total = int(transaction.get("amount", 5.0) * 100)
    currency = transaction.get("currency", "usd")
    
    try:
        status_response: CheckoutStatusResponse = await stripe_checkout.get_checkout_status(session_id)
        payment_status = status_response.payment_status
        status_val = status_response.status
        amount_total = status_response.amount_total
        currency = status_response.currency
        
        # Update transaction status
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {
                "payment_status": payment_status,
                "status": status_val,
                "updated_at": datetime.now(timezone.utc).isoformat()
            }}
        )
    except Exception as e:
        logger.warning(f"Stripe status check failed, using cached/webhook status: {e}")
        # Fall back to our stored status (webhook will update it)
    
    # Grant verification ONLY if paid and not already granted (prevent duplicate grants)
    # Re-fetch transaction to get latest webhook updates
    transaction = await db.payment_transactions.find_one({"session_id": session_id})
    if transaction and transaction.get("payment_status") == "paid" and not transaction.get("verification_granted"):
        user_id = transaction.get("user_id")
        if user_id:
            await db.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$set": {"is_verified": True, "verified_at": datetime.now(timezone.utc)}}
            )
            await db.payment_transactions.update_one(
                {"session_id": session_id},
                {"$set": {"verification_granted": True}}
            )
    
    return {
        "status": status_val,
        "payment_status": payment_status,
        "amount_total": amount_total,
        "currency": currency
    }

@fastapi_app.post("/api/webhook/stripe")
async def stripe_webhook(request: Request):
    """Handle Stripe webhook events"""
    api_key = os.environ.get("STRIPE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Payment system not configured")
    
    host_url = str(request.base_url)
    webhook_url = f"{host_url}api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=api_key, webhook_url=webhook_url)
    
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    
    try:
        webhook_response = await stripe_checkout.handle_webhook(body, signature)
        
        if webhook_response.payment_status == "paid":
            # Grant verification via webhook as well
            transaction = await db.payment_transactions.find_one({"session_id": webhook_response.session_id})
            if transaction and transaction.get("verification_granted") != True:
                user_id = transaction.get("user_id")
                if user_id:
                    await db.users.update_one(
                        {"_id": ObjectId(user_id)},
                        {"$set": {"is_verified": True, "verified_at": datetime.now(timezone.utc)}}
                    )
                    await db.payment_transactions.update_one(
                        {"session_id": webhook_response.session_id},
                        {"$set": {
                            "verification_granted": True,
                            "payment_status": webhook_response.payment_status
                        }}
                    )
        
        return {"received": True}
    except Exception as e:
        logger.error(f"Webhook error: {e}")
        return {"received": False, "error": str(e)}

# Ratings
@fastapi_app.post("/api/ratings")
async def submit_rating(rating: RatingSubmit, user: dict = Depends(get_current_user)):
    """Submit a post-debate rating for another user"""
    if rating.rated_user_id == user["id"]:
        raise HTTPException(status_code=400, detail="Cannot rate yourself")
    
    # Block unverified-email users from rating
    if not user.get("email_verified"):
        raise HTTPException(status_code=403, detail="Please verify your email before rating others")
    
    # Check if already rated for this room
    existing = await db.ratings.find_one({
        "rater_id": user["id"],
        "rated_user_id": rating.rated_user_id,
        "room_id": rating.room_id
    })
    if existing:
        raise HTTPException(status_code=400, detail="Already rated this debate")
    
    # Verify rated user exists
    try:
        rated_user = await db.users.find_one({"_id": ObjectId(rating.rated_user_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")
    if not rated_user:
        raise HTTPException(status_code=404, detail="Rated user not found")
    
    # Insert rating
    await db.ratings.insert_one({
        "rater_id": user["id"],
        "rated_user_id": rating.rated_user_id,
        "room_id": rating.room_id,
        "respectful": rating.respectful,
        "good_arguments": rating.good_arguments,
        "would_debate_again": rating.would_debate_again,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Update rated user's stats and recompute reputation
    await recompute_user_stats(rating.rated_user_id)
    
    return {"message": "Rating submitted"}

async def recompute_user_stats(user_id: str):
    """Recompute reputation score and badges for a user"""
    try:
        oid = ObjectId(user_id)
    except Exception:
        return
    
    ratings = await db.ratings.find({"rated_user_id": user_id}).to_list(10000)
    total_ratings = len(ratings)
    
    if total_ratings == 0:
        return
    
    respectful_count = sum(1 for r in ratings if r.get("respectful"))
    good_args_count = sum(1 for r in ratings if r.get("good_arguments"))
    debate_again_count = sum(1 for r in ratings if r.get("would_debate_again"))
    
    # Reputation score (0-100): weighted average of 3 categories
    respectful_pct = (respectful_count / total_ratings) * 100
    good_args_pct = (good_args_count / total_ratings) * 100
    debate_again_pct = (debate_again_count / total_ratings) * 100
    reputation = round((respectful_pct + good_args_pct + debate_again_pct) / 3)
    
    # Compute badges
    badges = []
    user = await db.users.find_one({"_id": oid})
    if not user:
        return
    
    total_debates = user.get("total_debates", 0)
    total_debate_time = user.get("total_debate_time", 0)
    
    if total_ratings >= 10:
        if respectful_pct >= 90:
            badges.append("calm_debater")
        if good_args_pct >= 90:
            badges.append("fact_based")
        if debate_again_pct >= 90:
            badges.append("popular")
    
    if total_debates >= 50:
        badges.append("veteran")
    
    if total_debate_time >= 36000:  # 10 hours
        badges.append("marathon")
    
    await db.users.update_one(
        {"_id": oid},
        {"$set": {
            "reputation": reputation,
            "badges": badges,
            "total_ratings": total_ratings,
            "respectful_count": respectful_count,
            "good_arguments_count": good_args_count,
            "would_debate_again_count": debate_again_count
        }}
    )

@fastapi_app.get("/api/users/{user_id}/profile")
async def get_user_profile(user_id: str):
    """Get public profile of a user"""
    try:
        user = await db.users.find_one({"_id": ObjectId(user_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    total_time = user.get("total_debate_time", 0)
    level_info = compute_level_progress(total_time)
    
    return {
        "id": str(user["_id"]),
        "username": user.get("username"),
        "is_verified": user.get("is_verified", False),
        "email_verified": user.get("email_verified", False),
        "reputation": user.get("reputation", 0),
        "badges": user.get("badges", []),
        "total_debates": user.get("total_debates", 0),
        "total_debate_time": total_time,
        "total_ratings": user.get("total_ratings", 0),
        "respectful_count": user.get("respectful_count", 0),
        "good_arguments_count": user.get("good_arguments_count", 0),
        "would_debate_again_count": user.get("would_debate_again_count", 0),
        "level": level_info["level"],
        "level_progress_pct": level_info["progress_pct"],
        "current_streak": user.get("current_streak", 0),
        "longest_streak": user.get("longest_streak", 0),
        "created_at": user.get("created_at").isoformat() if user.get("created_at") else None
    }

@fastapi_app.get("/api/badges")
async def get_badge_definitions():
    return BADGE_DEFINITIONS

# Topic categories
@fastapi_app.get("/api/topic-categories")
async def get_topic_categories():
    return TOPIC_CATEGORIES

# Leaderboard
@fastapi_app.get("/api/leaderboard")
async def get_leaderboard():
    """Get leaderboard of verified users"""
    users = await db.users.find(
        {"is_verified": True},
        {"_id": 1, "username": 1, "total_debate_time": 1, "total_debates": 1, "reputation": 1, "badges": 1}
    ).sort([("reputation", -1), ("total_debates", -1), ("total_debate_time", -1)]).limit(100).to_list(100)
    
    leaderboard = []
    for i, user in enumerate(users):
        leaderboard.append({
            "rank": i + 1,
            "id": str(user["_id"]),
            "username": user["username"],
            "total_debate_time": user.get("total_debate_time", 0),
            "total_debates": user.get("total_debates", 0),
            "reputation": user.get("reputation", 0),
            "badges": user.get("badges", [])
        })
    
    return leaderboard

# Debate topics
@fastapi_app.get("/api/debate-topics")
async def get_debate_topics():
    return DEBATE_TOPICS

# Live debates (for spectating)
@fastapi_app.get("/api/live-debates")
async def get_live_debates():
    """Get list of ongoing debates available for spectating"""
    debates = []
    seen_rooms = set()
    
    for sid, session in active_sessions.items():
        room_id = session.get('room_id')
        if room_id and room_id not in seen_rooms:
            seen_rooms.add(room_id)
            user_info = session.get('user_info', {})
            debates.append({
                "room_id": room_id,
                "topic": session.get('topic'),
                "spectator_count": len(spectators.get(room_id, [])),
                "started_at": session.get('started_at'),
                "user_stance": user_info.get('stance'),
                "user_country": user_info.get('country'),
                "user_is_verified": user_info.get('is_verified', False)
            })
    
    return debates

# Political data
@fastapi_app.get("/api/political-data")
async def get_political_data():
    return POLITICAL_DATA

@fastapi_app.get("/api/queue-status")
async def get_queue_status():
    return {
        "left_queue": len(matchmaking_queues["left"]),
        "right_queue": len(matchmaking_queues["right"])
    }

# Reports
@fastapi_app.post("/api/report", response_model=Report)
async def create_report(report_data: ReportCreate, request: Request):
    # Capture chat logs for the reported room if available
    captured_logs = []
    room_info = {}
    if report_data.room_id:
        # From in-memory active room
        captured_logs = chat_logs.get(report_data.room_id, []).copy()
        # Or from archived debate session
        if not captured_logs:
            archived = await db.debate_sessions.find_one({"room_id": report_data.room_id})
            if archived:
                captured_logs = archived.get("chat_logs", [])
                room_info = {
                    "topic": archived.get("topic"),
                    "participant_1": archived.get("participant_1"),
                    "participant_2": archived.get("participant_2")
                }
    
    # Try to identify reporter if logged in
    reporter_user_id = None
    try:
        reporter = await get_current_user_optional(request)
        if reporter:
            reporter_user_id = reporter.get("id")
    except Exception:
        pass
    
    report = Report(
        reporter_session_id=reporter_user_id or "anonymous",
        reported_session_id=report_data.reported_session_id,
        reason=report_data.reason,
        details=report_data.details,
        status="pending"
    )
    
    doc = report.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    doc['chat_logs'] = captured_logs
    doc['room_id'] = report_data.room_id
    doc['room_info'] = room_info
    doc['reporter_user_id'] = reporter_user_id
    
    await db.reports.insert_one(doc)
    return report

# Admin endpoints
@fastapi_app.get("/api/admin/reports")
async def get_all_reports(user: dict = Depends(get_admin_user)):
    reports = await db.reports.find({}, {"_id": 0}).sort("timestamp", -1).to_list(1000)
    for r in reports:
        if isinstance(r.get('timestamp'), str):
            r['timestamp'] = datetime.fromisoformat(r['timestamp'])
    return reports

@fastapi_app.patch("/api/admin/reports/{report_id}")
async def update_report(report_id: str, update: ReportUpdate, user: dict = Depends(get_admin_user)):
    result = await db.reports.update_one(
        {"id": report_id},
        {"$set": {"status": update.status, "reviewed_by": user["id"], "reviewed_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"message": "Report updated"}

@fastapi_app.post("/api/admin/users/warn")
async def warn_user(action: UserAction, admin: dict = Depends(get_admin_user)):
    """Issue a warning to a user"""
    try:
        oid = ObjectId(action.user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")
    
    warning = {
        "id": str(uuid.uuid4()),
        "reason": action.reason,
        "issued_by": admin["id"],
        "issued_at": datetime.now(timezone.utc).isoformat(),
        "report_id": action.report_id,
        "acknowledged": False
    }
    
    result = await db.users.update_one(
        {"_id": oid},
        {"$push": {"warnings": warning}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Mark report as resolved if linked
    if action.report_id:
        await db.reports.update_one(
            {"id": action.report_id},
            {"$set": {"status": "resolved", "action_taken": "warned", "reviewed_by": admin["id"], "reviewed_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return {"message": "User warned", "warning": warning}

@fastapi_app.post("/api/admin/users/ban")
async def ban_user(action: UserAction, admin: dict = Depends(get_admin_user)):
    """Ban a user - permanently if duration_days is None, otherwise temp ban"""
    try:
        oid = ObjectId(action.user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")
    
    now = datetime.now(timezone.utc)
    banned_until = None
    if action.duration_days and action.duration_days > 0:
        banned_until = (now + timedelta(days=action.duration_days)).isoformat()
    
    ban_record = {
        "banned_at": now.isoformat(),
        "banned_until": banned_until,  # None = permanent
        "reason": action.reason,
        "issued_by": admin["id"],
        "report_id": action.report_id,
        "is_permanent": action.duration_days is None
    }
    
    result = await db.users.update_one(
        {"_id": oid},
        {"$set": {"banned": True, "ban_info": ban_record}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Mark report as resolved
    if action.report_id:
        await db.reports.update_one(
            {"id": action.report_id},
            {"$set": {"status": "resolved", "action_taken": "banned", "reviewed_by": admin["id"], "reviewed_at": now.isoformat()}}
        )
    
    return {"message": "User banned", "ban": ban_record}

@fastapi_app.post("/api/admin/users/unban/{user_id}")
async def unban_user(user_id: str, admin: dict = Depends(get_admin_user)):
    """Remove a ban from a user"""
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")
    
    result = await db.users.update_one(
        {"_id": oid},
        {"$set": {"banned": False}, "$unset": {"ban_info": ""}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User unbanned"}

@fastapi_app.post("/api/warnings/acknowledge/{warning_id}")
async def acknowledge_warning(warning_id: str, user: dict = Depends(get_current_user)):
    """User acknowledges a warning so it stops showing"""
    await db.users.update_one(
        {"_id": ObjectId(user["id"]), "warnings.id": warning_id},
        {"$set": {"warnings.$.acknowledged": True}}
    )
    return {"message": "Warning acknowledged"}

# Debate Summary
@fastapi_app.get("/api/debate/{room_id}/summary")
async def get_debate_summary(room_id: str):
    """Get AI-generated summary of a debate. If not yet generated and logs exist, trigger generation."""
    session = await db.debate_sessions.find_one({"room_id": room_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Debate session not found")
    
    summary = session.get("summary")
    if summary:
        return {
            "status": "ready",
            "summary": summary,
            "topic": session.get("topic"),
            "duration_seconds": session.get("duration_seconds"),
            "message_count": len(session.get("chat_logs", [])),
            "participants": {
                "1": session.get("participant_1"),
                "2": session.get("participant_2")
            }
        }
    
    if session.get("summary_error"):
        return {
            "status": "error",
            "error": session.get("summary_error")
        }
    
    # Trigger generation if not started yet
    logs = session.get("chat_logs", [])
    if len(logs) >= 3:
        asyncio.create_task(generate_debate_summary(room_id))
        return {"status": "generating"}
    
    return {"status": "insufficient_data", "message": "Not enough messages to summarize"}

@fastapi_app.get("/api/admin/stats")
async def get_admin_stats(user: dict = Depends(get_admin_user)):
    total_users = await db.users.count_documents({})
    verified_users = await db.users.count_documents({"is_verified": True})
    total_reports = await db.reports.count_documents({})
    pending_reports = await db.reports.count_documents({"status": "pending"})
    
    return {
        "total_users": total_users,
        "verified_users": verified_users,
        "total_reports": total_reports,
        "pending_reports": pending_reports,
        "active_debates": len(active_sessions) // 2,
        "users_in_queue": len(matchmaking_queues["left"]) + len(matchmaking_queues["right"])
    }

@fastapi_app.get("/api/admin/users")
async def get_all_users(user: dict = Depends(get_admin_user)):
    users = await db.users.find({}, {"password_hash": 0}).sort("created_at", -1).to_list(1000)
    for u in users:
        u["id"] = str(u["_id"])
        del u["_id"]
    return users

# Unlocks
@fastapi_app.post("/api/unlocks/acknowledge")
async def acknowledge_unlock(req: UnlockAcknowledge, user: dict = Depends(get_current_user)):
    """Mark an unlock as shown to the user"""
    await db.users.update_one(
        {"_id": ObjectId(user["id"])},
        {"$addToSet": {"unlocks_shown": req.unlock_id}}
    )
    return {"message": "Unlock acknowledged", "unlock_id": req.unlock_id}

# Match history
@fastapi_app.get("/api/users/me/history")
async def get_my_history(user: dict = Depends(get_current_user)):
    """Get the current user's match history"""
    history = await db.match_history.find(
        {"user_id": user["id"]},
        {"_id": 0}
    ).sort("ended_at", -1).limit(100).to_list(100)
    return history

# Community Rules
@fastapi_app.get("/api/rules")
async def get_rules():
    """Get the community rules"""
    return [
        {
            "id": "respect",
            "title": "Respect Over Victory",
            "description": "This isn't about winning. Listen, learn, and treat the other side as a human being, not an enemy. Dismissive tone or personal attacks break the debate.",
            "icon": "Heart"
        },
        {
            "id": "no_interrupting",
            "title": "No Talking Over Each Other",
            "description": "Let your opponent finish. If they're mid-sentence, wait your turn. Shouting over someone isn't a rebuttal—it's a tantrum.",
            "icon": "Mic"
        },
        {
            "id": "no_hate",
            "title": "Zero Tolerance for Hate",
            "description": "No racism, sexism, homophobia, transphobia, antisemitism, Islamophobia, or any form of bigotry. Disagreeing with a policy is fair. Attacking a group of people for who they are is not.",
            "icon": "ShieldAlert"
        },
        {
            "id": "no_threats",
            "title": "No Threats or Harassment",
            "description": "No threats of violence, doxxing, or intimidation. Report and skip instead.",
            "icon": "Shield"
        },
        {
            "id": "stay_on_topic",
            "title": "Debate The Idea, Not The Person",
            "description": "Attack arguments, not character. \"Your argument is flawed because…\" is a debate. \"You're an idiot\" is not.",
            "icon": "Target"
        },
        {
            "id": "factual",
            "title": "Bring Facts, Not Vibes",
            "description": "Cite sources when you can. \"I read somewhere\" is weaker than \"According to [source]…\" Fact-Based badges reward this.",
            "icon": "BookOpen"
        },
        {
            "id": "safe_content",
            "title": "Keep It Safe For Work",
            "description": "No nudity, sexual content, drug use, or graphic violence on camera. Wear appropriate clothing. Remove anything offensive from your background.",
            "icon": "Eye"
        },
        {
            "id": "no_spam",
            "title": "No Spam Or Self-Promo",
            "description": "Don't use matches to advertise products, channels, or solicit donations. Spammers get reported and banned.",
            "icon": "Ban"
        },
        {
            "id": "age",
            "title": "18+ Only",
            "description": "SideSpeak is for adults. If you're under 18, please leave.",
            "icon": "AlertTriangle"
        },
        {
            "id": "report",
            "title": "See Something, Report It",
            "description": "Use the flag button when rules are broken. We review every report. Don't engage—report and skip.",
            "icon": "Flag"
        },
        {
            "id": "good_faith",
            "title": "Argue In Good Faith",
            "description": "Don't pretend to hold a view just to troll. Don't sandbag or deliberately waste someone's time. Serious mode is for serious debate.",
            "icon": "Handshake"
        },
        {
            "id": "consequences",
            "title": "Consequences Are Real",
            "description": "Breaking these rules leads to warnings, temporary bans, or permanent bans for repeat offenders. Verified accounts can also lose their verified status.",
            "icon": "Gavel"
        }
    ]

# CORS middleware
from starlette.middleware.cors import CORSMiddleware
fastapi_app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["http://localhost:3000", os.environ.get('FRONTEND_URL', 'https://side-speak.preview.emergentagent.com')],
    allow_methods=["*"],
    allow_headers=["*"],
)

async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "finshaw09@yahoo.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    
    # Demote old default admin if exists and different from configured
    if admin_email != "admin@sidespeak.com":
        await db.users.update_one(
            {"email": "admin@sidespeak.com"},
            {"$set": {"role": "user"}}
        )
    
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        # Ensure username is unique
        base_username = "Admin"
        username = base_username
        suffix = 1
        while await db.users.find_one({"username": username}):
            suffix += 1
            username = f"{base_username}{suffix}"
        await db.users.insert_one({
            "email": admin_email,
            "username": username,
            "password_hash": hash_password(admin_password),
            "is_verified": True,
            "email_verified": True,
            "role": "admin",
            "total_debate_time": 0,
            "total_debates": 0,
            "created_at": datetime.now(timezone.utc)
        })
        logger.info(f"Admin user created: {admin_email} (password: {admin_password})")
    else:
        # Ensure admin role + verified email + correct password
        update_doc = {"email_verified": True, "role": "admin", "is_verified": True}
        if not verify_password(admin_password, existing["password_hash"]):
            update_doc["password_hash"] = hash_password(admin_password)
            logger.info("Admin password updated")
        await db.users.update_one(
            {"email": admin_email},
            {"$set": update_doc}
        )
        logger.info(f"Admin user ensured: {admin_email}")

@fastapi_app.on_event("startup")
async def startup():
    logger.info("SideSpeak server starting")
    await db.users.create_index("email", unique=True)
    await db.users.create_index("username", unique=True)
    await db.email_verification_tokens.create_index("token", unique=True)
    await db.email_verification_tokens.create_index("expires_at", expireAfterSeconds=86400)
    await seed_admin()
    
    # Write test credentials
    creds_path = Path("/app/memory/test_credentials.md")
    creds_path.parent.mkdir(exist_ok=True)
    creds_path.write_text(f"""# Test Credentials

## Admin Account
- Email: {os.environ.get("ADMIN_EMAIL", "admin@sidespeak.com")}
- Password: {os.environ.get("ADMIN_PASSWORD", "admin123")}
- Role: admin

## Test User
Create a new account via /api/auth/register

## Auth Endpoints
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me

## Admin Endpoints
- GET /api/admin/reports
- PATCH /api/admin/reports/{{report_id}}
- GET /api/admin/stats
- GET /api/admin/users
""")

@fastapi_app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Wrap FastAPI with Socket.IO
socket_app = socketio.ASGIApp(sio, other_asgi_app=fastapi_app, socketio_path='/api/socket.io')
app = socket_app
