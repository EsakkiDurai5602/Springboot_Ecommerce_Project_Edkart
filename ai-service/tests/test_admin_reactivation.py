import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.services.intent_classifier import IntentClassifier, parse_admin_moderation_status


def test_admin_user_reactivation_intents():
    clf = IntentClassifier()
    phrases = [
        "reactivate user #4",
        "reactive user 4",
        "re-activate customer #4",
        "unblock user #4",
        "unban user #4",
        "unsuspend user 4",
        "restore user #4",
        "activate user #4",
        "set user #4 to active",
        "remove the ban on user #4",
        "reactivate esakkidurai5600+user3@gmail.com",
    ]
    for phrase in phrases:
        assert clf.classify(phrase, user_role="ADMIN") == "ADMIN_MODERATE_USER", f"Failed intent for: {phrase}"
        assert parse_admin_moderation_status(phrase.lower()) == "ACTIVE", f"Failed status for: {phrase}"


def test_admin_seller_and_bulk_reactivation_intents():
    clf = IntentClassifier()
    for phrase in ["reactivate seller #2", "reactive seller 2", "unblock seller #2", "unsuspend seller #2", "set seller #2 active"]:
        assert clf.classify(phrase, user_role="ADMIN") == "ADMIN_MODERATE_SELLER", f"Failed seller intent for: {phrase}"
        assert parse_admin_moderation_status(phrase.lower()) == "ACTIVE", f"Failed seller status for: {phrase}"

    for phrase in ["reactivate all users", "unblock all users", "reactivate all sellers", "restore all sellers"]:
        assert clf.classify(phrase, user_role="ADMIN") == "ADMIN_BULK_MODERATE", f"Failed bulk intent for: {phrase}"
        assert parse_admin_moderation_status(phrase.lower()) == "ACTIVE", f"Failed bulk status for: {phrase}"


def test_admin_block_suspend_remove_unchanged():
    clf = IntentClassifier()
    assert clf.classify("block user #4", user_role="ADMIN") == "ADMIN_MODERATE_USER"
    assert parse_admin_moderation_status("block user #4") == "BLOCKED"
    assert parse_admin_moderation_status("ban seller #2") == "BLOCKED"
    assert parse_admin_moderation_status("suspend user #4") == "SUSPENDED"
    assert parse_admin_moderation_status("remove user #4") == "REMOVED"
