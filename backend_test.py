#!/usr/bin/env python3
"""
Comprehensive backend testing for SideSpeak political debate platform
Tests REST APIs and Socket.IO functionality
"""

import requests
import socketio
import asyncio
import json
import sys
import time
from datetime import datetime
from typing import Dict, List, Optional

# Configuration
BACKEND_URL = "https://side-speak.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"
SOCKET_PATH = "/api/socket.io"

class SideSpeakTester:
    def __init__(self):
        self.tests_run = 0
        self.tests_passed = 0
        self.socket_clients: List[socketio.AsyncClient] = []
        self.test_results = []

    def log_test(self, name: str, success: bool, details: str = ""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "name": name,
            "success": success,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })

    def test_api_root(self):
        """Test GET /api/ endpoint"""
        try:
            response = requests.get(f"{API_BASE}/", timeout=10)
            success = response.status_code == 200
            data = response.json() if success else {}
            expected_message = "SideSpeak API - Political Debate Chat Platform"
            
            if success and data.get("message") == expected_message:
                self.log_test("API Root Endpoint", True)
                return True
            else:
                self.log_test("API Root Endpoint", False, f"Status: {response.status_code}, Data: {data}")
                return False
        except Exception as e:
            self.log_test("API Root Endpoint", False, f"Exception: {str(e)}")
            return False

    def test_political_data_api(self):
        """Test GET /api/political-data endpoint"""
        try:
            response = requests.get(f"{API_BASE}/political-data", timeout=10)
            success = response.status_code == 200
            
            if success:
                data = response.json()
                # Verify structure
                expected_continents = ["africa", "asia", "europe", "north_america", "south_america", "oceania"]
                
                if all(continent in data for continent in expected_continents):
                    # Check each continent has 5 countries
                    all_valid = True
                    for continent_id in expected_continents:
                        continent_data = data[continent_id]
                        if len(continent_data.get("countries", [])) != 5:
                            all_valid = False
                            break
                        
                        # Check each country has required fields
                        for country in continent_data["countries"]:
                            if not all(key in country for key in ["id", "name", "stances"]):
                                all_valid = False
                                break
                    
                    if all_valid:
                        self.log_test("Political Data API", True)
                        return True
                    else:
                        self.log_test("Political Data API", False, "Invalid continent/country structure")
                        return False
                else:
                    self.log_test("Political Data API", False, f"Missing continents. Found: {list(data.keys())}")
                    return False
            else:
                self.log_test("Political Data API", False, f"Status: {response.status_code}")
                return False
        except Exception as e:
            self.log_test("Political Data API", False, f"Exception: {str(e)}")
            return False

    def test_queue_status_api(self):
        """Test GET /api/queue-status endpoint"""
        try:
            response = requests.get(f"{API_BASE}/queue-status", timeout=10)
            success = response.status_code == 200
            
            if success:
                data = response.json()
                if "left_queue" in data and "right_queue" in data:
                    if isinstance(data["left_queue"], int) and isinstance(data["right_queue"], int):
                        self.log_test("Queue Status API", True)
                        return True
                    else:
                        self.log_test("Queue Status API", False, "Queue counts not integers")
                        return False
                else:
                    self.log_test("Queue Status API", False, f"Missing queue fields. Data: {data}")
                    return False
            else:
                self.log_test("Queue Status API", False, f"Status: {response.status_code}")
                return False
        except Exception as e:
            self.log_test("Queue Status API", False, f"Exception: {str(e)}")
            return False

    def test_report_api(self):
        """Test POST /api/report endpoint"""
        try:
            test_report = {
                "reported_session_id": "test_session_123",
                "reason": "harassment",
                "details": "Test report for automated testing"
            }
            
            response = requests.post(f"{API_BASE}/report", json=test_report, timeout=10)
            success = response.status_code == 200
            
            if success:
                data = response.json()
                required_fields = ["id", "reporter_session_id", "reported_session_id", "reason", "timestamp"]
                if all(field in data for field in required_fields):
                    self.log_test("Report API", True)
                    return True
                else:
                    self.log_test("Report API", False, f"Missing fields in response: {data}")
                    return False
            else:
                self.log_test("Report API", False, f"Status: {response.status_code}")
                return False
        except Exception as e:
            self.log_test("Report API", False, f"Exception: {str(e)}")
            return False

    async def test_socket_connection(self):
        """Test Socket.IO connection"""
        try:
            client = socketio.AsyncClient()
            connected = False
            connection_established = False
            
            @client.event
            async def connect():
                nonlocal connected
                connected = True
                print("Socket connected successfully")
            
            @client.event
            async def connection_established(data):
                nonlocal connection_established
                connection_established = True
                print(f"Connection established with SID: {data.get('sid')}")
            
            @client.event
            async def disconnect():
                print("Socket disconnected")
            
            # Connect to socket
            await client.connect(BACKEND_URL, socketio_path=SOCKET_PATH, transports=['websocket', 'polling'])
            
            # Wait for connection events
            await asyncio.sleep(2)
            
            if connected and connection_established:
                self.log_test("Socket.IO Connection", True)
                self.socket_clients.append(client)
                return True, client
            else:
                self.log_test("Socket.IO Connection", False, f"Connected: {connected}, Established: {connection_established}")
                await client.disconnect()
                return False, None
                
        except Exception as e:
            self.log_test("Socket.IO Connection", False, f"Exception: {str(e)}")
            return False, None

    async def test_matchmaking_flow(self):
        """Test complete matchmaking flow with two clients"""
        try:
            # Create two clients
            client1_connected, client1 = await self.test_socket_connection()
            client2_connected, client2 = await self.test_socket_connection()
            
            if not (client1_connected and client2_connected):
                self.log_test("Matchmaking Flow", False, "Failed to connect both clients")
                return False
            
            # Track events
            client1_events = {}
            client2_events = {}
            
            @client1.event
            async def waiting_for_match(data):
                client1_events['waiting'] = data
                print(f"Client1 waiting: {data}")
            
            @client1.event
            async def match_found(data):
                client1_events['match'] = data
                print(f"Client1 match found: {data}")
            
            @client2.event
            async def waiting_for_match(data):
                client2_events['waiting'] = data
                print(f"Client2 waiting: {data}")
            
            @client2.event
            async def match_found(data):
                client2_events['match'] = data
                print(f"Client2 match found: {data}")
            
            # Client1 joins as left
            await client1.emit("join_matchmaking", {
                "country": "United States",
                "stance": "left"
            })
            
            await asyncio.sleep(1)
            
            # Client2 joins as right (should match)
            await client2.emit("join_matchmaking", {
                "country": "Canada", 
                "stance": "right"
            })
            
            # Wait for matching
            await asyncio.sleep(3)
            
            # Check if both got matched
            if 'match' in client1_events and 'match' in client2_events:
                match1 = client1_events['match']
                match2 = client2_events['match']
                
                # Verify match data
                if (match1.get('partner_stance') == 'right' and 
                    match2.get('partner_stance') == 'left' and
                    match1.get('room_id') == match2.get('room_id')):
                    self.log_test("Matchmaking Flow", True)
                    return True
                else:
                    self.log_test("Matchmaking Flow", False, f"Invalid match data: {match1}, {match2}")
                    return False
            else:
                self.log_test("Matchmaking Flow", False, f"No match found. Events: {client1_events}, {client2_events}")
                return False
                
        except Exception as e:
            self.log_test("Matchmaking Flow", False, f"Exception: {str(e)}")
            return False

    async def test_chat_messaging(self):
        """Test chat messaging between matched users"""
        try:
            if len(self.socket_clients) < 2:
                self.log_test("Chat Messaging", False, "Need at least 2 connected clients")
                return False
            
            client1, client2 = self.socket_clients[0], self.socket_clients[1]
            
            # Track chat messages
            client1_messages = []
            client2_messages = []
            
            @client1.event
            async def chat_message(data):
                client1_messages.append(data)
                print(f"Client1 received message: {data}")
            
            @client2.event
            async def chat_message(data):
                client2_messages.append(data)
                print(f"Client2 received message: {data}")
            
            # Send a test message from client1
            await client1.emit("send_chat_message", {
                "message": "Hello from client1!",
                "room_id": "test_room"
            })
            
            await asyncio.sleep(2)
            
            # Check if both clients received the message
            if len(client1_messages) > 0 and len(client2_messages) > 0:
                msg1 = client1_messages[0]
                msg2 = client2_messages[0]
                
                if (msg1.get('message') == "Hello from client1!" and 
                    msg2.get('message') == "Hello from client1!"):
                    self.log_test("Chat Messaging", True)
                    return True
                else:
                    self.log_test("Chat Messaging", False, f"Message mismatch: {msg1}, {msg2}")
                    return False
            else:
                self.log_test("Chat Messaging", False, f"Messages not received. C1: {len(client1_messages)}, C2: {len(client2_messages)}")
                return False
                
        except Exception as e:
            self.log_test("Chat Messaging", False, f"Exception: {str(e)}")
            return False

    async def test_webrtc_signaling(self):
        """Test WebRTC signaling events"""
        try:
            if len(self.socket_clients) < 2:
                self.log_test("WebRTC Signaling", False, "Need at least 2 connected clients")
                return False
            
            client1, client2 = self.socket_clients[0], self.socket_clients[1]
            
            # Track WebRTC events
            client2_events = {}
            
            @client2.event
            async def webrtc_offer(data):
                client2_events['offer'] = data
                print(f"Client2 received offer: {data}")
            
            @client1.event
            async def webrtc_answer(data):
                client2_events['answer'] = data
                print(f"Client1 received answer: {data}")
            
            # Send WebRTC offer from client1
            test_offer = {
                "offer": {"type": "offer", "sdp": "test_sdp_data"},
                "room_id": "test_room"
            }
            
            await client1.emit("webrtc_offer", test_offer)
            await asyncio.sleep(1)
            
            # Send WebRTC answer from client2
            test_answer = {
                "answer": {"type": "answer", "sdp": "test_answer_sdp"},
                "room_id": "test_room"
            }
            
            await client2.emit("webrtc_answer", test_answer)
            await asyncio.sleep(1)
            
            # Check if events were received
            if 'offer' in client2_events:
                self.log_test("WebRTC Signaling", True)
                return True
            else:
                self.log_test("WebRTC Signaling", False, f"Events not received: {client2_events}")
                return False
                
        except Exception as e:
            self.log_test("WebRTC Signaling", False, f"Exception: {str(e)}")
            return False

    async def cleanup_sockets(self):
        """Clean up socket connections"""
        for client in self.socket_clients:
            try:
                await client.disconnect()
            except:
                pass
        self.socket_clients.clear()

    async def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting SideSpeak Backend Tests")
        print(f"Backend URL: {BACKEND_URL}")
        print("=" * 50)
        
        # REST API Tests
        print("\n📡 Testing REST APIs...")
        self.test_api_root()
        self.test_political_data_api()
        self.test_queue_status_api()
        self.test_report_api()
        
        # Socket.IO Tests
        print("\n🔌 Testing Socket.IO...")
        await self.test_matchmaking_flow()
        await self.test_chat_messaging()
        await self.test_webrtc_signaling()
        
        # Cleanup
        await self.cleanup_sockets()
        
        # Results
        print("\n" + "=" * 50)
        print(f"📊 Test Results: {self.tests_passed}/{self.tests_run} passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print("❌ Some tests failed!")
            return 1

async def main():
    """Main test runner"""
    tester = SideSpeakTester()
    return await tester.run_all_tests()

if __name__ == "__main__":
    try:
        result = asyncio.run(main())
        sys.exit(result)
    except KeyboardInterrupt:
        print("\n⚠️ Tests interrupted by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n💥 Test runner failed: {str(e)}")
        sys.exit(1)