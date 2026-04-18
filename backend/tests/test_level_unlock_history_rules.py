#!/usr/bin/env python3
"""
Comprehensive pytest-based backend tests for SideSpeak Level/Unlock/History/Rules features
Tests: 
- GET /api/rules (12 rules)
- POST /api/unlocks/acknowledge (idempotent unlock acknowledgment)
- GET /api/users/me/history (match history)
- Auth endpoints returning level, streak, unlocks_shown, is_eligible_for_advanced
- Level calculation based on total_debate_time
- User profile returning level/streak fields
"""

import pytest
import requests
import os
import uuid

# Configuration - use environment variable for backend URL
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://side-speak.preview.emergentagent.com"

# Test credentials
ADMIN_EMAIL = "admin@sidespeak.com"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="module")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture(scope="module")
def admin_auth(api_client):
    """Login as admin and return cookies + user data"""
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    assert response.status_code == 200, f"Admin login failed: {response.text}"
    return {"user": response.json(), "cookies": response.cookies.get_dict()}


@pytest.fixture(scope="module")
def fresh_test_user(api_client):
    """Create a fresh test user for testing default values"""
    unique_id = str(uuid.uuid4())[:8]
    user_data = {
        "email": f"TEST_level_user_{unique_id}@test.com",
        "password": "testpass123",
        "username": f"TEST_LevelUser_{unique_id}"
    }
    response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
    assert response.status_code == 200, f"Failed to register test user: {response.text}"
    return {"user": response.json(), "cookies": response.cookies.get_dict(), "credentials": user_data}


# ============== Rules Endpoint Tests ==============
class TestRulesEndpoint:
    """Tests for GET /api/rules endpoint"""
    
    def test_rules_returns_exactly_12_rules(self, api_client):
        """GET /api/rules returns exactly 12 community rules"""
        response = api_client.get(f"{BASE_URL}/api/rules")
        assert response.status_code == 200, f"Rules fetch failed: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        assert len(data) == 12, f"Expected 12 rules, got {len(data)}"
    
    def test_rules_have_required_fields(self, api_client):
        """Each rule has id, title, description, icon fields"""
        response = api_client.get(f"{BASE_URL}/api/rules")
        assert response.status_code == 200
        
        data = response.json()
        for rule in data:
            assert "id" in rule, f"Rule missing 'id' field: {rule}"
            assert "title" in rule, f"Rule missing 'title' field: {rule}"
            assert "description" in rule, f"Rule missing 'description' field: {rule}"
            assert "icon" in rule, f"Rule missing 'icon' field: {rule}"
            
            # Verify types
            assert isinstance(rule["id"], str), f"Rule id should be string: {rule['id']}"
            assert isinstance(rule["title"], str), f"Rule title should be string: {rule['title']}"
            assert isinstance(rule["description"], str), f"Rule description should be string: {rule['description']}"
            assert isinstance(rule["icon"], str), f"Rule icon should be string: {rule['icon']}"
    
    def test_rules_have_expected_ids(self, api_client):
        """Rules contain expected rule IDs"""
        response = api_client.get(f"{BASE_URL}/api/rules")
        assert response.status_code == 200
        
        data = response.json()
        rule_ids = [r["id"] for r in data]
        
        expected_ids = [
            "respect", "no_interrupting", "no_hate", "no_threats",
            "stay_on_topic", "factual", "safe_content", "no_spam",
            "age", "report", "good_faith", "consequences"
        ]
        
        for expected_id in expected_ids:
            assert expected_id in rule_ids, f"Missing rule: {expected_id}"


