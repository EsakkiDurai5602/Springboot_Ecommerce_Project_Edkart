from typing import Any, Dict
from app.services.backend_client import backend_client


class AdminTools:
    async def get_platform_analytics(self) -> Dict[str, Any]:
        try:
            return {"status": "SUCCESS", "analytics": await backend_client.get_admin_analytics()}
        except Exception as e:
            return {"status": "ERROR", "message": f"Failed to retrieve platform analytics: {str(e)}"}

    async def get_after_sales(self) -> Dict[str, Any]:
        try:
            cases = await backend_client.get_admin_after_sales()
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except Exception as e:
            return {"status": "ERROR", "message": f"Failed to retrieve platform refunds: {str(e)}"}

    async def get_users(self) -> Dict[str, Any]:
        try:
            users = await backend_client.get_admin_users()
            return {"status": "SUCCESS", "users_count": len(users), "users": users}
        except Exception as e:
            return {"status": "ERROR", "message": f"Failed to retrieve account details: {str(e)}"}

    async def get_orders(self) -> Dict[str, Any]:
        try:
            orders = await backend_client.get_admin_orders()
            return {"status": "SUCCESS", "orders_count": len(orders), "orders": orders}
        except Exception as e:
            return {"status": "ERROR", "message": f"Failed to retrieve platform orders: {str(e)}"}


admin_tools = AdminTools()
