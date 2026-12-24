from app.services.intent_classifier import IntentClassifier


def test_clear_wishlist_and_cart_intents():
    clf = IntentClassifier()
    assert clf.classify("Remove all the products in my wishlist and cart", "USER") == "CLEAR_WISHLIST_AND_CART"
    assert clf.classify("Empty my wishlist and cart", "USER") == "CLEAR_WISHLIST_AND_CART"
    assert clf.classify("clear cart and whislist", "USER") == "CLEAR_WISHLIST_AND_CART"
    assert clf.classify("delete everything from my cart and wishlist", "USER") == "CLEAR_WISHLIST_AND_CART"


def test_single_wishlist_and_cart_clear_unchanged():
    clf = IntentClassifier()
    assert clf.classify("empty my wishlist", "USER") == "WISHLIST_REMOVE"
    assert clf.classify("remove all items from my wishlist", "USER") == "WISHLIST_REMOVE"
    assert clf.classify("empty my cart", "USER") == "CART_REMOVE"
    assert clf.classify("remove all items from my cart", "USER") == "CART_REMOVE"
    assert clf.classify("move my wishlist to cart", "USER") == "WISHLIST_MOVE_TO_CART"
    assert clf.classify("copy my wishlist to cart", "USER") == "WISHLIST_COPY_TO_CART"
