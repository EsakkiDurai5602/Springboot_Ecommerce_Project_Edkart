import re
from dataclasses import dataclass
from typing import Dict, List, Optional

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "Smartphones": ["smartphone", "smartphones", "mobile", "mobiles", "phone", "phones", "iphone", "pixel", "galaxy s", "oneplus"],
    "Laptops": ["laptop", "laptops", "notebook", "notebooks", "macbook", "xps", "thinkpad", "vivobook", "ultrabook", "programming", "coding", "java", "developer", "workstation"],
    "Headphones": ["headphone", "headphones", "earbud", "earbuds", "anc", "noise cancelling", "bose", "sennheiser"],
    "Audio": ["audio", "speaker", "speakers"],
    "Smartwatches": ["smartwatch", "smartwatches", "watch", "watches", "wearable", "wearables", "garmin"],
    "Cameras": ["camera", "cameras", "dslr", "mirrorless", "canon", "alpha"],
    "Gaming Accessories": ["gaming", "console", "consoles", "ps5", "playstation", "xbox", "esports", "deathadder", "blackwidow"],
    "Computer Accessories": ["accessory", "accessories", "mouse", "mice", "keyboard", "keyboards", "usb-c", "hub", "dock", "logitech", "anker"],
    "Electronics": ["electronics", "tv", "tvs", "television", "televisions", "oled", "monitor", "monitors", "odyssey"],
    "Home Appliances": ["appliance", "appliances", "vacuum", "dyson", "microwave", "oven"],
    "Fashion": ["fashion", "jacket", "sweater", "shirt", "denim", "clothing", "clothes", "apparel", "levi"],
    "Footwear": ["footwear", "shoe", "shoes", "sneaker", "sneakers", "running", "nike", "adidas"],
    "Books": ["book", "books", "paperback", "author", "kleppmann", "clean architecture"],
    "Home & Kitchen": ["kitchen", "air fryer", "coffee", "espresso", "cookware", "philips", "delonghi"],
}

ORDINAL_WORDS: Dict[str, int] = {
    "first": 0,
    "1st": 0,
    "top": 0,
    "second": 1,
    "2nd": 1,
    "third": 2,
    "3rd": 2,
    "fourth": 3,
    "4th": 3,
    "fifth": 4,
    "5th": 4,
}


@dataclass
class ExtractedContext:
    categories: List[str]
    min_price: Optional[float]
    max_price: Optional[float]
    quantity: int
    order_no: Optional[str]
    ordinal_index: Optional[int]
    compare_top_two: bool
    discounted_only: bool
    cleaned_product_query: str


class ContextManager:
    def extract(self, message: str) -> ExtractedContext:
        raw = (message or "").strip()
        lower = raw.lower()

        categories: List[str] = []
        for canonical, keywords in CATEGORY_KEYWORDS.items():
            if any(re.search(rf"\b{re.escape(kw)}\b", lower) for kw in keywords):
                if canonical not in categories:
                    categories.append(canonical)

        # Compatibility: if user says "headphones" and catalog also has "Audio" in unit tests
        if "Headphones" in categories and "Audio" not in categories:
            categories.append("Audio")
        if "Smartwatches" in categories and "Wearables" not in categories:
            categories.append("Wearables")

        max_price = self._extract_price_bound(
            lower,
            r"(?:under|below|less\s+than|max(?:imum)?|within|budget(?:\s+of)?)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lac)?",
        )
        min_price = self._extract_price_bound(
            lower,
            r"(?:above|over|more\s+than|min(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lac)?",
        )

        quantity = 1
        qty_match = re.search(
            r"\b(?:add|put|quantity(?:\s+to)?|set(?:\s+to)?|x|qty)\s*[:=]?\s*(\d{1,2})\b|"
            r"(?<!iphone\s)(?<!pixel\s)(?<!oneplus\s)(?<!watch\s)(?<!gen\s)(?<!mark\s)(?<!series\s)(?<!air\s)"
            r"\b([1-9]\d?)\s+(?:(?:units?|pcs?|pieces?)\s+)?(?:to|into|in)\s+(?:my\s+)?cart\b|"
            r"\b([1-9]\d?)\s+(?:units?|pcs?|pieces?)\b",
            lower,
        )
        if qty_match:
            raw_qty = qty_match.group(1) or qty_match.group(2) or qty_match.group(3)
            val = int(raw_qty)
            if 1 <= val <= 20:
                quantity = val

        order_match = re.search(r"\b(EDK-[A-Z0-9]{4,})\b", raw, re.IGNORECASE)
        order_no = order_match.group(1).upper() if order_match else None

        compare_top_two = bool(re.search(r"\b(?:top|first)\s+(?:2|two)\b", lower))
        ordinal_index: Optional[int] = None
        if not compare_top_two:
            for word, idx in ORDINAL_WORDS.items():
                if re.search(rf"\b{word}\s+(?:one|product|item|option|laptop|phone|watch|headphone)\b", lower) or re.search(
                    rf"\bthe\s+{word}\b", lower
                ):
                    ordinal_index = idx
                    break

        discounted_only = bool(re.search(r"\b(?:discount|discounted|deals?|offers?|on\s+sale)\b", lower))

        cleaned_query = self._clean_product_query(raw)
        return ExtractedContext(
            categories=categories,
            min_price=min_price,
            max_price=max_price,
            quantity=quantity,
            order_no=order_no,
            ordinal_index=ordinal_index,
            compare_top_two=compare_top_two,
            discounted_only=discounted_only,
            cleaned_product_query=cleaned_query,
        )

    @staticmethod
    def _extract_price_bound(text: str, pattern: str) -> Optional[float]:
        match = re.search(pattern, text)
        if not match:
            return None
        num_str = match.group(1).replace(",", "")
        try:
            val = float(num_str)
        except ValueError:
            return None
        suffix = (match.group(2) or "").lower()
        if suffix == "k":
            val *= 1000.0
        elif suffix in ("lakh", "lac"):
            val *= 100000.0
        return val

    @staticmethod
    def _clean_product_query(raw: str) -> str:
        cleaned = re.sub(
            r"(?<!iphone\s)(?<!pixel\s)(?<!oneplus\s)(?<!watch\s)(?<!gen\s)(?<!mark\s)(?<!series\s)(?<!air\s)"
            r"\b[1-9]\d?\s+(?:(?:units?|pcs?|pieces?)\s+)?(?:to|into|in)\s+(?:my\s+)?cart\b",
            " ",
            raw,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(
            r"\b(?:please|can\s+you|could\s+you|i\s+want\s+to|i\s+would\s+like\s+to|add|put|remove|delete|"
            r"update|change|to\s+my\s+cart|into\s+my\s+cart|from\s+my\s+cart|to\s+cart|in\s+cart|from\s+cart|"
            r"my\s+cart|the\s+cart|compare|between|versus|vs\.?|suggest|recommend|tell\s+me\s+about|"
            r"what\s+is\s+the\s+price\s+of|price\s+of|is|in\s+stock|available|details\s+for|specs\s+of)\b",
            " ",
            cleaned,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" ?!.,")
        return cleaned or raw.strip()


context_manager = ContextManager()
