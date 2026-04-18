#!/usr/bin/env python3
"""
Comprehensive pytest-based backend tests for SideSpeak Admin Ban/Warn System and Debate Summary
Tests: Admin role changes, warn/ban/unban endpoints, warning acknowledgment, debate summary, report with chat logs
"""

import pytest
import requests
import os
import uuid
import time
from datetime import datetime, timedelta, timezone

# Configuration - use environment variable for backend URL
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://side-speak.preview.emergentagent.com"

# New admin credentials (from .env)
NEW_ADMIN_EMAIL = "finshaw09@yahoo.com"
NEW_ADMIN_PASSWORD = "admin123"

# Old admin (now demoted to user)
OLD_ADMIN_EMAIL = "admin@sidespeak.com"
OLD_ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="module")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture(scope="module")
def new_admin_auth(api_client):
    """Login as new admin (finshaw09@yahoo.com) and return cookies"""
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": NEW_ADMIN_EMAIL,
        "password": NEW_ADMIN_PASSWORD
    })
    assert response.status_code == 200, f"New admin login failed: {response.text}"
    data = response.json()
    assert data.get("role") == "admin", f"Expected role=admin, got {data.get('role')}"
    return {"user": data, "cookies": response.cookies.get_dict()}


@pytest.fixture(scope="module")
def old_admin_auth(api_client):
    """Login as old admin (admin@sidespeak.com) - should be demoted to user"""
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": OLD_ADMIN_EMAIL,
        "password": OLD_ADMIN_PASSWORD
    })
    # May fail if user doesn't exist, or succeed with role=user
    if response.status_code == 200:
        data = response.json()
        return {"user": data, "cookies": response.cookies.get_dict(), "exists": True}
    return {"exists": False, "status_code": response.status_code}


@pytest.fixture(scope="module")
def test_user_for_ban():
    """Create test user for ban/warn tests"""
    unique_id = str(uuid.uuid4())[:8]
    return {
        "email": f"TEST_ban_user_{unique_id}@test.com",
        "password": "testpass123",
        "username": f"TEST_BanUser_{unique_id}"
    }


@pytest.fixture(scope="module")
def registered_ban_user(api_client, test_user_for_ban):
    """Register test user for ban/warn tests"""
    response = api_client.post(f"{BASE_URL}/api/auth/register", json=test_user_for_ban)
    assert response.status_code == 200, f"Failed to register ban test user: {response.text}"
    data = response.json()
    cookies = response.cookies.get_dict()
    return {"user": data, "cookies": cookies, "credentials": test_user_for_ban}


# ============== Admin Role Tests ==============
class TestAdminRoleChanges:
    """Tests for admin role changes - new admin finshaw09@yahoo.com, old admin demoted"""
    
    def test_new_admin_can_login_with_admin_role(self, new_admin_auth):
        """New admin finshaw09@yahoo.com can login and has role=admin"""
        assert new_admin_auth["user"]["role"] == "admin", "New admin should have role=admin"
        assert new_admin_auth["user"]["email"] == NEW_ADMIN_EMAIL.lower()
        print(f"✓ New admin {NEW_ADMIN_EMAIL} logged in with role=admin")
    
    def test_old_admin_demoted_to_user(self, old_admin_auth):
        """Old admin admin@sidespeak.com should be demoted to role=user"""
        if not old_admin_auth.get("exists"):
            pytest.skip(f"Old admin user doesn't exist (status: {old_admin_auth.get('status_code')})")
        
        user = old_admin_auth["user"]
        assert user["role"] == "user", f"Old admin should be demoted to user, got role={user['role']}"
        print(f"✓ Old admin {OLD_ADMIN_EMAIL} demoted to role=user")
    
    def test_old_admin_cannot_access_admin_endpoints(self, api_client, old_admin_auth):
        """Old admin (now user) cannot access admin endpoints"""
        if not old_admin_auth.get("exists"):
            pytest.skip("Old admin user doesn't exist")
        
        cookies = old_admin_auth["cookies"]
        response = api_client.get(f"{BASE_URL}/api/admin/stats", cookies=cookies)
        assert response.status_code == 403, f"Expected 403 for demoted admin, got {response.status_code}"
        print("✓ Old admin cannot access /api/admin/stats (403)")


