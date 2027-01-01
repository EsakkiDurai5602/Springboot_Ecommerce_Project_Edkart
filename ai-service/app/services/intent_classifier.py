import re
from typing import Dict, List, Optional

AFTER_SALES_TERMS = (
    r"\b(?:return|returns|returned|refund|refunds|refunded|cancel|cancellations?|cancelled|canceled|"
    r"replacement|exchange|after[-\s]?sales)\b"
)

COMPARISON_TERMS = r"\b(?:compare|comparison|versus|vs\.?|difference\s+between|better\s+between)\b"
RECOMMENDATION_TERMS = r"\b(?:suggest|recommend|recommendations?|best|top|which\s+one\s+should|looking\s+for|need\s+a|want\s+to\s+buy|under|below|budget|find\s+(?:a|me|the))\b"
GREETING_TERMS = r"^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|thanks|thank\s+you|bye|ok|okay)[!.\s]*$"
PAYMENT_HELP_TERMS = r"\b(?:razorpay|upi|cod|cash\s+on\s+delivery|payment\s+method|checkout|coupon|promo\s*code|gst|shipping\s+fee)\b"
DISCOUNT_QUERY_TERMS = r"\b(?:discounted|deals?|offers?|on\s+sale|best\s+discount|highest\s+discount|promo\s+deals)\b"

PRODUCT_DOMAIN_TERMS = [
    "product", "products", "catalog", "price", "cost", "stock", "available", "availability",
    "specs", "specification", "specifications", "details", "feature", "rating", "review",
    "iphone", "samsung", "galaxy", "pixel", "oneplus", "macbook", "dell", "xps", "lenovo", "thinkpad", "asus",
    "sony", "bose", "sennheiser", "headphone", "headphones", "earbuds", "watch", "smartwatch", "garmin",
    "camera", "canon", "mirrorless", "mouse", "keyboard", "razer", "logitech", "anker", "ps5", "playstation",
    "tv", "oled", "monitor", "smartphone", "phone", "mobile", "laptop", "gaming", "audio", "wearable", "accessory",
    "vacuum", "dyson", "microwave", "air fryer", "espresso", "coffee", "jacket", "sweater", "allen solly", "levi", "levis",
    "shirt", "denim", "fashion", "apparel", "clothing", "shoes", "footwear", "sneakers", "nike", "adidas", "book", "books",
    "kleppmann", "java", "programming", "kitchen", "appliance", "appliances",
]


def parse_admin_moderation_status(lower_msg: str) -> str:
    text = (lower_msg or "").lower()
    reactivate_pat = (
        r"\b(?:reactivat(?:e|ed|ing)?|re-activat(?:e|ed|ing)?|reactive|"
        r"activat(?:e|ed|ing)?|unblock(?:ed|ing)?|unban(?:ned|ning)?|"
        r"unsuspend(?:ed|ing)?|restor(?:e|ed|ing)?|re-?enabl(?:e|ed|ing)?|"
        r"enabl(?:e|ed|ing)?|lift\s+(?:the\s+)?(?:ban|suspension)|"
        r"remove\s+(?:the\s+)?(?:ban|suspension)|back\s+to\s+active)\b|"
        r"\b(?:set|make|mark)\b.*\bactive\b"
    )
    if re.search(reactivate_pat, text):
        return "ACTIVE"
    if re.search(r"\b(?:remove|delete|permanently\s+deactivate)\b", text):
        return "REMOVED"
    if re.search(r"\b(?:block|ban)\b", text):
        return "BLOCKED"
    return "SUSPENDED"


