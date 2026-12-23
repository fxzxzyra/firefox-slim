import mozunit
import pytest

from talos.test import Test, TsBase, register_test, test_dict, ts_paint


class BasicTestA(Test):
    pass


class BasicTestB(Test):
    pass


class BasicTestC(Test):
    """basic description"""

    keys = ["nonnull_attrib", "null_attrib"]

    nonnull_attrib = "value"
    null_attrib = None


class NotATest:
    pass


class Test_register_test:
    def test_same_instance_returned(self):
        decorator = register_test()
        NewBasicTest = decorator(BasicTestA)

        assert BasicTestA is NewBasicTest

    def test_class_registered(self):
        _TESTS = test_dict()
        decorator = register_test()

        # class registered
        decorator(BasicTestB)
        assert "BasicTestB" in _TESTS
        assert BasicTestB in _TESTS.values()

        # cannot register same class
        with pytest.raises(AssertionError):
            decorator(BasicTestB)

        # # cannot register other class type
        with pytest.raises(AssertionError):
            decorator(NotATest)


class TestTest:
    def test_same_class_name(self):
        assert BasicTestA.name() == "BasicTestA"

    def test_class_doc(self):
        assert BasicTestA.description() is not None
        assert BasicTestC.description() == "basic description"

    def test_init(self):
        basic_test = BasicTestA(new_attrib_a="value_a", new_attrib_b="value_b")
        assert basic_test.new_attrib_a == "value_a"
        assert basic_test.new_attrib_b == "value_b"

    def test_update(self):
        basic_test = BasicTestA()
        basic_test.update(new_attrib_a="value_a", new_attrib_b="value_b")

        assert basic_test.new_attrib_a == "value_a"
        assert basic_test.new_attrib_b == "value_b"

        basic_test.update(new_attrib_c="value_c")
        assert basic_test.new_attrib_c == "value_c"

    def test_items(self):
        basic_test = BasicTestC()

        # returns iterable
        try:
            iter(basic_test.items())
        except TypeError:
            pytest.fail("Test.items() did not return iterator")

        tuple_result = basic_test.items()[0]
        assert len(tuple_result) == 2

        # returns not nones
        assert ("nonnull_attrib", "value") in basic_test.items()
        assert ("null_attrib", None) not in basic_test.items()

        # not overriden Test instance
        test_instance = Test()
        assert test_instance.items() == [("name", "Test")]

        # overriden Test instance
        test_instance = Test(unregistered_attr="value")
        assert ("unregistered_attr", "value") not in test_instance.items()

        test_instance = Test()
        test_instance.update(keys=["cycles", "desktop", "lower_is_better"])
        assert dict(test_instance.items()) == {
            "name": "Test",
            "desktop": True,
            "lower_is_better": True,
        }

        test_instance = Test()
        test_instance.update(new_attrib="some")
        assert ("new_attrib", "some") not in test_instance.items()

        test_instance = Test()
        test_instance.update(keys=["new_attrib"], new_attrib="value")
        assert dict(test_instance.items()) == {"name": "Test", "new_attrib": "value"}

        test_instance = Test(cycles=20, desktop=False)
        assert test_instance.cycles == 20
        assert test_instance.desktop is False

        test_instance = Test()
        test_instance.update(cycles=20, desktop=False)
        assert test_instance.cycles == 20
        assert test_instance.desktop is False


class TestTsBase:
    def setup_method(self):
        self.test_instance = TsBase()

    def test_unknown_attributes_are_not_serialized(self):
        original = dict(self.test_instance.items())
        self.test_instance.update(attribute_one="value", attribute_two="value")
        assert dict(self.test_instance.items()) == original

    def test_nonnull_keys_show_up(self):
        original = dict(self.test_instance.items())
        assert "timeout" not in original
        self.test_instance.update(timeout=500)
        assert dict(self.test_instance.items()) == original | {"timeout": 500}
        self.test_instance.update(timeout=None)
        assert dict(self.test_instance.items()) == original


class Test_ts_paint:
    def test_startup_measurements_are_serialized(self):
        config = dict(ts_paint().items())
        assert config["name"] == "ts_paint"
        assert config["cycles"] == 20
        assert config["timeout"] == 150
        assert config["gecko_profile_startup"] is True
        assert config["tpmozafterpaint"] is True


if __name__ == "__main__":
    mozunit.main()