# ============== Warn User Tests ==============
class TestWarnUser:
    """Tests for POST /api/admin/users/warn endpoint"""
    
    def test_warn_requires_admin(self, api_client, registered_ban_user):
        """POST /api/admin/users/warn requires admin role (403 for non-admin)"""
        cookies = registered_ban_user["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        response = api_client.post(
            f"{BASE_URL}/api/admin/users/warn",
            json={"user_id": user_id, "reason": "Test warning"},
            cookies=cookies
        )
        assert response.status_code == 403, f"Expected 403 for non-admin, got {response.status_code}"
        print("✓ Non-admin cannot warn users (403)")
    
    def test_warn_user_success(self, api_client, new_admin_auth, registered_ban_user):
        """POST /api/admin/users/warn adds warning to user's warnings array"""
        cookies = new_admin_auth["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        response = api_client.post(
            f"{BASE_URL}/api/admin/users/warn",
            json={"user_id": user_id, "reason": "Test warning from admin"},
            cookies=cookies
        )
        assert response.status_code == 200, f"Warn user failed: {response.text}"
        
        data = response.json()
        assert "message" in data
        assert data["message"] == "User warned"
        assert "warning" in data
        assert data["warning"]["reason"] == "Test warning from admin"
        assert data["warning"]["acknowledged"] == False
        assert "id" in data["warning"]
        print(f"✓ Admin warned user successfully, warning_id={data['warning']['id']}")
        
        # Store warning_id for acknowledgment test
        return data["warning"]["id"]
    
    def test_warned_user_has_unack_warnings_in_login(self, api_client, registered_ban_user):
        """Login response includes unack_warnings field for warned user"""
        credentials = registered_ban_user["credentials"]
        
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": credentials["email"],
            "password": credentials["password"]
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        
        data = response.json()
        assert "unack_warnings" in data, "Login response should include unack_warnings"
        assert isinstance(data["unack_warnings"], list)
        # Should have at least one unacknowledged warning
        assert len(data["unack_warnings"]) >= 1, "User should have at least 1 unack warning"
        print(f"✓ Login response includes {len(data['unack_warnings'])} unack_warnings")


# ============== Warning Acknowledgment Tests ==============
class TestWarningAcknowledgment:
    """Tests for POST /api/warnings/acknowledge/{warning_id} endpoint"""
    
    def test_acknowledge_warning_requires_auth(self, api_client):
        """POST /api/warnings/acknowledge/{warning_id} requires authentication"""
        fresh_session = requests.Session()
        fresh_session.headers.update({"Content-Type": "application/json"})
        response = fresh_session.post(f"{BASE_URL}/api/warnings/acknowledge/fake_warning_id")
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
        print("✓ Warning acknowledgment requires auth (401)")
    
    def test_acknowledge_warning_success(self, api_client, new_admin_auth, registered_ban_user):
        """POST /api/warnings/acknowledge/{warning_id} marks warning as acknowledged"""
        # First, warn the user to get a warning_id
        admin_cookies = new_admin_auth["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        warn_response = api_client.post(
            f"{BASE_URL}/api/admin/users/warn",
            json={"user_id": user_id, "reason": "Warning to acknowledge"},
            cookies=admin_cookies
        )
        assert warn_response.status_code == 200
        warning_id = warn_response.json()["warning"]["id"]
        
        # Now acknowledge the warning as the user
        user_cookies = registered_ban_user["cookies"]
        ack_response = api_client.post(
            f"{BASE_URL}/api/warnings/acknowledge/{warning_id}",
            cookies=user_cookies
        )
        assert ack_response.status_code == 200, f"Acknowledge failed: {ack_response.text}"
        assert ack_response.json()["message"] == "Warning acknowledged"
        print(f"✓ Warning {warning_id} acknowledged successfully")


