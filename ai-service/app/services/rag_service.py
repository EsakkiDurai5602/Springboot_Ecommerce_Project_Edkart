import re
from google import genai
from datetime import datetime
from typing import Dict, Any, List, Optional
from app.config.settings import settings
from app.core.security import AuthenticatedUser
from app.schemas.chat import ChatResponse
from app.services.guardrails import guardrail_service
from app.services.intent_classifier import intent_classifier
from app.services.conversation_manager import conversation_manager
from app.tools.customer_tools import customer_tools
from app.tools.seller_tools import seller_tools
from app.tools.admin_tools import admin_tools
from app.prompts.system_prompts import CUSTOMER_SYSTEM_PROMPT, SELLER_SYSTEM_PROMPT

class RAGService:
    def __init__(self):
        self.gemini_client = (
            genai.Client(api_key=settings.GEMINI_API_KEY)
            if settings.GEMINI_API_KEY.strip()
            else None
        )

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
        if user.role == "ADMIN" and intent.startswith("ADMIN_"):
            if intent == "ADMIN_ANALYTICS":
                tool_name = "get_platform_analytics"
                tool_data = await admin_tools.get_platform_analytics()
                grounded_context = self._format_admin_analytics(tool_data)
                suggested_queries = ["Show pending refunds", "List customer accounts", "Which sellers have the most stock?"]
            elif intent == "ADMIN_AFTER_SALES":
                tool_name = "get_platform_after_sales"
                tool_data = await admin_tools.get_after_sales()
                grounded_context = self._format_after_sales_cases(
                    tool_data.get("cases", []),
                    error=tool_data.get("message") if tool_data.get("status") != "SUCCESS" else None,
                    title="Marketplace returns, cancellations, and refunds",
                )
                suggested_queries = ["Show platform sales and profit", "List recent orders", "Show customer accounts"]
            elif intent == "ADMIN_USERS":
                tool_name = "get_platform_users"
                tool_data = await admin_tools.get_users()
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = tool_data.get("message", "I couldn't retrieve account details.")
                else:
                    users = tool_data.get("users", [])
                    grounded_context = f"There are {len(users)} registered account(s). " + "; ".join(
                        f"{account.get('fullName', 'Unnamed account')} ({account.get('role', 'UNKNOWN')}, "
                        f"{account.get('email', 'no email')}, phone {account.get('phone') or 'not provided'}, "
                        f"location {', '.join(part for part in [account.get('city'), account.get('state')] if part) or 'not provided'})"
                        for account in users[:20]
                    )
                suggested_queries = ["Show platform orders", "Show sales and gross profit"]
            elif intent == "ADMIN_ORDERS":
                tool_name = "get_platform_orders"
                tool_data = await admin_tools.get_orders()
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = tool_data.get("message", "I couldn't retrieve platform orders.")
                else:
                    grounded_context = self._format_order_history(
                        tool_data.get("orders", []),
                        title="Marketplace orders:",
                    )
                suggested_queries = ["Show pending refunds", "Summarize platform sales"]

        elif user.role in ["SELLER", "ADMIN"] and intent.startswith("SELLER_"):
            if not user.seller_id:
                resp_text = "Your account is not registered with an active seller profile."
                conversation_manager.add_message(conv_id, user.user_id, "assistant", resp_text)
                return ChatResponse(conversation_id=conv_id, response=resp_text, intent=intent, user_role=user.role)

            if intent == "SELLER_ANALYTICS":
                tool_name = "get_my_sales_summary"
                tool_data = await seller_tools.get_my_sales_summary(user.seller_id)
                analytics = tool_data.get("analytics", {})
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = f"I couldn't retrieve your sales summary: {tool_data.get('message', 'backend request failed')}"
                else:
                    grounded_context = (
                        f"Seller Analytics for {analytics.get('businessName', 'your store')}: "
                        f"Revenue ₹{analytics.get('totalRevenue', 0):,.2f}; "
                        f"{analytics.get('totalOrders', 0)} orders; "
                        f"{analytics.get('totalUnitsSold', 0)} units sold; "
                        f"{analytics.get('lowStockItemsCount', 0)} low-stock products; "
                        f"{analytics.get('totalStock', 0)} units currently in stock; "
                        f"inventory cost value {self._format_optional_currency(analytics.get('inventoryValue'))}; "
                        f"gross profit {self._format_optional_currency(analytics.get('grossProfit'))}."
                    )
                    top_products = analytics.get("topProducts") or []
                    if top_products:
                        grounded_context += "\nTop products: " + "; ".join(
                            f"{product.get('productName', 'Unnamed product')} "
                            f"({product.get('unitsSold', 0)} units, ₹{product.get('revenue', 0):,.2f})"
                            for product in top_products
                        )
                suggested_queries = ["Which of my products have low stock?", "Show my recent orders", "Update stock for a product"]

            elif intent == "SELLER_AFTER_SALES":
                tool_name = "get_my_after_sales"
                tool_data = await seller_tools.get_my_after_sales(user.seller_id)
                grounded_context = self._format_after_sales_cases(
                    tool_data.get("cases", []),
                    error=tool_data.get("message") if tool_data.get("status") != "SUCCESS" else None,
                    title="Your store's cancellation, return, and refund requests",
                )
                suggested_queries = ["Show my sales and gross profit", "List my current stock", "Show my orders"]

            elif intent in ["SELLER_INVENTORY", "SELLER_PRODUCT_MANAGEMENT"]:
                tool_name = "get_my_inventory"
                tool_data = await seller_tools.get_my_inventory(user.seller_id)
                grounded_context = self._format_seller_inventory(tool_data)
                suggested_queries = ["Show my sales summary", "Update product stock", "List my pending orders"]

            elif intent == "SELLER_INVENTORY_UPDATE":
                stock_match = re.search(
                    r"\b(?:to|at|stock\s+(?:to\s*)?|quantity\s+(?:to\s*)?|qty\s+(?:to\s*)?)(\d+)\b",
                    message,
                    re.IGNORECASE,
                )
                inv = await seller_tools.get_my_products(user.seller_id)
                prods = inv.get("products", [])
                target_prod = None
                product_id_match = re.search(r"\bproduct\s+(?:id\s*)?#?(\d+)\b", message, re.IGNORECASE)
                if product_id_match:
                    target_prod = next(
                        (p for p in prods if str(p.get("id")) == product_id_match.group(1)),
                        None,
                    )
                if not target_prod:
                    for p in prods:
                        if p.get("name") and p["name"].lower() in message.lower():
                            target_prod = p
                            break

                if inv.get("status") != "SUCCESS":
                    grounded_context = f"I couldn't retrieve your product catalog: {inv.get('message', 'backend request failed')}"
                elif not stock_match:
                    grounded_context = "Please specify the product name and its new stock quantity, for example: “Set Google Pixel stock to 25 units.”"
                elif not target_prod:
                    product_names = [p.get("name") for p in prods if p.get("name")]
                    available = ", ".join(product_names) if product_names else "no products"
                    grounded_context = f"Please specify which of your products to update. Your catalog includes: {available}."
                else:
                    tool_name = "update_my_stock"
                    new_stock = int(stock_match.group(1))
                    tool_data = await seller_tools.update_my_stock(user.seller_id, target_prod["id"], new_stock)
                    grounded_context = tool_data.get("message", "The stock update did not return a result.")

            elif intent == "SELLER_ORDER_MANAGEMENT":
                tool_name = "get_my_orders"
                tool_data = await seller_tools.get_my_orders(user.seller_id)
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = f"I couldn't retrieve your seller orders: {tool_data.get('message', 'backend request failed')}"
                else:
                    grounded_context = self._format_order_history(
                        tool_data.get("orders", []),
                        title="Orders associated with your products:",
                    )

            elif intent == "SELLER_PROFILE":
                tool_name = "get_my_seller_profile"
                tool_data = await seller_tools.get_my_seller_profile(user.seller_id)
                grounded_context = f"Seller Profile: {tool_data.get('profile', {})}"

        else:
            # Customer Intent Dispatch
            if intent == "CART_VIEW":
                tool_name = "get_my_cart"
                tool_data = await customer_tools.get_my_cart(user.user_id)
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = tool_data.get("message", "I couldn't retrieve your cart.")
                else:
                    grounded_context = self._format_cart_response(tool_data.get("cart", {}))
                suggested_queries = ["Track my order", "Recommend accessories", "Find phones under ₹50,000"]

            elif intent == "AFTER_SALES_HISTORY":
                tool_name = "get_my_after_sales"
                tool_data = await customer_tools.get_my_after_sales(user.user_id)
                grounded_context = self._format_after_sales_cases(
                    tool_data.get("cases", []),
                    error=tool_data.get("message") if tool_data.get("status") != "SUCCESS" else None,
                    title="Your returns, cancellations, and refunds",
                )
                suggested_queries = ["Track my latest order", "Show my order history", "What is the return policy?"]

            elif intent == "CART_ADD":
                search_res = await customer_tools.search_public_products(
                    query=message,
                    category=self._extract_product_category(message),
                    max_price=self._extract_max_price(message),
                )
                prods = search_res.get("products", [])
                target = self._resolve_cart_item(prods, message)
                if search_res.get("status") != "SUCCESS":
                    grounded_context = search_res.get("message", "I couldn't search the product catalog.")
                elif target:
                    quantity = self._extract_add_quantity(message)
                    tool_data = await customer_tools.add_item_to_my_cart(
                        user.user_id,
                        target["id"],
                        quantity,
                    )
                    if tool_data.get("status") == "SUCCESS":
                        tool_name = "add_item_to_my_cart"
                        grounded_context = (
                            f"Added {quantity} of '{target['name']}' to your cart.\n"
                            f"{self._format_cart_response(tool_data.get('cart', {}))}"
                        )
                    else:
                        grounded_context = tool_data.get("message", "The product could not be added to your cart.")
                elif not prods:
                    grounded_context = "I couldn't find an in-stock product matching that request. Please check the product name or search the catalog."
                else:
                    product_names = ", ".join(product.get("name", "Unnamed product") for product in prods)
                    grounded_context = f"I found several possible products. Please specify one: {product_names}."
                suggested_queries = ["View my cart", "Checkout", "Show similar laptops"]

            elif intent in ["CART_REMOVE", "CART_UPDATE"]:
                cart_data = await customer_tools.get_my_cart(user.user_id)
                cart = cart_data.get("cart", {})
                items = cart.get("items") or []
                target = self._resolve_cart_item(items, message)

                if cart_data.get("status") != "SUCCESS":
                    grounded_context = cart_data.get("message", "I couldn't retrieve your cart.")
                elif not items:
                    grounded_context = self._format_cart_response(cart)
                elif not target:
                    grounded_context = (
                        "Please specify which cart product you mean: "
                        + ", ".join(item.get("name", "Unnamed product") for item in items)
                        + "."
                    )
                elif intent == "CART_REMOVE":
                    tool_data = await customer_tools.remove_my_cart_item(user.user_id, target["id"])
                    if tool_data.get("status") == "SUCCESS":
                        tool_name = "remove_my_cart_item"
                        grounded_context = (
                            f"Removed '{target.get('name', 'the product')}' from your cart.\n"
                            f"{self._format_cart_response(tool_data.get('cart', {}))}"
                        )
                    else:
                        grounded_context = tool_data.get("message", "The product could not be removed from your cart.")
                else:
                    quantity = self._extract_update_quantity(message, target.get("quantity", 0))
                    if quantity is None:
                        grounded_context = (
                            f"Please specify the new quantity for '{target.get('name', 'this product')}', "
                            "or ask me to increase/decrease it by one."
                        )
                    else:
                        tool_data = await customer_tools.update_my_cart_item(
                            user.user_id,
                            target["id"],
                            quantity,
                        )
                        if tool_data.get("status") == "SUCCESS":
                            tool_name = "update_my_cart_item"
                            grounded_context = self._format_cart_response(tool_data.get("cart", {}))
                        else:
                            grounded_context = tool_data.get("message", "The cart quantity could not be updated.")
                suggested_queries = ["View my cart", "Proceed to checkout"]

            elif intent in ["ORDER_HISTORY", "ORDER_DELIVERED", "ORDER_PAYMENT"]:
                tool_name = "get_my_orders"
                tool_data = await customer_tools.get_my_orders(user.user_id)
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = f"I couldn't retrieve your order history: {tool_data.get('message', 'backend request failed')}"
                else:
                    grounded_context = self._format_order_history(
                        tool_data.get("orders", []),
                        delivered_only=intent == "ORDER_DELIVERED",
                        payment_only=intent == "ORDER_PAYMENT",
                        payment_attempts=tool_data.get("payment_attempts", []),
                    )
                suggested_queries = ["Track my latest order", "View my cart", "Explore flagship phones"]

            elif intent == "ORDER_TRACKING":
                tool_name = "track_my_order"
                # Extract order number pattern EDK-xxxx or UUID
                order_match = re.search(r"\b(EDK-[A-Z0-9]+|[0-9a-fA-F-]{8,})\b", message)
                if order_match:
                    order_no = order_match.group(1)
                    tool_data = await customer_tools.track_my_order(user.user_id, order_no)
                    if tool_data.get("status") == "SUCCESS":
                        grounded_context = f"Order #{order_no}: status {tool_data.get('order_status')}, total ₹{tool_data.get('total_amount')}."
                    else:
                        grounded_context = tool_data.get("message", f"I couldn't retrieve order #{order_no}.")
                else:
                    # Fallback to user's most recent order
                    orders = await customer_tools.get_my_orders(user.user_id)
                    order_list = orders.get("orders", [])
                    if order_list:
                        latest = order_list[0]
                        latest_order_no = latest.get("orderNo")
                        if latest_order_no:
                            tool_data = await customer_tools.track_my_order(user.user_id, latest_order_no)
                            if tool_data.get("status") == "SUCCESS":
                                grounded_context = f"Order #{latest_order_no}: status {tool_data.get('order_status')}, total ₹{tool_data.get('total_amount')}."
                            else:
                                grounded_context = tool_data.get("message", "I couldn't retrieve your latest order.")
                        else:
                            grounded_context = "I couldn't retrieve an order number from your recent order history."
                    else:
                        grounded_context = orders.get("message", "No previous orders found to track in your account.")

            elif intent in ["PRODUCT_SEARCH", "PRODUCT_DETAILS", "PRODUCT_COMPARISON"]:
                tool_name = "search_public_products"
                max_price = self._extract_max_price(message)
                category = self._extract_product_category(message)

                tool_data = await customer_tools.search_public_products(
                    query=message,
                    category=category,
                    max_price=max_price,
                )
                prods = tool_data.get("products", [])
                if tool_data.get("status") != "SUCCESS":
                    grounded_context = tool_data.get("message", "I couldn't search the product catalog.")
                else:
                    grounded_context = self._format_products_response(prods, category, max_price)
                suggested_queries = ["Add the first one to my cart", "Compare the top two", "Check delivery time"]

            elif intent == "GENERAL_EDKART_FAQ":
                grounded_context = (
                    "EdKart Store Policies & Shopping Info:\n"
                    "- Delivery: Free 2-day Express Insured Shipping on orders above ₹1,000 (₹99 under ₹1,000).\n"
                    "- Returns & Refunds: 30-day return & cancellation window; verified refunds tracked in My Orders.\n"
                    "- Payments: Razorpay Online (UPI up to ₹1,00,000; Cards/NetBanking up to ₹5,00,000 per order) & Cash on Delivery (COD).\n"
                    "- Active Promo Code: EDKART10 for 10% off eligible orders."
                )
                suggested_queries = ["Find flagship smartphones", "Show laptops under ₹2,50,000", "Track my recent order"]

        # 5. Synthesize Natural-Language Response via Gemini
        system_prompt = SELLER_SYSTEM_PROMPT if user.role in ["SELLER", "ADMIN"] else CUSTOMER_SYSTEM_PROMPT
        recent_history = conversation_manager.get_recent_history(conv_id, user.user_id, limit=6)

        direct_only_intents = {
            "CART_VIEW",
            "CART_ADD",
            "CART_REMOVE",
            "CART_UPDATE",
            "ORDER_HISTORY",
            "ORDER_DELIVERED",
            "ORDER_PAYMENT",
            "ORDER_TRACKING",
            "SELLER_INVENTORY",
            "SELLER_PRODUCT_MANAGEMENT",
            "SELLER_INVENTORY_UPDATE",
            "SELLER_ORDER_MANAGEMENT",
            "SELLER_ANALYTICS",
            "SELLER_AFTER_SALES",
            "AFTER_SALES_HISTORY",
            "ADMIN_ANALYTICS",
            "ADMIN_AFTER_SALES",
            "ADMIN_USERS",
            "ADMIN_ORDERS",
        }
        if intent in direct_only_intents or (self.gemini_client is None and intent in {"PRODUCT_SEARCH", "PRODUCT_DETAILS"}):
            final_response = grounded_context
        else:
            try:
                final_response = await self._call_gemini(
                    system_prompt=system_prompt,
                    history=recent_history,
                    user_message=message,
                    grounded_context=grounded_context
                )
            except Exception:
                if grounded_context:
                    final_response = grounded_context
                else:
                    raise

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

    @staticmethod
    def _format_optional_currency(amount: Optional[float]) -> str:
        if amount is None:
            return "not available until cost prices are recorded"
        return f"₹{amount:,.2f}"

    @classmethod
    def _format_admin_analytics(cls, result: Dict[str, Any]) -> str:
        if result.get("status") != "SUCCESS":
            return result.get("message", "I couldn't retrieve marketplace analytics.")
        analytics = result.get("analytics", {})
        profit = cls._format_optional_currency(analytics.get("grossProfit"))
        inventory_value = cls._format_optional_currency(analytics.get("inventoryValue"))
        lines = [
            "EdKart marketplace summary:",
            f"- Net sales revenue: ₹{analytics.get('salesRevenue', 0):,.2f}",
            f"- Completed refunds: ₹{analytics.get('completedRefunds', 0):,.2f}",
            f"- Gross profit: {profit}",
            f"- Orders: {analytics.get('totalOrders', 0)}; products: {analytics.get('totalProducts', 0)}",
            f"- Current stock: {analytics.get('totalStock', 0)} units; inventory cost value: {inventory_value}",
        ]
        sellers = analytics.get("sellers") or []
        if sellers:
            lines.append("Seller summary:")
            lines.extend(
                f"- {seller.get('businessName', 'Store')}: revenue "
                f"₹{seller.get('salesRevenue', 0):,.2f}, gross profit "
                f"{cls._format_optional_currency(seller.get('grossProfit'))}, "
                f"stock {seller.get('totalStock', 0)} units"
                for seller in sellers[:10]
            )
        return "\n".join(lines)

    @classmethod
    def _format_after_sales_cases(
        cls,
        cases: List[Dict[str, Any]],
        error: Optional[str] = None,
        title: str = "After-sales requests",
    ) -> str:
        if error:
            return f"I couldn't retrieve the requests: {error}"
        if not cases:
            return "There are no return, cancellation, or refund requests in this account."

        friendly_status = {
            "REQUESTED": "waiting for seller review",
            "APPROVED": "approved; next step is in progress",
            "RETURN_RECEIVED": "return received; refund is being prepared",
            "REFUND_PENDING": "refund is pending",
            "REFUNDED": "refund completed; customer acknowledgment is pending",
            "COMPLETED": "completed",
            "REJECTED": "not approved",
        }
        lines = [f"{title} ({len(cases)}):"]
        for case in cases[:10]:
            kind = "return" if case.get("caseType") == "RETURN" else "cancellation"
            items = ", ".join(
                f"{item.get('name', 'Product')} × {item.get('quantity', 0)}"
                for item in case.get("items", [])
            ) or "item details unavailable"
            status = str(case.get("status", "UNKNOWN")).upper()
            line = (
                f"- Order {case.get('orderNo', 'unknown')}: {kind} for {items}; "
                f"status: {friendly_status.get(status, status.lower().replace('_', ' '))}."
            )
            if case.get("sellerName"):
                line += f" Seller: {case['sellerName']}."
            refund = case.get("refund")
            if refund:
                amount = refund.get("amount", 0) or 0
                line += (
                    f" Refund: ₹{amount:,.2f} ({str(refund.get('status', 'unknown')).lower().replace('_', ' ')}, "
                    f"{refund.get('paymentMethod', 'payment method unavailable')})."
                )
                if refund.get("reference"):
                    line += f" Reference: {refund['reference']}."
                if refund.get("acknowledgedAt"):
                    line += " You acknowledged the refund."
            lines.append(line)
        if len(cases) > 10:
            lines.append(f"Showing the 10 most recent of {len(cases)} requests.")
        return "\n".join(lines)

    @staticmethod
    def _format_order_history(
        orders: List[Dict[str, Any]],
        delivered_only: bool = False,
        payment_only: bool = False,
        title: Optional[str] = None,
        payment_attempts: Optional[List[Dict[str, Any]]] = None,
    ) -> str:
        payment_attempts = payment_attempts or []
        selected_orders = [
            order for order in orders
            if not delivered_only or str(order.get("status", "")).upper() == "DELIVERED"
        ]
        visible_attempts = [
            attempt for attempt in payment_attempts
            if str(attempt.get("status", "")).upper() != "PAID" or not attempt.get("orderNo")
        ] if payment_only else []
        if not selected_orders and not visible_attempts:
            if delivered_only:
                return "I couldn't find a delivered order in your recent order history."
            if payment_only:
                return "I couldn't find any recent orders or payment attempts in your account."
            return "I couldn't find any orders in your account yet."

        heading = title or (
            "Payment status for your recent orders:"
            if payment_only
            else "Your delivered orders:"
            if delivered_only
            else "Your recent orders:"
        )
        lines = [heading]
        for order in selected_orders:
            order_no = order.get("orderNo") or "Order number unavailable"
            status = str(order.get("status") or "Status unavailable").upper()
            status_label = {
                "PROCESSING": "Processing",
                "SHIPPED": "On the way",
                "DELIVERED": "Delivered",
                "CANCELLED": "Cancelled",
            }.get(status, status.title())
            payment_status = str(order.get("paymentStatus") or "UNKNOWN").upper()
            payment_label = {
                "PAID": "Paid",
                "PENDING": "Pending",
                "FAILED": "Failed",
            }.get(payment_status, "Unavailable")
            total = order.get("totalAmount")
            items = order.get("orderItem") or order.get("orderItems") or order.get("items") or []
            item_descriptions = []
            for item in items:
                name = item.get("name") or "Unnamed product"
                quantity = item.get("quantity", 0)
                price = item.get("price")
                item_line = f"{name} × {quantity}"
                if price is not None:
                    item_line += f" (₹{price:,.2f} each)"
                item_descriptions.append(item_line)

            lines.append(f"- {', '.join(item_descriptions) or 'Items unavailable'}")
            details = [f"Order {order_no}", status_label, f"Payment: {payment_label}"]
            if total is not None:
                details.append(f"Total ₹{total:,.2f}")
            order_date = order.get("createdAt")
            if order_date:
                details.append(f"Placed {RAGService._format_order_date(order_date)}")
            lines.append("  " + " · ".join(details))

        for attempt in visible_attempts:
            status = str(attempt.get("status") or "UNKNOWN").upper()
            status_label = {
                "PENDING": "Payment not completed",
                "FAILED": "Payment failed",
            }.get(status, status.title())
            item_descriptions = [
                f"{item.get('name') or 'Unnamed product'} × {item.get('quantity', 0)}"
                for item in attempt.get("items") or []
            ]
            amount = attempt.get("amountInr")
            details = [status_label]
            if amount is not None:
                details.append(f"Amount ₹{amount:,.2f}")
            attempt_date = attempt.get("createdAt")
            if attempt_date:
                details.append(f"Started {RAGService._format_order_date(attempt_date)}")
            if attempt.get("failureDescription"):
                details.append(str(attempt["failureDescription"]))
            lines.append(f"- {', '.join(item_descriptions) or 'Products unavailable'}")
            lines.append("  " + " · ".join(details))

        return "\n".join(lines)

    @staticmethod
    def _format_order_date(value: Any) -> str:
        if isinstance(value, datetime):
            return f"{value.day} {value.strftime('%b %Y')}"
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            return f"{parsed.day} {parsed.strftime('%b %Y')}"
        except ValueError:
            return str(value)

    @staticmethod
    def _format_seller_inventory(inventory: Dict[str, Any]) -> str:
        if inventory.get("status") != "SUCCESS":
            return f"I couldn't retrieve your inventory: {inventory.get('message', 'backend request failed')}"

        products = inventory.get("products") or []
        if not products:
            return "No products were found in your seller inventory."

        total_stock = inventory.get(
            "total_stock_units",
            sum(product.get("stock", 0) or 0 for product in products),
        )
        lines = [
            f"Your catalog has {len(products)} product(s) and {total_stock} units in stock.",
            f"Low-stock products (10 units or fewer): {inventory.get('low_stock_count', 0)}; "
            f"out of stock: {inventory.get('out_of_stock_count', 0)}.",
            f"Inventory cost value: {RAGService._format_optional_currency(inventory.get('inventory_cost_value'))}; "
            f"products missing unit cost: {inventory.get('products_missing_cost', 0)}.",
            "Product stock:",
        ]
        for product in products:
            name = product.get("name") or "Unnamed product"
            stock = product.get("stock", 0) or 0
            status = product.get("status") or ("OUT_OF_STOCK" if stock == 0 else "ACTIVE")
            category = product.get("category")
            product_line = f"- {name}: {stock} unit(s); {status}"
            if category:
                product_line += f"; category: {category}"
            lines.append(product_line)
        return "\n".join(lines)

    @staticmethod
    def _format_products_response(
        products: List[Dict[str, Any]],
        category: Optional[str],
        max_price: Optional[float],
    ) -> str:
        if not products:
            criteria = []
            if category:
                criteria.append(category)
            if max_price is not None:
                criteria.append(f"priced under ₹{max_price:,.2f}")
            filter_description = " " + " ".join(criteria) if criteria else ""
            return f"No in-stock products{filter_description} matched your request."

        lines = [f"Found {len(products)} verified in-stock product(s):"]
        for product in products:
            name = product.get("name") or "Unnamed product"
            price = product.get("price", 0.0)
            stock = product.get("stock", 0)
            details = f"- {name}: ₹{price:,.2f}; {product.get('category', 'category unavailable')}; {stock} in stock"
            if product.get("seller"):
                details += f"; seller: {product['seller']}"
            if product.get("description"):
                details += f"; details: {product['description']}"
            lines.append(details)
        return "\n".join(lines)

    @staticmethod
    def _resolve_cart_item(items: List[Dict[str, Any]], message: str) -> Optional[Dict[str, Any]]:
        matches = [
            item for item in items
            if item.get("name") and item["name"].casefold() in message.casefold()
        ]
        if len(matches) == 1:
            return matches[0]
        if not matches and len(items) == 1:
            return items[0]
        return None

    @staticmethod
    def _extract_add_quantity(message: str) -> int:
        match = re.search(
            r"\b(?:add\s+|quantity\s+(?:of\s+)?|qty\s*(?:=|to|of)?\s*)([1-9]\d*)\b"
            r"|\b([1-9]\d*)\s+(?:units?|pieces?)\b",
            message,
            re.IGNORECASE,
        )
        if match:
            return int(next(group for group in match.groups() if group))
        word_match = re.search(r"\b(?:add\s+|quantity\s+(?:of\s+)?)(one|two|three|four)\b", message, re.IGNORECASE)
        if word_match:
            return {"one": 1, "two": 2, "three": 3, "four": 4}[word_match.group(1).lower()]
        return 1

    @staticmethod
    def _extract_update_quantity(message: str, current_quantity: int) -> Optional[int]:
        increase = re.search(r"\bincrease\b(?:\s+quantity)?(?:\s+by\s+([1-9]\d*))?", message, re.IGNORECASE)
        decrease = re.search(r"\bdecrease\b(?:\s+quantity)?(?:\s+by\s+([1-9]\d*))?", message, re.IGNORECASE)
        if increase:
            return current_quantity + int(increase.group(1) or 1)
        if decrease:
            return max(0, current_quantity - int(decrease.group(1) or 1))

        match = re.search(
            r"\b(?:quantity|qty)\s*(?:to|=|of)?\s*([0-9]+)\b"
            r"|\b(?:set|change|update)\b.*?\bto\s*([0-9]+)\b",
            message,
            re.IGNORECASE,
        )
        if not match:
            return None
        return int(next(group for group in match.groups() if group))

    @staticmethod
    def _extract_max_price(message: str) -> Optional[float]:
        match = re.search(
            r"\b(?:under|below|less than)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|lakh|lakhs)?\b",
            message,
            re.IGNORECASE,
        )
        if not match:
            return None

        amount = float(match.group(1).replace(",", ""))
        suffix = (match.group(2) or "").lower()
        if suffix in {"k", "thousand"}:
            amount *= 1_000
        elif suffix in {"lakh", "lakhs"}:
            amount *= 100_000
        return amount

    @staticmethod
    def _extract_product_category(message: str) -> Optional[str]:
        category_patterns = {
            "Laptops": r"\b(?:laptop|notebook)s?\b",
            "Smartphones": r"\b(?:smartphones?|mobiles?|phones?)\b",
            "Audio": r"\b(?:headphones?|earbuds?|earphones?|speakers?|audio)\b",
            "Gaming": r"\b(?:gaming|consoles?|playstation|xbox|ps5)\b",
            "Wearables": r"\b(?:watches|watch|wearables?)\b",
            "Accessories": r"\b(?:accessories|mice|mouse|keyboards?|chargers?)\b",
            "Electronics": r"\b(?:tvs?|televisions?)\b",
        }
        matches = [
            category
            for category, pattern in category_patterns.items()
            if re.search(pattern, message, re.IGNORECASE)
        ]
        return matches[0] if len(matches) == 1 else None

    async def _call_gemini(
        self,
        system_prompt: str,
        history: List[Dict[str, str]],
        user_message: str,
        grounded_context: str
    ) -> str:
        """
        Generates a response with Gemini using the configured API key.
        """
        if self.gemini_client is None:
            raise RuntimeError(
                "GEMINI_API_KEY is not configured. Set it in the AI service environment."
            )

        history_block = ""
        if history:
            formatted_turns = [
                f"{str(turn.get('role', 'user')).upper()}: {turn.get('content', '')}"
                for turn in history
                if turn.get("content")
            ]
            if formatted_turns:
                history_block = "RECENT CONVERSATION:\n" + "\n".join(formatted_turns) + "\n\n"

        prompt_with_context = (
            f"{history_block}"
            f"GROUNDED DATABASE CONTEXT & TOOL RESULTS:\n{grounded_context}\n\n"
            f"CUSTOMER / SELLER QUESTION: {user_message}\n\n"
            f"Provide a direct, helpful, and concise response:"
        )

        interactions_api = getattr(getattr(self.gemini_client, "aio", None), "interactions", None)
        if interactions_api is not None:
            try:
                interaction = await interactions_api.create(
                    model=settings.GEMINI_MODEL,
                    system_instruction=system_prompt,
                    input=prompt_with_context,
                    generation_config={"temperature": 0.2},
                )
                response_text = (getattr(interaction, "output_text", None) or "").strip()
                if response_text:
                    return response_text
            except Exception:
                # Fall back to standard generate_content when interactions endpoint is unsupported for the selected model
                models_api = getattr(getattr(self.gemini_client, "aio", None), "models", None)
                if models_api is None:
                    raise

        models_api = getattr(getattr(self.gemini_client, "aio", None), "models", None)
        if models_api is not None:
            generated = await models_api.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt_with_context,
                config={"system_instruction": system_prompt, "temperature": 0.25},
            )
            response_text = (getattr(generated, "text", None) or "").strip()
            if response_text:
                return response_text

        raise RuntimeError("Gemini returned an empty response.")

rag_service = RAGService()
