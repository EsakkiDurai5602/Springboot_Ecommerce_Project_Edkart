from typing import Any, Dict, Optional
from app.mcp_client.client import McpClientError, mcp_client
from app.services.backend_client import BackendClientError, backend_client


class CustomerTools:
    async def get_my_cart(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_cart", {"userId": user_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.get_cart(user_id)
            return {"status": "SUCCESS", "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_selected_cart(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_selected_cart_items", {"userId": user_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.get_selected_cart(user_id)
            return {"status": "SUCCESS", "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def select_cart_items(
        self,
        user_id: int,
        cart_item_ids: Optional[list[int]] = None,
        selected: bool = True,
        exclusive: bool = False,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {
                    "userId": user_id,
                    "selected": selected,
                    "exclusive": exclusive,
                }
                if cart_item_ids:
                    args["cartItemIds"] = cart_item_ids
                return await mcp_client.call_tool("select_cart_items", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            if exclusive:
                await backend_client.select_all_cart(user_id, False)
            if cart_item_ids:
                for item_id in cart_item_ids:
                    cart = await backend_client.select_cart_item(user_id, item_id, selected)
            else:
                cart = await backend_client.select_all_cart(user_id, selected)
            selected_cart = await backend_client.get_selected_cart(user_id)
            return {"status": "SUCCESS", "cart": cart, "selectedCart": selected_cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def add_item_to_my_cart(
        self, user_id: int, product_id: int, quantity: int = 1, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool(
                    "add_to_cart",
                    {"userId": user_id, "productId": product_id, "quantity": quantity},
                    user_jwt=user_jwt,
                )
                return {
                    "status": res.get("status", "SUCCESS"),
                    "added_quantity": res.get("addedQuantity", quantity),
                    "cart": res.get("cart"),
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.add_to_cart(user_id, product_id, quantity)
            return {"status": "SUCCESS", "added_quantity": quantity, "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def update_my_cart_item(
        self, user_id: int, item_id: int, quantity: int, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "update_cart_quantity",
                    {"userId": user_id, "cartItemId": item_id, "quantity": quantity},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.update_cart_item(user_id, item_id, quantity)
            return {"status": "SUCCESS", "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def remove_my_cart_item(
        self, user_id: int, item_id: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "remove_from_cart",
                    {"userId": user_id, "cartItemId": item_id, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.remove_cart_item(user_id, item_id)
            return {"status": "SUCCESS", "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def clear_my_cart(
        self, user_id: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "clear_cart",
                    {"userId": user_id, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cart = await backend_client.clear_cart(user_id)
            return {"status": "SUCCESS", "cart": cart}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def validate_coupon(
        self, code: str, subtotal: float = 0.0, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool(
                    "validate_coupon",
                    {"code": code, "subtotal": subtotal},
                    user_jwt=user_jwt,
                )
                return {"status": res.get("status", "SUCCESS"), "coupon": res.get("coupon")}
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            coupon = await backend_client.validate_coupon(code, subtotal)
            return {"status": "SUCCESS", "coupon": coupon}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def request_after_sales_case(
        self,
        user_id: int,
        order_no: str,
        case_type: str,
        items: list[Dict[str, int]],
        reason_code: str = "CUSTOMER_REQUEST",
        customer_note: Optional[str] = None,
        confirmed: bool = True,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {
                    "userId": user_id,
                    "orderNo": order_no,
                    "caseType": case_type,
                    "reasonCode": reason_code,
                    "items": items,
                    "confirmed": confirmed,
                }
                if customer_note:
                    args["customerNote"] = customer_note
                res = await mcp_client.call_tool("request_order_after_sales", args, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "cases_count": res.get("casesCount", 0),
                    "cases": res.get("cases") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            payload: Dict[str, Any] = {
                "orderNo": order_no,
                "caseType": case_type,
                "reasonCode": reason_code,
                "items": items,
            }
            if customer_note:
                payload["customerNote"] = customer_note
            cases = await backend_client.request_customer_after_sales(user_id, payload)
            return {
                "status": "SUCCESS",
                "cases_count": len(cases) if isinstance(cases, list) else 0,
                "cases": cases if isinstance(cases, list) else [],
            }
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_orders(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_user_orders", {"userId": user_id}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "orders_count": res.get("ordersCount", 0),
                    "orders": res.get("orders") or [],
                    "payment_attempts": res.get("paymentAttempts") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            orders = await backend_client.get_orders(user_id)
            payment_attempts = await backend_client.get_payment_attempts(user_id)
            return {
                "status": "SUCCESS",
                "orders_count": len(orders),
                "orders": orders[:10],
                "payment_attempts": payment_attempts[:10],
            }
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_my_after_sales(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_customer_after_sales", {"userId": user_id}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "cases_count": res.get("casesCount", 0),
                    "cases": res.get("cases") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cases = await backend_client.get_customer_after_sales(user_id)
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def track_my_order(self, user_id: int, order_no: str, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool(
                    "track_order",
                    {"userId": user_id, "orderNo": order_no},
                    user_jwt=user_jwt,
                )
                return {"status": res.get("status", "SUCCESS"), "order": res.get("order")}
            except McpClientError:
                return {
                    "status": "NOT_FOUND",
                    "message": f"Unable to find order #{order_no} on your account. Please verify the order number in My Orders.",
                }
        try:
            order = await backend_client.get_order_detail(user_id, order_no)
            return {"status": "SUCCESS", "order": order}
        except BackendClientError:
            return {
                "status": "NOT_FOUND",
                "message": f"Unable to find order #{order_no} on your account. Please verify the order number in My Orders.",
            }


customer_tools = CustomerTools()
