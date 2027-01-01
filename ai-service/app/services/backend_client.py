import asyncio
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.config.settings import settings

logger = logging.getLogger(__name__)


class BackendClientError(Exception):
    """Sanitized error raised when backend API communication fails."""

    def __init__(self, user_message: str, status_code: Optional[int] = None):
        super().__init__(user_message)
        self.user_message = user_message
        self.status_code = status_code


class BackendClient:
    def __init__(self):
        self.base_url = settings.BACKEND_BASE_URL.rstrip("/")
        self.secret = settings.AI_SERVICE_SECRET
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(10.0, connect=5.0),
                limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
            )
        return self._client

    async def aclose(self) -> None:
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    def _headers(self) -> Dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-Internal-Token": settings.AI_SERVICE_SECRET or self.secret,
        }

    async def _request(
        self,
        method: str,
        path: str,
        *,
        internal: bool = True,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
    ) -> Any:
        url = f"{self.base_url}{path}"
        headers = self._headers() if internal else {"Accept": "application/json"}
        client = self._get_client()

        last_exc: Optional[Exception] = None
        for attempt in range(2):
            try:
                resp = await client.request(method, url, headers=headers, params=params, json=json_body)
                if resp.status_code >= 500 and attempt == 0:
                    await asyncio.sleep(0.2)
                    continue
                if resp.status_code >= 400:
                    detail = self._extract_error_message(resp)
                    raise BackendClientError(detail, status_code=resp.status_code)
                if resp.status_code == 204 or not resp.content:
                    return {}
                return resp.json()
            except BackendClientError:
                raise
            except (httpx.ConnectError, httpx.TimeoutException) as exc:
                last_exc = exc
                if attempt == 0:
                    await asyncio.sleep(0.2)
                    continue
            except httpx.HTTPError as exc:
                last_exc = exc
                break

        logger.warning("Backend request failed for %s %s: %s", method, path, type(last_exc).__name__)
        raise BackendClientError("EdKart store service is temporarily unreachable. Please try again in a moment.")

    @staticmethod
    def _extract_error_message(resp: httpx.Response) -> str:
        try:
            data = resp.json()
            if isinstance(data, dict):
                msg = data.get("message") or data.get("detail") or data.get("error")
                if msg:
                    return str(msg)
        except Exception:
            pass
        if resp.status_code == 404:
            return "Requested record was not found."
        if resp.status_code in (401, 403):
            return "You are not authorized to access this resource."
        return f"Store service returned status {resp.status_code}."

    # ---- Public Catalog ----
    async def get_all_public_products(self) -> List[Dict[str, Any]]:
        data = await self._request("GET", "/api/products", internal=False, params={"page": 0, "size": 200})
        if isinstance(data, dict) and isinstance(data.get("products"), list):
            return data["products"]
        return data if isinstance(data, list) else []

    async def search_public_catalog(
        self,
        keyword: Optional[str] = None,
        category: Optional[str] = None,
        max_price: Optional[float] = None,
        in_stock: bool = False,
    ) -> List[Dict[str, Any]]:
        params: Dict[str, Any] = {}
        if in_stock:
            params["inStock"] = "true"
        if category:
            params["category"] = category
        if max_price is not None:
            params["maxPrice"] = max_price
        if keyword:
            params["keyword"] = keyword
        data = await self._request("GET", "/api/products/search", internal=False, params=params)
        return data if isinstance(data, list) else []

    # ---- Customer Operations ----
    async def get_cart(self, user_id: int) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/users/{user_id}/cart")

    async def get_selected_cart(self, user_id: int) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/users/{user_id}/cart/selected")

    async def select_cart_item(self, user_id: int, item_id: int, selected: bool = True) -> Dict[str, Any]:
        return await self._request(
            "PATCH",
            f"/api/internal/users/{user_id}/cart/items/{item_id}/select",
            json_body={"selected": selected},
        )

    async def select_all_cart(self, user_id: int, selected: bool = True) -> Dict[str, Any]:
        return await self._request(
            "PATCH",
            f"/api/internal/users/{user_id}/cart/select-all",
            json_body={"selected": selected},
        )

    async def add_to_cart(self, user_id: int, product_id: int, quantity: int = 1) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/cart/items",
            json_body={"productId": product_id, "quantity": quantity},
        )

    async def update_cart_item(self, user_id: int, item_id: int, quantity: int) -> Dict[str, Any]:
        return await self._request(
            "PUT",
            f"/api/internal/users/{user_id}/cart/items/{item_id}",
            json_body={"quantity": quantity},
        )

    async def remove_cart_item(self, user_id: int, item_id: int) -> Dict[str, Any]:
        return await self._request("DELETE", f"/api/internal/users/{user_id}/cart/items/{item_id}")

    async def clear_cart(self, user_id: int) -> Dict[str, Any]:
        return await self._request("DELETE", f"/api/internal/users/{user_id}/cart")

    # ---- Customer Wishlist Operations ----
    async def get_wishlist(self, user_id: int) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/users/{user_id}/wishlist")

    async def add_to_wishlist(self, user_id: int, product_id: int) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/wishlist/items",
            json_body={"productId": product_id},
        )

    async def remove_from_wishlist(self, user_id: int, product_id: int) -> Dict[str, Any]:
        return await self._request("DELETE", f"/api/internal/users/{user_id}/wishlist/items/{product_id}")

    async def clear_wishlist(self, user_id: int) -> Dict[str, Any]:
        return await self._request("DELETE", f"/api/internal/users/{user_id}/wishlist")

    async def move_wishlist_to_cart(self, user_id: int, product_id: int, quantity: int = 1) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/wishlist/items/{product_id}/move-to-cart",
            json_body={"quantity": quantity},
        )

    async def copy_wishlist_to_cart(self, user_id: int, product_id: int, quantity: int = 1) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/wishlist/items/{product_id}/copy-to-cart",
            json_body={"quantity": quantity},
        )

    async def copy_cart_to_wishlist(
        self, user_id: int, product_ids: Optional[List[int]] = None, copy_all: bool = False
    ) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/cart/copy-to-wishlist",
            json_body={"productIds": product_ids, "all": copy_all},
        )

    async def move_cart_to_wishlist(
        self, user_id: int, product_ids: Optional[List[int]] = None, move_all: bool = False
    ) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/cart/move-to-wishlist",
            json_body={"productIds": product_ids, "all": move_all},
        )

    async def move_wishlist_items_to_cart(
        self, user_id: int, product_ids: Optional[List[int]] = None, move_all: bool = False, quantity: int = 1
    ) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/wishlist/move-to-cart-composite",
            json_body={"productIds": product_ids, "all": move_all, "quantity": quantity},
        )

    async def remove_wishlist_items(
        self, user_id: int, product_ids: Optional[List[int]] = None, remove_all: bool = False
    ) -> Dict[str, Any]:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/wishlist/remove-composite",
            json_body={"productIds": product_ids, "all": remove_all},
        )

    async def reorder_from_past_order(self, user_id: int, order_no: str) -> Dict[str, Any]:
        return await self._request("POST", f"/api/internal/users/{user_id}/orders/{order_no}/reorder")

    async def get_ai_context(self, user_id: int) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/users/{user_id}/ai-context")

    async def save_ai_context(self, user_id: int, state: Dict[str, Any]) -> Dict[str, Any]:
        return await self._request("PUT", f"/api/internal/users/{user_id}/ai-context", json_body=state)

    async def validate_coupon(self, code: str, subtotal: float = 0.0) -> Dict[str, Any]:
        return await self._request(
            "POST",
            "/api/coupons/validate",
            internal=False,
            json_body={"code": code, "subtotal": subtotal},
        )

    async def get_orders(self, user_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/users/{user_id}/orders")

    async def get_payment_attempts(self, user_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/users/{user_id}/payment-attempts")

    async def get_order_detail(self, user_id: int, order_no: str) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/users/{user_id}/orders/{order_no}")

    async def get_customer_after_sales(self, user_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/users/{user_id}/after-sales")

    async def request_customer_after_sales(self, user_id: int, payload: Dict[str, Any]) -> Any:
        return await self._request(
            "POST",
            f"/api/internal/users/{user_id}/after-sales",
            json_body=payload,
        )

    # ---- Seller Operations ----
    async def get_seller_profile(self, seller_id: int) -> Dict[str, Any]:
        return await self._request("GET", f"/api/internal/sellers/{seller_id}/profile")

    async def get_seller_products(self, seller_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/sellers/{seller_id}/products")

    async def update_seller_stock(self, seller_id: int, product_id: int, new_stock: int) -> Dict[str, Any]:
        return await self._request(
            "PUT",
            f"/api/internal/sellers/{seller_id}/inventory/{product_id}",
            json_body={"stock": new_stock},
        )

    async def get_seller_orders(self, seller_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/sellers/{seller_id}/orders")

    async def get_seller_analytics(self, seller_id: int, period: str = "ALL_TIME") -> Dict[str, Any]:
        return await self._request(
            "GET",
            f"/api/internal/sellers/{seller_id}/analytics",
            params={"period": period},
        )

    async def get_seller_after_sales(self, seller_id: int) -> List[Dict[str, Any]]:
        return await self._request("GET", f"/api/internal/sellers/{seller_id}/after-sales")

    # ---- Admin Operations ----
    async def get_admin_analytics(self) -> Dict[str, Any]:
        return await self._request("GET", "/api/internal/admins/analytics")

    async def get_admin_after_sales(self) -> List[Dict[str, Any]]:
        return await self._request("GET", "/api/internal/admins/after-sales")

    async def get_admin_orders(self) -> List[Dict[str, Any]]:
        return await self._request("GET", "/api/internal/admins/orders")


backend_client = BackendClient()
