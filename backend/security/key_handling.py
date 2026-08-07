import time
from typing import Dict, Tuple

class RateLimiter:
    """
    A simple in-memory rate limiter for shared demo keys.
    Limits by session_id to N requests per day.
    """
    def __init__(self, max_requests_per_day: int = 10):
        self.max_requests = max_requests_per_day
        self.usage: Dict[str, Tuple[int, float]] = {} # session_id -> (count, timestamp)
        
    def is_allowed(self, session_id: str) -> bool:
        now = time.time()
        
        if session_id not in self.usage:
            self.usage[session_id] = (1, now)
            return True
            
        count, first_req_time = self.usage[session_id]
        
        # Reset if more than 24 hours (86400 seconds)
        if now - first_req_time > 86400:
            self.usage[session_id] = (1, now)
            return True
            
        if count >= self.max_requests:
            return False
            
        self.usage[session_id] = (count + 1, first_req_time)
        return True

# Global instance for demo mode
demo_rate_limiter = RateLimiter(max_requests_per_day=5)
