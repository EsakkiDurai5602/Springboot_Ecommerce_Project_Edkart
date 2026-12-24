from typing import Any, Dict, Optional
from app.mcp_client.client import McpClientError, mcp_client
from app.services.backend_client import BackendClientError, backend_client


class SellerTools:
    async def get_my_seller_profile(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_seller_profile", {"sellerId": seller_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            profile = await backend_client.get_seller_profile(seller_id)
            return {"status": "SUCCESS", "profile": profile}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_products(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_seller_products", {"sellerId": seller_id}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "products_count": res.get("productsCount", 0),
                    "products": res.get("products") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            products = await backend_client.get_seller_products(seller_id)
            return {"status": "SUCCESS", "products_count": len(products), "products": products}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_inventory(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        products_res = await self.get_my_products(seller_id, user_jwt=user_jwt)
        if products_res.get("status") != "SUCCESS":
            return products_res
        products = products_res.get("products") or []
        low_stock = [p for p in products if (p.get("stock") or 0) <= 10]
        out_of_stock = [p for p in products if (p.get("stock") or 0) == 0]
        products_with_cost = [p for p in products if p.get("costPrice") is not None]
        return {
            "status": "SUCCESS",
            "total_products": len(products),
            "total_stock_units": sum((p.get("stock") or 0) for p in products),
            "inventory_cost_value": sum(
                (p.get("costPrice") or 0) * (p.get("stock") or 0) for p in products_with_cost
            ) if len(products_with_cost) == len(products) else None,
            "products_missing_cost": len(products) - len(products_with_cost),
            "low_stock_count": len(low_stock),
            "out_of_stock_count": len(out_of_stock),
            "products": products,
            "low_stock_items": low_stock,
            "out_of_stock_items": out_of_stock,
        }

    async def update_my_stock(
        self, seller_id: int, product_id: int, new_stock: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "update_seller_stock",
                    {"sellerId": seller_id, "productId": product_id, "stock": new_stock, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            updated = await backend_client.update_seller_stock(seller_id, product_id, new_stock)
            return {"status": "SUCCESS", "product": updated}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_orders(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_seller_orders", {"sellerId": seller_id}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "orders_count": res.get("ordersCount", 0),
                    "orders": res.get("orders") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            orders = await backend_client.get_seller_orders(seller_id)
            return {"status": "SUCCESS", "orders_count": len(orders), "orders": orders}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_sales_summary(
        self, seller_id: int, period: str = "ALL_TIME", user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "get_seller_sales_summary",
                    {"sellerId": seller_id, "period": period},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            analytics = await backend_client.get_seller_analytics(seller_id, period)
            return {"status": "SUCCESS", "analytics": analytics}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_after_sales(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_seller_after_sales", {"sellerId": seller_id}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "cases_count": res.get("casesCount", 0),
                    "cases": res.get("cases") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cases = await backend_client.get_seller_after_sales(seller_id)
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_discounts(
        self, seller_id: int, status: Optional[str] = None, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {"sellerId": seller_id}
                if status:
                    args["status"] = status
                return await mcp_client.call_tool("get_seller_discounts", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Unable to load seller discounts right now."}

    async def batch_update_my_stock(
        self, seller_id: int, updates: list, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "batch_update_seller_stock",
                    {"sellerId": seller_id, "updates": updates, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Batch stock update service is currently unavailable."}

    async def create_my_products(
        self, seller_id: int, products: list, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "create_seller_product",
                    {"sellerId": seller_id, "products": products, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Product creation service is currently unavailable."}

    async def delete_my_products(
        self, seller_id: int, product_ids: list, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "delete_seller_product",
                    {"sellerId": seller_id, "productIds": product_ids, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Product deletion service is currently unavailable."}

    async def update_my_order_status(
        self, seller_id: int, order_no: str, status: str, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "update_seller_order_status",
                    {"sellerId": seller_id, "orderNo": order_no, "status": status, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Order status update service is currently unavailable."}

    async def decide_my_after_sales(
        self, seller_id: int, case_id: int, decision: str, note: str = "", confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "decide_seller_after_sales",
                    {"sellerId": seller_id, "caseId": case_id, "decision": decision, "note": note, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "After-sales decision service is currently unavailable."}

    async def receive_my_return(
        self, seller_id: int, case_id: int, note: str = "", confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "receive_seller_return",
                    {"sellerId": seller_id, "caseId": case_id, "note": note, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Return receive service is currently unavailable."}

    async def create_my_discount(
        self,
        seller_id: int,
        product_ids: list,
        name: str,
        discount_type: str,
        discount_value: float,
        start_date: str,
        end_date: str,
        active: bool = True,
        confirmed: bool = True,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "create_product_discount",
                    {
                        "sellerId": seller_id,
                        "productIds": product_ids,
                        "name": name,
                        "discountType": discount_type,
                        "discountValue": discount_value,
                        "startDate": start_date,
                        "endDate": end_date,
                        "active": active,
                        "confirmed": confirmed,
                    },
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Discount creation service is currently unavailable."}

    async def deactivate_my_discount(
        self, seller_id: int, discount_id: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "deactivate_product_discount",
                    {"sellerId": seller_id, "discountId": discount_id, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Discount deactivation service is currently unavailable."}

    async def report_customer(
        self,
        seller_id: int,
        target_user_id: int,
        reason_code: str = "OTHER",
        severity: str = "MEDIUM",
        description: str = "",
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "report_customer",
                    {
                        "sellerId": seller_id,
                        "targetUserId": target_user_id,
                        "reasonCode": reason_code,
                        "severity": severity,
                        "description": description,
                    },
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Customer reporting service is currently unavailable."}


seller_tools = SellerTools()
