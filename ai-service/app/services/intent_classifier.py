import re


AFTER_SALES_TERMS = r"\b(refunds?|returns?|cancellations?|cancelled|canceled)\b"


class IntentClassifier:
    def classify(self, message: str, role: str) -> str:
        text = message.lower().strip()
        text = re.sub(r"\bkart\b", "cart", text)

        if role == "ADMIN":
            if re.search(AFTER_SALES_TERMS, text):
                return "ADMIN_AFTER_SALES"
            if re.search(r"\b(user|users|customer|customers|accounts?)\b", text) and re.search(
                r"\b(list|show|how many|count|details?|registered|total)\b", text
            ):
                return "ADMIN_USERS"
            if re.search(r"\b(order|orders|delivered|processing|shipped|failed payment)\b", text):
                return "ADMIN_ORDERS"
            if re.search(r"\b(sales|revenue|profit|stock|inventory|seller|product|refunds?)\b", text):
                return "ADMIN_ANALYTICS"

        if role == "SELLER" and re.search(AFTER_SALES_TERMS, text):
            return "SELLER_AFTER_SALES"

        if "policy" not in text and re.search(AFTER_SALES_TERMS, text) and re.search(
            r"\b(my|order|product|request|status|payment|refunds?|returns?|cancellations?|cancelled|canceled)\b", text
        ):
            return "AFTER_SALES_HISTORY"

        # 1. Customer Cart Operations - ADD has higher priority than VIEW
        if re.search(r"\b(add|put|buy|insert)\b.*\b(cart|basket)\b", text) or any(w in text for w in ["add to cart", "add it to my cart", "add to my cart", "put in cart", "buy this"]):
            return "CART_ADD"

        if re.search(r"\b(remove|delete|drop|clear|empty)\b.*\b(cart|item)\b", text) or any(w in text for w in ["remove from cart", "delete from cart", "remove item", "empty cart"]):
            return "CART_REMOVE"

        if re.search(r"\b(update|change|increase|decrease)\b.*\b(quantity|cart|item)\b", text):
            return "CART_UPDATE"

        if re.search(r"\b(cart|basket)\b", text) and re.search(
            r"\b(my|shopping|items?|products?|contents?|what|which|details?|in|show|view|list)\b",
            text,
        ):
            return "CART_VIEW"

        # 2. Customer Order Tracking & History
        if any(w in text for w in ["track order", "track my order", "where is my order", "order status", "delivery status", "has my order been shipped"]):
            return "ORDER_TRACKING"
        if re.search(r"\b(payments?|transactions?)\b", text) and re.search(
            r"\b(failed|failure|success|successful|succeed|paid|pending|status|history|orders?|products?|items?)\b",
            text,
        ):
            return "ORDER_PAYMENT"
        asks_order_and_delivery = (
            re.search(r"\b(ordered|bought|purchased)\b", text)
            and re.search(r"\b(delivered|received)\b", text)
            and (
                re.search(r"\b(and|also|as well)\b", text)
                or len(re.findall(r"\b(what|which)\b", text)) > 1
            )
        )
        if asks_order_and_delivery:
            return "ORDER_HISTORY"
        if re.search(r"\b(delivered|received)\b", text) and re.search(
            r"\b(orders?|products?|items?|packages?|purchases?|what|which)\b",
            text,
        ):
            return "ORDER_DELIVERED"
        if re.search(r"\b(track|status of|where is)\b.*(edk-|\d{4,}|order)", text):
            return "ORDER_TRACKING"
        if any(w in text for w in ["my orders", "past orders", "order history", "recent orders", "what did i buy", "previous orders"]):
            return "ORDER_HISTORY"
        if re.search(
            r"\b(ordered|bought|purchased)\b",
            text,
        ) and re.search(r"\b(my|what|which|products?|items?)\b", text):
            return "ORDER_HISTORY"
        if re.search(r"\b(?:products?|items?).{0,30}\b(?:i|we)\s+(?:have\s+)?orders?\b", text):
            return "ORDER_HISTORY"

        # 3. Seller Specific Intents
        if role in ["SELLER", "ADMIN"]:
            if any(w in text for w in ["revenue", "sales summary", "how much did i make", "sales performance", "highest revenue", "earnings"]):
                return "SELLER_ANALYTICS"
            if any(w in text for w in ["update stock", "change stock", "set stock", "restock"]):
                return "SELLER_INVENTORY_UPDATE"
            if re.search(r"\b(low|out of|running low|depleted)\s*(in\s*)?stock\b", text) or any(w in text for w in ["low stock", "out of stock", "stock alert"]):
                return "SELLER_INVENTORY"
            if re.search(r"\b(stock|inventory|units?|quantities)\b", text) or re.search(
                r"\b(how many|number of|count|list|show|what are|which are)\b.{0,40}\b(products?|items?|skus?)\b",
                text,
            ):
                return "SELLER_INVENTORY"
            if any(w in text for w in ["seller profile", "my business details", "my store profile"]):
                return "SELLER_PROFILE"
            if any(w in text for w in ["seller orders", "pending orders", "orders received", "who bought my product"]):
                return "SELLER_ORDER_MANAGEMENT"
            if any(w in text for w in ["my products", "list my products", "active products", "add product", "create product"]):
                return "SELLER_PRODUCT_MANAGEMENT"

        # 4. Product Discovery & Comparison
        if any(w in text for w in ["compare", "difference between", "which is better"]):
            return "PRODUCT_COMPARISON"
        if any(w in text for w in ["specifications", "specs", "features of", "details of", "tell me about"]):
            return "PRODUCT_DETAILS"
        if any(w in text for w in ["return policy", "shipping policy", "refund policy", "customer care", "help center", "how to buy"]):
            return "GENERAL_EDKART_FAQ"
        if any(w in text for w in ["find", "show", "search", "recommend", "laptop", "phone", "mouse", "watch", "tv", "audio", "under", "budget", "price"]):
            return "PRODUCT_SEARCH"

        return "GENERAL_EDKART_FAQ"

intent_classifier = IntentClassifier()
