import pytest

pytestmark = pytest.mark.asyncio


@pytest.mark.parametrize("match_type", ["alwaysMatch", "firstMatch"])
async def test_platform_name(
    new_session, match_capabilities, target_platform, match_type
):
    capabilities = match_capabilities(match_type, "platformName", target_platform)

    bidi_session = await new_session(capabilities=capabilities)

    assert bidi_session.capabilities["platformName"] == target_platform


async def test_proxy_first_match(new_session, add_browser_capabilities):
    system = {"proxyType": "system"}
    manual = {"proxyType": "manual", "httpProxy": "example.com:8080"}
    bidi_session = await new_session(
        capabilities={
            "alwaysMatch": add_browser_capabilities({}),
            "firstMatch": [{"proxy": manual}, {"proxy": system}],
        }
    )

    assert bidi_session.capabilities["proxy"] == system


@pytest.mark.parametrize(
    "value",
    [
        "accept",
        "accept and notify",
        "dismiss",
        "dismiss and notify",
        "ignore",
    ],
)
async def test_unhandledPromptBehavior_string(new_session, match_capabilities, value):
    capabilities = match_capabilities("alwaysMatch", "unhandledPromptBehavior", value)

    bidi_session = await new_session(capabilities=capabilities)

    assert bidi_session.capabilities.get("unhandledPromptBehavior") == value


async def test_unhandledPromptBehavior_without_value(new_session, match_capabilities):
    capabilities = match_capabilities("alwaysMatch", "unhandledPromptBehavior", None)

    bidi_session = await new_session(capabilities=capabilities)

    assert "unhandledPromptBehavior" not in bidi_session.capabilities


@pytest.mark.parametrize("handler", ["accept", "dismiss", "ignore"])
@pytest.mark.parametrize("prompt_type", ["alert", "beforeUnload", "confirm", "prompt"])
async def test_unhandledPromptBehavior_object(
    new_session, match_capabilities, handler, prompt_type
):
    capabilities = match_capabilities(
        "alwaysMatch", "unhandledPromptBehavior", {prompt_type: handler}
    )

    bidi_session = await new_session(capabilities=capabilities)

    assert bidi_session.capabilities.get("unhandledPromptBehavior") == {
        prompt_type: handler
    }


@pytest.mark.parametrize("match_type", ["alwaysMatch", "firstMatch"])
async def test_websocket_url(new_session, match_capabilities, match_type):
    capabilities = match_capabilities(match_type, "webSocketUrl", True)

    bidi_session = await new_session(capabilities=capabilities)

    assert bidi_session.capabilities.get("webSocketUrl") is None
