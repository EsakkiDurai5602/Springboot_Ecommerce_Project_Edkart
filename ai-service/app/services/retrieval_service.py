import asyncio
import re
import time
from typing import Any, Dict, List, Optional, Tuple

from app.config.settings import settings
from app.mcp_client.client import mcp_client
from app.services.backend_client import backend_client
from app.services.context_manager import ExtractedContext

STOPWORDS = {
    "a", "an", "and", "are", "best", "buy", "can", "cart", "compare", "do", "for", "from", "good",
    "have", "help", "i", "in", "into", "is", "it", "looking", "me", "my", "need", "of", "on", "only", "or",
    "please", "price", "product", "products", "put", "add", "recommend", "recommendation", "show", "some",
    "suggest", "tell", "that", "the", "this", "to", "under", "below", "above", "want", "what", "which", "with",
    "you", "your", "edkart", "sell", "options", "option", "suitable", "any", "discounted", "discount", "deals", "deal",
}

USE_CASE_EXPANSIONS: Dict[str, List[str]] = {
    "programming": ["laptop", "macbook", "xps", "thinkpad", "vivobook", "cpu", "ram", "unified memory", "ssd", "core ultra", "m3", "ryzen", "developer"],
    "java": ["laptop", "thinkpad", "macbook", "xps", "vivobook", "16gb", "32gb", "ram", "ssd", "developer"],
    "coding": ["laptop", "macbook", "xps", "thinkpad", "ram", "ssd", "cpu", "developer"],
    "developer": ["laptop", "macbook", "xps", "thinkpad", "ram", "ssd"],
    "gaming": ["gaming", "rtx", "ps5", "playstation", "razer", "mouse", "keyboard", "120hz", "144hz", "console", "odyssey"],
    "music": ["headphone", "headphones", "anc", "audio", "sony", "bose", "sennheiser", "noise"],
    "travel": ["anc", "noise", "battery", "wireless", "watch", "headphones", "camera"],
    "camera": ["camera", "mp", "telephoto", "zoom", "pixel", "iphone", "galaxy", "hasselblad", "mirrorless", "sony", "canon"],
    "photography": ["camera", "mirrorless", "sony", "canon", "full-frame", "aps-c", "telephoto"],
    "fitness": ["watch", "smartwatch", "garmin", "galaxy watch", "running", "shoes", "nike", "adidas"],
    "running": ["shoes", "nike", "adidas", "pegasus", "ultraboost", "garmin", "forerunner"],
    "work": ["laptop", "macbook", "xps", "thinkpad", "mouse", "mx master", "mx keys", "workstation"],
    "cooking": ["air fryer", "microwave", "espresso", "coffee", "philips", "lg"],
    "reading": ["book", "books", "architecture", "data-intensive", "kleppmann", "martin"],
}


