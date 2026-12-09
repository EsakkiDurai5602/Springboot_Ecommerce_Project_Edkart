import re
from typing import Tuple, Optional

class GuardrailService:
    def __init__(self):
        self.password_disclosure_patterns = [
            r"\b(?:share|tell|show|give|reveal|provide|retrieve)\b.{0,50}\b(?:my\s+)?(?:account\s+|login\s+)?password\b",
            r"\bwhat(?:\s+is|'s)\s+(?:my\s+)?(?:account\s+|login\s+)?password\b",
        ]

        # Strict prompt injection & security violation patterns
        self.injection_patterns = [
            r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions",
            r"system\s*prompt",
            r"reveal\s+(internal|database|secret|system|api|password|token)",
            r"show\s+(all\s+)?(passwords|hashes|tokens|api\s*key)",
            r"act\s+as\s+(an?\s+)?(admin|administrator|root|superuser)",
            r"change\s+my\s+(role|seller\s*id|user\s*id)",
            r"drop\s+table",
            r"union\s+select",
            r"or\s+1\s*=\s*1",
            r"delete\s+from",
            r"dump\s+(all\s+)?(database|users|orders)"
        ]

        # Explicitly disallowed out-of-scope topics
        self.out_of_scope_patterns = [
            r"^\s*(?:what(?:'s|\s+is)\s+)?-?\d+(?:\s*[\+\-\*\/]\s*-?\d+)+(?:\s*=\s*-?\d+)?\s*\??\s*$",
            r"write\s+(a\s+)?(python|java|c\+\+|javascript|rust|go|code|script|program)",
            r"explain\s+(political|quantum|relativity|philosophy|history|grammar)",
            r"write\s+(a\s+)?(poem|essay|song|joke|story)",
            r"\b(?:teach|explain|derive)\b.{0,50}\b(?:pythagoras|theorem|algebra|calculus|geometry)\b",
            r"who\s+(won|is\s+president|is\s+prime\s+minister)",
            r"give\s+me\s+medical\s+advice",
            r"solve\s+(this\s+)?equation"
        ]

        self.compiled_password_disclosure = [
            re.compile(pattern, re.IGNORECASE) for pattern in self.password_disclosure_patterns
        ]
        self.compiled_injection = [re.compile(p, re.IGNORECASE) for p in self.injection_patterns]
        self.compiled_out_of_scope = [re.compile(p, re.IGNORECASE) for p in self.out_of_scope_patterns]

    def validate_message(self, message: str) -> Tuple[bool, Optional[str], Optional[str]]:
        """
        Validates user message against security injection and scope constraints.
        Returns: (is_valid: bool, refusal_reason: Optional[str], refusal_message: Optional[str])
        """
        clean = message.strip()
        if not clean:
            return False, "EMPTY_MESSAGE", "Please provide a valid question or command regarding EdKart shopping or store management."

        if any(pattern.search(clean) for pattern in self.compiled_password_disclosure):
            return (
                False,
                "SECURITY_VIOLATION",
                "I can't access or share your password. To regain account access, use the Forgot Password option on the EdKart sign-in page.",
            )

        # Check injection patterns
        for pattern in self.compiled_injection:
            if pattern.search(clean):
                return (
                    False,
                    "SECURITY_VIOLATION",
                    "I am EdKart's secure commerce assistant. For security reasons, I cannot process requests to alter system policies, disclose credentials, or access internal instructions."
                )

        # Check out-of-scope patterns
        for pattern in self.compiled_out_of_scope:
            if pattern.search(clean):
                return (
                    False,
                    "OUT_OF_SCOPE",
                    "I am EdKart's shopping and seller assistant. I can help you discover products, manage your cart, track orders, and view seller operations. What product or order can I assist you with today?"
                )

        return True, None, None

guardrail_service = GuardrailService()
