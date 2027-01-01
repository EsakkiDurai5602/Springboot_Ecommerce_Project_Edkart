import asyncio
import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from app.core.security import AuthenticatedUser
from app.prompts.system_prompts import build_system_prompt
from app.providers.base import (
    LLMAuthError,
    LLMProvider,
    LLMProviderError,
    LLMRateLimitError,
    LLMTimeoutError,
)
from app.providers.factory import get_llm_provider
from app.schemas.chat import ChatResponse
from app.services.context_manager import CATEGORY_KEYWORDS, ExtractedContext, context_manager
from app.services.backend_client import backend_client
from app.services.confirmation_guard import (
    PendingAction,
    confirmation_guard,
    evaluate_discount_risk,
    evaluate_stock_risk,
    resolve_followup_product_ids,
)
from app.services.conversation_manager import ConversationManager, conversation_manager
from app.services.guardrails import guardrail_service
from app.services.intent_classifier import intent_classifier, parse_admin_moderation_status
from app.services.response_formatter import format_fallback_response, normalize_product_card
from app.services.retrieval_service import ProductRetrievalService, retrieval_service
from app.tools.admin_tools import admin_tools
from app.tools.customer_tools import customer_tools
from app.tools.seller_tools import seller_tools

logger = logging.getLogger(__name__)