# ============== Unlocks Acknowledge Tests ==============
class TestUnlocksAcknowledge:
    """Tests for POST /api/unlocks/acknowledge endpoint"""
    
    def test_unlocks_acknowledge_requires_auth(self, api_client):
        """POST /api/unlocks/acknowledge requires authentication"""
        fresh_session = requests.Session()
        fresh_session.headers.update({"Content-Type": "application/json"})
        response = fresh_session.post(f"{BASE_URL}/api/unlocks/acknowledge", json={
            "unlock_id": "advanced_modes"
        })
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    
    def test_unlocks_acknowledge_adds_to_array(self, api_client, fresh_test_user):
        """POST /api/unlocks/acknowledge adds unlock_id to user's unlocks_shown array"""
        cookies = fresh_test_user["cookies"]
        
        # First, verify user starts with empty unlocks_shown
        me_response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert me_response.status_code == 200
        initial_unlocks = me_response.json().get("unlocks_shown", [])
        assert "test_unlock_1" not in initial_unlocks
        
        # Acknowledge an unlock
        response = api_client.post(
            f"{BASE_URL}/api/unlocks/acknowledge",
            json={"unlock_id": "test_unlock_1"},
            cookies=cookies
        )
        assert response.status_code == 200, f"Unlock acknowledge failed: {response.text}"
        
        data = response.json()
        assert "message" in data
        assert data["unlock_id"] == "test_unlock_1"
        
        # Verify unlock was added
        me_response2 = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert me_response2.status_code == 200
        updated_unlocks = me_response2.json().get("unlocks_shown", [])
        assert "test_unlock_1" in updated_unlocks, f"Unlock not added: {updated_unlocks}"
    
    def test_unlocks_acknowledge_is_idempotent(self, api_client, fresh_test_user):
        """POST /api/unlocks/acknowledge is idempotent - calling twice keeps only one entry"""
        cookies = fresh_test_user["cookies"]
        unlock_id = "idempotent_test_unlock"
        
        # Acknowledge same unlock twice
        response1 = api_client.post(
            f"{BASE_URL}/api/unlocks/acknowledge",
            json={"unlock_id": unlock_id},
            cookies=cookies
        )
        assert response1.status_code == 200
        
        response2 = api_client.post(
            f"{BASE_URL}/api/unlocks/acknowledge",
            json={"unlock_id": unlock_id},
            cookies=cookies
        )
        assert response2.status_code == 200
        
        # Verify only one entry exists (not duplicated)
        me_response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert me_response.status_code == 200
        unlocks = me_response.json().get("unlocks_shown", [])
        
        # Count occurrences of the unlock_id
        count = unlocks.count(unlock_id)
        assert count == 1, f"Expected 1 occurrence of {unlock_id}, got {count}. unlocks_shown: {unlocks}"


# ============== Match History Tests ==============
class TestMatchHistory:
    """Tests for GET /api/users/me/history endpoint"""
    
    def test_history_requires_auth(self, api_client):
        """GET /api/users/me/history requires authentication"""
        fresh_session = requests.Session()
        fresh_session.headers.update({"Content-Type": "application/json"})
        response = fresh_session.get(f"{BASE_URL}/api/users/me/history")
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    
    def test_history_returns_empty_list_for_fresh_user(self, api_client, fresh_test_user):
        """GET /api/users/me/history returns empty list for fresh user"""
        cookies = fresh_test_user["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/users/me/history", cookies=cookies)
        assert response.status_code == 200, f"History fetch failed: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        assert len(data) == 0, f"Expected empty list for fresh user, got {len(data)} items"
    
    def test_history_returns_list_for_admin(self, api_client, admin_auth):
        """GET /api/users/me/history returns list for admin (may have history)"""
        cookies = admin_auth["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/users/me/history", cookies=cookies)
        assert response.status_code == 200, f"History fetch failed: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"


# ============== Auth Register Tests (Level/Streak/Unlocks) ==============
class TestAuthRegisterExtendedFields:
    """Tests for POST /api/auth/register returning extended fields"""
    
    def test_register_returns_level_1(self, api_client):
        """POST /api/auth/register returns level=1 for new user"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_reg_level_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_RegLevel_{unique_id}"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert response.status_code == 200, f"Registration failed: {response.text}"
        
        data = response.json()
        assert "level" in data, "Register response missing 'level'"
        assert data["level"] == 1, f"Expected level=1, got {data['level']}"
    
    def test_register_returns_current_streak_0(self, api_client):
        """POST /api/auth/register returns current_streak=0 for new user"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_reg_streak_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_RegStreak_{unique_id}"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert response.status_code == 200
        
        data = response.json()
        assert "current_streak" in data, "Register response missing 'current_streak'"
        assert data["current_streak"] == 0, f"Expected current_streak=0, got {data['current_streak']}"
    
    def test_register_returns_is_eligible_for_advanced_false(self, api_client):
        """POST /api/auth/register returns is_eligible_for_advanced=False for new user"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_reg_eligible_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_RegEligible_{unique_id}"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert response.status_code == 200
        
        data = response.json()
        assert "is_eligible_for_advanced" in data, "Register response missing 'is_eligible_for_advanced'"
        assert data["is_eligible_for_advanced"] == False, f"Expected is_eligible_for_advanced=False, got {data['is_eligible_for_advanced']}"
    
    def test_register_returns_unlocks_shown_empty(self, api_client):
        """POST /api/auth/register returns unlocks_shown=[] for new user"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_reg_unlocks_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_RegUnlocks_{unique_id}"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert response.status_code == 200
        
        data = response.json()
        assert "unlocks_shown" in data, "Register response missing 'unlocks_shown'"
        assert data["unlocks_shown"] == [], f"Expected unlocks_shown=[], got {data['unlocks_shown']}"