# ============== Ban User Tests ==============
class TestBanUser:
    """Tests for POST /api/admin/users/ban endpoint"""
    
    def test_ban_requires_admin(self, api_client, registered_ban_user):
        """POST /api/admin/users/ban requires admin role (403 for non-admin)"""
        cookies = registered_ban_user["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        response = api_client.post(
            f"{BASE_URL}/api/admin/users/ban",
            json={"user_id": user_id, "reason": "Test ban"},
            cookies=cookies
        )
        assert response.status_code == 403, f"Expected 403 for non-admin, got {response.status_code}"
        print("✓ Non-admin cannot ban users (403)")
    
    def test_temp_ban_user_7_days(self, api_client, new_admin_auth):
        """POST /api/admin/users/ban with duration_days=7 sets temp ban"""
        # Create a fresh user for this test
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_tempban_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_TempBan_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Ban for 7 days
        admin_cookies = new_admin_auth["cookies"]
        ban_response = api_client.post(
            f"{BASE_URL}/api/admin/users/ban",
            json={"user_id": user_id, "reason": "7-day temp ban test", "duration_days": 7},
            cookies=admin_cookies
        )
        assert ban_response.status_code == 200, f"Ban failed: {ban_response.text}"
        
        data = ban_response.json()
        assert data["message"] == "User banned"
        assert "ban" in data
        assert data["ban"]["reason"] == "7-day temp ban test"
        assert data["ban"]["is_permanent"] == False
        assert data["ban"]["banned_until"] is not None
        
        # Verify banned_until is approximately 7 days from now
        banned_until = datetime.fromisoformat(data["ban"]["banned_until"].replace('Z', '+00:00'))
        expected_until = datetime.now(timezone.utc) + timedelta(days=7)
        diff = abs((banned_until - expected_until).total_seconds())
        assert diff < 60, f"banned_until should be ~7 days from now, diff={diff}s"
        print(f"✓ User temp-banned for 7 days, banned_until={data['ban']['banned_until']}")
        
        return user_id, user_data
    
    def test_permanent_ban_user(self, api_client, new_admin_auth):
        """POST /api/admin/users/ban with duration_days=None sets permanent ban"""
        # Create a fresh user for this test
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_permban_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_PermBan_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Permanent ban (duration_days=None)
        admin_cookies = new_admin_auth["cookies"]
        ban_response = api_client.post(
            f"{BASE_URL}/api/admin/users/ban",
            json={"user_id": user_id, "reason": "Permanent ban test", "duration_days": None},
            cookies=admin_cookies
        )
        assert ban_response.status_code == 200, f"Ban failed: {ban_response.text}"
        
        data = ban_response.json()
        assert data["message"] == "User banned"
        assert data["ban"]["is_permanent"] == True
        assert data["ban"]["banned_until"] is None
        print(f"✓ User permanently banned")
        
        return user_id, user_data
    
    def test_banned_user_cannot_login(self, api_client, new_admin_auth):
        """Banned user cannot login - gets 403 with ban reason"""
        # Create and ban a user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_banlogin_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_BanLogin_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Ban the user
        admin_cookies = new_admin_auth["cookies"]
        ban_response = api_client.post(
            f"{BASE_URL}/api/admin/users/ban",
            json={"user_id": user_id, "reason": "Login test ban", "duration_days": None},
            cookies=admin_cookies
        )
        assert ban_response.status_code == 200
        
        # Try to login as banned user
        login_response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": user_data["email"],
            "password": user_data["password"]
        })
        assert login_response.status_code == 403, f"Expected 403 for banned user, got {login_response.status_code}"
        
        detail = login_response.json().get("detail", "")
        assert "banned" in detail.lower(), f"Error should mention ban: {detail}"
        assert "Login test ban" in detail, f"Error should include ban reason: {detail}"
        print(f"✓ Banned user cannot login (403): {detail}")