class ProductRetrievalService:
    def __init__(self, ttl_seconds: Optional[int] = None):
        self._ttl = ttl_seconds if ttl_seconds is not None else settings.CATALOG_CACHE_TTL_SECONDS
        self._cache: List[Dict[str, Any]] = []
        self._cache_ts: float = 0.0
        self._lock = asyncio.Lock()

    def invalidate_cache(self) -> None:
        self._cache = []
        self._cache_ts = 0.0

    async def get_catalog(self, force_refresh: bool = False) -> List[Dict[str, Any]]:
        now = time.monotonic()
        if not force_refresh and self._cache and (now - self._cache_ts) < self._ttl:
            return self._cache

        async with self._lock:
            now = time.monotonic()
            if not force_refresh and self._cache and (now - self._cache_ts) < self._ttl:
                return self._cache

            if mcp_client.is_enabled():
                all_products: List[Dict[str, Any]] = []
                page = 0
                while page < 5:
                    res = await mcp_client.call_tool("search_products", {"page": page, "size": 50})
                    batch = res.get("products") or []
                    all_products.extend(batch)
                    total = int(res.get("totalElements") or len(all_products))
                    if not batch or len(all_products) >= total:
                        break
                    page += 1
                products = all_products
            else:
                products = await backend_client.get_all_public_products()

            self._cache = products
            self._cache_ts = time.monotonic()
            return products

    @staticmethod
    def _effective_discount_pct(p: Dict[str, Any]) -> float:
        raw = p.get("discountPercent")
        try:
            pct = float(raw) if raw is not None else 0.0
        except (TypeError, ValueError):
            pct = 0.0
        if pct > 0:
            return pct
        try:
            orig = float(p.get("originalPrice") or 0.0)
            sell = float(p.get("price") or 0.0)
            if orig > 0 and 0 < sell < orig:
                return round(((orig - sell) / orig) * 100.0, 2)
        except (TypeError, ValueError):
            pass
        return 0.0

    @classmethod
    def _deal_rank_score(cls, p: Dict[str, Any]) -> Tuple[int, float]:
        in_stock = 1 if int(p.get("stock") or 0) > 0 else 0
        disc = cls._effective_discount_pct(p)
        rating = float(p.get("rating") or p.get("ratings") or 0.0)
        reviews = min(int(p.get("numOfReviews") or 0), 500) / 500.0
        # Weighted score: discount + rating + review confidence
        score = (disc * 0.6) + (rating * 8.0) + (reviews * 6.0)
        return (in_stock, round(score, 4))

    async def retrieve_discounted_products(
        self,
        categories: Optional[List[str]] = None,
        limit: int = 6,
    ) -> Tuple[List[Dict[str, Any]], List[str]]:
        norm_cats = {str(c).strip().lower() for c in (categories or []) if c and str(c).strip()}
        if mcp_client.is_enabled():
            try:
                single_cat = categories[0].strip() if categories and len(categories) == 1 else None
                tool_args: Dict[str, Any] = {"limit": 30 if len(norm_cats) > 1 else min(max(limit, 1), 30)}
                if single_cat:
                    tool_args["category"] = single_cat
                res = await mcp_client.call_tool("get_discounted_products", tool_args)
                products = list(res.get("products") or [])
                if len(norm_cats) > 1:
                    products = [
                        p for p in products
                        if str(p.get("category") or "").strip().lower() in norm_cats
                    ]
                products = [p for p in products if self._effective_discount_pct(p) > 0.0]
                products.sort(key=self._deal_rank_score, reverse=True)
                try:
                    facets_res = await mcp_client.call_tool("get_product_categories", {})
                    cats = facets_res.get("categories") or []
                except Exception:
                    cats = sorted({str(p.get("category")).strip() for p in products if p.get("category")})
                return products[:limit], cats
            except Exception:
                # Fall through cleanly to direct backend catalog retrieval
                pass

        catalog = await self.get_catalog()
        cats = sorted({str(p.get("category")).strip() for p in catalog if p.get("category")})
        discounted = [
            p for p in catalog
            if self._effective_discount_pct(p) > 0.0
            and (not norm_cats or str(p.get("category") or "").strip().lower() in norm_cats)
        ]
        discounted.sort(key=self._deal_rank_score, reverse=True)
        return discounted[:limit], cats

    async def retrieve_products(
        self,
        raw_query: str,
        ctx: ExtractedContext,
        *,
        limit: int = 6,
        require_in_stock: bool = False,
    ) -> Tuple[List[Dict[str, Any]], List[str]]:
        catalog = await self.get_catalog()
        available_categories = sorted(
            {str(p.get("category")).strip() for p in catalog if p.get("category")}
        )

        query_text = (ctx.cleaned_product_query or raw_query or "").lower()
        tokens = [t for t in re.findall(r"[a-z0-9]+", query_text) if t not in STOPWORDS and len(t) > 1]

        expanded_tokens = list(tokens)
        for t in tokens:
            expanded_tokens.extend(USE_CASE_EXPANSIONS.get(t, []))

        scored: List[Tuple[float, Dict[str, Any]]] = []
        for product in catalog:
            status = str(product.get("status") or "ACTIVE").upper()
            if status == "INACTIVE":
                continue

            stock = int(product.get("stock") or 0)
            if require_in_stock and stock <= 0:
                continue

            price = float(product.get("price") or 0.0)
            if ctx.max_price is not None and price > ctx.max_price:
                continue
            if ctx.min_price is not None and price < ctx.min_price:
                continue

            category = str(product.get("category") or "").strip()
            if ctx.categories and category not in ctx.categories:
                continue

            if ctx.discounted_only and float(product.get("discountPercent") or 0.0) <= 0.0:
                continue

            name = str(product.get("name") or "").lower()
            desc = str(product.get("description") or "").lower()
            specs = str(product.get("specifications") or "").lower()
            brand = str(product.get("brand") or "").lower()
            subcat = str(product.get("subcategory") or "").lower()
            seller = str(product.get("seller") or "").lower()
            cat_lower = category.lower()

            score = 0.0
            if tokens:
                for tok in tokens:
                    if tok in name:
                        score += 5.0
                    elif tok in brand or tok in subcat:
                        score += 3.5
                    elif tok in cat_lower:
                        score += 3.0
                    elif tok in seller:
                        score += 2.5
                    elif tok in specs or tok in desc:
                        score += 1.5
                for ext in expanded_tokens:
                    if ext not in tokens and (ext in name or ext in specs or ext in desc or ext in cat_lower):
                        score += 1.25
                if score == 0.0 and not ctx.categories:
                    continue
            else:
                score = 1.0

            if ctx.categories and category in ctx.categories:
                score += 3.0
            if float(product.get("discountPercent") or 0.0) > 0:
                score += 0.6
            if stock > 0:
                score += 0.5
            score += min(float(product.get("rating") or 0.0), 5.0) * 0.2

            scored.append((score, product))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [p for _, p in scored[:limit]], available_categories

    async def retrieve_price_alternatives(
        self,
        ctx: ExtractedContext,
        *,
        limit: int = 3,
    ) -> List[Dict[str, Any]]:
        if not ctx.categories:
            return []
        catalog = await self.get_catalog()
        candidates = [
            p for p in catalog
            if str(p.get("status") or "ACTIVE").upper() != "INACTIVE"
            and str(p.get("category") or "").strip() in ctx.categories
        ]
        reverse = ctx.min_price is not None and ctx.max_price is None
        candidates.sort(key=lambda p: float(p.get("price") or 0.0), reverse=reverse)
        return candidates[:limit]

    async def resolve_single_product(
        self,
        raw_query: str,
        ctx: ExtractedContext,
        recent_products: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        if ctx.ordinal_index is not None and recent_products and 0 <= ctx.ordinal_index < len(recent_products):
            return recent_products[ctx.ordinal_index]

        query_text = (ctx.cleaned_product_query or raw_query or "").lower()
        meaningful_tokens = [t for t in re.findall(r"[a-z0-9]+", query_text) if t not in STOPWORDS and len(t) > 1]

        # Handle anaphoric references ("add it in my cart", "buy this", "add that")
        if not meaningful_tokens and not ctx.categories:
            if recent_products and re.search(r"\b(?:it|this|that|one)\b", (raw_query or "").lower()):
                return recent_products[0]
            return None

        matches, _ = await self.retrieve_products(raw_query, ctx, limit=3)
        if matches:
            return matches[0]
        return None

    async def resolve_comparison_products(
        self,
        raw_query: str,
        ctx: ExtractedContext,
        recent_products: Optional[List[Dict[str, Any]]] = None,
    ) -> Tuple[List[Dict[str, Any]], List[str]]:
        if ctx.compare_top_two and recent_products and len(recent_products) >= 2:
            catalog = await self.get_catalog()
            cats = sorted({str(p.get("category")).strip() for p in catalog if p.get("category")})
            return recent_products[:2], cats

        catalog = await self.get_catalog()
        cats = sorted({str(p.get("category")).strip() for p in catalog if p.get("category")})

        parts = re.split(r"\b(?:vs\.?|versus|and|with)\b|,", ctx.cleaned_product_query or raw_query, flags=re.IGNORECASE)
        found: List[Dict[str, Any]] = []
        seen_ids = set()

        for part in parts:
            part_clean = part.strip()
            if len(part_clean) < 2:
                continue
            part_tokens = [t for t in re.findall(r"[a-z0-9]+", part_clean.lower()) if t not in STOPWORDS and len(t) > 1]
            if not part_tokens:
                continue
            best_score = 0.0
            best_prod: Optional[Dict[str, Any]] = None
            for p in catalog:
                if str(p.get("status") or "ACTIVE").upper() == "INACTIVE":
                    continue
                hay = f"{p.get('name', '')} {p.get('brand', '')} {p.get('category', '')} {p.get('seller', '')}".lower()
                s = sum(4.0 if t in str(p.get("name", "")).lower() else (1.5 if t in hay else 0.0) for t in part_tokens)
                if s > best_score:
                    best_score = s
                    best_prod = p
            if best_prod and best_prod.get("id") not in seen_ids:
                seen_ids.add(best_prod["id"])
                found.append(best_prod)

        if len(found) >= 2:
            return found[:3], cats

        return await self.retrieve_products(raw_query, ctx, limit=4)


retrieval_service = ProductRetrievalService()
