from typing import Any, Dict, Optional
from app.mcp_client.client import McpClientError, mcp_client
from app.services.backend_client import BackendClientError, backend_client


class AdminTools:
    async def get_platform_analytics(self, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_admin_analytics", {}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            return {"status": "SUCCESS", "analytics": await backend_client.get_admin_analytics()}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_after_sales(self, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_admin_after_sales", {}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "cases_count": res.get("casesCount", 0),
                    "cases": res.get("cases") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            cases = await backend_client.get_admin_after_sales()
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def get_orders(self, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                res = await mcp_client.call_tool("get_admin_orders", {}, user_jwt=user_jwt)
                return {
                    "status": res.get("status", "SUCCESS"),
                    "orders_count": res.get("ordersCount", 0),
                    "orders": res.get("orders") or [],
                }
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        try:
            orders = await backend_client.get_admin_orders()
            return {"status": "SUCCESS", "orders_count": len(orders), "orders": orders[:20]}
        except BackendClientError as e:
            return {"status": "ERROR", "message": e.user_message}

    async def list_users(self, q: Optional[str] = None, status: Optional[str] = None, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args = {k: v for k, v in {"q": q, "status": status}.items() if v}
                return await mcp_client.call_tool("list_admin_users", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Admin users service is currently unavailable."}

    async def get_user_details(self, user_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_admin_user_details", {"userId": user_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Admin user details service is currently unavailable."}

    async def update_user_status(self, user_id: int, status: str, reason: str = "", confirmed: bool = True, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "update_admin_user_status",
                    {"userId": user_id, "status": status, "reason": reason, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "User moderation service is currently unavailable."}

    async def list_sellers(self, q: Optional[str] = None, status: Optional[str] = None, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args = {k: v for k, v in {"q": q, "status": status}.items() if v}
                return await mcp_client.call_tool("list_admin_sellers", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Admin sellers service is currently unavailable."}

    async def get_seller_details(self, seller_id: int, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool("get_admin_seller_details", {"sellerId": seller_id}, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Admin seller details service is currently unavailable."}

    async def update_seller_status(self, seller_id: int, status: str, reason: str = "", confirmed: bool = True, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "update_admin_seller_status",
                    {"sellerId": seller_id, "status": status, "reason": reason, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Seller moderation service is currently unavailable."}

    async def list_reports(self, status: Optional[str] = None, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                args = {"status": status} if status else {}
                return await mcp_client.call_tool("list_admin_reports", args, user_jwt=user_jwt)
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Admin reports service is currently unavailable."}

    async def resolve_report(self, report_id: int, status: str, account_action: str = "NONE", admin_note: str = "", confirmed: bool = True, user_jwt: Optional[str] = None) -> Dict[str, Any]:
        if mcp_client.is_enabled():
            try:
                return await mcp_client.call_tool(
                    "resolve_admin_report",
                    {"reportId": report_id, "status": status, "accountAction": account_action, "adminNote": admin_note, "confirmed": confirmed},
                    user_jwt=user_jwt,
                )
            except McpClientError as e:
                return {"status": "ERROR", "message": e.user_message}
        return {"status": "ERROR", "message": "Report resolution service is currently unavailable."}


admin_tools = AdminTools()
