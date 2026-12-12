from typing import Dict, Any, List, Optional
from app.services.backend_client import backend_client
from app.rag.vector_store import vector_store
from app.rag.embeddings import embedding_service

class CustomerTools:
    async def get_my_cart(self, user_id: int) -> Dict[str, Any]:
        try:
            cart = await backend_client.get_cart(user_id)
            return {
                "status": "SUCCESS",
                "message": f"You have {cart.get('totalItems', 0)} item(s) in your cart with a total value of ₹{cart.get('subtotal', 0.0):,.2f}.",
                "cart": cart
            }
        except Exception as e:
            return {
                "status": "ERROR",
                "message": f"Failed to retrieve your cart: {str(e)}"
            }

    async def add_item_to_my_cart(self, user_id: int, product_id: int, quantity: int = 1) -> Dict[str, Any]:
        try:
            cart = await backend_client.add_to_cart(user_id, product_id, quantity)
            return {
                "status": "SUCCESS",
                "message": f"Successfully added {quantity} unit(s) of the product to your cart. Current cart total: ₹{cart.get('subtotal', 0.0):,.2f}.",
                "cart": cart
            }
        except Exception as e:
            return {
                "status": "ERROR",
                "message": f"Failed to add product to cart: {str(e)}"
            }

    async def update_my_cart_item(self, user_id: int, item_id: int, quantity: int) -> Dict[str, Any]:
        try:
            cart = await backend_client.update_cart_item(user_id, item_id, quantity)
            return {
                "status": "SUCCESS",
                "message": f"Updated cart item quantity to {quantity}. Current total: ₹{cart.get('subtotal', 0.0):,.2f}.",
                "cart": cart
            }
        except Exception as e:
            return {
                "status": "ERROR",
                "message": f"Failed to update cart item: {str(e)}"
            }

    async def remove_my_cart_item(self, user_id: int, item_id: int) -> Dict[str, Any]:
        try:
            cart = await backend_client.remove_cart_item(user_id, item_id)
            return {
                "status": "SUCCESS",
                "message": "Item removed from your cart.",
                "cart": cart
            }
        except Exception as e:
            return {
                "status": "ERROR",
                "message": f"Failed to remove item: {str(e)}"
            }

    async def get_my_orders(self, user_id: int) -> Dict[str, Any]:
        try:
            orders = await backend_client.get_orders(user_id)
            payment_attempts = await backend_client.get_payment_attempts(user_id)
            return {
                "status": "SUCCESS",
                "orders_count": len(orders),
                "orders": orders[:5],
                "payment_attempts": payment_attempts[:5],
            }
        except Exception as e:
            return {
                "status": "ERROR",
                "message": f"Failed to retrieve your orders: {str(e)}"
            }

    async def get_my_after_sales(self, user_id: int) -> Dict[str, Any]:
        try:
            cases = await backend_client.get_customer_after_sales(user_id)
            return {"status": "SUCCESS", "cases_count": len(cases), "cases": cases}
        except Exception as e:
            return {"status": "ERROR", "message": f"Failed to retrieve your returns and refunds: {str(e)}"}

    async def track_my_order(self, user_id: int, order_no: str) -> Dict[str, Any]:
        try:
            order = await backend_client.get_order_detail(user_id, order_no)
            return {
                "status": "SUCCESS",
                "order_number": order.get("orderNo"),
                "order_status": order.get("status"),
                "payment_status": order.get("paymentStatus"),
                "total_amount": order.get("totalAmount"),
                "created_at": order.get("createdAt")
            }
        except Exception:
            # Safe non-disclosing error response (fail-closed)
            return {
                "status": "NOT_FOUND",
                "message": f"Unable to find order details for #{order_no}. Please verify the order number in your order history."
            }

    async def search_public_products(self, query: str, category: Optional[str] = None, max_price: Optional[float] = None) -> Dict[str, Any]:
        results: List[Dict[str, Any]] = []
        try:
            emb = await embedding_service.get_embedding(query)
            results = vector_store.search_products(query_embedding=emb, limit=4, category=category, max_price=max_price)
        except Exception:
            results = []

        if not results:
            try:
                keyword = None if category else query
                live_products = await backend_client.search_public_catalog(
                    keyword=keyword,
                    category=category,
                    max_price=max_price,
                )
                if not live_products and keyword:
                    live_products = await backend_client.search_public_catalog(
                        keyword=None,
                        category=category,
                        max_price=max_price,
                    )
                results = live_products[:5]
            except Exception as e:
                return {
                    "status": "ERROR",
                    "message": f"Failed to search the product catalog: {str(e)}"
                }

        return {
            "status": "SUCCESS",
            "query": query,
            "results_count": len(results),
            "products": results
        }

customer_tools = CustomerTools()
