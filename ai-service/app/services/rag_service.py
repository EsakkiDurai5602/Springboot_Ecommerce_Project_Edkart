import re
import httpx
from typing import Dict, Any, List, Optional
from app.config.settings import settings
from app.core.security import AuthenticatedUser
from app.schemas.chat import ChatResponse
from app.services.guardrails import guardrail_service
from app.services.intent_classifier import intent_classifier
from app.services.conversation_manager import conversation_manager
from app.tools.customer_tools import customer_tools
from app.tools.seller_tools import seller_tools
from app.prompts.system_prompts import CUSTOMER_SYSTEM_PROMPT, SELLER_SYSTEM_PROMPT

class RAGService:
    def __init__(self):
        self.ollama_base = settings.OLLAMA_BASE_URL.rstrip("/")
        self.model = settings.OLLAMA_LLM_MODEL

    async def process_chat(self, user: AuthenticatedUser, message: str, conversation_id: Optional[str] = None) -> ChatResponse:
        # 1. Resolve or initialize conversation ID
        conv_id = conversation_manager.get_or_create(
            user_id=user.user_id,
            user_role=user.role,
            conversation_id=conversation_id,
            initial_title=message[:40] + ("..." if len(message) > 40 else "")
        )

        # 2. Guardrail & Prompt Injection Defense
        is_valid, violation_type, refusal_msg = guardrail_service.validate_message(message)
        if not is_valid:
            conversation_manager.add_message(conv_id, user.user_id, "user", message)
            conversation_manager.add_message(conv_id, user.user_id, "assistant", refusal_msg)
            return ChatResponse(
                conversation_id=conv_id,
                response=refusal_msg,
                intent=violation_type or "SECURITY_VIOLATION",
                user_role=user.role,
                suggested_queries=["Find gaming laptops under ₹1,00,000", "Show my cart items", "Track my recent order"]
            )

        # Record user message in history
        conversation_manager.add_message(conv_id, user.user_id, "user", message)

        # 3. Classify User Intent
        intent = intent_classifier.classify(message, user.role)
        tool_name = None
        tool_data = None
        grounded_context = ""
        suggested_queries = []

        # 4. Dispatch Authorized Tool Operations
        if user.role in ["SELLER", "ADMIN"] and intent.startswith("SELLER_"):
            if not user.seller_id:
                resp_text = "Your account is not registered with an active seller profile."
                conversation_manager.add_message(conv_id, user.user_id, "assistant", resp_text)
                return ChatResponse(conversation_id=conv_id, response=resp_text, intent=intent, user_role=user.role)

            if intent == "SELLER_ANALYTICS":
                tool_name = "get_my_sales_summary"
                tool_data = await seller_tools.get_my_sales_summary(user.seller_id)
                analytics = tool_data.get("analytics", {})
                grounded_context = (
                    f"Seller Analytics: Store: {analytics.get('businessName')}. "
                    f"Total Revenue: ₹{analytics.get('totalRevenue', 0):,.2f}. "
                    f"Orders Received: {analytics.get('totalOrders', 0)}. "
                    f"Units Sold: {analytics.get('totalUnitsSold', 0)}. "
                    f"Low Stock Items: {analytics.get('lowStockItemsCount', 0)}."
                )
                suggested_queries = ["Which of my products have low stock?", "Show my recent orders", "Update stock for a product"]

            elif intent in ["SELLER_INVENTORY", "SELLER_PRODUCT_MANAGEMENT"]:
                tool_name = "get_my_inventory"
                tool_data = await seller_tools.get_my_inventory(user.seller_id)
                grounded_context = (
                    f"Inventory Overview: Total catalog products: {tool_data.get('total_products', 0)}. "
                    f"Low stock count (<= 10 units): {tool_data.get('low_stock_count', 0)}. "
                    f"Out of stock count: {tool_data.get('out_of_stock_count', 0)}. "
                    f"Items: {[p.get('name') + ' (' + str(p.get('stock')) + ' units)' for p in tool_data.get('low_stock_items', [])]}"
                )
                suggested_queries = ["Show my sales summary", "Update product stock", "List my pending orders"]

            elif intent == "SELLER_INVENTORY_UPDATE":
                tool_name = "update_my_stock"
                # Extract stock number from query if present (e.g., 'to 25 units' or '25')
                stock_match = re.search(r"\b(\d+)\s*(units?|in stock|qty)?\b", message, re.IGNORECASE)
                new_stock = int(stock_match.group(1)) if stock_match else 25

                # Find seller's first product or match by name
                inv = await seller_tools.get_my_products(user.seller_id)
                prods = inv.get("products", [])
                target_prod = None
                for p in prods:
                    if p.get("name", "").lower() in message.lower():
                        target_prod = p
                        break
                if not target_prod and prods:
                    target_prod = prods[0]

                if target_prod:
                    tool_data = await seller_tools.update_my_stock(user.seller_id, target_prod["id"], new_stock)
                    grounded_context = f"Stock update result: {tool_data.get('message')}"
                else:
                    grounded_context = "No matching product found in your catalog to update."

            elif intent == "SELLER_ORDER_MANAGEMENT":
                tool_name = "get_my_orders"
                tool_data = await seller_tools.get_my_orders(user.seller_id)
                grounded_context = f"Seller Orders: Found {tool_data.get('orders_count', 0)} orders associated with your products."

            elif intent == "SELLER_PROFILE":
                tool_name = "get_my_seller_profile"
                tool_data = await seller_tools.get_my_seller_profile(user.seller_id)
                grounded_context = f"Seller Profile: {tool_data.get('profile', {})}"

        else:
            # Customer Intent Dispatch
            if intent == "CART_VIEW":
                tool_name = "get_my_cart"
                tool_data = await customer_tools.get_my_cart(user.user_id)
                grounded_context = self._format_cart_response(tool_data.get("cart", {}))
                suggested_queries = ["Track my order", "Recommend accessories", "Find phones under ₹50,000"]

            elif intent == "CART_ADD":
                tool_name = "add_item_to_my_cart"
                # Search for target product in catalog
                search_res = await customer_tools.search_public_products(message)
                prods = search_res.get("products", [])
                if prods:
                    target = prods[0]
                    # Extract quantity if specified (e.g. "add 2 units", "add two")
                    qty_match = re.search(r"\b([1-9]|two|three|four)\b", message, re.IGNORECASE)
                    qty_map = {"two": 2, "three": 3, "four": 4}
                    qty = 1
                    if qty_match:
                        raw = qty_match.group(1).lower()
                        qty = qty_map.get(raw, int(raw) if raw.isdigit() else 1)

                    tool_data = await customer_tools.add_item_to_my_cart(user.user_id, target["id"], qty)
                    grounded_context = f"Added '{target['name']}' to cart. {tool_data.get('message')}"
                else:
                    grounded_context = "Could not identify which product to add to cart from your query."
                suggested_queries = ["View my cart", "Checkout", "Show similar laptops"]

            elif intent == "ORDER_HISTORY":
                tool_name = "get_my_orders"
                tool_data = await customer_tools.get_my_orders(user.user_id)
                orders = tool_data.get("orders", [])
                grounded_context = f"Order History: You have placed {len(orders)} order(s). Recent orders: {[o.get('orderNo') + ' (' + str(o.get('status')) + ', ₹' + str(o.get('totalAmount')) + ')' for o in orders]}"
                suggested_queries = ["Track my latest order", "View my cart", "Explore flagship phones"]

            elif intent == "ORDER_TRACKING":
                tool_name = "track_my_order"
                # Extract order number pattern EDK-xxxx or UUID
                order_match = re.search(r"\b(EDK-[A-Z0-9]+|[0-9a-fA-F-]{8,})\b", message)
                if order_match:
                    order_no = order_match.group(1)
                    tool_data = await customer_tools.track_my_order(user.user_id, order_no)
                    grounded_context = f"Order Tracking for #{order_no}: Status is {tool_data.get('order_status')}, Total: ₹{tool_data.get('total_amount')}."
                else:
                    # Fallback to user's most recent order
                    orders = await customer_tools.get_my_orders(user.user_id)
                    order_list = orders.get("orders", [])
                    if order_list:
                        latest = order_list[0]
                        tool_data = await customer_tools.track_my_order(user.user_id, latest.get("orderNo"))
                        grounded_context = f"Tracking latest order #{latest.get('orderNo')}: Status is {latest.get('status')}, Total: ₹{latest.get('totalAmount')}."
                    else:
                        grounded_context = "No previous orders found to track in your account."

            elif intent in ["PRODUCT_SEARCH", "PRODUCT_DETAILS", "PRODUCT_COMPARISON"]:
                tool_name = "search_public_products"
                # Extract max budget filter if specified (e.g. "under 50,000", "under ₹60,000")
                budget_match = re.search(r"under\s*(?:₹|rs\.?|inr)?\s*([0-9,]+)", message, re.IGNORECASE)
                max_price = float(budget_match.group(1).replace(",", "")) if budget_match else None

                tool_data = await customer_tools.search_public_products(query=message, max_price=max_price)
                prods = tool_data.get("products", [])
                grounded_context = f"Retrieved Verified Products from Catalog: {[{'name': p['name'], 'price': '₹' + str(p['price']), 'stock': p['stock'], 'seller': p['seller'], 'category': p['category']} for p in prods]}"
                suggested_queries = ["Add the first one to my cart", "Compare the top two", "Check delivery time"]

        # 5. Synthesize Natural-Language Response via Ollama (or Safe Fallback)
        system_prompt = SELLER_SYSTEM_PROMPT if user.role in ["SELLER", "ADMIN"] else CUSTOMER_SYSTEM_PROMPT
        recent_history = conversation_manager.get_recent_history(conv_id, user.user_id, limit=4)
        
        if intent == "CART_VIEW":
            final_response = grounded_context
        else:
            final_response = await self._call_ollama_or_fallback(
                system_prompt=system_prompt,
                history=recent_history,
                user_message=message,
                grounded_context=grounded_context
            )

        # 6. Save Assistant Response in Conversation Memory
        conversation_manager.add_message(
            conv_id, user.user_id, "assistant", final_response, tool_executed=tool_name, data=tool_data
        )

        return ChatResponse(
            conversation_id=conv_id,
            response=final_response,
            intent=intent,
            user_role=user.role,
            tool_executed=tool_name,
            data=tool_data,
            suggested_queries=suggested_queries
        )

    @staticmethod
    def _format_cart_response(cart: Dict[str, Any]) -> str:
        items = cart.get("items") or []
        if not items:
            return "Your shopping cart is currently empty. Add products to your cart and I can help you review them."

        total_items = cart.get("totalItems", sum(item.get("quantity", 0) for item in items))
        lines = [
            f"Your cart contains {len(items)} product(s), {total_items} item(s) total:"
        ]
        for item in items:
            name = item.get("name") or "Unnamed product"
            quantity = item.get("quantity", 0)
            price = item.get("price", 0.0)
            item_total = item.get("itemTotal", price * quantity)
            line = f"- {name}: quantity {quantity} × ₹{price:,.2f} = ₹{item_total:,.2f}"
            if item.get("category"):
                line += f"; category: {item['category']}"
            if item.get("description"):
                line += f"; details: {item['description']}"
            if item.get("seller"):
                line += f"; seller: {item['seller']}"
            if item.get("stock") is not None:
                line += f"; {item['stock']} in stock"
            lines.append(line)

        lines.append(f"Subtotal: ₹{cart.get('subtotal', 0.0):,.2f}")
        return "\n".join(lines)

    async def _call_ollama_or_fallback(
        self,
        system_prompt: str,
        history: List[Dict[str, str]],
        user_message: str,
        grounded_context: str
    ) -> str:
        """
        Invokes local Ollama LLM with context.
        If Ollama is unreachable, returns a deterministic, accurate response generated from the grounded context.
        """
        prompt_with_context = (
            f"{system_prompt}\n\n"
            f"GROUNDED DATABASE CONTEXT & TOOL RESULTS:\n{grounded_context}\n\n"
            f"CUSTOMER / SELLER QUESTION: {user_message}\n\n"
            f"Provide a direct, helpful, and concise response:"
        )

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                payload = {
                    "model": self.model,
                    "prompt": prompt_with_context,
                    "stream": False,
                    "options": {
                        "temperature": 0.2
                    }
                }
                resp = await client.post(f"{self.ollama_base}/api/generate", json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    response_text = data.get("response", "").strip()
                    if response_text:
                        return response_text
        except Exception:
            # Fallback when Ollama is offline or model is downloading
            pass

        # High-integrity deterministic response based on grounded data
        if grounded_context:
            return f"{grounded_context}\n\nIs there anything specific you would like me to assist you with next?"
        return "I am EdKart's intelligent assistant. I am connected and ready to help you with products, your cart, and order tracking. What would you like to explore?"

rag_service = RAGService()
