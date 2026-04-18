#!/usr/bin/env python3
"""
Email Verification Tests for SideSpeak
Tests: email_verified field, verify-email endpoint, resend-verification, rating restrictions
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
    """Login as admin and return cookies"""
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    assert response.status_code == 200, f"Admin login failed: {response.text}"
    return {"user": response.json(), "cookies": response.cookies.get_dict()}


# ============== Registration with email_verified=False ==============
class TestRegistrationEmailVerified:
    """Tests for POST /api/auth/register creating user with email_verified=False"""
    
    def test_register_creates_user_with_email_verified_false(self, api_client):
        """POST /api/auth/register creates user with email_verified=False"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_emailverify_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_EmailVerify_{unique_id}"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert response.status_code == 200, f"Registration failed: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response missing 'id'"
        assert data["email"] == user_data["email"].lower()
        assert data["username"] == user_data["username"]
        
        # Key assertion: email_verified should be False
        assert "email_verified" in data, "Response missing 'email_verified' field"
        assert data["email_verified"] == False, f"Expected email_verified=False, got {data['email_verified']}"
        
        # Also check is_verified (paid verification) is False
        assert data["is_verified"] == False
    
    def test_register_triggers_verification_email_silently(self, api_client):
        """POST /api/auth/register triggers verification email (may fail in Resend test mode but registration succeeds)"""
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_emailtrigger_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_EmailTrigger_{unique_id}",
            "origin_url": "https://side-speak.preview.emergentagent.com"
        }
        
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        # Registration should succeed even if email sending fails
        assert response.status_code == 200, f"Registration failed: {response.text}"
        
        data = response.json()
        assert data["email_verified"] == False


# ============== GET /api/auth/me returns email_verified ==============
class TestAuthMeEmailVerified:
    """Tests for GET /api/auth/me returning email_verified field"""
    
    def test_get_me_returns_email_verified_field(self, api_client):
        """GET /api/auth/me returns email_verified field"""
        # Register a new user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_me_emailverify_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_MeEmailVerify_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        cookies = reg_response.cookies.get_dict()
        
        # Get /api/auth/me
        me_response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert me_response.status_code == 200, f"Get me failed: {me_response.text}"
        
        data = me_response.json()
        assert "email_verified" in data, "GET /api/auth/me missing 'email_verified' field"
        assert data["email_verified"] == False, f"Expected email_verified=False, got {data['email_verified']}"
    
    def test_admin_has_email_verified_true(self, api_client, admin_auth):
        """Admin user seeded with email_verified=True"""
        cookies = admin_auth["cookies"]
        
        me_response = api_client.get(f"{BASE_URL}/api/auth/me", cookies=cookies)
        assert me_response.status_code == 200, f"Get me failed: {me_response.text}"
        
        data = me_response.json()
        assert "email_verified" in data, "GET /api/auth/me missing 'email_verified' field"
        assert data["email_verified"] == True, f"Admin should have email_verified=True, got {data['email_verified']}"


# ============== POST /api/auth/verify-email Tests ==============
class TestVerifyEmailEndpoint:
    """Tests for POST /api/auth/verify-email endpoint"""
    
    def test_verify_email_invalid_token_returns_400(self, api_client):
        """POST /api/auth/verify-email with invalid token returns 400"""
        response = api_client.post(f"{BASE_URL}/api/auth/verify-email", json={
            "token": "invalid_token_that_does_not_exist_12345"
        })
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        assert "Invalid verification token" in response.json().get("detail", "")
    
    def test_verify_email_empty_token_returns_400(self, api_client):
        """POST /api/auth/verify-email with empty token returns 400 or 422"""
        response = api_client.post(f"{BASE_URL}/api/auth/verify-email", json={
            "token": ""
        })
        # Empty token should fail validation or return invalid token
        assert response.status_code in [400, 422], f"Expected 400 or 422, got {response.status_code}"