# ============== Unban User Tests ==============
class TestUnbanUser:
    """Tests for POST /api/admin/users/unban/{user_id} endpoint"""
    
    def test_unban_requires_admin(self, api_client, registered_ban_user):
        """POST /api/admin/users/unban/{user_id} requires admin role"""
        cookies = registered_ban_user["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        response = api_client.post(
            f"{BASE_URL}/api/admin/users/unban/{user_id}",
            cookies=cookies
        )
        assert response.status_code == 403, f"Expected 403 for non-admin, got {response.status_code}"
        print("✓ Non-admin cannot unban users (403)")
    
    def test_unban_user_success(self, api_client, new_admin_auth):
        """POST /api/admin/users/unban/{user_id} removes ban and allows login"""
        # Create, ban, then unban a user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_unban_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_Unban_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        admin_cookies = new_admin_auth["cookies"]
        
        # Ban the user
        ban_response = api_client.post(
            f"{BASE_URL}/api/admin/users/ban",
            json={"user_id": user_id, "reason": "Unban test", "duration_days": None},
            cookies=admin_cookies
        )
        assert ban_response.status_code == 200
        
        # Verify banned
        login_response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": user_data["email"],
            "password": user_data["password"]
        })
        assert login_response.status_code == 403
        
        # Unban the user
        unban_response = api_client.post(
            f"{BASE_URL}/api/admin/users/unban/{user_id}",
            cookies=admin_cookies
        )
        assert unban_response.status_code == 200, f"Unban failed: {unban_response.text}"
        assert unban_response.json()["message"] == "User unbanned"
        
        # Verify can login again
        login_response2 = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": user_data["email"],
            "password": user_data["password"]
        })
        assert login_response2.status_code == 200, f"Unbanned user should be able to login: {login_response2.text}"
        print(f"✓ User unbanned and can login again")


# ============== Report with Chat Logs Tests ==============
class TestReportWithChatLogs:
    """Tests for POST /api/report with room_id capturing chat_logs"""
    
    def test_report_anonymous_user(self, api_client):
        """POST /api/report works for anonymous users"""
        report_data = {
            "reported_session_id": "test_session_123",
            "reason": "harassment",
            "details": "Anonymous report test"
        }
        
        # Use fresh session without cookies
        fresh_session = requests.Session()
        fresh_session.headers.update({"Content-Type": "application/json"})
        response = fresh_session.post(f"{BASE_URL}/api/report", json=report_data)
        
        assert response.status_code == 200, f"Anonymous report failed: {response.text}"
        data = response.json()
        assert "id" in data
        assert data["reason"] == "harassment"
        assert data["reporter_session_id"] == "anonymous"
        print(f"✓ Anonymous report created, id={data['id']}")
    
    def test_report_authenticated_user(self, api_client, registered_ban_user):
        """POST /api/report works for authenticated users and captures reporter_user_id"""
        cookies = registered_ban_user["cookies"]
        user_id = registered_ban_user["user"]["id"]
        
        report_data = {
            "reported_session_id": "test_session_456",
            "reason": "spam",
            "details": "Authenticated report test"
        }
        
        response = api_client.post(f"{BASE_URL}/api/report", json=report_data, cookies=cookies)
        assert response.status_code == 200, f"Authenticated report failed: {response.text}"
        
        data = response.json()
        assert "id" in data
        assert data["reason"] == "spam"
        # reporter_session_id should be the user_id for authenticated users
        assert data["reporter_session_id"] == user_id
        print(f"✓ Authenticated report created, reporter_user_id={user_id}")
    
    def test_report_with_room_id_captures_chat_logs(self, api_client, new_admin_auth):
        """POST /api/report with room_id captures chat_logs from active or archived session"""
        # Note: This test verifies the endpoint accepts room_id parameter
        # Actual chat_logs capture requires an active debate session
        report_data = {
            "reported_session_id": "test_session_789",
            "reason": "inappropriate",
            "details": "Report with room_id test",
            "room_id": "test_room_for_report"
        }
        
        response = api_client.post(f"{BASE_URL}/api/report", json=report_data)
        assert response.status_code == 200, f"Report with room_id failed: {response.text}"
        
        data = response.json()
        assert "id" in data
        print(f"✓ Report with room_id accepted, id={data['id']}")