# ============== Auth Login Tests (Level/Streak/Unlocks) ==============
class TestAuthLoginExtendedFields:
    """Tests for POST /api/auth/login returning extended fields"""
    
    def test_login_returns_level(self, api_client, admin_auth):
        """POST /api/auth/login returns level field"""
        # Re-login to get fresh response
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "level" in data, "Login response missing 'level'"
        assert isinstance(data["level"], int), f"Level should be int, got {type(data['level'])}"
        assert data["level"] >= 1, f"Level should be >= 1, got {data['level']}"
    
    def test_login_returns_level_progress_pct(self, api_client):
        """POST /api/auth/login returns level_progress_pct field"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "level_progress_pct" in data, "Login response missing 'level_progress_pct'"
        assert isinstance(data["level_progress_pct"], int), f"level_progress_pct should be int"
        assert 0 <= data["level_progress_pct"] <= 100, f"level_progress_pct should be 0-100, got {data['level_progress_pct']}"
    
    def test_login_returns_current_streak(self, api_client):
        """POST /api/auth/login returns current_streak field"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "current_streak" in data, "Login response missing 'current_streak'"
        assert isinstance(data["current_streak"], int), f"current_streak should be int"
    
    def test_login_returns_longest_streak(self, api_client):
        """POST /api/auth/login returns longest_streak field"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "longest_streak" in data, "Login response missing 'longest_streak'"
        assert isinstance(data["longest_streak"], int), f"longest_streak should be int"
    
    def test_login_returns_is_eligible_for_advanced(self, api_client):
        """POST /api/auth/login returns is_eligible_for_advanced field"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "is_eligible_for_advanced" in data, "Login response missing 'is_eligible_for_advanced'"
        assert isinstance(data["is_eligible_for_advanced"], bool), f"is_eligible_for_advanced should be bool"
    
    def test_login_returns_unlocks_shown(self, api_client):
        """POST /api/auth/login returns unlocks_shown field"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert "unlocks_shown" in data, "Login response missing 'unlocks_shown'"
        assert isinstance(data["unlocks_shown"], list), f"unlocks_shown should be list"


# ============== Auth Me Tests (Level/Streak/Unlocks) ==============
class TestAuthMeExtendedFields:
    """Tests for GET /api/auth/me returning extended fields"""
    
    def test_me_returns_same_extended_fields_as_login(self, api_client, admin_auth):
        """GET /api/auth/me returns same extended fields as login"""
        cookies = admin_auth["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert response.status_code == 200
        
        data = response.json()
        
        # Verify all extended fields are present
        required_fields = [
            "level", "level_progress_pct", "current_streak", 
            "longest_streak", "is_eligible_for_advanced", "unlocks_shown"
        ]
        
        for field in required_fields:
            assert field in data, f"GET /api/auth/me missing '{field}'"


# ============== User Profile Tests (Level/Streak) ==============
class TestUserProfileExtendedFields:
    """Tests for GET /api/users/{id}/profile returning level/streak fields"""
    
    def test_profile_returns_level(self, api_client, admin_auth):
        """GET /api/users/{id}/profile returns level field"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        assert "level" in data, "Profile missing 'level'"
        assert isinstance(data["level"], int)
    
    def test_profile_returns_level_progress_pct(self, api_client, admin_auth):
        """GET /api/users/{id}/profile returns level_progress_pct field"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        assert "level_progress_pct" in data, "Profile missing 'level_progress_pct'"
        assert isinstance(data["level_progress_pct"], int)
    
    def test_profile_returns_current_streak(self, api_client, admin_auth):
        """GET /api/users/{id}/profile returns current_streak field"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        assert "current_streak" in data, "Profile missing 'current_streak'"
        assert isinstance(data["current_streak"], int)
    
    def test_profile_returns_longest_streak(self, api_client, admin_auth):
        """GET /api/users/{id}/profile returns longest_streak field"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        assert "longest_streak" in data, "Profile missing 'longest_streak'"
        assert isinstance(data["longest_streak"], int)


# ============== Level Calculation Tests ==============
class TestLevelCalculation:
    """Tests for level calculation based on total_debate_time
    Level formula: level = min(100, max(1, total_debate_time // 600 + 1))
    - 1 level per 10 minutes (600 seconds)
    - Max level is 100
    - Min level is 1
    """
    
    def test_admin_level_calculation_38000_seconds(self, api_client, admin_auth):
        """Admin with total_debate_time=38000 should have level=64
        Formula: min(100, max(1, 38000 // 600 + 1)) = min(100, max(1, 63 + 1)) = 64
        """
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        total_time = data.get("total_debate_time", 0)
        level = data.get("level", 0)
        
        # Verify admin has expected total_debate_time (set via mongosh)
        assert total_time == 38000, f"Expected admin total_debate_time=38000, got {total_time}"
        
        # Verify level calculation: 38000 // 600 + 1 = 63 + 1 = 64
        expected_level = min(100, max(1, (38000 // 600) + 1))
        assert level == expected_level, f"Expected level={expected_level}, got {level}"
        assert level == 64, f"Expected level=64 for 38000s, got {level}"
    
    def test_admin_is_eligible_for_advanced_38000_seconds(self, api_client, admin_auth):
        """Admin with total_debate_time=38000 (>= 1800) should have is_eligible_for_advanced=True"""
        user_id = admin_auth["user"]["id"]
        
        # Login to get is_eligible_for_advanced
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        
        data = response.json()
        assert data.get("is_eligible_for_advanced") == True, f"Expected is_eligible_for_advanced=True for admin with 38000s debate time"
    
    def test_fresh_user_level_1(self, api_client, fresh_test_user):
        """Fresh user with total_debate_time=0 should have level=1"""
        user_id = fresh_test_user["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        total_time = data.get("total_debate_time", 0)
        level = data.get("level", 0)
        
        assert total_time == 0, f"Expected fresh user total_debate_time=0, got {total_time}"
        assert level == 1, f"Expected level=1 for 0s, got {level}"
    
    def test_fresh_user_not_eligible_for_advanced(self, api_client, fresh_test_user):
        """Fresh user with total_debate_time=0 should have is_eligible_for_advanced=False"""
        cookies = fresh_test_user["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert response.status_code == 200
        
        data = response.json()
        assert data.get("is_eligible_for_advanced") == False, f"Expected is_eligible_for_advanced=False for fresh user"


# ============== Admin Extended Fields Tests ==============
class TestAdminExtendedFields:
    """Tests for admin user having expected extended fields (set via mongosh)"""
    
    def test_admin_has_badges(self, api_client, admin_auth):
        """Admin should have badges: calm_debater, fact_based, veteran, early_adopter"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        badges = data.get("badges", [])
        
        expected_badges = ["calm_debater", "fact_based", "veteran", "early_adopter"]
        for badge in expected_badges:
            assert badge in badges, f"Admin missing badge: {badge}. Has: {badges}"
    
    def test_admin_has_reputation(self, api_client, admin_auth):
        """Admin should have reputation=87 (set via mongosh)"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        reputation = data.get("reputation", 0)
        
        assert reputation == 87, f"Expected admin reputation=87, got {reputation}"
    
    def test_admin_has_total_debates(self, api_client, admin_auth):
        """Admin should have total_debates=52 (set via mongosh)"""
        user_id = admin_auth["user"]["id"]
        
        response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert response.status_code == 200
        
        data = response.json()
        total_debates = data.get("total_debates", 0)
        
        assert total_debates == 52, f"Expected admin total_debates=52, got {total_debates}"


# ============== Existing Endpoints Backwards Compatibility ==============
class TestBackwardsCompatibility:
    """Tests to ensure existing endpoints still work"""
    
    def test_leaderboard_still_works(self, api_client):
        """GET /api/leaderboard still returns list"""
        response = api_client.get(f"{BASE_URL}/api/leaderboard")
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_ratings_endpoint_still_works(self, api_client, admin_auth, fresh_test_user):
        """POST /api/ratings still works for verified email users"""
        cookies = admin_auth["cookies"]
        user_id = fresh_test_user["user"]["id"]
        room_id = f"test_room_compat_{uuid.uuid4().hex[:8]}"
        
        response = api_client.post(
            f"{BASE_URL}/api/ratings",
            json={
                "rated_user_id": user_id,
                "room_id": room_id,
                "respectful": True,
                "good_arguments": True,
                "would_debate_again": True
            },
            cookies=cookies
        )
        assert response.status_code == 200, f"Rating failed: {response.text}"
    
    def test_topic_categories_still_works(self, api_client):
        """GET /api/topic-categories still returns 8 categories"""
        response = api_client.get(f"{BASE_URL}/api/topic-categories")
        assert response.status_code == 200
        assert len(response.json()) == 8
    
    def test_badges_endpoint_still_works(self, api_client):
        """GET /api/badges still returns 6 badges"""
        response = api_client.get(f"{BASE_URL}/api/badges")
        assert response.status_code == 200
        assert len(response.json()) == 6


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