# ============== POST /api/auth/resend-verification Tests ==============
class TestResendVerification:
    """Tests for POST /api/auth/resend-verification endpoint"""
    
    def test_resend_verification_requires_auth(self, api_client):
        """POST /api/auth/resend-verification requires authentication"""
        fresh_session = requests.Session()
        fresh_session.headers.update({"Content-Type": "application/json"})
        
        response = fresh_session.post(f"{BASE_URL}/api/auth/resend-verification", json={
            "origin_url": "https://side-speak.preview.emergentagent.com"
        })
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    
    def test_resend_verification_for_unverified_user(self, api_client):
        """POST /api/auth/resend-verification creates new token for unverified user"""
        # Register a new user (email_verified=False)
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_resend_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_Resend_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        cookies = reg_response.cookies.get_dict()
        
        # Call resend-verification
        resend_response = api_client.post(
            f"{BASE_URL}/api/auth/resend-verification",
            json={"origin_url": "https://side-speak.preview.emergentagent.com"},
            cookies=cookies
        )
        assert resend_response.status_code == 200, f"Resend verification failed: {resend_response.text}"
        
        data = resend_response.json()
        assert "message" in data
        # Message should indicate email sent or queued
        assert "Verification email" in data["message"]
    
    def test_resend_verification_for_already_verified_user_returns_400(self, api_client, admin_auth):
        """POST /api/auth/resend-verification for already-verified user returns 400"""
        cookies = admin_auth["cookies"]
        
        response = api_client.post(
            f"{BASE_URL}/api/auth/resend-verification",
            json={"origin_url": "https://side-speak.preview.emergentagent.com"},
            cookies=cookies
        )
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        assert "already verified" in response.json().get("detail", "").lower()


