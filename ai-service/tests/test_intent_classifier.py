import pytest
from app.services.intent_classifier import intent_classifier

def test_customer_intents():
    assert intent_classifier.classify("Add this laptop to my cart", "USER") == "CART_ADD"
    assert intent_classifier.classify("Show my cart items", "USER") == "CART_VIEW"
    assert intent_classifier.classify("Give details about the product in my kart", "USER") == "CART_VIEW"
    assert intent_classifier.classify("What are the products in my shopping cart?", "USER") == "CART_VIEW"
    assert intent_classifier.classify("In my shoppinh cart", "USER") == "CART_VIEW"
    assert intent_classifier.classify("Where is my order EDK-987654?", "USER") == "ORDER_TRACKING"
    assert intent_classifier.classify("Show my recent orders", "USER") == "ORDER_HISTORY"
    assert intent_classifier.classify(
        "What are the products I ordered and what products were delivered?",
        "USER",
    ) == "ORDER_HISTORY"
    assert intent_classifier.classify("What the products I orders", "USER") == "ORDER_HISTORY"
    assert intent_classifier.classify(
        "What are the products I ordered with successful and failed payment?",
        "USER",
    ) == "ORDER_PAYMENT"
    assert intent_classifier.classify("Find wireless noise cancelling headphones", "USER") == "PRODUCT_SEARCH"
    assert intent_classifier.classify("Compare Apple Watch and Galaxy Watch", "USER") == "PRODUCT_COMPARISON"
    assert intent_classifier.classify("What is the status of my refund?", "USER") == "AFTER_SALES_HISTORY"
    assert intent_classifier.classify("What is the return policy?", "USER") == "GENERAL_EDKART_FAQ"

def test_seller_intents():
    assert intent_classifier.classify("Show my revenue summary for this month", "SELLER") == "SELLER_ANALYTICS"
    assert intent_classifier.classify("Which products are low in stock?", "SELLER") == "SELLER_INVENTORY"
    assert intent_classifier.classify("How many products are in my store?", "SELLER") == "SELLER_INVENTORY"
    assert intent_classifier.classify("Show the stock count for my products", "SELLER") == "SELLER_INVENTORY"
    assert intent_classifier.classify("Update stock to 50 units", "SELLER") == "SELLER_INVENTORY_UPDATE"
    assert intent_classifier.classify("Show my seller orders", "SELLER") == "SELLER_ORDER_MANAGEMENT"
    assert intent_classifier.classify("View my seller profile", "SELLER") == "SELLER_PROFILE"
    assert intent_classifier.classify("Show the status of my return requests", "SELLER") == "SELLER_AFTER_SALES"

def test_admin_intents():
    assert intent_classifier.classify("Show total sales and gross profit", "ADMIN") == "ADMIN_ANALYTICS"
    assert intent_classifier.classify("List pending refunds", "ADMIN") == "ADMIN_AFTER_SALES"
    assert intent_classifier.classify("Show registered user accounts", "ADMIN") == "ADMIN_USERS"
    assert intent_classifier.classify("Show delivered orders", "ADMIN") == "ADMIN_ORDERS"
