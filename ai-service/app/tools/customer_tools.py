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

    # ---- Wishlist Tools (MCP-first with Backend Fallback) ----
    async def get_my_wishlist(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_wishlist", {"userId": user_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            wishlist = await backend_client.get_wishlist(user_id)
            return {"status": "SUCCESS", "wishlist": wishlist}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def add_item_to_my_wishlist(
        self, user_id: int, product_id: int, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "add_to_wishlist",
                    {"userId": user_id, "productId": product_id},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            wishlist = await backend_client.add_to_wishlist(user_id, product_id)
            return {"status": "SUCCESS", "productId": product_id, "wishlist": wishlist}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def remove_item_from_my_wishlist(
        self, user_id: int, product_id: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "remove_from_wishlist",
                    {"userId": user_id, "productId": product_id, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            wishlist = await backend_client.remove_from_wishlist(user_id, product_id)
            return {"status": "SUCCESS", "productId": product_id, "wishlist": wishlist}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def clear_my_wishlist(
        self, user_id: int, confirmed: bool = True, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "clear_wishlist",
                    {"userId": user_id, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            wishlist = await backend_client.clear_wishlist(user_id)
            return {"status": "SUCCESS", "wishlist": wishlist}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def copy_cart_to_wishlist(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        copy_all: bool = False,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {"userId": user_id, "all": copy_all or not product_ids}
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("copy_cart_to_wishlist", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            return await backend_client.copy_cart_to_wishlist(user_id, product_ids or None, copy_all or not product_ids)
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def move_cart_to_wishlist(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        move_all: bool = False,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {"userId": user_id, "all": move_all or not product_ids}
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("move_cart_to_wishlist", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            return await backend_client.move_cart_to_wishlist(user_id, product_ids or None, move_all or not product_ids)
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def remove_wishlist_items(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        remove_all: bool = False,
        confirmed: bool = True,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {
                    "userId": user_id,
                    "all": remove_all or not product_ids,
                    "confirmed": confirmed,
                }
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("remove_wishlist_items", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            return await backend_client.remove_wishlist_items(
                user_id, product_ids or None, remove_all or not product_ids
            )
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def reorder_from_past_order(
        self, user_id: int, order_no: str, user_jwt: Optional[str] = None
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "reorder_from_past_order",
                    {"userId": user_id, "orderNo": order_no},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            return await backend_client.reorder_from_past_order(user_id, order_no)
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def move_wishlist_to_cart(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        move_all: bool = False,
        quantity: int = 1,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {"userId": user_id, "all": move_all, "quantity": quantity}
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("move_wishlist_to_cart", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            current = await backend_client.get_wishlist(user_id)
            items = current.get("items") or []
            targets = (
                [int(it.get("productId") or it.get("id")) for it in items if (it.get("productId") or it.get("id"))]
                if move_all
                else list(product_ids or [])
            )
            if not targets:
                return {"status": "NOT_FOUND", "message": "No matching wishlist items found to move to cart.", "wishlist": current}
            last_res: Dict[str, Any] = {}
            for pid in targets:
                last_res = await backend_client.move_wishlist_to_cart(user_id, int(pid), quantity)
            return {
                "status": "SUCCESS",
                "action": "MOVED_TO_CART",
                "movedProductIds": targets,
                "wishlist": last_res.get("wishlist") or await backend_client.get_wishlist(user_id),
                "cart": last_res.get("cart") or await backend_client.get_cart(user_id),
            }
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def copy_wishlist_to_cart(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        copy_all: bool = False,
        quantity: int = 1,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {"userId": user_id, "all": copy_all, "quantity": quantity}
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("copy_wishlist_to_cart", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            current = await backend_client.get_wishlist(user_id)
            items = current.get("items") or []
            targets = (
                [int(it.get("productId") or it.get("id")) for it in items if (it.get("productId") or it.get("id"))]
                if copy_all
                else list(product_ids or [])
            )
            if not targets:
                return {"status": "NOT_FOUND", "message": "No matching wishlist items found to copy to cart.", "wishlist": current}
            last_res: Dict[str, Any] = {}
            for pid in targets:
                last_res = await backend_client.copy_wishlist_to_cart(user_id, int(pid), quantity)
            return {
                "status": "SUCCESS",
                "action": "COPIED_TO_CART",
                "copiedProductIds": targets,
                "wishlist": last_res.get("wishlist") or await backend_client.get_wishlist(user_id),
                "cart": last_res.get("cart") or await backend_client.get_cart(user_id),
            }
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def checkout_wishlist_items(
        self,
        user_id: int,
        product_ids: Optional[list[int]] = None,
        checkout_all: bool = False,
        remove_from_wishlist: bool = False,
        quantity: int = 1,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args: Dict[str, Any] = {
                    "userId": user_id,
                    "all": checkout_all,
                    "removeFromWishlist": remove_from_wishlist,
                    "quantity": quantity,
                }
                if product_ids:
                    args["productIds"] = product_ids
                return await mcp_client.call_tool("checkout_wishlist_items", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            current = await backend_client.get_wishlist(user_id)
            items = current.get("items") or []
            targets = (
                [int(it.get("productId") or it.get("id")) for it in items if (it.get("productId") or it.get("id"))]
                if checkout_all
                else list(product_ids or [])
            )
            if not targets:
                return {"status": "NOT_FOUND", "message": "No matching wishlist items found for checkout.", "wishlist": current}
            latest_wishlist = current
            latest_cart = await backend_client.get_cart(user_id)
            target_set = {str(pid) for pid in targets}
            for pid in targets:
                res = (
                    await backend_client.move_wishlist_to_cart(user_id, int(pid), quantity)
                    if remove_from_wishlist
                    else await backend_client.copy_wishlist_to_cart(user_id, int(pid), quantity)
                )
                if res.get("wishlist"):
                    latest_wishlist = res["wishlist"]
                if res.get("cart"):
                    latest_cart = res["cart"]
            cart_items = latest_cart.get("items") or []
            cart_item_ids = [
                int(it["id"]) for it in cart_items if str(it.get("productId")) in target_set and it.get("id")
            ]
            await backend_client.select_all_cart(user_id, False)
            for cid in cart_item_ids:
                latest_cart = await backend_client.select_cart_item(user_id, cid, True)
            selected_cart = await backend_client.get_selected_cart(user_id)
            selected_items = [it for it in (selected_cart.get("items") or []) if it.get("selected") is not False]
            return {
                "status": "SUCCESS",
                "action": "REDIRECT_CHECKOUT",
                "redirectUrl": "/checkout",
                "source": "WISHLIST",
                "removeFromWishlist": remove_from_wishlist,
                "selectedItems": selected_items,
                "wishlist": latest_wishlist,
                "cart": latest_cart,
                "selectedCart": selected_cart,
            }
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

    async def report_seller(
        self,
        user_id: int,
        seller_id: int,
        reason_code: str = "OTHER",
        severity: str = "MEDIUM",
        description: str = "",
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "report_seller",
                    {
                        "userId": user_id,
                        "sellerId": seller_id,
                        "reasonCode": reason_code,
                        "severity": severity,
                        "description": description,
                    },
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Seller reporting service is currently unavailable."}


customer_tools = CustomerTools()
