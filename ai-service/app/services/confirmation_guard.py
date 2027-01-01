import re
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Set, Tuple

CONFIRM_TTL_SECONDS = 300  # 5 minutes

DEFAULT_CONFIRM_PHRASES: Set[str] = {
    "okey",
    "ok",
    "okay",
    "yes",
    "confirm",
    "confirmed",
    "yes confirm",
    "yes okey",
    "yes okay",
    "yes ok",
    "go ahead",
    "do it",
}

def resolve_followup_product_ids(message: str, candidate_ids: List[int]) -> Optional[List[int]]:
    if not candidate_ids:
        return None
    norm = _normalize(message)
    if re.match(
        r"^(?:(?:yes|yeah|yep|sure|ok|okay|please)\s+)?(?:remove\s+|delete\s+|move\s+|copy\s+)?(?:both|both\s+of\s+them|all\s+of\s+them|all|everything|yes|do\s+it)(?:\s+(?:please|now))?$",
        norm,
    ):
        return list(candidate_ids)
    if re.match(r"^(?:(?:remove|delete|move|copy)\s+)?(?:the\s+)?(?:first|1st)(?:\s+one)?(?:\s+please)?$", norm):
        return [candidate_ids[0]]
    if re.match(r"^(?:(?:remove|delete|move|copy)\s+)?(?:the\s+)?(?:second|2nd)(?:\s+one)?(?:\s+please)?$", norm) and len(candidate_ids) >= 2:
        return [candidate_ids[1]]
    return None

CANCEL_PHRASES: Set[str] = {
    "no",
    "cancel",
    "stop",
    "abort",
    "nevermind",
    "never mind",
    "dont",
    "don't",
}


def _normalize(text: str) -> str:
    cleaned = re.sub(r"[!.,?'\"]+", "", (text or "").strip().lower())
    return re.sub(r"\s+", " ", cleaned)


@dataclass
class PendingAction:
    action_type: str
    tool_name: str
    summary: str
    payload: Dict[str, Any]
    required_phrase: Optional[str] = None
    extra_phrases: Set[str] = field(default_factory=set)
    risk_reason: str = "This is a high-impact or irreversible action."
    created_at: float = field(default_factory=time.time)

    def is_expired(self, now: Optional[float] = None) -> bool:
        current = time.time() if now is None else now
        return (current - self.created_at) > CONFIRM_TTL_SECONDS

    def matches_confirmation(self, message: str) -> bool:
        norm = _normalize(message)
        if not norm:
            return False
        accepted = set(DEFAULT_CONFIRM_PHRASES)
        if self.required_phrase:
            accepted.add(_normalize(self.required_phrase))
        for p in self.extra_phrases:
            accepted.add(_normalize(p))
        return norm in accepted

    def matches_cancellation(self, message: str) -> bool:
        norm = _normalize(message)
        return norm in CANCEL_PHRASES


class ConfirmationGuard:
    """In-memory one-time confirmation store keyed by (user_id, conversation_id)."""

    def __init__(self, ttl_seconds: int = CONFIRM_TTL_SECONDS):
        self._ttl = ttl_seconds
        self._pending: Dict[Tuple[int, str], PendingAction] = {}

    def _key(self, user_id: int, conversation_id: str) -> Tuple[int, str]:
        return (int(user_id), str(conversation_id))

    def set_pending(self, user_id: int, conversation_id: str, action: PendingAction) -> None:
        self._pending[self._key(user_id, conversation_id)] = action

    def get_pending(self, user_id: int, conversation_id: str) -> Optional[PendingAction]:
        key = self._key(user_id, conversation_id)
        action = self._pending.get(key)
        if action is None:
            return None
        if (time.time() - action.created_at) > self._ttl:
            self._pending.pop(key, None)
            return None
        return action

    def pop_pending(self, user_id: int, conversation_id: str) -> Optional[PendingAction]:
        key = self._key(user_id, conversation_id)
        action = self._pending.pop(key, None)
        if action is None:
            return None
        if (time.time() - action.created_at) > self._ttl:
            return None
        return action

    def clear_pending(self, user_id: int, conversation_id: str) -> None:
        self._pending.pop(self._key(user_id, conversation_id), None)

    @staticmethod
    def format_prompt(action: PendingAction) -> str:
        phrase_hint = (
            f"**`okey`** or **`{action.required_phrase}`**"
            if action.required_phrase
            else "**`okey`**"
        )
        return (
            f"### Confirmation Required\n\n"
            f"**Action:** {action.summary}\n"
            f"**Reason:** {action.risk_reason}\n\n"
            f"Is it okay to proceed? Please type {phrase_hint} once to confirm, or **`cancel`** to abort. "
            f"*(Expires in 5 minutes.)*"
        )


def evaluate_discount_risk(discount_type: str, discount_value: float, product_count: int, is_all: bool) -> Optional[str]:
    if discount_type == "PERCENTAGE" and discount_value > 50:
        return f"Discount of {discount_value:g}% exceeds the 50% safety threshold."
    if discount_type == "FIXED" and discount_value >= 5000:
        return f"Fixed discount of ₹{discount_value:,.0f} is a high-value markdown."
    if is_all and product_count >= 2:
        return f"This applies a store-wide discount across all {product_count} products."
    return None


def evaluate_stock_risk(updates: List[Dict[str, Any]], current_by_id: Dict[int, int]) -> Optional[str]:
    if len(updates) >= 2:
        return f"This modifies stock across {len(updates)} products at once."
    for upd in updates:
        pid = int(upd["productId"])
        current = current_by_id.get(pid, 0)
        if "stock" in upd:
            next_val = int(upd["stock"])
            if next_val == 0:
                return "Setting stock to 0 marks this product as OUT OF STOCK."
            if abs(next_val - current) >= 50:
                return f"Large stock change detected ({current} → {next_val} units)."
        elif "delta" in upd and abs(int(upd["delta"])) >= 50:
            return f"Large stock adjustment detected ({upd['delta']:+d} units)."
    return None


confirmation_guard = ConfirmationGuard()
