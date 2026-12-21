# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import unittest
from unittest import mock

import mozunit
from mach.registrar import Registrar
from mozfile import load_source


class TestWptMachIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.handlers = Registrar.command_handlers.copy()
        cls.categories = Registrar.categories.copy()
        cls.commands_by_category = {
            key: value.copy() for key, value in Registrar.commands_by_category.items()
        }
        for category in ("testing", "misc"):
            if category not in Registrar.categories:
                Registrar.register_category(category, category, category)
        cls.commands = load_source(
            "wpt_mach_integration_commands",
            os.path.join(os.path.dirname(__file__), "mach_commands.py"),
        )

    @classmethod
    def tearDownClass(cls):
        Registrar.command_handlers = cls.handlers
        Registrar.categories = cls.categories
        Registrar.commands_by_category = cls.commands_by_category

    def run_command(self, **params):
        context = mock.Mock()
        runner = mock.MagicMock()
        runner.run.return_value = 7
        with mock.patch.object(
            self.commands, "WebPlatformTestsRunner", return_value=runner
        ):
            result = self.commands.run_web_platform_tests(context, **params)
        self.assertEqual(result, 7)
        self.assertIs(
            runner.run.call_args.args[0],
            runner.logging_manager.return_value.__enter__.return_value,
        )
        setup = context._spawn.return_value
        self.assertIs(setup._mach_context, context._mach_context)
        return runner.run.call_args.kwargs

    def test_default_product_and_shared_log(self):
        params = self.run_command(product=None, log=mock.Mock())
        self.assertEqual(params["product"], "firefox")
        self.assertNotIn("log", params)

    def test_manifest_test_objects_supply_paths_and_types(self):
        params = self.run_command(
            product=None,
            subsuite="testharness",
            test_objects=[
                {"name": "/dom/a.html", "subsuite": "testharness"},
                {"name": "/webdriver/b.py", "subsuite": "wdspec"},
            ],
        )
        self.assertEqual(params["include"], ["/dom/a.html", "/webdriver/b.py"])
        self.assertCountEqual(params["test_types"], ["testharness", "wdspec"])
        self.assertNotIn("subsuite", params)
        self.assertNotIn("test_objects", params)

    def test_unspecified_type_preserves_explicit_filter(self):
        params = self.run_command(
            product="firefox",
            test_types=["reftest"],
            test_objects=[{"name": "/css/a.html", "subsuite": None}],
        )
        self.assertEqual(params["test_types"], ["reftest"])

    def test_runner_routes_products_without_owning_shared_logger(self):
        import wptrunner

        for product in ("firefox", "chrome"):
            with self.subTest(product=product):
                setup = mock.Mock()
                kwargs = {"product": product, "manifest_update": False}
                setup.kwargs_firefox.return_value = kwargs.copy()
                setup.kwargs_wptrun.return_value = kwargs.copy()
                logger = mock.Mock()
                shutdown = logger.shutdown
                backend = mock.Mock()

                def start(**params):
                    self.assertEqual(params["product"], product)
                    logger.shutdown()
                    return 0

                backend.start.side_effect = start
                runner = self.commands.WebPlatformTestsRunner(setup)
                with mock.patch.object(wptrunner, "wptrunner", backend, create=True):
                    self.assertEqual(runner.run(logger, **kwargs), 0)
                self.assertIs(logger.shutdown, shutdown)
                shutdown.assert_not_called()
                self.assertEqual(setup.kwargs_firefox.call_count, product == "firefox")
                self.assertEqual(setup.kwargs_wptrun.call_count, product != "firefox")
                logger.remove_handler.assert_called_once_with(
                    logger.add_handler.call_args.args[0]
                )

    def test_external_product_is_forwarded(self):
        params = self.run_command(product="chrome")
        self.assertEqual(params["product"], "chrome")


if __name__ == "__main__":
    mozunit.main()
