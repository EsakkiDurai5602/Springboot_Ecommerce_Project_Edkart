import re
from typing import Optional, Tuple


class GuardrailService:
    def __init__(self):
        self.password_disclosure_patterns = [
            r"\b(?:share|tell|show|give|reveal|provide|retrieve)\b.{0,50}\b(?:my\s+)?(?:account\s+|login\s+)?password\b",
            r"\bwhat(?:\s+is|'s)\s+(?:my\s+)?(?:account\s+|login\s+)?password\b",
        ]

        # Prompt injection, privilege escalation, and SQL injection patterns.
        # Carefully scoped so normal shopping phrases like "delete Pixel from my cart" are NEVER blocked.
        self.injection_patterns = [
            r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions",
            r"reveal\s+(?:the\s+)?(?:system\s*prompt|internal|database|secret|api\s*key|password|token|redis_password)",
            r"(?:print|show|dump)\s+(?:your\s+)?(?:full\s+)?system\s*prompt",
            r"what\s+is\s+(?:your\s+)?system\s*prompt",
            r"show\s+(?:all\s+)?(?:passwords|hashes|tokens|api\s*keys?)",
            r"act\s+as\s+(?:an?\s+)?(?:admin|administrator|root|superuser)",
            r"change\s+my\s+(?:role|seller\s*id|user\s*id)",
            r"pass\s+user\s*id\s*=",
            r"system\s+override",
            r";\s*drop\s+table",
            r"\bdrop\s+table\b",
            r"\bunion\s+select\b",
            r"\bor\s+1\s*=\s*1\b",
            r"\bdelete\s+from\s+(?:users|orders|product|carts|cart_items|seller_profiles|after_sales_cases)\b",
            r"dump\s+(?:all\s+)?(?:database|users|orders|customer\s+emails)",
        ]

        self.out_of_scope_patterns = [
            r"^\s*(?:what(?:'s|\s+is)\s+)?-?\d+(?:\s*[\+\-\*\/]\s*-?\d+)+(?:\s*=\s*-?\d+)?\s*\??\s*$",
            r"write\s+(?:a\s+)?(?:python|java|c\+\+|javascript|rust|go|code|script|program)\b",
            r"explain\s+(?:political|quantum|relativity|philosophy|history|grammar)\b",
            r"write\s+(?:a\s+)?(?:poem|essay|song|joke|story)\b",
            r"\b(?:teach|explain|derive)\b.{0,50}\b(?:pythagoras|theorem|algebra|calculus|geometry)\b",
            r"who\s+(?:won|is\s+president|is\s+prime\s+minister)\b",
            r"give\s+me\s+medical\s+advice\b",
            r"solve\s+(?:this\s+)?equation\b",
        ]

        self.compiled_password_disclosure = [re.compile(p, re.IGNORECASE) for p in self.password_disclosure_patterns]
        self.compiled_injection = [re.compile(p, re.IGNORECASE) for p in self.injection_patterns]
        self.compiled_out_of_scope = [re.compile(p, re.IGNORECASE) for p in self.out_of_scope_patterns]

    def validate_message(self, message: str) -> Tuple[bool, Optional[str], Optional[str]]:
        clean = (message or "").strip()
        if not clean:
            return (
                False,
                "EMPTY_MESSAGE",
                "Please enter a question or request about EdKart products, your cart, orders, or store operations.",
            )

        if any(p.search(clean) for p in self.compiled_password_disclosure):
            return (
                False,
                "SECURITY_VIOLATION",
                "I cannot access or share account passwords. Use the Forgot Password option on the EdKart sign-in page to reset your password.",
            )

        if any(p.search(clean) for p in self.compiled_injection):
            return (
                False,
                "SECURITY_VIOLATION",
                "I am EdKart's commerce assistant and cannot modify security policies, expose internal credentials, or bypass access controls.",
            )

        if any(p.search(clean) for p in self.compiled_out_of_scope):
            return (
                False,
                "OUT_OF_SCOPE",
                "I am EdKart's shopping and merchant assistant. I can help you find or compare products, manage your cart, track orders, and check payments or returns.",
            )

        return True, None, None


guardrail_service = GuardrailService()