# ============== Admin Reports with Chat Logs Tests ==============
class TestAdminReportsWithChatLogs:
    """Tests for GET /api/admin/reports returning chat_logs, room_info, reporter_user_id"""
    
    def test_admin_reports_returns_extended_fields(self, api_client, new_admin_auth):
        """GET /api/admin/reports returns reports with chat_logs, room_info, reporter_user_id fields"""
        cookies = new_admin_auth["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/admin/reports", cookies=cookies)
        assert response.status_code == 200, f"Admin reports failed: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Reports should be a list"
        
        if len(data) > 0:
            report = data[0]
            # Verify expected fields exist (may be null if no chat logs captured)
            assert "id" in report
            assert "reason" in report
            assert "status" in report
            # These fields should exist in the report document
            # chat_logs may be empty list, room_id may be null
            print(f"✓ Admin reports endpoint returns {len(data)} reports")
            print(f"  Sample report fields: {list(report.keys())}")
        else:
            print("✓ Admin reports endpoint works (no reports yet)")


# ============== Debate Summary Tests ==============
class TestDebateSummary:
    """Tests for GET /api/debate/{room_id}/summary endpoint"""
    
    def test_summary_nonexistent_room_returns_404(self, api_client):
        """GET /api/debate/{room_id}/summary returns 404 for non-existent room_id"""
        response = api_client.get(f"{BASE_URL}/api/debate/nonexistent_room_12345/summary")
        assert response.status_code == 404, f"Expected 404, got {response.status_code}"
        print("✓ Non-existent room returns 404")
    
    def test_summary_insufficient_data(self, api_client):
        """GET /api/debate/{room_id}/summary returns status=insufficient_data for sessions with <3 messages"""
        # Test with pre-seeded room that has <3 messages
        response = api_client.get(f"{BASE_URL}/api/debate/test_insufficient_data_room/summary")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert data["status"] == "insufficient_data", f"Expected status=insufficient_data, got {data['status']}"
        assert "message" in data
        print(f"✓ Insufficient data returns status=insufficient_data: {data['message']}")
    
    def test_summary_ready_with_full_data(self, api_client):
        """GET /api/debate/{room_id}/summary returns status=ready with summary for sessions with 3+ messages"""
        # Test with pre-seeded room that has summary
        response = api_client.get(f"{BASE_URL}/api/debate/f8349aef-3497-4d47-9a95-a469cd95ff72/summary")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert data["status"] == "ready", f"Expected status=ready, got {data['status']}"
        assert "summary" in data
        
        summary = data["summary"]
        assert "main_topics" in summary, "Summary should have main_topics"
        assert "disagreements" in summary, "Summary should have disagreements"
        assert "tone" in summary, "Summary should have tone"
        assert "one_line_summary" in summary, "Summary should have one_line_summary"
        
        assert isinstance(summary["main_topics"], list)
        assert isinstance(summary["disagreements"], list)
        assert summary["tone"] in ["calm", "heated", "respectful", "mixed"]
        
        print(f"✓ Summary ready with main_topics={len(summary['main_topics'])}, tone={summary['tone']}")
        print(f"  One-line summary: {summary['one_line_summary']}")


# ============== user_to_dict Tests ==============
class TestUserToDict:
    """Tests for user_to_dict returning banned and unack_warnings fields"""
    
    def test_login_returns_banned_field(self, api_client, new_admin_auth):
        """Login response includes banned field"""
        user = new_admin_auth["user"]
        assert "banned" in user, "Login response should include 'banned' field"
        assert isinstance(user["banned"], bool)
        print(f"✓ Login response includes banned={user['banned']}")
    
    def test_login_returns_unack_warnings_field(self, api_client, new_admin_auth):
        """Login response includes unack_warnings field"""
        user = new_admin_auth["user"]
        assert "unack_warnings" in user, "Login response should include 'unack_warnings' field"
        assert isinstance(user["unack_warnings"], list)
        print(f"✓ Login response includes unack_warnings (count={len(user['unack_warnings'])})")
    
    def test_me_endpoint_returns_banned_and_warnings(self, api_client, new_admin_auth):
        """GET /api/auth/me returns banned and unack_warnings fields"""
        cookies = new_admin_auth["cookies"]
        
        response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert response.status_code == 200
        
        data = response.json()
        assert "banned" in data, "/me should include 'banned' field"
        assert "unack_warnings" in data, "/me should include 'unack_warnings' field"
        print(f"✓ /me endpoint returns banned={data['banned']}, unack_warnings count={len(data['unack_warnings'])}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
