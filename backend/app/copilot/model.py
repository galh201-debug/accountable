"""The model the Copilot talks to: OpenRouter's chat completions, and its failures in plain words."""

from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from .. import settings

DEFAULT_MODEL = "openrouter/free"
DEFAULT_BASE_URL = "https://openrouter.ai/api/v1"
TIMEOUT_SECONDS = 60

# R-COP-19, R-COP-20: what the panel says for each kind of problem.
PROBLEM_WORDS = {
    "no_key": "The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then start Accountable again.",
    "bad_key": "OpenRouter didn't accept the key. Check OPENROUTER_API_KEY.",
    "minute_limit": "The Copilot has reached OpenRouter's limit for this minute. Wait a minute and try again.",
    "day_limit": (
        "The Copilot has used today's free requests on OpenRouter. "
        "Try again tomorrow, or add credits to the OpenRouter account."
    ),
    "unreachable": "Can't reach OpenRouter. Check your internet connection.",
    "timeout": "The model took too long to answer. Try again.",
    "other": "The Copilot couldn't answer. Try again.",
    "too_many_steps": "The Copilot stopped after 8 steps without an answer. Try asking something narrower.",
}


class CopilotProblem(Exception):
    def __init__(self, kind: str):
        super().__init__(kind)
        self.kind = kind

    @property
    def words(self) -> str:
        return PROBLEM_WORDS[self.kind]


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: str  # JSON text, as the model wrote it


@dataclass(frozen=True)
class ModelReply:
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)


class ModelClient(Protocol):
    @property
    def ready(self) -> bool: ...

    @property
    def name(self) -> str: ...

    def reply(self, messages: list[dict], tools: list[dict]) -> ModelReply: ...


class OpenRouterModel:
    def __init__(
        self,
        key: str | None,
        name: str = DEFAULT_MODEL,
        base_url: str = DEFAULT_BASE_URL,
        transport: httpx.BaseTransport | None = None,
    ):
        self._key = key
        self._name = name
        self._url = f"{base_url.rstrip('/')}/chat/completions"
        self._transport = transport

    @classmethod
    def from_settings(cls) -> "OpenRouterModel":
        """R-COP-17: the key and the model are settings; an empty model setting means the default."""
        return cls(
            settings.get("OPENROUTER_API_KEY"),
            settings.get("OPENROUTER_MODEL") or DEFAULT_MODEL,
            settings.get("OPENROUTER_BASE_URL") or DEFAULT_BASE_URL,
        )

    @property
    def ready(self) -> bool:
        return bool(self._key)

    @property
    def name(self) -> str:
        return self._name

    def reply(self, messages: list[dict], tools: list[dict]) -> ModelReply:
        if not self._key:
            raise CopilotProblem("no_key")
        body = {"model": self._name, "messages": messages, "tools": tools}
        headers = {"Authorization": f"Bearer {self._key}"}
        try:
            with httpx.Client(timeout=TIMEOUT_SECONDS, transport=self._transport) as client:
                response = client.post(self._url, json=body, headers=headers)
        except httpx.TimeoutException as error:
            raise CopilotProblem("timeout") from error
        except (httpx.TransportError, httpx.InvalidURL) as error:
            raise CopilotProblem("unreachable") from error
        except httpx.HTTPError as error:  # anything else httpx raises, such as a reply it can't decode
            raise CopilotProblem("other") from error
        return _read(response)


def _read(response: httpx.Response) -> ModelReply:
    payload = _json(response)
    error = payload.get("error") if isinstance(payload, dict) else None
    if response.status_code >= 400 or error:
        raise CopilotProblem(_problem_kind(response, error))
    try:
        message = payload["choices"][0]["message"]
        calls = [_tool_call(call) for call in message.get("tool_calls") or []]
        return ModelReply(text=message.get("content") or "", tool_calls=calls)
    except (KeyError, IndexError, TypeError) as error:
        raise CopilotProblem("other") from error


def _json(response: httpx.Response) -> Any:
    try:
        return response.json()
    except ValueError:
        return None


def _tool_call(call: dict) -> ToolCall:
    function = call["function"]
    return ToolCall(
        id=str(call.get("id") or ""), name=str(function["name"]), arguments=function.get("arguments") or "{}"
    )


def _problem_kind(response: httpx.Response, error: Any) -> str:
    """OpenRouter may answer with an error status, or with 200 and an error in the body."""
    error = error if isinstance(error, dict) else {}
    code = response.status_code if response.status_code >= 400 else error.get("code")
    if code == 401:
        return "bad_key"
    if code == 402:
        return "day_limit"
    if code == 429:
        return "day_limit" if _is_daily(str(error.get("message", ""))) else "minute_limit"
    return "other"


def _is_daily(message: str) -> bool:
    """OpenRouter answers 429 for both limits, and names the day's one ("free-models-per-day").

    When the message doesn't say, the minute's words are used.
    """
    text = message.lower().replace("-", " ")
    return "per day" in text or "daily" in text