class ChatOrchestrationService:
    def __init__(
        self,
        provider: Optional[LLMProvider] = None,
        conv_manager: Optional[ConversationManager] = None,
        retriever: Optional[ProductRetrievalService] = None,
    ):
        self._provider = provider
        self.conv_manager = conv_manager or conversation_manager
        self.retriever = retriever or retrieval_service
        self._inflight: Dict[Tuple[int, Optional[str], str], asyncio.Task] = {}
        self._inflight_lock = asyncio.Lock()

    @property
    def provider(self) -> LLMProvider:
        if self._provider is None:
            self._provider = get_llm_provider()
        return self._provider

    def set_provider(self, provider: LLMProvider) -> None:
        self._provider = provider

    async def process_chat(
        self,
        user: AuthenticatedUser,
        message: str,
        conversation_id: Optional[str] = None,
    ) -> ChatResponse:
        # Deduplicate concurrent identical requests from double-clicks
        dedup_key = (user.user_id, conversation_id, " ".join((message or "").strip().lower().split()))
        async with self._inflight_lock:
            existing_task = self._inflight.get(dedup_key)
            if existing_task is not None and not existing_task.done():
                return await existing_task
            task = asyncio.create_task(self._process_chat_impl(user, message, conversation_id))
            self._inflight[dedup_key] = task

        try:
            return await task
        finally:
            async with self._inflight_lock:
                if self._inflight.get(dedup_key) is task:
                    self._inflight.pop(dedup_key, None)

    async def _process_chat_impl(
        self,
        user: AuthenticatedUser,
        message: str,
        conversation_id: Optional[str],
    ) -> ChatResponse:
        conv_id = self.conv_manager.get_or_create(
            user_id=user.user_id,
            user_role=user.role,
            conversation_id=conversation_id,
            initial_title=message.strip()[:50] or "EdKart Assistant Chat",
        )

        # 1. Guardrails (prompt injection / out-of-scope / password requests)
        is_valid, refusal_reason, refusal_msg = guardrail_service.validate_message(message)
        if not is_valid:
            self.conv_manager.add_message(conv_id, user.user_id, "user", message)
            self.conv_manager.add_message(conv_id, user.user_id, "assistant", refusal_msg or "", tool_executed=refusal_reason)
            return ChatResponse(
                conversation_id=conv_id,
                response=refusal_msg or "",
                intent=refusal_reason or "REFUSED",
                user_role=user.role,
                tool_executed=refusal_reason,
                suggested_queries=self._default_suggestions(user.role),
            )

        # 1.5 One-time confirmation gate for sensitive/destructive actions (Redis-backed fallback)
        pending = confirmation_guard.get_pending(user.user_id, conv_id)
        if pending is None:
            pending = await self._restore_pending_from_redis_safe(user.user_id)
            if pending is not None:
                confirmation_guard.set_pending(user.user_id, conv_id, pending)
        if pending is not None:
            if pending.matches_cancellation(message):
                confirmation_guard.clear_pending(user.user_id, conv_id)
                cancel_reply = f"Cancelled: **{pending.summary}** was **not** executed. No changes were made."
                self.conv_manager.add_message(conv_id, user.user_id, "user", message)
                self.conv_manager.add_message(conv_id, user.user_id, "assistant", cancel_reply, tool_executed="confirmation_cancelled")
                return ChatResponse(
                    conversation_id=conv_id,
                    response=cancel_reply,
                    intent="CONFIRMATION_CANCELLED",
                    user_role=user.role,
                    tool_executed="confirmation_cancelled",
                    suggested_queries=self._default_suggestions(user.role),
                )
            if pending.matches_confirmation(message):
                consumed = confirmation_guard.pop_pending(user.user_id, conv_id)
                if consumed is not None:
                    tool_executed, tool_data, ui_data, response_style, suggested = await self._execute_confirmed_action(
                        user=user,
                        action=consumed,
                        followup_message=message,
                    )
                    answer = await self._generate_response(
                        user=user,
                        message=f"Confirmed: {consumed.summary}",
                        intent=consumed.action_type,
                        response_style=response_style,
                        tool_data=tool_data,
                        history=self.conv_manager.get_recent_history(conv_id, user.user_id, limit=6),
                    )
                    self.conv_manager.add_message(conv_id, user.user_id, "user", message)
                    self.conv_manager.add_message(
                        conv_id, user.user_id, "assistant", answer, tool_executed=tool_executed, data=ui_data
                    )
                    return ChatResponse(
                        conversation_id=conv_id,
                        response=answer,
                        intent=consumed.action_type,
                        user_role=user.role,
                        tool_executed=tool_executed,
                        data=ui_data,
                        suggested_queries=suggested,
                    )
            else:
                # User moved on to a different request — expire the stale confirmation
                confirmation_guard.clear_pending(user.user_id, conv_id)

        # 2. Fetch history BEFORE appending current user message (prevents duplicate user turn!)
        history = self.conv_manager.get_recent_history(conv_id, user.user_id, limit=8)
        recent_products = self.conv_manager.get_recent_products(conv_id, user.user_id)

        # 3. Intent & entity extraction
        intent = intent_classifier.classify(
            message,
            user_role=user.role,
            has_seller_profile=(user.seller_id is not None),
            history=history,
        )
        ctx = context_manager.extract(message)

        # 4. Execute authorized tools / data retrieval
        tool_executed, tool_data, ui_data, response_style, suggested = await self._execute_domain_logic(
            user=user,
            message=message,
            intent=intent,
            ctx=ctx,
            recent_products=recent_products,
            conversation_id=conv_id,
        )

        # Short-circuit with exact deterministic confirmation prompt when sensitive action is queued
        if isinstance(tool_data, dict) and tool_data.get("status") == "CONFIRMATION_REQUIRED" and tool_data.get("prompt_markdown"):
            answer = str(tool_data["prompt_markdown"])
            self.conv_manager.add_message(conv_id, user.user_id, "user", message)
            self.conv_manager.add_message(
                conv_id,
                user.user_id,
                "assistant",
                answer,
                tool_executed=tool_executed,
                data={"confirmation_required": True, "action": "CONFIRMATION_REQUIRED"},
            )
            return ChatResponse(
                conversation_id=conv_id,
                response=answer,
                intent=intent,
                user_role=user.role,
                tool_executed=tool_executed,
                data={"confirmation_required": True, "action": "CONFIRMATION_REQUIRED"},
                suggested_queries=["okey", "cancel"],
            )

        # 5. Generate natural, structured response using configured LLMProvider
        answer = await self._generate_response(
            user=user,
            message=message,
            intent=intent,
            response_style=response_style,
            tool_data=tool_data,
            history=history,
        )

        # 6. Persist turn (compact ui_data to avoid SQLite bloat)
        self.conv_manager.add_message(conv_id, user.user_id, "user", message)
        self.conv_manager.add_message(
            conv_id,
            user.user_id,
            "assistant",
            answer,
            tool_executed=tool_executed,
            data=ui_data,
        )

        return ChatResponse(
            conversation_id=conv_id,
            response=answer,
            intent=intent,
            user_role=user.role,
            tool_executed=tool_executed,
            data=ui_data,
            suggested_queries=suggested,
        )

    async def _execute_domain_logic(
        self,
        *,
        user: AuthenticatedUser,
        message: str,
        intent: str,
        ctx: ExtractedContext,
        recent_products: List[Dict[str, Any]],
        conversation_id: Optional[str] = None,
    ) -> Tuple[Optional[str], Dict[str, Any], Optional[Dict[str, Any]], str, List[str]]:
        tool_executed: Optional[str] = None
        tool_data: Dict[str, Any] = {}
        ui_data: Optional[Dict[str, Any]] = None
        response_style = "GENERAL_CHAT"
        suggested = self._default_suggestions(user.role)

        # ---- ADMIN OPERATIONS ----
        if user.role == "ADMIN" and intent.startswith("ADMIN_"):
            response_style = "ADMIN_OPERATIONS"
            if intent == "ADMIN_USERS":
                tool_executed = "admin_tools.list_users"
                tool_data = await admin_tools.list_users(user_jwt=user.raw_token)
                ui_data = {"users": tool_data.get("users") or []} if tool_data.get("status") == "SUCCESS" else None
            elif intent == "ADMIN_SELLERS":
                tool_executed = "admin_tools.list_sellers"
                tool_data = await admin_tools.list_sellers(user_jwt=user.raw_token)
                ui_data = {"sellers": tool_data.get("sellers") or []} if tool_data.get("status") == "SUCCESS" else None
            elif intent == "ADMIN_REPORTS":
                tool_executed = "admin_tools.list_reports"
                lower_msg = message.lower()
                st_filter = None
                for st in ["SUBMITTED", "UNDER_REVIEW", "LEGITIMATE", "NOT_LEGITIMATE", "RESOLVED", "REJECTED", "ESCALATED"]:
                    if st.lower().replace("_", " ") in lower_msg or st.lower() in lower_msg:
                        st_filter = st
                        break
                tool_data = await admin_tools.list_reports(status=st_filter, user_jwt=user.raw_token)
                ui_data = {"reports": tool_data.get("reports") or []} if tool_data.get("status") == "SUCCESS" else None
            elif intent == "ADMIN_BULK_MODERATE":
                lower_msg = message.lower()
                is_sellers = "seller" in lower_msg
                target_label = "SELLERS" if is_sellers else "USERS"
                action_word = self._parse_admin_moderation_status(lower_msg)
                verb_map = {"ACTIVE": "reactivate", "REMOVED": "remove", "BLOCKED": "block", "SUSPENDED": "suspend"}
                phrase = f"{verb_map.get(action_word, 'suspend')} all {'sellers' if is_sellers else 'users'}"
                risk_text = (
                    f"This restores access for EVERY {target_label[:-1].lower()} account on EdKart."
                    if action_word == "ACTIVE"
                    else f"This affects EVERY {target_label[:-1].lower()} account on the entire EdKart platform. Double-check before confirming!"
                )
                pending_action = PendingAction(
                    action_type="ADMIN_BULK_MODERATE",
                    tool_name="admin_tools.bulk_moderate",
                    summary=f"Set ALL {target_label} status to {action_word}.",
                    payload={"target": target_label, "status": action_word, "reason": f"Admin bulk action ({action_word}) via EDZIA"},
                    required_phrase=phrase,
                    risk_reason=risk_text,
                )
                confirmation_guard.set_pending(user.user_id, conversation_id, pending_action)
                return (
                    "admin_tools.bulk_moderate",
                    {"status": "CONFIRMATION_REQUIRED", "prompt_markdown": confirmation_guard.format_prompt(pending_action)},
                    None,
                    response_style,
                    ["okey", phrase, "cancel"],
                )
            elif intent == "ADMIN_MODERATE_SELLER":
                lower_msg = message.lower()
                next_st = self._parse_admin_moderation_status(lower_msg)
                sid_val, lookup_err = await self._resolve_admin_seller_id(message, user.raw_token)
                if not sid_val:
                    tool_executed = "admin_tools.list_sellers"
                    tool_data = await admin_tools.list_sellers(user_jwt=user.raw_token)
                    if lookup_err:
                        tool_data["message"] = lookup_err
                else:
                    action_label = "reactivate" if next_st == "ACTIVE" else next_st.lower()
                    risk_reason = (
                        "Reactivating this seller immediately restores storefront access and makes their active products visible again."
                        if next_st == "ACTIVE"
                        else "Seller moderation immediately affects storefront access and product visibility."
                    )
                    phrase = f"{action_label} seller {sid_val}"
                    pending_action = PendingAction(
                        action_type="ADMIN_MODERATE_SELLER",
                        tool_name="admin_tools.update_seller_status",
                        summary=f"Change Seller #{sid_val} status to {next_st}.",
                        payload={"seller_id": sid_val, "status": next_st, "reason": f"Admin moderation ({next_st}) via EDZIA"},
                        required_phrase=phrase,
                        risk_reason=risk_reason,
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, pending_action)
                    return ("admin_tools.update_seller_status", {"status": "CONFIRMATION_REQUIRED", "prompt_markdown": confirmation_guard.format_prompt(pending_action)}, None, response_style, ["okey", phrase, "cancel"])
            elif intent == "ADMIN_MODERATE_USER":
                lower_msg = message.lower()
                next_st = self._parse_admin_moderation_status(lower_msg)
                uid_val, lookup_err = await self._resolve_admin_user_id(message, user.raw_token)
                if not uid_val:
                    tool_executed = "admin_tools.list_users"
                    tool_data = await admin_tools.list_users(user_jwt=user.raw_token)
                    if lookup_err:
                        tool_data["message"] = lookup_err
                else:
                    action_label = "reactivate" if next_st == "ACTIVE" else next_st.lower()
                    risk_reason = (
                        "Reactivating this user immediately restores login and shopping access."
                        if next_st == "ACTIVE"
                        else "User moderation immediately affects login and shopping access."
                    )
                    phrase = f"{action_label} user {uid_val}"
                    pending_action = PendingAction(
                        action_type="ADMIN_MODERATE_USER",
                        tool_name="admin_tools.update_user_status",
                        summary=f"Change User #{uid_val} status to {next_st}.",
                        payload={"user_id": uid_val, "status": next_st, "reason": f"Admin moderation ({next_st}) via EDZIA"},
                        required_phrase=phrase,
                        risk_reason=risk_reason,
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, pending_action)
                    return ("admin_tools.update_user_status", {"status": "CONFIRMATION_REQUIRED", "prompt_markdown": confirmation_guard.format_prompt(pending_action)}, None, response_style, ["okey", phrase, "cancel"])
            elif intent == "ADMIN_RESOLVE_REPORT":
                lower_msg = message.lower()
                rid_m = re.search(r"(?:report\s*#?|#)(\d+)", lower_msg)
                rep_st = "LEGITIMATE" if "legitimate" in lower_msg and "not legitimate" not in lower_msg else "NOT_LEGITIMATE" if "not legitimate" in lower_msg else "REJECTED" if any(w in lower_msg for w in ["reject", "dismiss"]) else "ESCALATED" if "escalate" in lower_msg else "RESOLVED"
                acct_act = (
                    self._parse_admin_moderation_status(lower_msg)
                    if any(w in lower_msg for w in ["reactivat", "reactive", "activat", "unblock", "unban", "unsuspend", "restore", "remove", "block", "ban", "suspend"])
                    else "NONE"
                )
                if not rid_m:
                    tool_executed = "admin_tools.list_reports"
                    tool_data = await admin_tools.list_reports(user_jwt=user.raw_token)
                else:
                    rid_val = int(rid_m.group(1))
                    pending_action = PendingAction(
                        action_type="ADMIN_RESOLVE_REPORT",
                        tool_name="admin_tools.resolve_report",
                        summary=f"Resolve Report #{rid_val} as {rep_st} (account action: {acct_act}).",
                        payload={"report_id": rid_val, "status": rep_st, "account_action": acct_act, "admin_note": f"Resolved via AI as {rep_st}"},
                        required_phrase=f"resolve report {rid_val}",
                        risk_reason="Resolving a report records an official moderation decision and audit entry.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, pending_action)
                    return ("admin_tools.resolve_report", {"status": "CONFIRMATION_REQUIRED", "prompt_markdown": confirmation_guard.format_prompt(pending_action)}, None, response_style, ["okey", "cancel"])
            elif intent == "ADMIN_ANALYTICS":
                tool_executed = "admin_tools.get_platform_analytics"
                tool_data = await admin_tools.get_platform_analytics(user_jwt=user.raw_token)
                if tool_data.get("status") == "SUCCESS":
                    ui_data = {"analytics": tool_data.get("analytics")}
            elif intent == "ADMIN_AFTER_SALES":
                tool_executed = "admin_tools.get_after_sales"
                tool_data = await admin_tools.get_after_sales(user_jwt=user.raw_token)
            elif intent == "ADMIN_ORDERS":
                tool_executed = "admin_tools.get_orders"
                tool_data = await admin_tools.get_orders(user_jwt=user.raw_token)
            suggested = ["Show all users", "Show all sellers", "Show pending reports"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- SELLER OPERATIONS ----
        if intent.startswith("SELLER_"):
            response_style = "SELLER_OPERATIONS"
            if not user.seller_id:
                tool_data = {"status": "ERROR", "message": "Your account does not have an active seller store profile."}
                return "seller_profile_check", tool_data, None, response_style, suggested

            sid = user.seller_id
            if intent == "SELLER_REPORT_CUSTOMER":
                tool_executed = "seller_tools.report_customer"
                lower_msg = message.lower()
                uid_m = re.search(r"(?:user|customer|buyer)\s*#?(\d+)", lower_msg)
                reason = (
                    "THREATENING_BEHAVIOR" if any(w in lower_msg for w in ["threat", "abus", "harass"]) else
                    "DAMAGED_RETURN" if any(w in lower_msg for w in ["damag", "broken return"]) else
                    "INCORRECT_PAYMENT" if any(w in lower_msg for w in ["payment", "scam", "fraud"]) else
                    "FAKE_ORDER" if "fake" in lower_msg else
                    "OTHER"
                )
                if not uid_m:
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please specify the customer ID and reason (e.g., 'report customer #12 for damaged return').",
                    }
                else:
                    tool_data = await seller_tools.report_customer(
                        seller_id=sid,
                        target_user_id=int(uid_m.group(1)),
                        reason_code=reason,
                        severity="HIGH" if reason in ("THREATENING_BEHAVIOR", "INCORRECT_PAYMENT", "DAMAGED_RETURN") else "MEDIUM",
                        description=message.strip(),
                        user_jwt=user.raw_token,
                    )
            elif intent == "SELLER_PROFILE":
                tool_executed = "seller_tools.get_my_seller_profile"
                tool_data = await seller_tools.get_my_seller_profile(sid, user_jwt=user.raw_token)
                if tool_data.get("status") == "SUCCESS":
                    ui_data = {"profile": tool_data.get("profile")}
            elif intent == "SELLER_DISCOUNTS":
                tool_executed = "seller_tools.get_my_discounts"
                tool_data = await seller_tools.get_my_discounts(sid, user_jwt=user.raw_token)
            elif intent == "SELLER_CREATE_DISCOUNT":
                tool_executed = "seller_tools.create_my_discount"
                from datetime import datetime, timedelta, timezone
                lower_msg = message.lower()
                pct_m = re.search(r"(\d+(?:\.\d+)?)\s*%", lower_msg)
                fixed_m = re.search(r"(?:₹|rs\.?|inr|flat)\s*(\d+(?:\.\d+)?)", lower_msg)
                days_m = re.search(r"for\s+(\d+)\s*days?", lower_msg)
                if not pct_m and not fixed_m:
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please specify the discount value (e.g., 'give 10% discount to all products' or 'give ₹500 off on product 1 for 7 days').",
                    }
                else:
                    discount_type = "PERCENTAGE" if pct_m else "FIXED"
                    discount_value = float(pct_m.group(1) if pct_m else fixed_m.group(1))
                    if discount_type == "PERCENTAGE" and (discount_value <= 0 or discount_value > 90):
                        tool_data = {"status": "ERROR", "message": "Percentage discount must be between 1% and 90%."}
                    else:
                        products_res = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                        seller_prods = products_res.get("products") or []
                        if not seller_prods:
                            tool_data = {"status": "ERROR", "message": "No products found in your store to apply the discount to."}
                        else:
                            if re.search(r"\ball\b", lower_msg):
                                target_ids = [int(p["id"]) for p in seller_prods]
                            else:
                                target_ids = []
                                for idx_m in re.finditer(r"product\s*#?(\d+)", lower_msg):
                                    idx_num = int(idx_m.group(1))
                                    if 1 <= idx_num <= len(seller_prods):
                                        target_ids.append(int(seller_prods[idx_num - 1]["id"]))
                                for p in seller_prods:
                                    if p.get("name", "").lower() in lower_msg:
                                        target_ids.append(int(p["id"]))
                                target_ids = list(dict.fromkeys(target_ids))

                            if not target_ids:
                                tool_data = {
                                    "status": "MISSING_FIELDS",
                                    "message": "Please specify which products should receive the discount (e.g., 'all products' or 'product 1').",
                                    "available_products": [{"number": i + 1, "id": p.get("id"), "name": p.get("name")} for i, p in enumerate(seller_prods)],
                                }
                            else:
                                duration_days = int(days_m.group(1)) if days_m else 30
                                start_dt = datetime.now(timezone.utc)
                                end_dt = start_dt + timedelta(days=max(1, min(365, duration_days)))
                                promo_label = f"{int(discount_value) if discount_value.is_integer() else discount_value}{'%' if discount_type == 'PERCENTAGE' else ' INR'} Store Discount"
                                disc_payload = {
                                    "seller_id": sid,
                                    "product_ids": target_ids,
                                    "name": promo_label,
                                    "discount_type": discount_type,
                                    "discount_value": discount_value,
                                    "start_date": start_dt.strftime("%Y-%m-%dT%H:%M:%S"),
                                    "end_date": end_dt.strftime("%Y-%m-%dT%H:%M:%S"),
                                    "active": True,
                                }
                                risk_reason = evaluate_discount_risk(
                                    discount_type,
                                    discount_value,
                                    len(target_ids),
                                    is_all=bool(re.search(r"\ball\b", lower_msg)),
                                )
                                if risk_reason:
                                    val_label = f"{discount_value:g}%" if discount_type == "PERCENTAGE" else f"₹{discount_value:,.0f}"
                                    action = PendingAction(
                                        action_type="SELLER_CREATE_DISCOUNT",
                                        tool_name="seller_tools.create_my_discount",
                                        summary=f"Apply {val_label} discount across {len(target_ids)} product(s) for {duration_days} day(s).",
                                        payload=disc_payload,
                                        required_phrase=f"apply {val_label} discount",
                                        risk_reason=risk_reason,
                                    )
                                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                                    tool_data = {
                                        "status": "CONFIRMATION_REQUIRED",
                                        "prompt_markdown": confirmation_guard.format_prompt(action),
                                    }
                                else:
                                    tool_data = await seller_tools.create_my_discount(
                                        **disc_payload,
                                        confirmed=True,
                                        user_jwt=user.raw_token,
                                    )
                                    if tool_data.get("status") == "SUCCESS":
                                        refreshed = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                                        ui_data = {
                                            "products": [normalize_product_card(p) for p in (refreshed.get("products") or [])[:10]],
                                            "discounts": tool_data.get("discounts") or [],
                                        }
            elif intent == "SELLER_DEACTIVATE_DISCOUNT":
                tool_executed = "seller_tools.deactivate_my_discount"
                disc_m = re.search(r"(?:discount\s*#?|#)(\d+)", message.lower())
                if not disc_m:
                    disc_res = await seller_tools.get_my_discounts(sid, user_jwt=user.raw_token)
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please specify the discount ID to deactivate (e.g., 'deactivate discount #5').",
                        "discounts": disc_res.get("discounts") or [],
                    }
                else:
                    disc_id = int(disc_m.group(1))
                    action = PendingAction(
                        action_type="SELLER_DEACTIVATE_DISCOUNT",
                        tool_name="seller_tools.deactivate_my_discount",
                        summary=f"Deactivate seller discount #{disc_id}.",
                        payload={"seller_id": sid, "discount_id": disc_id},
                        required_phrase=f"deactivate discount {disc_id}",
                        risk_reason="Customers will immediately stop receiving this discount.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "prompt_markdown": confirmation_guard.format_prompt(action),
                    }
            elif intent == "SELLER_PRODUCTS":
                tool_executed = "seller_tools.get_my_products"
                tool_data = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                if tool_data.get("status") == "SUCCESS":
                    cards = [normalize_product_card(p) for p in (tool_data.get("products") or [])[:6]]
                    ui_data = {"products": cards}
            elif intent == "SELLER_INVENTORY":
                tool_executed = "seller_tools.get_my_inventory"
                tool_data = await seller_tools.get_my_inventory(sid, user_jwt=user.raw_token)
                if tool_data.get("status") == "SUCCESS":
                    ui_data = {"low_stock_items": tool_data.get("low_stock_items", [])[:10]}
            elif intent == "SELLER_STOCK_UPDATE":
                tool_executed = "seller_tools.batch_update_my_stock"
                products_res = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                seller_prods = products_res.get("products") or []
                lower_msg = message.lower()

                updates = []
                # 1) Match batch index patterns like "product 1 stock to 18 and product 2 to 15"
                for idx_m in re.finditer(r"product\s*#?(\d+)\s*(?:stock\s*)?(?:to|=)\s*(\d+)", lower_msg):
                    idx_num = int(idx_m.group(1))
                    new_qty = int(idx_m.group(2))
                    if 1 <= idx_num <= len(seller_prods):
                        updates.append({"productId": int(seller_prods[idx_num - 1]["id"]), "stock": new_qty})

                # 2) Match relative increase/decrease by index: "increase product 1 stock by 5"
                for rel_m in re.finditer(r"(increase|decrease|reduce)\s+product\s*#?(\d+)\s*(?:stock\s*)?by\s+(\d+)", lower_msg):
                    sign = 1 if rel_m.group(1) == "increase" else -1
                    idx_num = int(rel_m.group(2))
                    delta = sign * int(rel_m.group(3))
                    if 1 <= idx_num <= len(seller_prods):
                        updates.append({"productId": int(seller_prods[idx_num - 1]["id"]), "delta": delta})

                # 3) Fallback: single product matched by name
                if not updates:
                    target = next(
                        (p for p in seller_prods if p.get("name", "").lower() in lower_msg or (ctx.cleaned_product_query and ctx.cleaned_product_query.lower() in p.get("name", "").lower())),
                        None,
                    )
                    stock_match = re.search(r"\bto\s+(\d+)\b", lower_msg)
                    rel_match = re.search(r"\b(increase|decrease|reduce)\b.*?\bby\s+(\d+)\b", lower_msg)
                    if target and stock_match:
                        updates.append({"productId": int(target["id"]), "stock": int(stock_match.group(1))})
                    elif target and rel_match:
                        sign = 1 if rel_match.group(1) == "increase" else -1
                        updates.append({"productId": int(target["id"]), "delta": sign * int(rel_match.group(2))})

                if not updates:
                    tool_data = {
                        "status": "ERROR",
                        "message": "Please specify the product name or number (e.g., 'change product 1 stock to 18 and product 2 to 15' or 'increase <product name> stock by 5').",
                        "available_products": [{"number": i + 1, "id": p.get("id"), "name": p.get("name"), "stock": p.get("stock")} for i, p in enumerate(seller_prods)],
                    }
                else:
                    current_by_id = {int(p["id"]): int(p.get("stock") or 0) for p in seller_prods}
                    stock_risk = evaluate_stock_risk(updates, current_by_id)
                    if stock_risk:
                        action = PendingAction(
                            action_type="SELLER_STOCK_UPDATE",
                            tool_name="seller_tools.batch_update_my_stock",
                            summary=f"Update stock for {len(updates)} product(s).",
                            payload={"seller_id": sid, "updates": updates},
                            required_phrase="update stock",
                            risk_reason=stock_risk,
                        )
                        confirmation_guard.set_pending(user.user_id, conversation_id, action)
                        tool_data = {
                            "status": "CONFIRMATION_REQUIRED",
                            "prompt_markdown": confirmation_guard.format_prompt(action),
                        }
                    else:
                        if len(updates) == 1 and "stock" in updates[0]:
                            tool_executed = "seller_tools.update_my_stock"
                            tool_data = await seller_tools.update_my_stock(sid, updates[0]["productId"], updates[0]["stock"], user_jwt=user.raw_token)
                        else:
                            tool_data = await seller_tools.batch_update_my_stock(sid, updates, confirmed=True, user_jwt=user.raw_token)
                        if tool_data.get("status") == "SUCCESS":
                            refreshed = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                            ui_data = {"products": [normalize_product_card(p) for p in (refreshed.get("products") or [])[:10]]}
            elif intent == "SELLER_ADD_PRODUCT":
                tool_executed = "seller_tools.create_my_products"
                name_m = re.search(r"name\s*[:=]\s*([^;\n,]+)", message, re.IGNORECASE)
                cat_m = re.search(r"category\s*[:=]\s*([^;\n,]+)", message, re.IGNORECASE)
                desc_m = re.search(r"description\s*[:=]\s*([^;\n]+)", message, re.IGNORECASE)
                price_m = re.search(r"price\s*[:=]\s*₹?\s*(\d+(?:\.\d+)?)", message, re.IGNORECASE)
                stock_m = re.search(r"stock\s*[:=]\s*(\d+)", message, re.IGNORECASE)
                brand_m = re.search(r"brand\s*[:=]\s*([^;\n,]+)", message, re.IGNORECASE)
                img_urls = re.findall(r"https?://[^\s,;]+", message)

                missing = []
                if not name_m: missing.append("name")
                if not cat_m: missing.append("category")
                if not desc_m: missing.append("description")
                if not price_m: missing.append("price (INR)")
                if not stock_m: missing.append("stock quantity")
                if len(img_urls) < 2: missing.append("images (2 to 5 https:// image URLs)")

                if missing:
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please provide all required product details before I add the listing to your store.",
                        "missing_fields": missing,
                        "example": "Add product name: Wireless Mouse, category: Computer Accessories, brand: Logitech, description: Ergonomic 2.4GHz mouse, price: 1499, stock: 25, images: https://example.com/1.jpg https://example.com/2.jpg",
                    }
                else:
                    prod_payload = {
                        "name": name_m.group(1).strip(),
                        "category": cat_m.group(1).strip(),
                        "description": desc_m.group(1).strip(),
                        "price": float(price_m.group(1)),
                        "stock": int(stock_m.group(1)),
                        "images": [{"url": u} for u in img_urls[:5]],
                    }
                    if brand_m:
                        prod_payload["brand"] = brand_m.group(1).strip()
                    tool_data = await seller_tools.create_my_products(sid, [prod_payload], confirmed=True, user_jwt=user.raw_token)
                    if tool_data.get("status") == "SUCCESS":
                        refreshed = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                        ui_data = {"products": [normalize_product_card(p) for p in (refreshed.get("products") or [])[:10]]}
            elif intent == "SELLER_DELETE_PRODUCT":
                tool_executed = "seller_tools.delete_my_products"
                products_res = await seller_tools.get_my_products(sid, user_jwt=user.raw_token)
                seller_prods = products_res.get("products") or []
                lower_msg = message.lower()
                is_delete_all = bool(re.search(r"\ball\b", lower_msg))
                if is_delete_all:
                    target_ids = [int(p["id"]) for p in seller_prods]
                else:
                    target_ids = []
                    for idx_m in re.finditer(r"product\s*#?(\d+)", lower_msg):
                        idx_num = int(idx_m.group(1))
                        if 1 <= idx_num <= len(seller_prods):
                            target_ids.append(int(seller_prods[idx_num - 1]["id"]))
                    for p in seller_prods:
                        if p.get("name", "").lower() in lower_msg:
                            target_ids.append(int(p["id"]))
                    target_ids = list(dict.fromkeys(target_ids))
                if not target_ids:
                    tool_data = {
                        "status": "ERROR",
                        "message": "Please specify which product(s) to delete by name, number, or 'all products'.",
                        "available_products": [{"number": i + 1, "id": p.get("id"), "name": p.get("name")} for i, p in enumerate(seller_prods)],
                    }
                else:
                    summary = (
                        f"Delete ALL {len(target_ids)} products from your store."
                        if is_delete_all
                        else f"Delete {len(target_ids)} product(s) from your store."
                    )
                    required_phrase = "delete all products" if is_delete_all else "delete product"
                    action = PendingAction(
                        action_type="SELLER_DELETE_PRODUCT",
                        tool_name="seller_tools.delete_my_products",
                        summary=summary,
                        payload={"seller_id": sid, "product_ids": target_ids},
                        required_phrase=required_phrase,
                        extra_phrases={"delete all my products", "delete all"} if is_delete_all else set(),
                        risk_reason="Deleted listings are removed from your storefront (historical orders are safely archived).",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "prompt_markdown": confirmation_guard.format_prompt(action),
                    }
            elif intent == "SELLER_ORDER_STATUS_UPDATE":
                tool_executed = "seller_tools.update_my_order_status"
                lower_msg = message.lower()
                order_match = re.search(r"\b([a-z]{2,5}-[\w-]+)\b", message, re.IGNORECASE)
                next_status = "DELIVERED" if "deliver" in lower_msg else "SHIPPED" if "ship" in lower_msg else ""
                if not order_match or not next_status:
                    orders_res = await seller_tools.get_my_orders(sid, user_jwt=user.raw_token)
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please provide the order number and target status (SHIPPED or DELIVERED), e.g., 'mark order ORD-123 as shipped'.",
                        "orders": (orders_res.get("orders") or [])[:10],
                    }
                elif next_status == "DELIVERED":
                    order_no = order_match.group(1)
                    action = PendingAction(
                        action_type="SELLER_ORDER_STATUS_UPDATE",
                        tool_name="seller_tools.update_my_order_status",
                        summary=f"Mark order {order_no} as DELIVERED.",
                        payload={"seller_id": sid, "order_no": order_no, "status": "DELIVERED"},
                        required_phrase=f"mark {order_no} delivered",
                        risk_reason="Marking an order as delivered is irreversible and starts the customer's 7-day return window.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "prompt_markdown": confirmation_guard.format_prompt(action),
                    }
                else:
                    tool_data = await seller_tools.update_my_order_status(sid, order_match.group(1), next_status, confirmed=True, user_jwt=user.raw_token)
            elif intent == "SELLER_AFTER_SALES_DECISION":
                tool_executed = "seller_tools.decide_my_after_sales"
                lower_msg = message.lower()
                case_match = re.search(r"(?:case\s*#?|#)(\d+)", lower_msg)
                if "received" in lower_msg and case_match:
                    cid = int(case_match.group(1))
                    action = PendingAction(
                        action_type="SELLER_AFTER_SALES_RECEIVED",
                        tool_name="seller_tools.receive_my_return",
                        summary=f"Mark return case #{cid} as RECEIVED.",
                        payload={"seller_id": sid, "case_id": cid},
                        required_phrase=f"return received {cid}",
                        risk_reason="Confirming receipt may initiate a customer refund and restock inventory.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "prompt_markdown": confirmation_guard.format_prompt(action),
                    }
                elif case_match and any(w in lower_msg for w in ["approve", "accept", "reject", "decline", "deny"]):
                    cid = int(case_match.group(1))
                    decision = "APPROVE" if any(w in lower_msg for w in ["approve", "accept"]) else "REJECT"
                    action = PendingAction(
                        action_type="SELLER_AFTER_SALES_DECISION",
                        tool_name="seller_tools.decide_my_after_sales",
                        summary=f"{decision} customer after-sales case #{cid}.",
                        payload={"seller_id": sid, "case_id": cid, "decision": decision},
                        required_phrase=f"{decision.lower()} case {cid}",
                        risk_reason="This decision updates the customer's cancellation/return status and may trigger a refund.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "prompt_markdown": confirmation_guard.format_prompt(action),
                    }
                else:
                    cases_res = await seller_tools.get_my_after_sales(sid, user_jwt=user.raw_token)
                    tool_data = {
                        "status": "MISSING_FIELDS",
                        "message": "Please specify the case ID and decision (approve/reject/received), e.g., 'approve return case #5'.",
                        "cases": (cases_res.get("cases") or [])[:10],
                    }
            elif intent == "SELLER_ORDERS":
                tool_executed = "seller_tools.get_my_orders"
                tool_data = await seller_tools.get_my_orders(sid, user_jwt=user.raw_token)
            elif intent == "SELLER_ANALYTICS":
                tool_executed = "seller_tools.get_my_sales_summary"
                tool_data = await seller_tools.get_my_sales_summary(sid, "ALL_TIME", user_jwt=user.raw_token)
                if tool_data.get("status") == "SUCCESS":
                    ui_data = {"analytics": tool_data.get("analytics")}
            elif intent == "SELLER_AFTER_SALES":
                tool_executed = "seller_tools.get_my_after_sales"
                tool_data = await seller_tools.get_my_after_sales(sid, user_jwt=user.raw_token)

            suggested = ["Show low stock alerts", "Summarize my sales & profit", "Show my active discounts"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- CUSTOMER REPORT SELLER ----
        if intent == "REPORT_SELLER":
            lower_msg = message.lower()
            sid_m = re.search(r"(?:seller|merchant|vendor|store)\s*#?(\d+)", lower_msg)
            reason = (
                "FAKE_PRODUCT" if any(w in lower_msg for w in ["fake", "unusual", "counterfeit"]) else
                "NON_DELIVERY" if any(w in lower_msg for w in ["deliver", "not received", "missing"]) else
                "POOR_QUALITY" if "quality" in lower_msg else
                "REFUND_ISSUE" if "refund" in lower_msg else
                "FRAUD" if any(w in lower_msg for w in ["scam", "fraud"]) else
                "OTHER"
            )
            if not sid_m:
                return (
                    "customer_tools.report_seller",
                    {"status": "MISSING_FIELDS", "message": "Please specify the seller ID and reason (e.g., 'report seller #3 for fake product'). You can also tap Report Seller directly on any product or order."},
                    None,
                    "ORDER_SUPPORT",
                    ["Show my recent orders"],
                )
            res = await customer_tools.report_seller(
                user_id=user.user_id,
                seller_id=int(sid_m.group(1)),
                reason_code=reason,
                severity="HIGH" if reason in ("FAKE_PRODUCT", "NON_DELIVERY", "FRAUD") else "MEDIUM",
                description=message.strip(),
                user_jwt=user.raw_token,
            )
            return "customer_tools.report_seller", res, None, "ORDER_SUPPORT", ["Show my recent orders"]

        # ---- CUSTOMER WISHLIST OPERATIONS (MCP / BACKEND PERSISTENT) ----
        if intent == "CART_COPY_TO_WISHLIST":
            response_style = "CART_ASSISTANCE"
            tool_executed = "customer_tools.copy_cart_to_wishlist"
            tool_data = await customer_tools.copy_cart_to_wishlist(
                user.user_id, copy_all=True, user_jwt=user.raw_token
            )
            if tool_data.get("status") == "ERROR":
                logger.warning("copy_cart_to_wishlist failed for user_id=%s: %s", user.user_id, tool_data.get("message"))
            data_obj = tool_data.get("data") if isinstance(tool_data.get("data"), dict) else {}
            wl = data_obj.get("wishlist") or tool_data.get("wishlist")
            cart = data_obj.get("cart") or tool_data.get("cart")
            ui_data = {}
            if wl is not None:
                ui_data["wishlist"] = wl
                await self._sync_ai_context_safe(user.user_id, wl.get("items") or [], "WISHLIST", None)
            if cart is not None:
                ui_data["cart"] = cart
            return tool_executed, tool_data, ui_data or None, response_style, ["Show my wishlist", "View my cart", "Remove items from my wishlist"]

        if intent == "CART_MOVE_TO_WISHLIST":
            response_style = "CART_ASSISTANCE"
            tool_executed = "customer_tools.move_cart_to_wishlist"
            tool_data = await customer_tools.move_cart_to_wishlist(
                user.user_id, move_all=True, user_jwt=user.raw_token
            )
            if tool_data.get("status") == "ERROR":
                logger.warning("move_cart_to_wishlist failed for user_id=%s: %s", user.user_id, tool_data.get("message"))
            data_obj = tool_data.get("data") if isinstance(tool_data.get("data"), dict) else {}
            wl = data_obj.get("wishlist") or tool_data.get("wishlist")
            cart = data_obj.get("cart") or tool_data.get("cart")
            ui_data = {}
            if wl is not None:
                ui_data["wishlist"] = wl
                await self._sync_ai_context_safe(user.user_id, wl.get("items") or [], "WISHLIST", None)
            if cart is not None:
                ui_data["cart"] = cart
            return tool_executed, tool_data, ui_data or None, response_style, ["Show my wishlist", "View my cart"]

        if intent == "REORDER_ORDER":
            response_style = "CART_ASSISTANCE"
            order_m = re.search(r"#?(ORD-[A-Z0-9-]+|EDK-[A-Z0-9-]+)", message or "", re.IGNORECASE)
            order_no = order_m.group(1).upper() if order_m else ""
            if not order_no:
                orders_res = await customer_tools.get_my_orders(user.user_id, user_jwt=user.raw_token)
                orders = orders_res.get("orders") or []
                order_no = str(orders[0].get("orderNo") or "") if orders else ""
            if not order_no:
                return "customer_tools.get_my_orders", {"status": "NOT_FOUND", "message": "No past order found to reorder."}, None, response_style, ["Show my orders"]
            tool_executed = "customer_tools.reorder_from_past_order"
            tool_data = await customer_tools.reorder_from_past_order(user.user_id, order_no, user_jwt=user.raw_token)
            data_obj = tool_data.get("data") if isinstance(tool_data.get("data"), dict) else {}
            cart = data_obj.get("cart") or tool_data.get("cart")
            return tool_executed, tool_data, ({"cart": cart} if cart else None), response_style, ["View my cart", "Proceed to checkout"]

        if intent == "WISHLIST_VIEW":
            response_style = "CART_ASSISTANCE"
            tool_executed = "customer_tools.get_my_wishlist"
            tool_data = await customer_tools.get_my_wishlist(user.user_id, user_jwt=user.raw_token)
            if tool_data.get("status") == "SUCCESS":
                wl = tool_data.get("wishlist") or {}
                cards = [normalize_product_card(p) for p in (wl.get("items") or [])[:8]]
                ui_data = {"wishlist": wl}
                if cards:
                    ui_data["products"] = cards
            suggested = ["Move all from wishlist to cart", "Copy all from wishlist to cart", "Buy from my wishlist"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "WISHLIST_ADD":
            response_style = "CART_ASSISTANCE"
            targets = await self._resolve_multi_cart_products(message, ctx, recent_products)
            if not targets:
                tool_executed = "retrieval_service.resolve_single_product"
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": "I couldn't identify which product to save to your wishlist. Please mention the product name.",
                }
            else:
                tool_executed = "customer_tools.add_item_to_my_wishlist"
                added_cards = []
                last_res: Dict[str, Any] = {}
                for target_product in targets:
                    res = await customer_tools.add_item_to_my_wishlist(
                        user.user_id, int(target_product["id"]), user_jwt=user.raw_token
                    )
                    last_res = res
                    if res.get("status") == "SUCCESS":
                        added_cards.append(normalize_product_card(target_product))
                tool_data = dict(last_res)
                if added_cards:
                    tool_data["status"] = "SUCCESS"
                    tool_data["added_products"] = added_cards
                    ui_data = {"wishlist": tool_data.get("wishlist"), "products": added_cards}
            suggested = ["Show my wishlist", "Move all from wishlist to cart", "View my cart"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "CLEAR_WISHLIST_AND_CART":
            response_style = "CART_ASSISTANCE"
            wl_res = await customer_tools.clear_my_wishlist(user.user_id, confirmed=True, user_jwt=user.raw_token)
            cart_res = await customer_tools.clear_my_cart(user.user_id, confirmed=True, user_jwt=user.raw_token)
            wl_ok = wl_res.get("status") == "SUCCESS"
            cart_ok = cart_res.get("status") == "SUCCESS"
            wl_obj = wl_res.get("wishlist") if wl_ok else None
            cart_obj = cart_res.get("cart") if cart_ok else None
            if wl_obj is None and wl_ok:
                wl_obj = {"items": [], "totalItems": 0}
            if cart_obj is None and cart_ok:
                cart_obj = {"items": [], "totalItems": 0, "subtotal": 0, "totalPrice": 0}

            status_parts = []
            if wl_ok:
                wl_count = len((wl_obj or {}).get("items") or [])
                status_parts.append(f"Wishlist cleared ({wl_count} items remaining).")
            else:
                status_parts.append(f"Could not clear wishlist: {wl_res.get('message') or 'tool error'}.")
            if cart_ok:
                cart_count = len((cart_obj or {}).get("items") or [])
                status_parts.append(f"Cart cleared ({cart_count} items remaining).")
            else:
                status_parts.append(f"Could not clear cart: {cart_res.get('message') or 'tool error'}.")

            tool_data = {
                "status": "SUCCESS" if (wl_ok and cart_ok) else ("PARTIAL" if (wl_ok or cart_ok) else "ERROR"),
                "message": " ".join(status_parts),
                "wishlistCleared": wl_ok,
                "cartCleared": cart_ok,
                "wishlist": wl_obj,
                "cart": cart_obj,
            }
            ui_data = {}
            if wl_obj is not None:
                ui_data["wishlist"] = wl_obj
            if cart_obj is not None:
                ui_data["cart"] = cart_obj
            return (
                "customer_tools.clear_my_wishlist+clear_my_cart",
                tool_data,
                ui_data or None,
                response_style,
                ["Suggest laptops for programming", "Show Smartphones"],
            )

        if intent == "WISHLIST_REMOVE":
            response_style = "CART_ASSISTANCE"
            wl_res = await customer_tools.get_my_wishlist(user.user_id, user_jwt=user.raw_token)
            if wl_res.get("status") != "SUCCESS":
                return "customer_tools.get_my_wishlist", wl_res, None, response_style, suggested
            wl = wl_res.get("wishlist") or {}
            wl_items = wl.get("items") or []
            if not wl_items:
                tool_data = {"status": "SUCCESS", "message": "Your wishlist is already empty.", "wishlist": wl}
                ui_data = {"wishlist": wl}
                return "customer_tools.get_my_wishlist", tool_data, ui_data, response_style, suggested

            lower_msg = (message or "").lower()
            except_match = re.search(
                r"\b(?:except(?:\s+for)?|other\s+than|leaving\s+only|keeping\s+only|keep\s+only)\b\s+(.+?)$",
                lower_msg,
            )
            if except_match:
                keep_q = re.sub(
                    r"\b(?:in|from|my|the|wish[\s-]*list|whis[\s-]*list|wis[\s-]*list|saved|items?|products?|please)\b",
                    " ",
                    except_match.group(1),
                )
                keep_q = " ".join(keep_q.split())
                kept = self._find_matching_cart_items(wl_items, keep_q)
                if not kept:
                    names = ", ".join(str(i.get("name")) for i in wl_items)
                    tool_data = {
                        "status": "NOT_FOUND",
                        "message": f"'{keep_q}' is not in your wishlist, so nothing was removed. Wishlist items: {names}.",
                        "wishlist": wl,
                    }
                    ui_data = {"wishlist": wl}
                    return "customer_tools.get_my_wishlist", tool_data, ui_data, response_style, suggested
                keep_ids = {int(it.get("productId") or it.get("id")) for it in kept if (it.get("productId") or it.get("id"))}
                to_remove = [it for it in wl_items if int(it.get("productId") or it.get("id") or 0) not in keep_ids]
                tool_executed = "customer_tools.remove_item_from_my_wishlist"
                last_res = wl_res
                for it in to_remove:
                    pid = int(it.get("productId") or it.get("id"))
                    last_res = await customer_tools.remove_item_from_my_wishlist(user.user_id, pid, confirmed=True, user_jwt=user.raw_token)
                tool_data = last_res
                ui_data = {"wishlist": last_res.get("wishlist") or wl}
                return tool_executed, tool_data, ui_data, response_style, ["Show my wishlist"]

            wants_clear_all = bool(
                re.search(r"\b(?:clear|empty)\b|\b(?:all(?:\s+the)?\s+(?:items?|products?)|everything)\b", lower_msg)
            )
            if wants_clear_all:
                tool_executed = "customer_tools.clear_my_wishlist"
                tool_data = await customer_tools.clear_my_wishlist(user.user_id, confirmed=True, user_jwt=user.raw_token)
                ui_data = {"wishlist": tool_data.get("wishlist") or {"items": [], "totalItems": 0}}
                return tool_executed, tool_data, ui_data, response_style, ["Suggest laptops for programming", "View my cart"]

            clean_q = re.sub(
                r"\b(?:remove|delete|drop|from|in|my|the|wish[\s-]*list|whis[\s-]*list|wis[\s-]*list|saved|items?|products?|please)\b",
                " ",
                lower_msg,
            )
            clean_q = " ".join(clean_q.split())
            if not clean_q:
                target_ids = [int(it.get("productId") or it.get("id")) for it in wl_items if (it.get("productId") or it.get("id"))]
                names = [str(it.get("name") or f"Product #{it.get('productId') or it.get('id')}") for it in wl_items]
                extra = {
                    "remove both", "both", "both of them", "all of them", "all",
                    "remove all", "remove all of them", "remove the first one", "the first one",
                    "first one", "first", "remove the second one", "the second one", "second one", "second",
                }
                pending_action = PendingAction(
                    action_type="WISHLIST_REMOVE",
                    tool_name="customer_tools.remove_wishlist_items",
                    summary=f"Remove item(s) from your wishlist: {', '.join(names)}.",
                    payload={"product_ids": target_ids, "names": names, "source": "WISHLIST"},
                    required_phrase="remove both" if len(target_ids) == 2 else "remove all",
                    extra_phrases=extra,
                    risk_reason="Choose whether to remove one item or all/both from your saved wishlist.",
                )
                if conversation_id:
                    confirmation_guard.set_pending(user.user_id, conversation_id, pending_action)
                await self._sync_ai_context_safe(
                    user.user_id,
                    wl_items,
                    "WISHLIST",
                    {"toolName": "removeFromWishlist", "targetProductIds": target_ids, "source": "WISHLIST", "awaitingConfirmation": True},
                )
                joined = " and ".join(f"**{n}**" for n in names) if len(names) == 2 else ", ".join(f"**{n}**" for n in names)
                prompt_text = (
                    f"You currently have {len(names)} item(s) in your wishlist: {joined}.\n\n"
                    + ("Would you like to remove one or both of these items? Reply **`remove both`**, **`the first one`**, **`the second one`**, or **`cancel`**."
                       if len(names) == 2
                       else "Would you like to remove all of them or a specific item? Reply **`all of them`**, **`the first one`**, or **`cancel`**.")
                )
                return (
                    "customer_tools.get_my_wishlist",
                    {"status": "CONFIRMATION_REQUIRED", "prompt_markdown": prompt_text, "wishlist": wl},
                    {"wishlist": wl},
                    response_style,
                    ["Remove both", "The first one", "Cancel"] if len(names) == 2 else ["All of them", "Cancel"],
                )
            matched = self._match_cart_item(wl_items, clean_q, allow_single_fallback=False)
            if not matched:
                names = ", ".join(str(i.get("name")) for i in wl_items)
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": f"I couldn't find '{clean_q}' in your wishlist. Saved items: {names}.",
                    "wishlist": wl,
                }
                ui_data = {"wishlist": wl}
                return "customer_tools.get_my_wishlist", tool_data, ui_data, response_style, suggested

            pid = int(matched.get("productId") or matched.get("id"))
            tool_executed = "customer_tools.remove_item_from_my_wishlist"
            tool_data = await customer_tools.remove_item_from_my_wishlist(user.user_id, pid, confirmed=True, user_jwt=user.raw_token)
            ui_data = {"wishlist": tool_data.get("wishlist") or wl}
            return tool_executed, tool_data, ui_data, response_style, ["Show my wishlist", "View my cart"]

        if intent in ("WISHLIST_MOVE_TO_CART", "WISHLIST_COPY_TO_CART", "WISHLIST_CHECKOUT"):
            response_style = "CART_ASSISTANCE"
            wl_res = await customer_tools.get_my_wishlist(user.user_id, user_jwt=user.raw_token)
            if wl_res.get("status") != "SUCCESS":
                return "customer_tools.get_my_wishlist", wl_res, None, response_style, suggested
            wl = wl_res.get("wishlist") or {}
            wl_items = wl.get("items") or []
            if not wl_items:
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": "Your wishlist is currently empty. Save products to your wishlist first or browse the catalog.",
                    "wishlist": wl,
                }
                ui_data = {"wishlist": wl}
                return "customer_tools.get_my_wishlist", tool_data, ui_data, response_style, ["Suggest laptops", "Show Smartphones"]

            lower_msg = (message or "").lower()
            coupon_code: Optional[str] = None
            if intent == "WISHLIST_CHECKOUT":
                explicit_coupon = re.search(
                    r"\b(EDKART10|SUPER20)\b|(?:coupon|promo(?:\s*code)?|code)\s*[:=]?\s*([A-Z0-9]{4,20})\b",
                    message or "",
                    re.IGNORECASE,
                )
                if explicit_coupon:
                    coupon_code = (explicit_coupon.group(1) or explicit_coupon.group(2)).upper()
                elif conversation_id:
                    coupon_code = self.conv_manager.get_recent_coupon(conversation_id, user.user_id)

            msg_wo_coupon = re.sub(r"\b(?:EDKART10|SUPER20)\b", " ", lower_msg, flags=re.IGNORECASE)
            wants_all = bool(re.search(r"\b(?:all|everything|all\s+items?|all\s+products?)\b", msg_wo_coupon))
            remove_from_wl = bool(intent == "WISHLIST_MOVE_TO_CART" or (intent == "WISHLIST_CHECKOUT" and re.search(r"\bmove\b", msg_wo_coupon)))

            stripped = re.sub(
                r"\b(?:move|transfer|shift|copy|duplicate|add|buy|purchase|pay|for|check|vheck|chckout|out|checkout|order|"
                r"proceed|go|redirect|take|me|to|from|in|into|my|the|a|an|wish[\s-]*list|whis[\s-]*list|wis[\s-]*list|"
                r"saved|favo(?:u)?rites?|cart|all|everything|items?|products?|only|now|directly|please|with|use|apply|"
                r"coupon|coupen|promo|code|selected|this|it|that|them|and)\b",
                " ",
                msg_wo_coupon,
            )
            cleaned_q = " ".join(stripped.split())

            target_pids: List[int] = []
            if wants_all or (not cleaned_q and len(wl_items) == 1):
                target_pids = [int(it.get("productId") or it.get("id")) for it in wl_items if (it.get("productId") or it.get("id"))]
            elif cleaned_q:
                is_pure_cat = self._is_pure_category_reference(cleaned_q, ctx.categories)
                if is_pure_cat:
                    matched_list = self._find_matching_cart_items(wl_items, cleaned_q, target_categories=ctx.categories)
                    target_pids = [int(it.get("productId") or it.get("id")) for it in matched_list if (it.get("productId") or it.get("id"))]
                else:
                    raw_parts = [p.strip() for p in re.split(r"\s*(?:,|\band\b|&)\s*", re.sub(r"\b(?:move|copy|buy|checkout|from|to|my|the|wish[\s-]*list|whis[\s-]*list|cart|all|items?|products?|only|please|EDKART10|SUPER20)\b", " ", msg_wo_coupon, flags=re.IGNORECASE)) if p.strip()]
                    seen = set()
                    for part in raw_parts:
                        m = self._match_cart_item(wl_items, part, allow_single_fallback=False)
                        if m:
                            pid = int(m.get("productId") or m.get("id"))
                            if pid not in seen:
                                seen.add(pid)
                                target_pids.append(pid)
                    if not target_pids:
                        m = self._match_cart_item(wl_items, cleaned_q, allow_single_fallback=False)
                        if m:
                            target_pids = [int(m.get("productId") or m.get("id"))]

            if not target_pids:
                names = ", ".join(str(i.get("name")) for i in wl_items)
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": (
                        f"I couldn't find '{cleaned_q or 'that item'}' in your wishlist. "
                        f"Items currently in your wishlist: {names}."
                    ),
                    "wishlist": wl,
                }
                ui_data = {"wishlist": wl}
                return "customer_tools.get_my_wishlist", tool_data, ui_data, response_style, ["Show my wishlist", "Move all from wishlist to cart"]

            if intent == "WISHLIST_MOVE_TO_CART":
                tool_executed = "customer_tools.move_wishlist_to_cart"
                tool_data = await customer_tools.move_wishlist_to_cart(
                    user.user_id,
                    product_ids=target_pids,
                    move_all=wants_all,
                    quantity=ctx.quantity,
                    user_jwt=user.raw_token,
                )
                ui_data = {"wishlist": tool_data.get("wishlist"), "cart": tool_data.get("cart")}
                suggested = ["Proceed to checkout", "View my cart", "Show my wishlist"]
                return tool_executed, tool_data, ui_data, response_style, suggested

            if intent == "WISHLIST_COPY_TO_CART":
                tool_executed = "customer_tools.copy_wishlist_to_cart"
                tool_data = await customer_tools.copy_wishlist_to_cart(
                    user.user_id,
                    product_ids=target_pids,
                    copy_all=wants_all,
                    quantity=ctx.quantity,
                    user_jwt=user.raw_token,
                )
                ui_data = {"wishlist": tool_data.get("wishlist"), "cart": tool_data.get("cart")}
                suggested = ["Proceed to checkout", "View my cart", "Show my wishlist"]
                return tool_executed, tool_data, ui_data, response_style, suggested

            # WISHLIST_CHECKOUT: move/copy specified wishlist products to cart, select exclusively, redirect to /checkout
            tool_executed = "customer_tools.checkout_wishlist_items"
            res = await customer_tools.checkout_wishlist_items(
                user.user_id,
                product_ids=target_pids,
                checkout_all=wants_all,
                remove_from_wishlist=remove_from_wl,
                quantity=ctx.quantity,
                user_jwt=user.raw_token,
            )
            if res.get("status") != "SUCCESS":
                return tool_executed, res, {"wishlist": wl}, response_style, suggested

            selected_cart = res.get("selectedCart") or res.get("cart") or {}
            selected_items = res.get("selectedItems") or [
                it for it in (selected_cart.get("items") or []) if it.get("selected") is not False
            ]
            tool_data = {
                "status": "SUCCESS",
                "action": "REDIRECT_CHECKOUT",
                "source": "WISHLIST",
                "redirect_url": "/checkout",
                "coupon_code": coupon_code,
                "remove_from_wishlist": remove_from_wl,
                "selected_items": selected_items,
                "wishlist": res.get("wishlist") or wl,
                "cart": selected_cart,
            }
            ui_data = {
                "wishlist": res.get("wishlist") or wl,
                "cart": res.get("cart") or selected_cart,
                "selected_cart": selected_cart,
                "action": "REDIRECT_CHECKOUT",
                "source": "WISHLIST",
                "redirect_url": "/checkout",
                "coupon_code": coupon_code,
                "selected_items": selected_items,
            }
            suggested = ["Show my wishlist", "View my cart", "Show my recent orders"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- CUSTOMER COUPON VALIDATION / APPLICATION ----
        if intent == "APPLY_COUPON":
            response_style = "CART_ASSISTANCE"
            tool_executed = "customer_tools.validate_coupon"
            explicit_known = re.search(r"\b(EDKART10|SUPER20)\b", message or "", re.IGNORECASE)
            if explicit_known:
                code = explicit_known.group(1).upper()
            else:
                stop_words = {"COUPON", "COUPEN", "CODE", "PROMO", "THE", "THIS", "THAT", "MY", "FOR", "CART"}
                candidates = re.findall(
                    r"(?:(?:coupon|coupen|promo)\s*(?:code)?|apply|use)\s*[:=]?\s*([A-Za-z0-9_-]{4,20})\b",
                    message or "",
                    re.IGNORECASE,
                )
                code = next((c.upper() for c in candidates if c.upper() not in stop_words), "")
            if not code:
                tool_data = {
                    "status": "ERROR",
                    "message": "Please provide a valid coupon code (for example: 'Use coupon code SUPER20' or 'Apply EDKART10').",
                }
                return tool_executed, tool_data, None, response_style, suggested

            cart_res = await customer_tools.get_my_cart(user.user_id, user_jwt=user.raw_token)
            full_cart = cart_res.get("cart") if cart_res.get("status") == "SUCCESS" else {}
            subtotal = float((full_cart or {}).get("selectedSubtotal") or (full_cart or {}).get("subtotal") or 0.0)
            val_res = await customer_tools.validate_coupon(code, subtotal, user_jwt=user.raw_token)
            coupon_info = val_res.get("coupon") or {}
            if val_res.get("status") != "SUCCESS" or not coupon_info.get("valid"):
                tool_data = {
                    "status": "ERROR",
                    "message": coupon_info.get("message") or val_res.get("message") or f"Coupon '{code}' is not valid.",
                    "cart": full_cart,
                }
                ui_data = {"cart": full_cart} if full_cart else None
                return tool_executed, tool_data, ui_data, response_style, suggested

            tool_data = {
                "status": "SUCCESS",
                "action": "APPLY_COUPON",
                "coupon_code": coupon_info.get("code") or code,
                "coupon": coupon_info,
                "cart": full_cart,
            }
            ui_data = {
                "action": "APPLY_COUPON",
                "coupon_code": coupon_info.get("code") or code,
                "coupon": coupon_info,
                "cart": full_cart,
            }
            suggested = ["Proceed to checkout", "View my cart"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- CUSTOMER CHECKOUT / PAYMENT REDIRECT ----
        if intent == "CHECKOUT_REDIRECT":
            response_style = "CART_ASSISTANCE"
            tool_executed = "customer_tools.get_my_selected_cart"
            cart_res = await customer_tools.get_my_cart(user.user_id, user_jwt=user.raw_token)
            if cart_res.get("status") != "SUCCESS":
                return "customer_tools.get_my_cart", cart_res, None, response_style, suggested

            full_cart = cart_res.get("cart") or {}
            items = full_cart.get("items") or []

            # Extract any coupon code mentioned by the user (or carried forward from earlier APPLY_COUPON turn)
            coupon_code: Optional[str] = None
            explicit_coupon = re.search(
                r"\b(EDKART10|SUPER20)\b|(?:coupon|promo(?:\s*code)?|code)\s*[:=]?\s*([A-Z0-9]{4,20})\b",
                message or "",
                re.IGNORECASE,
            )
            if explicit_coupon:
                coupon_code = (explicit_coupon.group(1) or explicit_coupon.group(2)).upper()
            elif conversation_id:
                coupon_code = self.conv_manager.get_recent_coupon(conversation_id, user.user_id)

            # Check if the user named specific product(s), category group, or cart scope ("selected only", "unselected", "all")
            last_action = (
                self.conv_manager.get_last_assistant_action(conversation_id, user.user_id)
                if conversation_id
                else None
            )
            msg_wo_coupon = re.sub(r"\b(?:EDKART10|SUPER20)\b", " ", (message or ""), flags=re.IGNORECASE)
            lower_msg = msg_wo_coupon.lower()
            asks_all_including_unselected = bool(
                re.search(
                    r"\b(?:selected\s+and\s+unselected|unselected\s+and\s+selected|"
                    r"all\s+selected\s+and\s+unselected|including\s+(?:the\s+)?unselected|"
                    r"everything\s+in\s+(?:my\s+)?cart)\b",
                    lower_msg,
                )
                or (
                    last_action == "CHECKOUT_CHOICE_REQUIRED"
                    and re.search(
                        r"\b(?:all(?:\s+(?:the\s+)?items(?:\s+in\s+(?:my\s+)?cart)?)?|both|yes[\s,]*all)\b",
                        lower_msg,
                    )
                )
            )
            asks_unselected_only = bool(
                not asks_all_including_unselected
                and (
                    re.search(r"\b(?:unselected\s+only|only\s+(?:the\s+)?unselected(?:\s+items)?)\b", lower_msg)
                    or (
                        last_action == "CHECKOUT_CHOICE_REQUIRED"
                        and bool(re.match(r"^(?:yes[\s,]+)?unselected\b", lower_msg.strip()))
                    )
                )
            )
            asks_selected_only = bool(
                not asks_all_including_unselected
                and not asks_unselected_only
                and (
                    re.search(r"\b(?:selected\s+only|only\s+(?:the\s+)?selected(?:\s+items)?)\b", lower_msg)
                    or (
                        last_action == "CHECKOUT_CHOICE_REQUIRED"
                        and bool(re.match(r"^(?:yes[\s,]+)?selected\b", lower_msg.strip()))
                    )
                )
            )
            asks_include_items = bool(re.search(r"\binclude\b", lower_msg))

            stripped = re.sub(
                r"\b(?:proceed|continue|ready|go|redirect|take|head|move|send|navigate|open|me|us|i|ll|will|want|need|would|like|help|"
                r"to|the|my|a|an|cart|check|vheck|chckout|out|checkout|payment|page|with|selected|unselected|all|both|everything|anything|product|products|"
                r"item|items|one|some|pay|for|now|directly|directlt|only|use|apply|prefer|choose|select|include|including|via|by|using|"
                r"coupon|coupen|promo|code|please|buy|purchase|complete|order|in|from|of|on|"
                r"yes|yeah|yep|yup|ok|okay|okey|k|sure|fine|confirm|finalize|ahead|there|these|those|"
                r"bank|upi|razorpay|cod|cash|delivery|card|credit|debit|net\s*banking|netbanking|online|method)\b",
                " ",
                lower_msg,
            )
            cleaned_query = " ".join(re.sub(r"\b(?:this|it|that|them|and)\b", " ", stripped).split())
            refers_recent = bool(re.search(r"\b(?:this|it|that)\b", lower_msg))

            target_items: List[Dict[str, Any]] = []
            explicit_product_requested = False

            if ctx.ordinal_index is not None and recent_products and 0 <= ctx.ordinal_index < len(recent_products):
                explicit_product_requested = True
                ord_prod = recent_products[ctx.ordinal_index]
                matched = next(
                    (it for it in items if str(it.get("productId")) == str(ord_prod.get("id"))),
                    None,
                )
                if not matched and ord_prod.get("id"):
                    add_res = await customer_tools.add_item_to_my_cart(
                        user.user_id, int(ord_prod["id"]), ctx.quantity, user_jwt=user.raw_token
                    )
                    if add_res.get("status") == "SUCCESS":
                        full_cart = add_res.get("cart") or full_cart
                        items = full_cart.get("items") or []
                        matched = next(
                            (it for it in items if str(it.get("productId")) == str(ord_prod.get("id"))),
                            None,
                        )
                if matched:
                    target_items = [matched]
            elif cleaned_query:
                explicit_product_requested = True
                is_pure_cat = self._is_pure_category_reference(cleaned_query, ctx.categories)
                if is_pure_cat:
                    target_items = self._find_matching_cart_items(
                        items, cleaned_query, target_categories=ctx.categories
                    )
                else:
                    parts = [p.strip() for p in re.split(r"\s*(?:,|\band\b|&)\s*", stripped) if p.strip()]
                    if len(parts) > 1:
                        seen_cart_ids = set()
                        for part in parts:
                            m_item = self._match_cart_item(items, part, allow_single_fallback=False)
                            if m_item and m_item.get("id") not in seen_cart_ids:
                                seen_cart_ids.add(m_item.get("id"))
                                target_items.append(m_item)
                    if not target_items:
                        single_match = self._match_cart_item(items, cleaned_query, allow_single_fallback=False)
                        if single_match:
                            target_items = [single_match]
                    if not target_items:
                        resolved = await self.retriever.resolve_single_product(cleaned_query, ctx, recent_products)
                        # Require all key query tokens (or name substring) to avoid silent brand/item mismatches like "lenovo watch"
                        if resolved and resolved.get("id") and self._verify_query_matches_product(cleaned_query, resolved):
                            matched = next(
                                (it for it in items if str(it.get("productId")) == str(resolved["id"])),
                                None,
                            )
                            if not matched:
                                add_res = await customer_tools.add_item_to_my_cart(
                                    user.user_id, int(resolved["id"]), ctx.quantity, user_jwt=user.raw_token
                                )
                                if add_res.get("status") == "SUCCESS":
                                    full_cart = add_res.get("cart") or full_cart
                                    items = full_cart.get("items") or []
                                    matched = next(
                                        (it for it in items if str(it.get("productId")) == str(resolved["id"])),
                                        None,
                                    )
                            if matched:
                                target_items = [matched]
            elif refers_recent and recent_products:
                explicit_product_requested = True
                recent_prod = recent_products[0]
                matched = next(
                    (it for it in items if str(it.get("productId")) == str(recent_prod.get("id"))),
                    None,
                )
                if not matched and recent_prod.get("id"):
                    add_res = await customer_tools.add_item_to_my_cart(
                        user.user_id, int(recent_prod["id"]), ctx.quantity, user_jwt=user.raw_token
                    )
                    if add_res.get("status") == "SUCCESS":
                        full_cart = add_res.get("cart") or full_cart
                        items = full_cart.get("items") or []
                        matched = next(
                            (it for it in items if str(it.get("productId")) == str(recent_prod.get("id"))),
                            None,
                        )
                if matched:
                    target_items = [matched]

            if explicit_product_requested and not target_items:
                cart_names = ", ".join(str(i.get("name") or i.get("productName")) for i in items) or "none (empty cart)"
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": (
                        f"I couldn't find a product matching '{cleaned_query}' in your cart or catalog. "
                        f"Items currently in your cart: {cart_names}."
                    ),
                    "cart": full_cart,
                }
                ui_data = {"cart": full_cart}
                return "customer_tools.get_my_cart", tool_data, ui_data, response_style, suggested

            target_ids = [int(it["id"]) for it in target_items if it.get("id")]
            if target_ids:
                tool_executed = "customer_tools.select_cart_items"
                sel_res = await customer_tools.select_cart_items(
                    user.user_id,
                    cart_item_ids=target_ids,
                    selected=True,
                    exclusive=not asks_include_items,
                    user_jwt=user.raw_token,
                )
                if sel_res.get("status") != "SUCCESS":
                    return tool_executed, sel_res, {"cart": full_cart}, response_style, suggested
                full_cart = sel_res.get("cart") or full_cart
                selected_cart = sel_res.get("selectedCart") or full_cart
            else:
                curr_selected = [it for it in items if it.get("selected") is not False]
                curr_unselected = [it for it in items if it.get("selected") is False]

                if asks_all_including_unselected and items:
                    tool_executed = "customer_tools.select_cart_items"
                    all_ids = [int(it["id"]) for it in items if it.get("id")]
                    sel_all_res = await customer_tools.select_cart_items(
                        user.user_id,
                        cart_item_ids=all_ids,
                        selected=True,
                        exclusive=False,
                        user_jwt=user.raw_token,
                    )
                    if sel_all_res.get("status") != "SUCCESS":
                        return tool_executed, sel_all_res, {"cart": full_cart}, response_style, suggested
                    full_cart = sel_all_res.get("cart") or full_cart
                    selected_cart = sel_all_res.get("selectedCart") or full_cart
                elif asks_unselected_only and curr_unselected:
                    tool_executed = "customer_tools.select_cart_items"
                    unsel_ids = [int(it["id"]) for it in curr_unselected if it.get("id")]
                    sel_unsel_res = await customer_tools.select_cart_items(
                        user.user_id,
                        cart_item_ids=unsel_ids,
                        selected=True,
                        exclusive=True,
                        user_jwt=user.raw_token,
                    )
                    if sel_unsel_res.get("status") != "SUCCESS":
                        return tool_executed, sel_unsel_res, {"cart": full_cart}, response_style, suggested
                    full_cart = sel_unsel_res.get("cart") or full_cart
                    selected_cart = sel_unsel_res.get("selectedCart") or full_cart
                elif asks_selected_only:
                    sel_res = await customer_tools.get_my_selected_cart(user.user_id, user_jwt=user.raw_token)
                    selected_cart = sel_res.get("cart") if sel_res.get("status") == "SUCCESS" else full_cart
                elif curr_selected and curr_unselected and not (
                    intent_classifier._PAYMENT_METHOD_CHOICE_PAT.search(lower_msg)
                    or (
                        intent_classifier._AFFIRM_PROCEED_PAT.match(lower_msg.strip())
                        and last_action in ("APPLY_COUPON", "REDIRECT_CHECKOUT", "CHECKOUT_CHOICE_REQUIRED")
                    )
                ):
                    # Mixed selected & unselected items: clarify scope before redirecting to /checkout
                    tool_data = {
                        "status": "CONFIRMATION_REQUIRED",
                        "action": "CHECKOUT_CHOICE_REQUIRED",
                        "message": (
                            "Your cart has both selected and unselected items. "
                            "Would you like to checkout selected items only, unselected items only, or all items in your cart?"
                        ),
                        "selected_items": curr_selected,
                        "unselected_items": curr_unselected,
                        "coupon_code": coupon_code,
                        "cart": full_cart,
                    }
                    ui_data = {
                        "cart": full_cart,
                        "action": "CHECKOUT_CHOICE_REQUIRED",
                        "selected_items": curr_selected,
                        "unselected_items": curr_unselected,
                        "coupon_code": coupon_code,
                    }
                    suggested = [
                        "Checkout all items in cart",
                        "Checkout selected items only",
                        "Checkout unselected items only",
                    ]
                    return "customer_tools.get_my_cart", tool_data, ui_data, response_style, suggested
                else:
                    sel_res = await customer_tools.get_my_selected_cart(user.user_id, user_jwt=user.raw_token)
                    selected_cart = sel_res.get("cart") if sel_res.get("status") == "SUCCESS" else full_cart
                    cand_selected = [it for it in ((selected_cart or {}).get("items") or []) if it.get("selected") is not False]
                    if not cand_selected and items:
                        tool_executed = "customer_tools.select_cart_items"
                        all_ids = [int(it["id"]) for it in items if it.get("id")]
                        sel_all_res = await customer_tools.select_cart_items(
                            user.user_id,
                            cart_item_ids=all_ids,
                            selected=True,
                            exclusive=False,
                            user_jwt=user.raw_token,
                        )
                        if sel_all_res.get("status") == "SUCCESS":
                            full_cart = sel_all_res.get("cart") or full_cart
                            selected_cart = sel_all_res.get("selectedCart") or full_cart

            selected_items = [
                it for it in ((selected_cart or {}).get("items") or []) if it.get("selected") is not False
            ]
            if not selected_items:
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": (
                        "You have no selected items ready for payment. Select an item in your cart or tell me "
                        "the product name (for example: 'Pay for Allen Solly Merino Blend Crewneck Sweater')."
                    ),
                    "cart": full_cart,
                }
                ui_data = {"cart": full_cart}
                suggested = ["Show items in my cart", "Find best discounted headphones"]
                return tool_executed, tool_data, ui_data, response_style, suggested

            tool_data = {
                "status": "SUCCESS",
                "action": "REDIRECT_CHECKOUT",
                "redirect_url": "/checkout",
                "coupon_code": coupon_code,
                "selected_items": selected_items,
                "cart": selected_cart,
            }
            ui_data = {
                "cart": full_cart,
                "selected_cart": selected_cart,
                "action": "REDIRECT_CHECKOUT",
                "redirect_url": "/checkout",
                "coupon_code": coupon_code,
                "selected_items": selected_items,
            }
            suggested = ["View my cart", "Show my recent orders", "Track my orders"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- CUSTOMER CART OPERATIONS ----
        if intent in ("CART_VIEW", "CART_SELECTED"):
            response_style = "CART_ASSISTANCE"
            if intent == "CART_SELECTED":
                tool_executed = "customer_tools.get_my_selected_cart"
                tool_data = await customer_tools.get_my_selected_cart(user.user_id, user_jwt=user.raw_token)
            else:
                tool_executed = "customer_tools.get_my_cart"
                tool_data = await customer_tools.get_my_cart(user.user_id, user_jwt=user.raw_token)
            if tool_data.get("status") == "SUCCESS":
                ui_data = {"cart": tool_data.get("cart")}
            suggested = ["Show selected items in cart", "Show my recent orders", "Find discounted headphones"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "CART_ADD":
            response_style = "CART_ASSISTANCE"
            targets = await self._resolve_multi_cart_products(message, ctx, recent_products)
            if not targets:
                tool_executed = "retrieval_service.resolve_single_product"
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": "I couldn't identify which product to add to your cart. Please mention the product name or browse recommendations first.",
                }
            else:
                tool_executed = "customer_tools.add_item_to_my_cart"
                added_cards = []
                last_res: Dict[str, Any] = {}
                for target_product in targets:
                    res = await customer_tools.add_item_to_my_cart(
                        user.user_id, int(target_product["id"]), ctx.quantity, user_jwt=user.raw_token
                    )
                    last_res = res
                    if res.get("status") == "SUCCESS":
                        added_cards.append(normalize_product_card(target_product))
                tool_data = dict(last_res)
                if added_cards:
                    tool_data["status"] = "SUCCESS"
                    tool_data["added_products"] = added_cards
                    ui_data = {
                        "cart": tool_data.get("cart"),
                        "products": added_cards,
                    }
            suggested = ["Proceed to checkout", "View my cart", "What promo codes can I use?"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent in ("CART_UPDATE", "CART_REMOVE"):
            response_style = "CART_ASSISTANCE"
            cart_res = await customer_tools.get_my_cart(user.user_id, user_jwt=user.raw_token)
            if cart_res.get("status") != "SUCCESS":
                return "customer_tools.get_my_cart", cart_res, None, response_style, suggested

            full_cart = cart_res.get("cart") or {}
            items = full_cart.get("items") or []
            if not items:
                tool_data = {"status": "SUCCESS", "message": "Your shopping cart is already empty.", "cart": full_cart}
                ui_data = {"cart": full_cart}
                return "customer_tools.get_my_cart", tool_data, ui_data, response_style, suggested

            if intent == "CART_REMOVE":
                lower_msg = (message or "").lower()
                # Check "remove all ... except <item>" or "keep only <item>"
                except_match = re.search(
                    r"\b(?:except(?:\s+for)?|other\s+than|leaving\s+only|keeping\s+only|keep\s+only)\b\s+(.+?)$",
                    lower_msg,
                )
                if except_match:
                    keep_raw = re.sub(
                        r"\b(?:in\s+(?:my\s+)?cart|from\s+(?:my\s+)?cart|the|my|item|items|product|products|please)\b",
                        " ",
                        except_match.group(1),
                    )
                    keep_query = " ".join(keep_raw.split())
                    kept_items = self._find_matching_cart_items(items, keep_query)
                    if not kept_items:
                        cart_names = ", ".join(str(i.get("name") or i.get("productName")) for i in items)
                        tool_data = {
                            "status": "NOT_FOUND",
                            "message": (
                                f"'{keep_query}' is not currently in your cart, so no items were removed. "
                                f"Items currently in your cart: {cart_names}."
                            ),
                            "cart": full_cart,
                        }
                        ui_data = {"cart": full_cart}
                        return "customer_tools.get_my_cart", tool_data, ui_data, response_style, suggested

                    keep_ids = {int(it["id"]) for it in kept_items if it.get("id")}
                    to_remove = [it for it in items if int(it.get("id") or 0) not in keep_ids]
                    if not to_remove:
                        tool_data = {
                            "status": "SUCCESS",
                            "message": "Only the requested item(s) are already in your cart; nothing else needed removal.",
                            "cart": full_cart,
                        }
                        ui_data = {"cart": full_cart}
                        return "customer_tools.get_my_cart", tool_data, ui_data, response_style, suggested

                    tool_executed = "customer_tools.remove_my_cart_item"
                    latest_cart = full_cart
                    for rem in to_remove:
                        rem_res = await customer_tools.remove_my_cart_item(
                            user.user_id, int(rem["id"]), confirmed=True, user_jwt=user.raw_token
                        )
                        if rem_res.get("status") != "SUCCESS":
                            return tool_executed, rem_res, {"cart": latest_cart}, response_style, suggested
                        latest_cart = rem_res.get("cart") or latest_cart
                    tool_data = {
                        "status": "SUCCESS",
                        "kept_items": [i.get("name") for i in kept_items],
                        "removed_count": len(to_remove),
                        "cart": latest_cart,
                    }
                    ui_data = {"cart": latest_cart}
                    return tool_executed, tool_data, ui_data, response_style, suggested

                # Check bulk "clear cart" / "remove all items" / "delete them from my cart"
                wants_clear_all = bool(
                    re.search(r"\b(?:clear|empty)\s+(?:my\s+|the\s+)?cart\b", lower_msg)
                    or re.search(
                        r"\b(?:all(?:\s+of)?(?:\s+the)?\s+(?:items?|products?)|everything|all\s+from\s+(?:my\s+)?cart|them(?:\s+all)?|remove\s+all|delete\s+all)\b",
                        lower_msg,
                    )
                )
                if wants_clear_all:
                    tool_executed = "customer_tools.clear_my_cart"
                    tool_data = await customer_tools.clear_my_cart(user.user_id, confirmed=True, user_jwt=user.raw_token)
                    if tool_data.get("status") == "SUCCESS":
                        empty_cart = tool_data.get("cart") or {"items": [], "totalItems": 0, "subtotal": 0}
                        ui_data = {"cart": empty_cart}
                    return tool_executed, tool_data, ui_data, response_style, suggested

            matched_item = self._match_cart_item(items, ctx.cleaned_product_query or message)
            if not matched_item:
                tool_executed = "customer_tools.get_my_cart"
                tool_data = {
                    "status": "NOT_FOUND",
                    "message": "That item was not found in your cart. Tell me the exact item name from your cart.",
                    "cart": full_cart,
                }
                ui_data = {"cart": full_cart}
                return tool_executed, tool_data, ui_data, response_style, suggested

            if intent == "CART_REMOVE":
                tool_executed = "customer_tools.remove_my_cart_item"
                tool_data = await customer_tools.remove_my_cart_item(user.user_id, int(matched_item["id"]), confirmed=True, user_jwt=user.raw_token)
            else:
                tool_executed = "customer_tools.update_my_cart_item"
                tool_data = await customer_tools.update_my_cart_item(user.user_id, int(matched_item["id"]), ctx.quantity, user_jwt=user.raw_token)

            if tool_data.get("status") == "SUCCESS":
                ui_data = {"cart": tool_data.get("cart")}
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- CUSTOMER ORDERS & AFTER-SALES ----
        if intent == "ORDER_TRACKING":
            response_style = "ORDER_SUPPORT"
            if ctx.order_no:
                tool_executed = "customer_tools.track_my_order"
                tool_data = await customer_tools.track_my_order(user.user_id, ctx.order_no, user_jwt=user.raw_token)
            else:
                tool_executed = "customer_tools.get_my_orders"
                tool_data = await customer_tools.get_my_orders(user.user_id, user_jwt=user.raw_token)
            suggested = ["Show my order history", "How do returns work?", "View my cart"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "ORDER_LIST":
            response_style = "ORDER_SUPPORT"
            tool_executed = "customer_tools.get_my_orders"
            tool_data = await customer_tools.get_my_orders(user.user_id, user_jwt=user.raw_token)
            suggested = ["Check my return or refund status", "View my cart", "Recommend top smartphones"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "AFTER_SALES_REQUEST":
            response_style = "ORDER_SUPPORT"
            orders_res = await customer_tools.get_my_orders(user.user_id, user_jwt=user.raw_token)
            if orders_res.get("status") != "SUCCESS":
                return "customer_tools.get_my_orders", orders_res, None, response_style, suggested

            orders = orders_res.get("orders") or []
            if not orders:
                return (
                    "customer_tools.get_my_orders",
                    {"status": "NOT_FOUND", "message": "You have no orders on your account yet."},
                    None,
                    response_style,
                    suggested,
                )

            lower_msg = (message or "").lower()
            case_type = "RETURN" if re.search(r"\b(?:return|refund|exchange|replace)\b", lower_msg) else "CANCELLATION"
            required_status = "DELIVERED" if case_type == "RETURN" else "PROCESSING"

            candidate_orders = (
                [o for o in orders if str(o.get("orderNo") or "").upper() == ctx.order_no]
                if ctx.order_no
                else orders
            )
            if ctx.order_no and not candidate_orders:
                return (
                    "customer_tools.get_my_orders",
                    {"status": "NOT_FOUND", "message": f"Order {ctx.order_no} was not found on your account."},
                    None,
                    response_style,
                    suggested,
                )

            wants_all = bool(
                re.search(r"\b(?:all(?:\s+the)?\s+(?:items?|products?)|entire\s+order|whole\s+order|everything)\b", lower_msg)
            )
            cleaned_item_q = re.sub(
                r"\b(?:request|submit|initiate|file|please|can|you|i|want|to|for|my|the|a|order|orders|cancellation|cancel|return|refund|exchange|replace|specific|product|products|item|items|from|in|of|all|entire|whole|everything|this|that)\b",
                " ",
                re.sub(r"\bEDK-[A-Z0-9]{4,}\b", " ", lower_msg, flags=re.IGNORECASE),
            )
            prod_query = " ".join(cleaned_item_q.split())

            target_order: Optional[Dict[str, Any]] = None
            target_items: List[Dict[str, Any]] = []

            if wants_all or not prod_query:
                eligible_orders = []
                for o in candidate_orders:
                    elig = [
                        it
                        for it in (o.get("orderItem") or [])
                        if str(it.get("fulfillmentStatus") or "").upper() == required_status
                    ]
                    if elig:
                        eligible_orders.append((o, elig))
                if not eligible_orders:
                    msg_hint = (
                        "Only delivered items (within 7 days of delivery) can be returned."
                        if case_type == "RETURN"
                        else "Only items currently in PROCESSING status (before shipping) can be cancelled."
                    )
                    return (
                        "customer_tools.get_my_orders",
                        {"status": "ERROR", "message": f"No eligible items were found to {case_type.lower()}. {msg_hint}", "orders": candidate_orders[:5]},
                        None,
                        response_style,
                        suggested,
                    )
                if len(eligible_orders) > 1 and not ctx.order_no:
                    total_items = sum(len(items) for _, items in eligible_orders)
                    orders_payload = [
                        {
                            "orderNo": o.get("orderNo"),
                            "items": [
                                {"orderItemId": int(it["id"]), "quantity": int(it.get("quantity") or 1)}
                                for it in items
                                if it.get("id")
                            ],
                        }
                        for o, items in eligible_orders
                    ]
                    phrase = "return all products" if case_type == "RETURN" else "cancel all products"
                    action = PendingAction(
                        action_type="USER_BULK_AFTER_SALES",
                        tool_name="customer_tools.request_after_sales_case",
                        summary=f"Submit {case_type.lower()} request for all {total_items} eligible item(s) across {len(eligible_orders)} order(s).",
                        payload={"case_type": case_type, "orders": orders_payload},
                        required_phrase=phrase,
                        extra_phrases={
                            f"{case_type.lower()} all orders",
                            f"{case_type.lower()} all",
                            f"{case_type.lower()} all items",
                        },
                        risk_reason=f"This submits a {case_type.lower()} request for every eligible product across all your orders at once.",
                    )
                    confirmation_guard.set_pending(user.user_id, conversation_id, action)
                    return (
                        "customer_tools.request_after_sales_case",
                        {
                            "status": "CONFIRMATION_REQUIRED",
                            "prompt_markdown": confirmation_guard.format_prompt(action),
                            "orders": [o for o, _ in eligible_orders[:5]],
                        },
                        None,
                        response_style,
                        [phrase, "okey", "cancel"],
                    )
                target_order, target_items = eligible_orders[0]
            else:
                ineligible_matches: List[str] = []
                for o in candidate_orders:
                    o_items = o.get("orderItem") or []
                    matched = self._find_matching_cart_items(o_items, prod_query)
                    if matched:
                        elig = [
                            it
                            for it in matched
                            if str(it.get("fulfillmentStatus") or "").upper() == required_status
                        ]
                        if elig:
                            target_order = o
                            target_items = elig
                            break
                        for it in matched:
                            ineligible_matches.append(
                                f"{it.get('name')} (Order {o.get('orderNo')}, status: {it.get('fulfillmentStatus')})"
                            )
                if not target_order or not target_items:
                    if ineligible_matches:
                        msg = (
                            f"Found matching item(s) {', '.join(ineligible_matches)}, which are not currently eligible for "
                            f"{case_type.lower()} (requires {required_status} status)."
                        )
                    else:
                        msg = f"No ordered product matching '{prod_query}' was found in your orders."
                    return "customer_tools.get_my_orders", {"status": "NOT_FOUND", "message": msg}, None, response_style, suggested

            req_items = [
                {
                    "orderItemId": int(it["id"]),
                    "quantity": min(ctx.quantity, int(it.get("quantity") or 1)) if len(target_items) == 1 else int(it.get("quantity") or 1),
                }
                for it in target_items
                if it.get("id")
            ]
            tool_executed = "customer_tools.request_after_sales_case"
            tool_data = await customer_tools.request_after_sales_case(
                user_id=user.user_id,
                order_no=str(target_order.get("orderNo")),
                case_type=case_type,
                items=req_items,
                reason_code="CUSTOMER_REQUEST",
                customer_note=message[:300],
                confirmed=True,
                user_jwt=user.raw_token,
            )
            if tool_data.get("status") == "SUCCESS":
                ui_data = {"after_sales_cases": tool_data.get("cases") or []}
            suggested = ["Check my return or refund status", "Show my recent orders"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent == "AFTER_SALES":
            response_style = "ORDER_SUPPORT"
            tool_executed = "customer_tools.get_my_after_sales"
            tool_data = await customer_tools.get_my_after_sales(user.user_id, user_jwt=user.raw_token)
            suggested = ["Show my recent orders", "What is the return policy?"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- DISCOUNT DISCOVERY ----
        if intent == "DISCOUNT_DISCOVERY":
            response_style = "PRODUCT_RECOMMENDATION"
            tool_executed = "retrieval_service.retrieve_discounted_products"
            products, categories = await self.retriever.retrieve_discounted_products(ctx.categories, limit=6)
            cards = [normalize_product_card(p) for p in products]
            tool_data = {"status": "SUCCESS", "products": cards, "available_categories": categories}
            if cards:
                ui_data = {"products": cards}
            suggested = ["Compare the top two", "Add the first one to my cart", "View my cart"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- PRODUCT DISCOVERY / COMPARISON / DETAILS ----
        if intent == "PRODUCT_COMPARISON":
            response_style = "PRODUCT_COMPARISON"
            tool_executed = "retrieval_service.resolve_comparison_products"
            products, categories = await self.retriever.resolve_comparison_products(message, ctx, recent_products)
            cards = [normalize_product_card(p) for p in products]
            tool_data = {"status": "SUCCESS", "products": cards, "available_categories": categories}
            if cards:
                ui_data = {"products": cards}
            suggested = ["Add the first one to my cart", "Compare top laptops", "Show smartphones under ₹1,20,000"]
            return tool_executed, tool_data, ui_data, response_style, suggested

        if intent in ("PRODUCT_RECOMMENDATION", "PRODUCT_DETAILS"):
            response_style = "PRODUCT_RECOMMENDATION" if intent == "PRODUCT_RECOMMENDATION" else "PRODUCT_DETAILS"
            tool_executed = "retrieval_service.retrieve_products"
            products, categories = await self.retriever.retrieve_products(message, ctx, limit=5)
            cards = [normalize_product_card(p) for p in products]
            tool_data = {"status": "SUCCESS", "products": cards, "available_categories": categories}
            if not cards and ctx.categories and (ctx.max_price is not None or ctx.min_price is not None):
                alternatives = await self.retriever.retrieve_price_alternatives(ctx, limit=3)
                if alternatives:
                    alt_cards = [normalize_product_card(p) for p in alternatives]
                    cat_label = ", ".join(ctx.categories)
                    if ctx.max_price is not None:
                        lowest_price = min(float(p.get("price") or 0) for p in alt_cards)
                        tool_data["filter_note"] = (
                            f"No {cat_label} found under ₹{ctx.max_price:,.2f} "
                            f"(starting from ₹{lowest_price:,.2f})"
                        )
                    else:
                        tool_data["filter_note"] = f"No {cat_label} found above ₹{ctx.min_price:,.2f}"
                    tool_data["alternatives"] = alt_cards
                    ui_data = {"products": alt_cards}
            elif cards:
                ui_data = {"products": cards}
            suggested = (
                ["Compare the top two", "Add the first one to my cart", "Show my cart"]
                if cards
                else ["Suggest a laptop for programming", "Show Smartphones", "View my cart"]
            )
            return tool_executed, tool_data, ui_data, response_style, suggested

        # ---- PAYMENT / GENERAL CHAT ----
        if intent == "PAYMENT_HELP":
            response_style = "GENERAL_CHAT"
            tool_data = {
                "status": "SUCCESS",
                "policies": {
                    "payment_methods": ["Razorpay Online (UPI, Cards, Netbanking)", "Cash on Delivery (COD)"],
                    "tax": "5% GST applied at checkout",
                    "shipping": "Free above ₹1,000, otherwise ₹99",
                    "coupons": {"EDKART10": "10% off", "SUPER20": "20% off"},
                },
            }
            return "store_policies", tool_data, None, response_style, suggested

        # General greeting / open-ended support: provide available categories for grounding
        try:
            catalog = await self.retriever.get_catalog()
            categories = sorted({str(p.get("category")).strip() for p in catalog if p.get("category")})
            tool_data = {"status": "SUCCESS", "available_categories": categories}
        except Exception:
            tool_data = {"status": "SUCCESS", "available_categories": []}

        return None, tool_data, None, "GENERAL_CHAT", suggested

    async def _generate_response(
        self,
        *,
        user: AuthenticatedUser,
        message: str,
        intent: str,
        response_style: str,
        tool_data: Dict[str, Any],
        history: List[Dict[str, str]],
    ) -> str:
        # Fast-path simple greeting to save unnecessary LLM API calls
        if intent == "GENERAL_CHAT" and re.match(r"^(?:hi|hello|hey|thanks|thank\s+you)[!.\s]*$", message.strip(), re.IGNORECASE):
            name = f" {user.full_name.split()[0]}" if user.full_name else ""
            if user.role == "SELLER":
                return (
                    f"Hello{name}! I'm your EdKart Seller Copilot. Ask me about your **low-stock alerts**, "
                    f"**sales & profit analytics**, **orders**, or **return requests**."
                )
            return (
                f"Hello{name}! Welcome to **EdKart**. I can help you **discover or compare products**, "
                f"**manage your shopping cart**, **track orders**, or answer **payment & return questions**. "
                f"What are you looking for today?"
            )

        if not self.provider.is_configured():
            return format_fallback_response(
                intent,
                tool_data,
                notice="AI model key is not configured; showing verified store data.",
            )

        system_prompt = build_system_prompt(user.role, response_style)
        data_snapshot = json.dumps(tool_data, ensure_ascii=False, default=str)[:9000]
        user_prompt = (
            f"USER QUESTION:\n{message}\n\n"
            f"[RETRIEVED_STORE_DATA]\n{data_snapshot}\n[/RETRIEVED_STORE_DATA]\n\n"
            f"Answer the user accurately using ONLY facts from [RETRIEVED_STORE_DATA] and the EdKart store policies."
        )

        try:
            answer = await self.provider.generate(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                history=history,
            )
            # Never allow LLM prose to claim a /checkout redirect unless REDIRECT_CHECKOUT actually fired
            if (
                tool_data.get("action") != "REDIRECT_CHECKOUT"
                and re.search(r"redirect(?:ing|ed)?\s+(?:you\s+)?(?:now\s+)?to\s+`?/checkout", answer or "", re.IGNORECASE)
            ):
                return format_fallback_response(intent, tool_data)
            return answer
        except LLMAuthError:
            logger.error("LLM authentication failed; returning safe grounded fallback.")
            return format_fallback_response(
                intent,
                tool_data,
                notice="AI provider authentication is unavailable; showing verified store data.",
            )
        except LLMRateLimitError:
            logger.warning("LLM rate-limited; returning safe grounded fallback.")
            return format_fallback_response(
                intent,
                tool_data,
                notice="The AI assistant is experiencing high traffic right now; here is your live store data.",
            )
        except LLMTimeoutError:
            logger.warning("LLM timed out; returning safe grounded fallback.")
            return format_fallback_response(
                intent,
                tool_data,
                notice="The AI response took longer than expected; here is your live store data.",
            )
        except LLMProviderError as exc:
            logger.warning("LLM provider error (%s); returning safe grounded fallback.", type(exc).__name__)
            return format_fallback_response(
                intent,
                tool_data,
                notice="Showing verified live store data while AI generation is temporarily unavailable.",
            )

    async def _resolve_multi_cart_products(
        self,
        message: str,
        ctx: ExtractedContext,
        recent_products: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        if ctx.ordinal_index is not None:
            single = await self.retriever.resolve_single_product(message, ctx, recent_products)
            return [single] if single else []

        cleaned = re.sub(
            r"\b(?:add|put|also|too|to|into|in|my|the|a|an|cart|please|both)\b",
            " ",
            (message or "").lower(),
        )
        parts = [p.strip() for p in re.split(r"\s*(?:,|\band\b|&)\s*", cleaned) if p.strip()]
        if len(parts) > 1:
            resolved: List[Dict[str, Any]] = []
            seen_ids = set()
            for part in parts:
                part_tokens = [t for t in re.findall(r"[a-z0-9]+", part) if len(t) > 1]
                if not part_tokens:
                    continue
                match_recent = next(
                    (
                        rp
                        for rp in recent_products
                        if all(
                            tok in f"{rp.get('name', '')} {rp.get('brand', '')} {rp.get('category', '')}".lower()
                            for tok in part_tokens
                        )
                    ),
                    None,
                )
                candidate = match_recent
                if not candidate:
                    part_ctx = context_manager.extract(part)
                    candidate = await self.retriever.resolve_single_product(part, part_ctx, recent_products)
                if candidate and candidate.get("id") and candidate["id"] not in seen_ids:
                    seen_ids.add(candidate["id"])
                    resolved.append(candidate)
            if resolved:
                return resolved

        single = await self.retriever.resolve_single_product(message, ctx, recent_products)
        return [single] if single else []

    @staticmethod
    def _is_pure_category_reference(query: str, categories: List[str]) -> bool:
        tokens = [t for t in re.findall(r"[a-z0-9]+", (query or "").lower()) if len(t) > 1]
        if not tokens or not categories:
            return False
        cat_tokens = set()
        for cat in categories:
            for kw in CATEGORY_KEYWORDS.get(cat, []):
                cat_tokens.update(re.findall(r"[a-z0-9]+", kw.lower()))
        return all(t in cat_tokens for t in tokens)

    @staticmethod
    def _find_matching_cart_items(
        items: List[Dict[str, Any]],
        query: str,
        target_categories: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        tokens = [t for t in re.findall(r"[a-z0-9]+", (query or "").lower()) if len(t) > 1]
        if not tokens and not target_categories:
            return []
        target_cat_lower = {c.strip().lower() for c in (target_categories or []) if c}
        target_cat_kws = set()
        for cat in target_categories or []:
            target_cat_kws.update(kw.lower() for kw in CATEGORY_KEYWORDS.get(cat, []))

        matches: List[Dict[str, Any]] = []
        for item in items:
            name = str(item.get("name") or item.get("productName") or "").lower()
            category = str(item.get("category") or "").lower()
            desc = str(item.get("description") or "").lower()
            hay = f"{name} {category}".strip()
            if name and name in (query or "").lower():
                matches.append(item)
                continue
            if target_cat_lower and (
                category in target_cat_lower
                or any(re.search(rf"\b{re.escape(kw)}\b", f"{name} {desc}") for kw in target_cat_kws)
            ):
                matches.append(item)
                continue
            hits = sum(
                1
                for t in tokens
                if t in hay or (len(t) > 3 and t.endswith("s") and t[:-1] in hay)
            )
            if (len(tokens) <= 2 and hits == len(tokens)) or (len(tokens) > 2 and hits >= max(2, (len(tokens) + 1) // 2)):
                matches.append(item)
        return matches

    @staticmethod
    def _verify_query_matches_product(query: str, product: Dict[str, Any]) -> bool:
        tokens = [t for t in re.findall(r"[a-z0-9]+", (query or "").lower()) if len(t) > 1]
        if not tokens:
            return False
        hay = (
            f"{product.get('name', '')} {product.get('brand', '')} "
            f"{product.get('category', '')} {product.get('subcategory', '')}"
        ).lower()
        hits = sum(1 for t in tokens if t in hay)
        if len(tokens) <= 2:
            return hits == len(tokens)
        return hits >= max(2, (len(tokens) + 1) // 2)

    @staticmethod
    def _match_cart_item(
        items: List[Dict[str, Any]], query: str, allow_single_fallback: bool = True
    ) -> Optional[Dict[str, Any]]:
        tokens = [t for t in re.findall(r"[a-z0-9]+", (query or "").lower()) if len(t) > 1]
        best_item = None
        best_score = 0
        for item in items:
            name = str(item.get("name") or item.get("productName") or "").lower()
            category = str(item.get("category") or "").lower()
            hay = f"{name} {category}".strip()
            if name and name in (query or "").lower():
                return item
            score = sum(1 for t in tokens if t in hay)
            if score > best_score:
                best_score = score
                best_item = item
        if best_score > 0:
            if not allow_single_fallback and len(tokens) >= 2 and best_score < max(2, (len(tokens) + 1) // 2):
                return None
            return best_item
        return items[0] if (allow_single_fallback and len(items) == 1) else None

    async def _restore_pending_from_redis_safe(self, user_id: int) -> Optional[PendingAction]:
        try:
            ctx_data = await backend_client.get_ai_context(user_id)
            pa = ctx_data.get("pendingAction") if isinstance(ctx_data, dict) else None
            if not isinstance(pa, dict) or not pa.get("awaitingConfirmation"):
                return None
            if pa.get("toolName") != "removeFromWishlist":
                return None
            target_ids = [int(pid) for pid in (pa.get("targetProductIds") or [])]
            if not target_ids:
                return None
            return PendingAction(
                action_type="WISHLIST_REMOVE",
                tool_name="customer_tools.remove_wishlist_items",
                summary=f"Remove {len(target_ids)} item(s) from your wishlist.",
                payload={"product_ids": target_ids, "source": pa.get("source") or "WISHLIST"},
                required_phrase="remove both" if len(target_ids) == 2 else "remove all",
                extra_phrases={
                    "remove both", "both", "both of them", "all of them", "all",
                    "remove all", "remove all of them", "remove the first one", "the first one",
                    "first one", "first", "remove the second one", "the second one", "second one", "second",
                },
            )
        except Exception as exc:
            logger.debug("AI context Redis restore skipped for user_id=%s (%s)", user_id, type(exc).__name__)
            return None

    async def _sync_ai_context_safe(
        self,
        user_id: int,
        items: List[Dict[str, Any]],
        source: str,
        pending_action: Optional[Dict[str, Any]],
    ) -> None:
        try:
            shown = [
                {
                    "index": idx + 1,
                    "productId": int(it.get("productId") or it.get("id")),
                    "title": str(it.get("name") or ""),
                    "source": source,
                }
                for idx, it in enumerate(items[:20])
                if (it.get("productId") or it.get("id"))
            ]
            await backend_client.save_ai_context(
                user_id,
                {"lastShownItems": shown, "pendingAction": pending_action},
            )
        except Exception as exc:
            logger.debug("AI context Redis sync skipped for user_id=%s (%s)", user_id, type(exc).__name__)

    async def _execute_confirmed_action(
        self,
        *,
        user: AuthenticatedUser,
        action: PendingAction,
        followup_message: str = "",
    ) -> Tuple[str, Dict[str, Any], Optional[Dict[str, Any]], str, List[str]]:
        p = action.payload
        ui_data: Optional[Dict[str, Any]] = None
        response_style = "SELLER_OPERATIONS" if action.action_type.startswith("SELLER_") else "GENERAL_CHAT"
        suggested = self._default_suggestions(user.role)

        if action.action_type == "WISHLIST_REMOVE":
            response_style = "CART_ASSISTANCE"
            candidate_ids = [int(pid) for pid in (p.get("product_ids") or [])]
            target_ids = resolve_followup_product_ids(followup_message, candidate_ids) or candidate_ids
            tool_data = await customer_tools.remove_wishlist_items(
                user.user_id, product_ids=target_ids, remove_all=False, confirmed=True, user_jwt=user.raw_token
            )
            data_obj = tool_data.get("data") if isinstance(tool_data.get("data"), dict) else {}
            wl = data_obj.get("wishlist") or tool_data.get("wishlist") or {"items": [], "totalItems": 0}
            await self._sync_ai_context_safe(user.user_id, wl.get("items") or [], "WISHLIST", None)
            ui_data = {"wishlist": wl}
            suggested = ["Show my wishlist", "View my cart"]
            return action.tool_name, tool_data, ui_data, response_style, suggested

        if action.action_type == "SELLER_CREATE_DISCOUNT":
            tool_data = await seller_tools.create_my_discount(**p, confirmed=True, user_jwt=user.raw_token)
            if tool_data.get("status") == "SUCCESS":
                refreshed = await seller_tools.get_my_products(p["seller_id"], user_jwt=user.raw_token)
                ui_data = {
                    "products": [normalize_product_card(it) for it in (refreshed.get("products") or [])[:10]],
                    "discounts": tool_data.get("discounts") or [],
                }
        elif action.action_type == "SELLER_DEACTIVATE_DISCOUNT":
            tool_data = await seller_tools.deactivate_my_discount(
                p["seller_id"], p["discount_id"], confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "SELLER_DELETE_PRODUCT":
            tool_data = await seller_tools.delete_my_products(
                p["seller_id"], p["product_ids"], confirmed=True, user_jwt=user.raw_token
            )
            if tool_data.get("status") == "SUCCESS":
                refreshed = await seller_tools.get_my_products(p["seller_id"], user_jwt=user.raw_token)
                ui_data = {"products": [normalize_product_card(it) for it in (refreshed.get("products") or [])[:10]]}
        elif action.action_type == "SELLER_STOCK_UPDATE":
            updates = p["updates"]
            if len(updates) == 1 and "stock" in updates[0]:
                tool_data = await seller_tools.update_my_stock(
                    p["seller_id"], updates[0]["productId"], updates[0]["stock"], confirmed=True, user_jwt=user.raw_token
                )
            else:
                tool_data = await seller_tools.batch_update_my_stock(
                    p["seller_id"], updates, confirmed=True, user_jwt=user.raw_token
                )
            if tool_data.get("status") == "SUCCESS":
                refreshed = await seller_tools.get_my_products(p["seller_id"], user_jwt=user.raw_token)
                ui_data = {"products": [normalize_product_card(it) for it in (refreshed.get("products") or [])[:10]]}
        elif action.action_type == "SELLER_ORDER_STATUS_UPDATE":
            tool_data = await seller_tools.update_my_order_status(
                p["seller_id"], p["order_no"], p["status"], confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "SELLER_AFTER_SALES_DECISION":
            tool_data = await seller_tools.decide_my_after_sales(
                p["seller_id"], p["case_id"], p["decision"], confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "SELLER_AFTER_SALES_RECEIVED":
            tool_data = await seller_tools.receive_my_return(
                p["seller_id"], p["case_id"], confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "USER_BULK_AFTER_SALES":
            response_style = "ORDER_SUPPORT"
            case_type = p["case_type"]
            submitted_cases = []
            errors = []
            for entry in p["orders"]:
                order_no = entry.get("orderNo")
                items = entry.get("items") or []
                if not order_no or not items:
                    continue
                res = await customer_tools.request_after_sales_case(
                    user_id=user.user_id,
                    order_no=order_no,
                    case_type=case_type,
                    reason_code="CUSTOMER_REQUEST",
                    customer_note=f"Bulk {case_type.lower()} requested via AI assistant",
                    items=items,
                    confirmed=True,
                    user_jwt=user.raw_token,
                )
                if res.get("status") == "SUCCESS":
                    submitted_cases.extend(res.get("cases") or [])
                else:
                    errors.append(f"{order_no}: {res.get('message', 'failed')}")
            tool_data = {
                "status": "SUCCESS" if submitted_cases else "ERROR",
                "case_type": case_type,
                "cases_count": len(submitted_cases),
                "cases": submitted_cases,
                "errors": errors,
            }
            ui_data = {"after_sales_cases": submitted_cases} if submitted_cases else None
        elif action.action_type == "ADMIN_MODERATE_SELLER":
            response_style = "ADMIN_OPERATIONS"
            tool_data = await admin_tools.update_seller_status(
                p["seller_id"], p["status"], p.get("reason", ""), confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "ADMIN_MODERATE_USER":
            response_style = "ADMIN_OPERATIONS"
            tool_data = await admin_tools.update_user_status(
                p["user_id"], p["status"], p.get("reason", ""), confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "ADMIN_RESOLVE_REPORT":
            response_style = "ADMIN_OPERATIONS"
            tool_data = await admin_tools.resolve_report(
                p["report_id"], p["status"], p.get("account_action", "NONE"), p.get("admin_note", ""), confirmed=True, user_jwt=user.raw_token
            )
        elif action.action_type == "ADMIN_BULK_MODERATE":
            response_style = "ADMIN_OPERATIONS"
            updated = 0
            if p["target"] == "SELLERS":
                res = await admin_tools.list_sellers(user_jwt=user.raw_token)
                for s in (res.get("sellers") or []):
                    await admin_tools.update_seller_status(int(s["id"]), p["status"], p["reason"], confirmed=True, user_jwt=user.raw_token)
                    updated += 1
            else:
                res = await admin_tools.list_users(user_jwt=user.raw_token)
                for u in (res.get("users") or []):
                    if str(u.get("role", "")).upper() == "ADMIN":
                        continue
                    await admin_tools.update_user_status(int(u["id"]), p["status"], p["reason"], confirmed=True, user_jwt=user.raw_token)
                    updated += 1
            tool_data = {"status": "SUCCESS", "target": p["target"], "new_status": p["status"], "updated_count": updated}
        else:
            tool_data = {"status": "ERROR", "message": "Unsupported confirmed action."}

        return action.tool_name, tool_data, ui_data, response_style, suggested

    @staticmethod
    def _parse_admin_moderation_status(lower_msg: str) -> str:
        return parse_admin_moderation_status(lower_msg)

    @staticmethod
    async def _resolve_admin_user_id(message: str, user_jwt: Optional[str]):
        id_m = re.search(r"#(\d+)", message) or re.search(r"\b(?:user|customer)\s*(?:id\s*)?#?\s*(\d+)\b", message, re.IGNORECASE)
        if id_m:
            return int(id_m.group(1)), None
        email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", message)
        if email_m:
            email = email_m.group(0).lower()
            res = await admin_tools.list_users(q=email, user_jwt=user_jwt)
            matches = [u for u in (res.get("users") or []) if str(u.get("email", "")).lower() == email]
            if len(matches) == 1:
                return int(matches[0]["id"]), None
            return None, f"Could not find a unique user matching `{email}`. Please specify the user `#ID`."
        return None, "Please specify the user `#ID` or email (for example: `reactivate user #4`)."

    @staticmethod
    async def _resolve_admin_seller_id(message: str, user_jwt: Optional[str]):
        id_m = re.search(r"#(\d+)", message) or re.search(r"\b(?:seller|merchant|vendor)\s*(?:id\s*)?#?\s*(\d+)\b", message, re.IGNORECASE)
        if id_m:
            return int(id_m.group(1)), None
        email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", message)
        if email_m:
            email = email_m.group(0).lower()
            res = await admin_tools.list_sellers(q=email, user_jwt=user_jwt)
            matches = [s for s in (res.get("sellers") or []) if str(s.get("businessEmail", "")).lower() == email]
            if len(matches) == 1:
                return int(matches[0]["id"]), None
            return None, f"Could not find a unique seller matching `{email}`. Please specify the seller `#ID`."
        return None, "Please specify the seller `#ID` or business email (for example: `reactivate seller #2`)."

    @staticmethod
    def _default_suggestions(role: str) -> List[str]:
        if (role or "").upper() == "SELLER":
            return ["Show low stock alerts", "Summarize my sales & profit", "Check my pending orders"]
        if (role or "").upper() == "ADMIN":
            return ["Show platform analytics", "Any pending return requests?", "Show recent platform orders"]
        return ["Suggest a laptop for programming", "View my cart", "Show my recent orders"]


chat_service = ChatOrchestrationService()
