import json
import logging
import uuid
from typing import Any, Dict, List, Optional

import httpx

from app.config.settings import settings

logger = logging.getLogger(__name__)


class McpClientError(Exception):
    """Sanitized error raised when communicating with the independent MCP server."""

    def __init__(self, user_message: str, status_code: Optional[int] = None):
        super().__init__(user_message)
        self.user_message = user_message
        self.status_code = status_code


class McpClient:
    """Async Streamable HTTP JSON-RPC 2.0 client for the independent EdKart MCP Server."""

    def __init__(self):
        self._client: Optional[httpx.AsyncClient] = None

    def is_enabled(self) -> bool:
        return bool(settings.MCP_ENABLED and (settings.MCP_SERVER_URL or "").strip() and (settings.MCP_AUTH_TOKEN or "").strip())

    def _base_url(self) -> str:
        base = (settings.MCP_SERVER_URL or "").strip().rstrip("/")
        if base.endswith("/mcp"):
            base = base[:-4]
        return base

    def _endpoint(self) -> str:
        return f"{self._base_url()}/mcp"

    def _health_endpoint(self) -> str:
        return f"{self._base_url()}/health"

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            timeout = settings.MCP_TIMEOUT_SECONDS or 10.0
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(timeout, connect=5.0),
                limits=httpx.Limits(max_connections=40, max_keepalive_connections=15),
            )
        return self._client

    async def aclose(self) -> None:
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    async def health_check(self) -> Dict[str, Any]:
        if not self.is_enabled():
            return {"enabled": False, "status": "DISABLED"}
        try:
            resp = await self._get_client().get(self._health_endpoint())
            if resp.status_code == 200:
                return {"enabled": True, "status": "UP", "details": resp.json()}
            return {"enabled": True, "status": "DEGRADED", "code": resp.status_code}
        except Exception as exc:
            return {"enabled": True, "status": "DOWN", "error": type(exc).__name__}

    def _build_headers(self, user_jwt: Optional[str] = None) -> Dict[str, str]:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "X-MCP-Token": settings.MCP_AUTH_TOKEN.strip(),
        }
        if user_jwt:
            headers["Authorization"] = f"Bearer {user_jwt}"
        return headers

    @staticmethod
    def _parse_rpc_response(resp: httpx.Response) -> Dict[str, Any]:
        ctype = (resp.headers.get("content-type") or "").lower()
        if "text/event-stream" in ctype:
            last_obj: Dict[str, Any] = {}
            for line in resp.text.splitlines():
                if line.startswith("data:"):
                    raw = line[5:].strip()
                    if raw:
                        last_obj = json.loads(raw)
            return last_obj
        return resp.json() if resp.content else {}

    async def _rpc(self, method: str, params: Dict[str, Any], user_jwt: Optional[str] = None) -> Dict[str, Any]:
        payload = {
            "jsonrpc": "2.0",
            "id": str(uuid.uuid4()),
            "method": method,
            "params": params,
        }
        try:
            resp = await self._get_client().post(
                self._endpoint(),
                headers=self._build_headers(user_jwt),
                json=payload,
            )
            if resp.status_code in (401, 403):
                raise McpClientError("You are not authorized to perform this action.", status_code=resp.status_code)
            if resp.status_code == 429:
                raise McpClientError("Too many requests to the commerce tool server. Please retry shortly.", status_code=429)
            if resp.status_code >= 400:
                raise McpClientError(f"MCP server returned status {resp.status_code}.", status_code=resp.status_code)

            rpc_data = self._parse_rpc_response(resp)
            if "error" in rpc_data and rpc_data["error"]:
                err = rpc_data["error"]
                raise McpClientError(str(err.get("message") or "MCP protocol error"), status_code=502)
            return rpc_data.get("result") or {}
        except McpClientError:
            raise
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            logger.warning("MCP server unreachable (%s) for %s", type(exc).__name__, method)
            raise McpClientError("EdKart tool service is temporarily unreachable. Please try again shortly.", status_code=503)
        except httpx.HTTPError as exc:
            logger.warning("MCP HTTP error (%s) for %s", type(exc).__name__, method)
            raise McpClientError("Unable to reach EdKart tool service.", status_code=502)

    async def list_tools(self, user_jwt: Optional[str] = None) -> List[Dict[str, Any]]:
        result = await self._rpc("tools/list", {}, user_jwt=user_jwt)
        tools = result.get("tools") or []
        return tools if isinstance(tools, list) else []

    async def call_tool(
        self,
        name: str,
        arguments: Optional[Dict[str, Any]] = None,
        *,
        user_jwt: Optional[str] = None,
    ) -> Dict[str, Any]:
        result = await self._rpc(
            "tools/call",
            {"name": name, "arguments": arguments or {}},
            user_jwt=user_jwt,
        )

        payload: Dict[str, Any] = {}
        if isinstance(result.get("structuredContent"), dict):
            payload = result["structuredContent"]
        else:
            content = result.get("content") or []
            if isinstance(content, list) and content:
                text = content[0].get("text") if isinstance(content[0], dict) else None
                if text:
                    try:
                        payload = json.loads(text)
                    except Exception:
                        payload = {"status": "SUCCESS", "message": text}

        if result.get("isError"):
            msg = payload.get("message") or "Tool execution failed."
            status_code = payload.get("statusCode") or 400
            raise McpClientError(str(msg), status_code=int(status_code))

        return payload


mcp_client = McpClient()
