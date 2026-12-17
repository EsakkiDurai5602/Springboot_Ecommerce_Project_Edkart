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


admin_tools = AdminTools()
