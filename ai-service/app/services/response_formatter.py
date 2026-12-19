from typing import Any, Dict, List


def normalize_product_card(p: Dict[str, Any]) -> Dict[str, Any]:
    """Shapes a product record into a compact, safe UI card payload."""
    images = p.get("images") or []
    first_img = p.get("imageUrl")
    if not first_img and isinstance(images, list) and images:
        first = images[0]
        if isinstance(first, dict):
            first_img = first.get("url") or first.get("publicId")
        elif isinstance(first, str):
            first_img = first

    return {
        "id": p.get("id"),
        "name": p.get("name"),
        "price": p.get("price"),
        "originalPrice": p.get("originalPrice"),
        "discountPercent": p.get("discountPercent") or 0.0,
        "brand": p.get("brand"),
        "subcategory": p.get("subcategory"),
        "specifications": p.get("specifications"),
        "category": p.get("category"),
        "seller": p.get("seller"),
        "stock": p.get("stock"),
        "status": p.get("status"),
        "rating": p.get("rating"),
        "numOfReviews": p.get("numOfReviews"),
        "description": p.get("description"),
        "imageUrl": first_img,
    }


def format_fallback_response(intent: str, tool_data: Dict[str, Any], notice: str = "") -> str:
    """
    Produces clean, readable Markdown from verified backend data if the LLM provider
    is temporarily unavailable, rate-limited, or unconfigured. Never dumps raw JSON.
    """
    prefix = f"*{notice}*\n\n" if notice else ""
    status = tool_data.get("status")

    if status in ("ERROR", "NOT_FOUND", "CONFIRMATION_REQUIRED"):
        return f"{prefix}{tool_data.get('message', 'Unable to retrieve that information right now.')}"

    if "products" in tool_data and intent in ("PRODUCT_RECOMMENDATION", "PRODUCT_DETAILS", "PRODUCT_COMPARISON", "SELLER_PRODUCTS", "DISCOUNT_DISCOVERY"):
        products: List[Dict[str, Any]] = tool_data.get("products") or []
        if not products:
            alternatives: List[Dict[str, Any]] = tool_data.get("alternatives") or []
            filter_note = tool_data.get("filter_note") or ""
            if alternatives:
                lines = [f"{prefix}**{filter_note or 'No exact budget match found'}**\n"]
                lines.append("Here are the closest options currently in EdKart's catalog:\n")
                for idx, p in enumerate(alternatives[:5], 1):
                    stock = int(p.get("stock") or 0)
                    avail = f"In Stock ({stock} units)" if stock > 0 else "Out of Stock"
                    lines.append(
                        f"{idx}. **{p.get('name')}**\n"
                        f"   - Price: ₹{float(p.get('price') or 0):,.2f}\n"
                        f"   - Category: {p.get('category', 'N/A')} | Rating: {p.get('rating', 0)}/5\n"
                        f"   - Availability: {avail}"
                    )
                return "\n".join(lines)

            cats = ", ".join(tool_data.get("available_categories") or []) or "Smartphones, Laptops, Audio, Wearables, Accessories, Gaming, Electronics"
            return (
                f"{prefix}**No matching products found**\n\n"
                f"I couldn't find an exact match in EdKart's live catalog for that request.\n\n"
                f"- **Available categories:** {cats}\n"
                f"- Try adjusting your budget or asking for one of the categories above."
            )
        lines = [f"{prefix}**Matching EdKart Products**\n"]
        for idx, p in enumerate(products[:5], 1):
            stock = int(p.get("stock") or 0)
            avail = f"In Stock ({stock} units)" if stock > 0 else "Out of Stock"
            lines.append(
                f"{idx}. **{p.get('name')}**\n"
                f"   - Price: ₹{float(p.get('price') or 0):,.2f}\n"
                f"   - Category: {p.get('category', 'N/A')} | Rating: {p.get('rating', 0)}/5\n"
                f"   - Availability: {avail}"
            )
            if p.get("description"):
                lines.append(f"   - Highlights: {str(p['description'])[:180]}")
        return "\n".join(lines)

    if tool_data.get("action") == "APPLY_COUPON":
        c = tool_data.get("coupon") or {}
        val = c.get("discountValue")
        dtype = c.get("discountType")
        label = f"₹{val} off" if dtype == "FIXED" else f"{val}% off"
        return f"{prefix}**Coupon Applied: `{tool_data.get('coupon_code')}`** ({label})\n\nYour cart and checkout totals have been updated."

    if tool_data.get("action") == "CHECKOUT_CHOICE_REQUIRED":
        selected_items = tool_data.get("selected_items") or []
        unselected_items = tool_data.get("unselected_items") or []
        lines = [f"{prefix}**Choose Which Cart Items to Checkout**\n"]
        if selected_items:
            lines.append(f"**Currently Selected ({len(selected_items)}):**")
            for item in selected_items:
                item_name = item.get("name") or item.get("productName") or "Product"
                lines.append(
                    f"- **{item_name}** × {item.get('quantity', 1)} — ₹{float(item.get('itemTotal') or item.get('price') or 0):,.2f}"
                )
        if unselected_items:
            lines.append(f"\n**Currently Unselected ({len(unselected_items)}):**")
            for item in unselected_items:
                item_name = item.get("name") or item.get("productName") or "Product"
                lines.append(
                    f"- **{item_name}** × {item.get('quantity', 1)} — ₹{float(item.get('itemTotal') or item.get('price') or 0):,.2f}"
                )
        lines.append(
            "\nWould you like to checkout **selected items only**, **unselected items only**, or **all items in your cart**? "
            "Reply with your choice and I will take you straight to `/checkout`."
        )
        return "\n".join(lines)

    if tool_data.get("action") == "REDIRECT_CHECKOUT":
        cart = tool_data.get("cart") or {}
        items = [it for it in (cart.get("items") or []) if it.get("selected") is not False]
        lines = [f"{prefix}**Redirecting to Payment & Checkout (`/checkout`)**\n"]
        for item in items:
            item_name = item.get("name") or item.get("productName") or "Product"
            lines.append(
                f"- **{item_name}** × {item.get('quantity', 1)} — ₹{float(item.get('itemTotal') or item.get('price') or 0):,.2f}"
            )
        lines.append(f"\n**Selected Subtotal:** ₹{float(cart.get('subtotal') or 0):,.2f}")
        lines.append("\nOpening `/checkout` with your selected item(s) ready for payment.")
        return "\n".join(lines)

    if tool_data.get("action") == "MOVED_TO_CART":
        wl = tool_data.get("wishlist") or {}
        cart = tool_data.get("cart") or {}
        moved = tool_data.get("movedProductIds") or []
        return (
            f"{prefix}**Moved {len(moved)} item(s) from Wishlist to Cart**\n\n"
            f"- **Remaining Wishlist Items:** {wl.get('totalItems', len(wl.get('items') or []))}\n"
            f"- **Cart Total Items:** {cart.get('totalItems', len(cart.get('items') or []))}\n"
            f"- **Cart Subtotal:** ₹{float(cart.get('subtotal') or 0):,.2f}"
        )

    if tool_data.get("action") == "COPIED_TO_CART":
        wl = tool_data.get("wishlist") or {}
        cart = tool_data.get("cart") or {}
        copied = tool_data.get("copiedProductIds") or []
        return (
            f"{prefix}**Copied {len(copied)} item(s) from Wishlist to Cart** *(kept in your wishlist)*\n\n"
            f"- **Wishlist Items:** {wl.get('totalItems', len(wl.get('items') or []))}\n"
            f"- **Cart Total Items:** {cart.get('totalItems', len(cart.get('items') or []))}\n"
            f"- **Cart Subtotal:** ₹{float(cart.get('subtotal') or 0):,.2f}"
        )

    if "wishlist" in tool_data and tool_data.get("action") != "REDIRECT_CHECKOUT":
        wl = tool_data.get("wishlist") or {}
        items = wl.get("items") or []
        if not items:
            return f"{prefix}**Your Saved Wishlist**\n\nYour wishlist is currently empty. Ask me to save any product to your wishlist!"
        lines = [f"{prefix}**Your Saved Wishlist ({len(items)})**\n"]
        for idx, item in enumerate(items, 1):
            stock = int(item.get("stock") or 0)
            avail = f"In Stock ({stock})" if stock > 0 else "Out of Stock"
            lines.append(
                f"{idx}. **{item.get('name')}** — ₹{float(item.get('price') or 0):,.2f} ({avail})"
            )
        lines.append("\nYou can ask me to **move**, **copy**, or **buy/checkout** any item from your wishlist!")
        return "\n".join(lines)

    if "cart" in tool_data:
        cart = tool_data["cart"] or {}
        items = cart.get("items") or []
        if not items:
            return f"{prefix}**Your Shopping Cart**\n\nYour cart is currently empty. Ask me for product recommendations anytime!"
        lines = [f"{prefix}**Your Shopping Cart Summary**\n"]
        for item in items:
            item_name = item.get("name") or item.get("productName") or "Product"
            lines.append(
                f"- **{item_name}** × {item.get('quantity')} — ₹{float(item.get('itemTotal') or 0):,.2f}"
            )
        lines.append(f"\n- **Total Items:** {cart.get('totalItems', 0)}")
        lines.append(f"- **Subtotal:** ₹{float(cart.get('subtotal') or 0):,.2f} *(5% GST applies at checkout; free shipping above ₹1,000)*")
        return "\n".join(lines)

    if "order" in tool_data:
        o = tool_data["order"] or {}
        lines = [
            f"{prefix}**Order #{o.get('orderNo')}**\n",
            f"- **Order Status:** {o.get('status')}",
            f"- **Payment Status:** {o.get('paymentStatus')} ({o.get('paymentMethod')})",
            f"- **Total Amount:** ₹{float(o.get('totalAmount') or 0):,.2f}",
        ]
        order_items = o.get("orderItem") or o.get("items") or []
        if order_items:
            item_summary = ", ".join(
                f"{it.get('name') or it.get('productName') or 'Item'} × {it.get('quantity', 1)}"
                for it in order_items
            )
            lines.append(f"- **Items:** {item_summary}")
        return "\n".join(lines)

    if "orders" in tool_data:
        orders = tool_data.get("orders") or []
        if not orders:
            return f"{prefix}You have no orders placed yet."
        lines = [f"{prefix}**Your Recent Orders**\n"]
        for o in orders[:5]:
            order_items = o.get("orderItem") or o.get("items") or []
            item_summary = ", ".join(
                f"{it.get('name') or it.get('productName') or 'Item'} × {it.get('quantity', 1)}"
                for it in order_items
            )
            item_part = f" | Items: {item_summary}" if item_summary else ""
            lines.append(
                f"- **#{o.get('orderNo')}** — {o.get('status')} | Payment: {o.get('paymentStatus')} ({o.get('paymentMethod', 'N/A')}) | ₹{float(o.get('totalAmount') or 0):,.2f}{item_part}"
            )
        return "\n".join(lines)

    if "cases" in tool_data:
        cases = tool_data.get("cases") or []
        if not cases:
            return f"{prefix}You have no open cancellation, return, or refund requests."
        lines = [f"{prefix}**Returns & Refunds**\n"]
        for c in cases[:5]:
            lines.append(
                f"- **Case #{c.get('id')}** (Order #{c.get('orderNo')}) — {c.get('caseType')} | Status: {c.get('status')}"
            )
        return "\n".join(lines)

    if "analytics" in tool_data:
        a = tool_data["analytics"] or {}
        if "totalRevenue" in a or "revenue" in a:
            rev = a.get("totalRevenue", a.get("revenue", 0.0))
            return (
                f"{prefix}**Analytics Summary**\n\n"
                f"- **Revenue:** ₹{float(rev or 0):,.2f}\n"
                f"- **Orders:** {a.get('totalOrders', a.get('ordersCount', 0))}\n"
                f"- **Low-Stock SKUs:** {a.get('lowStockCount', 0)}"
            )

    if "low_stock_items" in tool_data:
        items = tool_data.get("low_stock_items") or []
        lines = [
            f"{prefix}**Inventory Overview**",
            f"- Total Products: {tool_data.get('total_products', 0)}",
            f"- Total Units in Stock: {tool_data.get('total_stock_units', 0)}",
            f"- Low-Stock Alerts (<=10): {len(items)}",
        ]
        for item in items[:5]:
            lines.append(f"  - **{item.get('name')}**: {item.get('stock')} units remaining")
        return "\n".join(lines)

    if "profile" in tool_data:
        prof = tool_data["profile"] or {}
        return (
            f"{prefix}**Seller Store Profile**\n\n"
            f"- **Business Name:** {prof.get('businessName', 'N/A')}\n"
            f"- **Verification Status:** {prof.get('verificationStatus', 'N/A')}\n"
            f"- **Email:** {prof.get('businessEmail', 'N/A')}"
        )

    return (
        f"{prefix}I'm EdKart Assistant! I can help you find or compare products, manage your cart, "
        f"track orders, and answer checkout or return questions."
    )
