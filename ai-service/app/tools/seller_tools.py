from typing import Dict, Any, List, Optional
from app.services.backend_client import backend_client

class SellerTools:
    async def get_my_seller_profile(self, seller_id: int) -> Dict[str, Any]:
        try:
            profile = await backend_client.get_seller_profile(seller_id)
            return {
                "status": "SUCCESS",
                "profile": profile
            }
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

    async def get_my_products(self, seller_id: int) -> Dict[str, Any]:
        try:
            products = await backend_client.get_seller_products(seller_id)
            return {
                "status": "SUCCESS",
                "products_count": len(products),
                "products": products
            }
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

    async def get_my_inventory(self, seller_id: int) -> Dict[str, Any]:
        try:
            products = await backend_client.get_seller_products(seller_id)
            low_stock = [p for p in products if p.get("stock", 0) <= 10]
            out_of_stock = [p for p in products if p.get("stock", 0) == 0]
            products_with_cost = [p for p in products if p.get("costPrice") is not None]
            return {
                "status": "SUCCESS",
                "total_products": len(products),
                "total_stock_units": sum(p.get("stock", 0) or 0 for p in products),
                "inventory_cost_value": sum(
                    (p.get("costPrice") or 0) * (p.get("stock") or 0)
                    for p in products_with_cost
                ) if len(products_with_cost) == len(products) else None,
                "products_missing_cost": len(products) - len(products_with_cost),
                "low_stock_count": len(low_stock),
                "out_of_stock_count": len(out_of_stock),
                "products": products,
                "low_stock_items": low_stock,
                "out_of_stock_items": out_of_stock
            }
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

    async def update_my_stock(self, seller_id: int, product_id: int, new_stock: int) -> Dict[str, Any]:
        try:
            updated = await backend_client.update_seller_stock(seller_id, product_id, new_stock)
            return {
                "status": "SUCCESS",
                "message": f"Successfully updated stock for '{updated.get('name')}' to {new_stock} units.",
                "product": updated
            }
        except Exception as e:
            return {"status": "ERROR", "message": f"Stock update failed: {str(e)}"}

    async def get_my_orders(self, seller_id: int) -> Dict[str, Any]:
        try:
            orders = await backend_client.get_seller_orders(seller_id)
            return {
                "status": "SUCCESS",
                "orders_count": len(orders),
                "orders": orders
            }
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

    async def get_my_sales_summary(self, seller_id: int, period: str = "ALL_TIME") -> Dict[str, Any]:
        try:
            analytics = await backend_client.get_seller_analytics(seller_id, period)
            return {
                "status": "SUCCESS",
                "analytics": analytics
            }
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

    async def get_my_after_sales(self, seller_id: int) -> Dict[str, Any]:
        try:
            cases = await backend_client.get_seller_after_sales(seller_id)
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except Exception as e:
            return {"status": "ERROR", "message": str(e)}

seller_tools = SellerTools()