class IntentClassifier:
    _CHECKOUT_WORD = r"(?:check[\s-]*out|vheck[\s-]*out|chck[\s-]*out)"
    _WISHLIST_WORD = r"(?:wish[\s-]*list|whis[\s-]*list|wis[\s-]*list|saved\s+items?|favo(?:u)?rites?)"
    _CHECKOUT_PROMPT_PAT = re.compile(
        r"\b(?:proceed\s+to\s+(?:check[\s-]*out|payment)|complete\s+your\s+(?:payment|purchase|order)|"
        r"checkout\s+now|ready\s+for\s+(?:final\s+)?checkout|ready\s+to\s+proceed|"
        r"completing\s+your\s+payment|pay\s+now|preferred\s+payment\s+method|"
        r"redirect(?:ing)?\s+to\s+/checkout|coupon\s+applied|"
        r"selected(?:\s+items)?\s+only|unselected\s+items|all\s+items\s+in\s+(?:your\s+)?cart|"
        r"include\s+(?:the\s+)?.*?(?:in\s+your\s+checkout|selected\s+items)|"
        r"checkout\s+with\s+your\s+currently\s+selected)\b",
        re.IGNORECASE,
    )
    _AFFIRM_PROCEED_PAT = re.compile(
        r"^(?:yes|yeah|yep|yup|ok|okay|okey|k|sure|fine|proceed|yes[\s,]+proceed|"
        r"yes[\s,]+go\s+ahead|go\s+ahead|continue|confirm|ready|do\s+it|let'?s\s+go|"
        r"sounds\s+good|take\s+me\s+there|send\s+me\s+there|redirect\s+me|pay|"
        r"(?:yes[\s,]+)?(?:selected(?:\s+items)?(?:\s+only)?|only\s+selected(?:\s+items)?|"
        r"unselected(?:\s+items)?(?:\s+only)?|only\s+unselected(?:\s+items)?|"
        r"all(?:\s+(?:the\s+)?items(?:\s+in\s+(?:my\s+)?cart)?)?|both|"
        r"all\s+selected\s+and\s+unselected(?:\s+items)?))"
        r"(?:\s+(?:please|now))?[!.\s]*$|"
        r"^(?:yes[\s,]+)?include\b",
        re.IGNORECASE,
    )
    _PAYMENT_METHOD_CHOICE_PAT = re.compile(
        r"\b(?:i(?:'ll|\s+will)?\s+use|i\s+prefer|i\s+choose|use|pay\s+(?:with|via|by|using)|select)\b.*"
        r"\b(?:bank|upi|card|credit|debit|net\s*banking|razorpay|cod|cash\s+on\s+delivery|online)\b|"
        r"^(?:bank\s+payment|online\s+payment|upi(?:\s+payment)?|card\s+payment|net\s*banking|razorpay|cash\s+on\s+delivery|cod)[!.\s]*$",
        re.IGNORECASE,
    )

    def classify(
        self,
        message: str,
        user_role: str = "USER",
        has_seller_profile: bool = False,
        history: Optional[List[Dict[str, str]]] = None,
    ) -> str:
        text = (message or "").strip().lower()
        role = (user_role or "USER").upper()

        # Admin-specific intents
        if role == "ADMIN":
            reactivate_verbs = (
                r"reactivat(?:e|ed|ing)?|re-activat(?:e|ed|ing)?|reactive|"
                r"activat(?:e|ed|ing)?|unblock(?:ed|ing)?|unban(?:ned|ning)?|"
                r"unsuspend(?:ed|ing)?|restor(?:e|ed|ing)?|re-?enabl(?:e|ed|ing)?|"
                r"enabl(?:e|ed|ing)?|lift\s+(?:the\s+)?(?:ban|suspension)|"
                r"remove\s+(?:the\s+)?(?:ban|suspension)"
            )
            mod_verbs = rf"suspend|block|remove|ban|delete|{reactivate_verbs}"
            if re.search(rf"\b(?:{mod_verbs})\s+all\s+(?:sellers?|users?|customers?)\b", text):
                return "ADMIN_BULK_MODERATE"
            if re.search(r"\b(?:resolve|mark|reject|dismiss|escalate|approve)\b.*\breport\b", text):
                return "ADMIN_RESOLVE_REPORT"
            if re.search(r"\breports?|complaints?|disputes?\b", text):
                return "ADMIN_REPORTS"
            if (
                re.search(rf"\b(?:{mod_verbs})\b.*\bseller\b", text)
                or re.search(r"\bseller\b.*\b(?:active|reactivat(?:e|ed)?|reactive|unblock(?:ed)?|unban(?:ned)?|unsuspend(?:ed)?|restor(?:e|ed)?)\b", text)
            ):
                return "ADMIN_MODERATE_SELLER"
            if (
                re.search(rf"\b(?:{mod_verbs})\b.*\b(?:user|customer)\d*\b", text)
                or re.search(r"\b(?:user|customer)\d*\b.*\b(?:active|reactivat(?:e|ed)?|reactive|unblock(?:ed)?|unban(?:ned)?|unsuspend(?:ed)?|restor(?:e|ed)?)\b", text)
                or (re.search(rf"\b(?:{mod_verbs})\b", text) and re.search(r"\S+@\S+", text))
            ):
                return "ADMIN_MODERATE_USER"
            if re.search(r"\bsellers?|merchants?|vendors?\b", text):
                return "ADMIN_SELLERS"
            if re.search(r"\busers?|customers?\b", text) and not re.search(r"\borders?\b", text):
                return "ADMIN_USERS"
            if any(k in text for k in ["platform", "analytics", "gross", "profit", "revenue", "summary", "gmv", "dashboard"]):
                return "ADMIN_ANALYTICS"
            if re.search(AFTER_SALES_TERMS, text):
                return "ADMIN_AFTER_SALES"
            if any(k in text for k in ["all orders", "recent orders", "platform orders", "orders"]):
                return "ADMIN_ORDERS"

        # Seller-specific intents
        if role == "SELLER" or (role == "ADMIN" and has_seller_profile):
            if re.search(r"\breport\b.*\b(?:user|customer|buyer)\b", text):
                return "SELLER_REPORT_CUSTOMER"
            if any(k in text for k in ["store profile", "my profile", "business name", "verification status", "seller profile"]):
                return "SELLER_PROFILE"
            if re.search(r"\b(?:disable|remove|deactivate|stop|end|delete)\b.*\bdiscount", text):
                return "SELLER_DEACTIVATE_DISCOUNT"
            if re.search(r"\b(?:give|apply|create|add|set|offer|put)\b.*\b(?:\d+\s*%|discount|off)\b", text):
                return "SELLER_CREATE_DISCOUNT"
            if any(k in text for k in ["my discounts", "active discounts", "promotions", "seller discounts", "discount history"]):
                return "SELLER_DISCOUNTS"
            if re.search(r"\b(?:approve|reject|decline|accept|deny)\b.*\b(?:return|cancel|cancellation|refund|case)\b|\b(?:mark|set)\b.*\breturn\b.*\breceived\b", text):
                return "SELLER_AFTER_SALES_DECISION"
            if re.search(AFTER_SALES_TERMS, text) and any(k in text for k in ["customer", "store", "request", "approve", "pending", "case", "my ", "show", "list"]):
                return "SELLER_AFTER_SALES"
            if re.search(r"\b(?:mark|set|update|change)\b.*\b(?:order|delivery|shipment)\b.*\b(?:shipped|delivered)\b|\b(?:ship|deliver)\s+(?:order\s+)?#?[a-z0-9-]{4,}\b", text):
                return "SELLER_ORDER_STATUS_UPDATE"
            if re.search(r"\b(?:delete|remove)\b.*\b(?:product|products|listing|listings|item|items)\b", text):
                return "SELLER_DELETE_PRODUCT"
            if re.search(r"\b(?:add|create|list|publish|new)\b.*\b(?:product|products|listing|listings|item|items)\b", text) and not re.search(r"\b(?:cart|wishlist|whislist|order)\b", text):
                return "SELLER_ADD_PRODUCT"
            if re.search(r"\b(?:update|set|restock|change|increase|decrease|reduce|add|subtract)\b.*\bstock\b|\bproduct\s+\d+\b.*\bto\s+\d+\b", text):
                return "SELLER_STOCK_UPDATE"
            if any(k in text for k in ["low stock", "out of stock", "inventory", "stock level", "shortage", "unit cost", "inventory value"]):
                return "SELLER_INVENTORY"
            if any(k in text for k in ["revenue", "sales", "analytics", "top selling", "best selling", "gross profit", "margin", "profit", "performance"]):
                return "SELLER_ANALYTICS"
            if any(k in text for k in ["seller orders", "my orders", "pending shipment", "shipped", "cod collection", "orders"]):
                return "SELLER_ORDERS"
            if any(k in text for k in ["my products", "my catalog", "my listings", "store products", "all products", "list products", "show products", "how many products", "what products", "listed products"]):
                return "SELLER_PRODUCTS"

        # Follow-up checkout/payment confirmations when continuing a shopping/checkout conversation
        if role == "USER":
            last_assistant = next(
                (
                    (h.get("content") or "")
                    for h in reversed(history or [])
                    if h.get("role") == "assistant"
                ),
                "",
            )
            if last_assistant and self._CHECKOUT_PROMPT_PAT.search(last_assistant) and self._AFFIRM_PROCEED_PAT.match(text):
                return "CHECKOUT_REDIRECT"
            if (
                self._PAYMENT_METHOD_CHOICE_PAT.search(text)
                and not re.search(r"\b(?:what|how|why|which|when|accept|accepted|support|supported|policy|policies|does|do\s+you|can\s+i|is\s+there)\b", text)
            ):
                return "CHECKOUT_REDIRECT"

        if re.match(GREETING_TERMS, text):
            return "GENERAL_CHAT"

        if role == "USER" and re.search(r"\breport\b.*\b(?:seller|merchant|vendor|store)\b", text):
            return "REPORT_SELLER"

        # Compound clear/remove ALL from both wishlist AND cart in a single request
        if (
            role == "USER"
            and re.search(rf"\b{self._WISHLIST_WORD}\b", text)
            and re.search(r"\bcart\b", text)
            and (
                re.search(r"\b(?:clear|empty)\b", text)
                or (
                    re.search(r"\b(?:remove|delete|drop)\b", text)
                    and re.search(r"\b(?:all|everything)\b", text)
                )
            )
        ):
            return "CLEAR_WISHLIST_AND_CART"

        # Wishlist management, composite Cart <-> Wishlist, move/copy to cart, and direct checkout from wishlist
        if role == "USER" and re.search(rf"\b{self._WISHLIST_WORD}\b", text):
            if re.search(r"\b(?:cart|bag|basket)\b", text):
                if re.search(r"\b(?:move|transfer|shift)\b", text):
                    wl_pos = re.search(rf"\b{self._WISHLIST_WORD}\b", text).start()
                    cart_pos = re.search(r"\b(?:cart|bag|basket)\b", text).start()
                    return "WISHLIST_MOVE_TO_CART" if wl_pos < cart_pos else "CART_MOVE_TO_WISHLIST"
                if re.search(r"\b(?:copy|duplicate|save|add)\b", text) and re.search(
                    r"\b(?:from\s+(?:my\s+|the\s+)?(?:cart|bag|basket)|in\s+(?:my\s+|the\s+)?(?:cart|bag|basket)|cart\s+items?|cart\s+to\s+(?:my\s+)?(?:wish[\s-]*list|whis[\s-]*list|saved))\b",
                    text,
                ):
                    return "CART_COPY_TO_WISHLIST"
            if re.search(rf"\b(?:{self._CHECKOUT_WORD}|buy|purchase|pay\s+for|order)\b", text) and not re.search(
                r"\b(?:what|how|why|which|when|policy|policies|does)\b", text
            ):
                return "WISHLIST_CHECKOUT"
            if re.search(r"\b(?:move|transfer|shift)\b", text) and re.search(r"\bcart\b", text):
                return "WISHLIST_MOVE_TO_CART"
            if re.search(r"\b(?:copy|duplicate|add)\b", text) and re.search(r"\bcart\b", text):
                return "WISHLIST_COPY_TO_CART"
            if re.search(r"\b(?:clear|empty)\b", text) or re.search(r"\b(?:remove|delete|drop)\b", text):
                return "WISHLIST_REMOVE"
            if re.search(r"\b(?:add|save|put|bookmark)\b", text):
                return "WISHLIST_ADD"
            return "WISHLIST_VIEW"

        if role == "USER" and re.search(r"\breorder\b", text):
            return "REORDER_ORDER"

        # Apply coupon action (including common spelling like "coupen", standalone code with "use"/"apply")
        if re.search(
            r"\b(?:use|apply)\b.*\b(?:coupon|coupen|promo(?:\s*code)?|EDKART10|SUPER20)\b|"
            r"\b(?:apply|use)\s+(?:code\s+)?[A-Z0-9]{4,20}\b",
            message or "",
            re.IGNORECASE,
        ) and not re.search(rf"\b(?:{self._CHECKOUT_WORD}|payment|proceed|go\s+to|redirect|buy)\b", text):
            return "APPLY_COUPON"

        # Checkout / Payment page redirect actions (handles all natural phrasings across all categories)
        has_question_or_policy = bool(
            re.search(r"\b(?:what|how|why|which|when|accept|accepted|support|supported|policy|policies|does)\b", text)
        )
        has_discovery_filter = bool(
            re.search(r"\b(?:under|below|above|budget|best|top|suggest|recommend|compare|versus|vs|cheaper|alternative)\b", text)
        )
        if not has_question_or_policy and not has_discovery_filter and re.search(
            rf"\b(?:(?:proceed|continue|ready|go|redirect|take\s+me|head|move|send|navigate)\b.*\b(?:{self._CHECKOUT_WORD}|pay(?:ment)?(?:\s+page)?|buy)|"
            rf"(?:open)\b.*\b(?:{self._CHECKOUT_WORD}|payment(?:\s+page)?)|"
            rf"{self._CHECKOUT_WORD}\b|"
            r"(?:buy|purchase|pay\s+for)\b.*\b(?:cart|selected|only|now|directly|this|it|that|them|first|second|third)\b|"
            r"pay\s+(?:now|for\b)|"
            r"complete\s+(?:my\s+)?(?:order|payment|purchase))\b",
            text,
        ):
            return "CHECKOUT_REDIRECT"

        # Actionable Order Cancellation / Product Return requests (before generic AFTER_SALES status/policy check)
        if not re.match(r"^(?:can\s+i|how\s+(?:do|can)|what\s+is|check\s+(?:my|the)|show\s+(?:my|the)|status\s+of)\b", text) and (
            re.search(r"\b(?:request|submit|initiate|file)\b.*\b(?:cancel(?:lation)?|return|refund)\b", text)
            or re.search(r"\b(?:cancel|return)\b.*\b(?:order|EDK-[A-Z0-9]+|product|products|item|items|all|everything)\b", text)
            or re.match(r"^(?:cancel|return)\s+\S+", text)
        ):
            return "AFTER_SALES_REQUEST"

        # Cart actions (bulk remove/clear/except, update, add, view)
        if re.search(r"\b(?:clear|empty)\s+(?:my\s+|the\s+)?cart\b", text) or re.search(
            r"\b(?:remove|delete|drop|clear)\b.*\b(?:from\s+(?:my\s+)?cart|cart|all(?:\s+the)?\s+items?|everything|them)\b",
            text,
        ) or re.search(r"\bkeep\s+only\b.*\b(?:cart)\b", text):
            return "CART_REMOVE"
        if re.search(r"\b(?:update|change|set|increase|decrease)\b.*\b(?:quantity|cart)\b", text) or (
            "quantity" in text and "cart" in text
        ):
            return "CART_UPDATE"
        if any(k in text for k in ["selected cart", "selected items in cart", "ready for checkout"]):
            return "CART_SELECTED"
        if re.match(r"^(?:show|view|check|see|list|open|get|what(?:'s| is)|how\s+many)\b.*\bcart\b", text) or text in (
            "my cart", "cart", "cart total", "cart summary", "view cart", "show cart"
        ):
            return "CART_VIEW"
        if re.search(r"\b(?:add|put)\b.*\b(?:to|into|in)\s+(?:my\s+)?cart\b|\b(?:add|put)\b.*\b(?:first\s+one|second\s+one|this|it)\b", text) or (
            re.search(r"\b(?:to|into)\s+(?:my\s+)?cart\b", text) and len(text.split()) >= 4
        ):
            return "CART_ADD"
        if any(k in text for k in ["my cart", "view cart", "show cart", "what is in my cart", "what's in my cart", "cart total", "cart summary"]):
            return "CART_VIEW"

        # After-sales
        if re.search(AFTER_SALES_TERMS, text):
            return "AFTER_SALES"

        # Orders & tracking
        if re.search(r"\bEDK-[A-Z0-9]{4,}\b", message or "", re.IGNORECASE) or any(
            k in text for k in ["track", "where is my order", "delivery status", "shipment"]
        ):
            return "ORDER_TRACKING"
        if any(k in text for k in ["my orders", "order history", "past orders", "recent orders", "my purchases", "payment status", "failed payment"]):
            return "ORDER_LIST"

        # Payment / checkout / coupon policy help (not product discount search)
        if re.search(PAYMENT_HELP_TERMS, text) and not any(w in text for w in PRODUCT_DOMAIN_TERMS):
            return "PAYMENT_HELP"

        # Discount discovery
        if re.search(DISCOUNT_QUERY_TERMS, text) or ("discount" in text and any(w in text for w in PRODUCT_DOMAIN_TERMS)):
            return "DISCOUNT_DISCOVERY"

        # Product discovery, comparison, details
        if re.search(COMPARISON_TERMS, text):
            return "PRODUCT_COMPARISON"
        if re.search(RECOMMENDATION_TERMS, text):
            return "PRODUCT_RECOMMENDATION"
        if re.search(r"\bdo\s+you\s+(?:sell|have|carry|stock)\b", text) or any(k in text for k in PRODUCT_DOMAIN_TERMS):
            return "PRODUCT_DETAILS"

        return "GENERAL_CHAT"


intent_classifier = IntentClassifier()
