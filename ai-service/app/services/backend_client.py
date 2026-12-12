import httpx
from typing import Dict, Any, List, Optional
from app.config.settings import settings

class BackendClient:
    def __init__(self):
        self.base_url = settings.BACKEND_BASE_URL.rstrip("/")
        self.secret = settings.AI_SERVICE_SECRET

    def _headers(self) -> Dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-Internal-Token": self.secret
        }

    # =========================================================================
    # CUSTOMER OPERATIONS
    # =========================================================================

    async def get_customer_context(self, user_id: int) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/context",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_cart(self, user_id: int) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/cart",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def add_to_cart(self, user_id: int, product_id: int, quantity: int = 1) -> Dict[str, Any]:
        payload = {"productId": product_id, "quantity": quantity}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.base_url}/api/internal/users/{user_id}/cart/items",
                headers=self._headers(),
                json=payload
            )
            resp.raise_for_status()
            return resp.json()

    async def update_cart_item(self, user_id: int, item_id: int, quantity: int) -> Dict[str, Any]:
        payload = {"quantity": quantity}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.put(
                f"{self.base_url}/api/internal/users/{user_id}/cart/items/{item_id}",
                headers=self._headers(),
                json=payload
            )
            resp.raise_for_status()
            return resp.json()

    async def remove_cart_item(self, user_id: int, item_id: int) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(
                f"{self.base_url}/api/internal/users/{user_id}/cart/items/{item_id}",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_orders(self, user_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/orders",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_payment_attempts(self, user_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/payment-attempts",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_order_detail(self, user_id: int, order_no: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/orders/{order_no}",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_customer_after_sales(self, user_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/users/{user_id}/after-sales",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    # =========================================================================
    # SELLER OPERATIONS
    # =========================================================================

    async def get_seller_profile(self, seller_id: int) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/sellers/{seller_id}/profile",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_seller_products(self, seller_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/sellers/{seller_id}/products",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def update_seller_stock(self, seller_id: int, product_id: int, new_stock: int) -> Dict[str, Any]:
        payload = {"stock": new_stock}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.put(
                f"{self.base_url}/api/internal/sellers/{seller_id}/inventory/{productId}" if "productId" in locals() else f"{self.base_url}/api/internal/sellers/{seller_id}/inventory/{product_id}",
                headers=self._headers(),
                json=payload
            )
            resp.raise_for_status()
            return resp.json()

    async def get_seller_orders(self, seller_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/sellers/{seller_id}/orders",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_seller_analytics(self, seller_id: int, period: str = "ALL_TIME") -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/sellers/{seller_id}/analytics?period={period}",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_seller_after_sales(self, seller_id: int) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/sellers/{seller_id}/after-sales",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    # =========================================================================
    # ADMIN OPERATIONS
    # =========================================================================

    async def get_admin_analytics(self) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/admins/analytics",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_admin_after_sales(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/admins/after-sales",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_admin_orders(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/admins/orders",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def get_admin_users(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/admins/users",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    # =========================================================================
    # CATALOG EXPORT FOR RAG
    # =========================================================================

    async def get_catalog_for_rag(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/internal/catalog/export",
                headers=self._headers()
            )
            resp.raise_for_status()
            return resp.json()

    async def search_public_catalog(
        self,
        keyword: Optional[str] = None,
        category: Optional[str] = None,
        max_price: Optional[float] = None,
    ) -> List[Dict[str, Any]]:
        params: Dict[str, Any] = {"inStock": "true"}
        if category:
            params["category"] = category
        if max_price is not None:
            params["maxPrice"] = max_price
        if keyword:
            params["keyword"] = keyword
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.base_url}/api/products/search", params=params)
            resp.raise_for_status()
            return resp.json()

backend_client = BackendClient()
