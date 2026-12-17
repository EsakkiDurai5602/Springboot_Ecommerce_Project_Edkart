import time
from collections import defaultdict, deque
from fastapi import HTTPException, status

from app.config.settings import settings


class AiRateLimiter:
    def __init__(self, max_per_minute: int = 30):
        self.max_per_minute = max(1, max_per_minute)
        self._buckets = defaultdict(deque)

    def check(self, user_id: int) -> None:
        now = time.monotonic()
        bucket = self._buckets[user_id]
        while bucket and (now - bucket[0]) >= 60.0:
            bucket.popleft()
        if len(bucket) >= self.max_per_minute:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="AI request rate limit reached. Please wait a moment before sending more messages.",
            )
        bucket.append(now)


ai_rate_limiter = AiRateLimiter(max_per_minute=settings.AI_RATE_LIMIT_PER_MINUTE)
