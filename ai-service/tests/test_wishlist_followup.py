from app.services.confirmation_guard import (
    PendingAction,
    confirmation_guard,
    resolve_followup_product_ids,
)
from app.services.intent_classifier import intent_classifier
from app.prompts.system_prompts import build_system_prompt


def test_cart_copy_move_and_remove_intents():
    assert intent_classifier.classify("Add the items in my wishlist from my cart", user_role="USER") == "CART_COPY_TO_WISHLIST"
    assert intent_classifier.classify("copy my cart to wishlist", user_role="USER") == "CART_COPY_TO_WISHLIST"
    assert intent_classifier.classify("save cart items to wishlist", user_role="USER") == "CART_COPY_TO_WISHLIST"
    assert intent_classifier.classify("move items from cart to wishlist", user_role="USER") == "CART_MOVE_TO_WISHLIST"
    assert intent_classifier.classify("remove the items in my wishlist", user_role="USER") == "WISHLIST_REMOVE"


def test_wishlist_followup_resolution_and_system_prompt_rules():
    action = PendingAction(
        action_type="WISHLIST_REMOVE",
        tool_name="customer_tools.remove_wishlist_items",
        summary="Remove 2 items from wishlist",
        payload={"product_ids": [101, 102]},
        required_phrase="remove both",
        extra_phrases={"remove both", "both", "all of them", "the first one", "first", "second"},
    )
    confirmation_guard.set_pending(7, "conv-1", action)
    pending = confirmation_guard.get_pending(7, "conv-1")
    assert pending is not None
    assert pending.matches_confirmation("Remove both")
    assert pending.matches_confirmation("all of them")
    assert pending.matches_confirmation("the first one")
    assert resolve_followup_product_ids("Remove both", [101, 102]) == [101, 102]
    assert resolve_followup_product_ids("All of them", [101, 102]) == [101, 102]
    assert resolve_followup_product_ids("The first one", [101, 102]) == [101]
    assert resolve_followup_product_ids("Do it", [101, 102]) == [101, 102]
    confirmation_guard.clear_pending(7, "conv-1")

    prompt = build_system_prompt("USER", "CART_ASSISTANCE")
    assert "NEVER claim \"I don't have access to your wishlist/cart records\"" in prompt
    assert "add the items in my wishlist from my cart" in prompt
