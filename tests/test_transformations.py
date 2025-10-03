from app.theory.transformations import T, I, reflect, negative_pc


def test_T_basic():
    assert T(0, 2) == 2
    assert T(11, 2) == 1


def test_I_basic():
    assert I(0) == 0
    assert I(1) == 11
    assert I(4, 2) == 10  # -4 + 2 = -2 -> 10


def test_reflect_axis_C():
    # Reflect around C (0): p' = -p mod 12
    for pc in range(12):
        assert reflect(pc, 0) == (-pc) % 12


def test_negative_equals_reflect():
    for pc in range(12):
        assert negative_pc(pc, 5) == reflect(pc, 5)