# ============== Rating Restrictions Based on email_verified ==============
class TestRatingEmailVerificationRestriction:
    """Tests for POST /api/ratings requiring email_verified=True"""
    
    def test_rating_blocked_when_email_not_verified(self, api_client):
        """POST /api/ratings returns 403 when rater has email_verified=False"""
        # Create two users (both with email_verified=False)
        unique_id_a = str(uuid.uuid4())[:8]
        unique_id_b = str(uuid.uuid4())[:8]
        
        user_a = {
            "email": f"TEST_rater_unverified_{unique_id_a}@test.com",
            "password": "testpass123",
            "username": f"TEST_RaterUnverified_{unique_id_a}"
        }
        user_b = {
            "email": f"TEST_rated_unverified_{unique_id_b}@test.com",
            "password": "testpass123",
            "username": f"TEST_RatedUnverified_{unique_id_b}"
        }
        
        # Register user A
        reg_a = api_client.post(f"{BASE_URL}/api/auth/register", json=user_a)
        assert reg_a.status_code == 200, f"Failed to register user A: {reg_a.text}"
        cookies_a = reg_a.cookies.get_dict()
        
        # Register user B
        reg_b = api_client.post(f"{BASE_URL}/api/auth/register", json=user_b)
        assert reg_b.status_code == 200, f"Failed to register user B: {reg_b.text}"
        user_b_id = reg_b.json()["id"]
        
        # User A (email_verified=False) tries to rate user B
        rating_response = api_client.post(
            f"{BASE_URL}/api/ratings",
            json={
                "rated_user_id": user_b_id,
                "room_id": f"test_room_unverified_{unique_id_a}",
                "respectful": True,
                "good_arguments": True,
                "would_debate_again": True
            },
            cookies=cookies_a
        )
        
        # Should get 403 because email is not verified
        assert rating_response.status_code == 403, f"Expected 403, got {rating_response.status_code}: {rating_response.text}"
        assert "verify your email" in rating_response.json().get("detail", "").lower()
    
    def test_rating_works_when_email_verified(self, api_client, admin_auth):
        """POST /api/ratings works when rater has email_verified=True (admin)"""
        # Admin has email_verified=True
        cookies = admin_auth["cookies"]
        admin_id = admin_auth["user"]["id"]
        
        # Create a user to rate
        unique_id = str(uuid.uuid4())[:8]
        user_to_rate = {
            "email": f"TEST_to_rate_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_ToRate_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_to_rate)
        assert reg_response.status_code == 200
        user_to_rate_id = reg_response.json()["id"]
        
        # Admin (email_verified=True) rates the user
        rating_response = api_client.post(
            f"{BASE_URL}/api/ratings",
            json={
                "rated_user_id": user_to_rate_id,
                "room_id": f"test_room_admin_rate_{unique_id}",
                "respectful": True,
                "good_arguments": True,
                "would_debate_again": True
            },
            cookies=cookies
        )
        
        # Should succeed
        assert rating_response.status_code == 200, f"Rating failed: {rating_response.text}"
        assert rating_response.json().get("message") == "Rating submitted"


# ============== User Profile Expanded Fields ==============
class TestUserProfileExpandedFields:
    """Tests for GET /api/users/{user_id}/profile returning expanded fields"""
    
    def test_profile_returns_email_verified_field(self, api_client):
        """GET /api/users/{user_id}/profile returns email_verified field"""
        # Register a user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_profile_ev_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_ProfileEV_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Get profile
        profile_response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert profile_response.status_code == 200, f"Profile fetch failed: {profile_response.text}"
        
        data = profile_response.json()
        assert "email_verified" in data, "Profile missing 'email_verified' field"
        assert data["email_verified"] == False
    
    def test_profile_returns_rating_counts(self, api_client):
        """GET /api/users/{user_id}/profile returns respectful_count, good_arguments_count, would_debate_again_count"""
        # Register a user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_profile_counts_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_ProfileCounts_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Get profile
        profile_response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert profile_response.status_code == 200
        
        data = profile_response.json()
        
        # Check all expanded fields exist
        assert "respectful_count" in data, "Profile missing 'respectful_count' field"
        assert "good_arguments_count" in data, "Profile missing 'good_arguments_count' field"
        assert "would_debate_again_count" in data, "Profile missing 'would_debate_again_count' field"
        
        # For new user, counts should be 0
        assert data["respectful_count"] == 0
        assert data["good_arguments_count"] == 0
        assert data["would_debate_again_count"] == 0
    
    def test_profile_returns_created_at(self, api_client):
        """GET /api/users/{user_id}/profile returns created_at field"""
        # Register a user
        unique_id = str(uuid.uuid4())[:8]
        user_data = {
            "email": f"TEST_profile_created_{unique_id}@test.com",
            "password": "testpass123",
            "username": f"TEST_ProfileCreated_{unique_id}"
        }
        
        reg_response = api_client.post(f"{BASE_URL}/api/auth/register", json=user_data)
        assert reg_response.status_code == 200
        user_id = reg_response.json()["id"]
        
        # Get profile
        profile_response = api_client.get(f"{BASE_URL}/api/users/{user_id}/profile")
        assert profile_response.status_code == 200
        
        data = profile_response.json()
        assert "created_at" in data, "Profile missing 'created_at' field"
        # created_at should be a valid ISO timestamp or None
        assert data["created_at"] is not None, "created_at should not be None for new user"
    
    def test_profile_returns_all_expanded_fields(self, api_client, admin_auth):
        """GET /api/users/{user_id}/profile returns all expanded fields for admin"""
        admin_id = admin_auth["user"]["id"]
        
        profile_response = api_client.get(f"{BASE_URL}/api/users/{admin_id}/profile")
        assert profile_response.status_code == 200
        
        data = profile_response.json()
        
        # Verify all expected fields
        expected_fields = [
            "id", "username", "is_verified", "email_verified", "reputation",
            "badges", "total_debates", "total_debate_time", "total_ratings",
            "respectful_count", "good_arguments_count", "would_debate_again_count",
            "created_at"
        ]
        
        for field in expected_fields:
            assert field in data, f"Profile missing '{field}' field"


# ============== Token Reuse Prevention ==============
class TestTokenReusePrevention:
    """Tests for token already-used handling"""
    
    def test_verify_email_with_random_token_returns_invalid(self, api_client):
        """POST /api/auth/verify-email with random token returns 400 Invalid"""
        # Generate a random token that doesn't exist
        random_token = str(uuid.uuid4()) + str(uuid.uuid4())
        
        response = api_client.post(f"{BASE_URL}/api/auth/verify-email", json={
            "token": random_token
        })
        
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        detail = response.json().get("detail", "")
        # Should say invalid token (not found)
        assert "Invalid" in detail or "invalid" in detail.lower()


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
