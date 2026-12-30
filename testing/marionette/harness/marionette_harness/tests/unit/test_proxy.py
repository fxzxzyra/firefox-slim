# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from marionette_driver import errors

from marionette_harness import MarionetteTestCase, parameterized


class TestProxyCapabilities(MarionetteTestCase):
    def setUp(self):
        super().setUp()
        self.marionette.delete_session()

    def test_default_proxy(self):
        self.marionette.start_session()
        self.assertEqual(self.marionette.session_capabilities["proxy"], {})

    def test_system_proxy(self):
        proxy = {"proxyType": "system"}
        self.marionette.start_session({"proxy": proxy})
        self.assertEqual(self.marionette.session_capabilities["proxy"], proxy)

    @parameterized("autodetect", {"proxyType": "autodetect"})
    @parameterized("direct", {"proxyType": "direct"})
    @parameterized(
        "manual",
        {
            "proxyType": "manual",
            "httpProxy": "marionette.test:80",
            "sslProxy": "marionette.test:443",
            "socksProxy": "marionette.test",
            "socksVersion": 4,
        },
    )
    @parameterized("bypass", {"proxyType": "manual", "noProxy": ["foo", "bar"]})
    @parameterized(
        "pac", {"proxyType": "pac", "proxyAutoconfigUrl": "http://marionette.test"}
    )
    def test_session_proxy_override(self, proxy):
        with self.assertRaises(errors.SessionNotCreatedException):
            self.marionette.start_session({"proxy": proxy})

    @parameterized("not_object", "system")
    @parameterized("missing_type", {"proxyAutoconfigUrl": "foobar"})
    @parameterized("unknown_type", {"proxyType": "NOPROXY"})
    @parameterized("missing_url", {"proxyType": "pac"})
    @parameterized("null_url", {"proxyType": "pac", "proxyAutoconfigUrl": None})
    @parameterized("invalid_bypass", {"proxyType": "manual", "noProxy": "foo, bar"})
    @parameterized(
        "missing_version", {"proxyType": "manual", "socksProxy": "marionette.test"}
    )
    def test_invalid_proxy(self, proxy):
        with self.assertRaises(errors.SessionNotCreatedException):
            self.marionette.start_session({"proxy": proxy})
